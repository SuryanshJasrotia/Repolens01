import { inngest } from "../client";
import { prisma } from "@/lib/prisma";
import { getInstallationOctokit } from "@/lib/github";
import { generateEmbeddings } from "@/lib/gemini";
import { pinecone, indexName } from "@/lib/pinecone";

export const indexRepository = inngest.createFunction(
  { id: "index-repository" },
  { event: "repo.index" },
  async ({ event, step }) => {
    const { repoId } = event.data;

    const repo = await step.run("fetch-repo-details", async () => {
      return prisma.repository.findUnique({
        where: { id: repoId },
      });
    });

    if (!repo || !repo.installationId) {
      return { success: false, reason: "Repository or installation ID not found" };
    }

    const { owner, name: repoName, installationId } = repo;

    const files = await step.run("fetch-repo-tree", async () => {
      const octokit = await getInstallationOctokit(installationId);
      
      // Get the default branch
      const { data: repoInfo } = await octokit.rest.repos.get({
        owner,
        repo: repoName,
      });

      // Get the full tree recursively
      const { data: treeData } = await octokit.rest.git.getTree({
        owner,
        repo: repoName,
        tree_sha: repoInfo.default_branch,
        recursive: "1",
      });

      // Filter for code files only (very simplified heuristic)
      const codeFiles = treeData.tree.filter((file: any) => 
        file.type === "blob" && 
        file.size && file.size < 100000 && // Skip huge files
        /\.(ts|tsx|js|jsx|py|go|java|c|cpp|cs|php|rb|html|css|json|md)$/.test(file.path)
      );

      return codeFiles;
    });

    // We process files in batches
    const batchSize = 10;
    
    for (let i = 0; i < files.length; i += batchSize) {
      const batchFiles = files.slice(i, i + batchSize);
      
      await step.run(\`process-batch-\${i}\`, async () => {
        const octokit = await getInstallationOctokit(installationId);
        const vectorsToUpsert = [];

        for (const file of batchFiles) {
          try {
            const { data: blobResponse } = await octokit.rest.git.getBlob({
                owner,
                repo: repoName,
                file_sha: file.sha,
            });

            const content = Buffer.from(blobResponse.content, "base64").toString("utf8");
            
            // Simple chunking (e.g. by new lines or predefined size)
            // A more mature strategy uses AST parsing, here we use simple text chunking
            const chunks = chunkText(content, 1500); 

            if (chunks.length === 0) continue;

            const embeddings = await generateEmbeddings(chunks);

            for (let j = 0; j < chunks.length; j++) {
              vectorsToUpsert.push({
                id: \`\${repo.githubId}-\${file.path}-\${j}\`,
                values: embeddings[j],
                metadata: {
                  repoId: repo.githubId,
                  filePath: file.path,
                  chunkIndex: j,
                  content: chunks[j],
                }
              });
            }
          } catch(e) {
             console.error(\`Failed to process file \${file.path}\`, e);
          }
        }

        if (vectorsToUpsert.length > 0) {
            const index = pinecone.index(indexName);
            await index.upsert(vectorsToUpsert);
        }
        
        return { vectorsUpserted: vectorsToUpsert.length };
      });
    }

    return { success: true, processedFiles: files.length };
  }
);

function chunkText(text: string, maxLength: number): string[] {
    const chunks = [];
    let i = 0;
    while (i < text.length) {
        chunks.push(text.slice(i, i + maxLength));
        i += maxLength;
    }
    return chunks;
}
