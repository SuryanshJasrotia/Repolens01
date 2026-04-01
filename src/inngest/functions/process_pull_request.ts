import { inngest } from "../client";
import { prisma } from "@/lib/prisma";
import { getInstallationOctokit } from "@/lib/github";
import { generateEmbeddings, generateReview } from "@/lib/gemini";
import { pinecone, indexName } from "@/lib/pinecone";

export const processPullRequest = inngest.createFunction(
  { id: "process-pull-request" },
  { event: "github.pull_request" },
  async ({ event, step }) => {
    const { 
        installationId, 
        repoId, 
        repoName, 
        owner, 
        pullNumber, 
        headSha 
    } = event.data;

    // Check if repo exists and is enabled
    const repo = await step.run("fetch-repo", async () => {
        return prisma.repository.findUnique({ where: { githubId: repoId }});
    });

    if (!repo || !repo.isAiEnabled) {
        return { skipped: true, reason: "Repository not tracked or AI disabled" };
    }

    // Upsert PR status
    const dbPr = await step.run("record-pr", async () => {
        return prisma.pullRequest.upsert({
            where: {
                repositoryId_githubPrNumber: {
                    repositoryId: repo.id,
                    githubPrNumber: pullNumber,
                }
            },
            update: {
                headSha,
                status: "PROCESSING"
            },
            create: {
                repositoryId: repo.id,
                githubPrNumber: pullNumber,
                headSha,
                status: "PROCESSING"
            }
        });
    });

    try {
        // Fetch PR Diffs
        const diffText = await step.run("fetch-diff", async () => {
            const octokit = await getInstallationOctokit(installationId);
            const { data } = await octokit.rest.pulls.get({
                owner,
                repo: repoName,
                pull_number: pullNumber,
                mediaType: {
                    format: "diff"
                }
            });
            return data as unknown as string;
        });

        // If the diff is empty, nothing to review
        if (!diffText || diffText.trim().length === 0) {
            await step.run("flag-completed", async () => {
                 await prisma.pullRequest.update({ where: { id: dbPr.id }, data: { status: "COMPLETED" }});
            });
            return { skipped: true, reason: "Empty diff" };
        }

        // Query Pinecone for Context (RAG)
        const retrievedContext = await step.run("rag-retrieval", async () => {
            const diffEmbedding = await generateEmbeddings([diffText.slice(0, 5000)]); // Embed first chunk of diff
            
            if (diffEmbedding.length === 0) return [];
            
            const index = pinecone.index(indexName);
            const queryResponse = await index.query({
                vector: diffEmbedding[0],
                topK: 5,
                includeMetadata: true,
                filter: { repoId: { $eq: repo.githubId } }
            });

            return queryResponse.matches.map(m => \`File: \${m.metadata?.filePath}\\n\` + m.metadata?.content);
        });

        // AI Review Generation
        const aiReviewJson = await step.run("gemini-review", async () => {
            const prompt = \`
            You are a senior Software Engineer reviewing a Pull Request.
            Analyze the following Pull Request Diff. 
            
            To give you codebase context, I am providing chunks from the repository that are semantically related to this PR.
            
            === REPOSITORY CONTEXT ===
            \${retrievedContext.join("\\n\\n---NEXT FILE---\\n\\n")}
            ==========================
            
            === PR DIFF ===
            \${diffText}
            ==========================

            Return a structured JSON with ONLY the following schema:
            {
                "summary": "String explaining the PR's purpose",
                "issues": [{"file": "string", "line": "number", "description": "string", "severity": "LOW|MEDIUM|HIGH"}],
                "architecturalImpact": "String analyzing how this fits the larger codebase architecture",
                "suggestions": [{"file": "string", "description": "string"}]
            }
            \`;
            
            return generateReview(prompt);
        });
        
        let parsedReview;
        try {
           parsedReview = JSON.parse(aiReviewJson.replace(/\`\`\`json/g, '').replace(/\`\`\`/g, ''));
        } catch(e) {
            parsedReview = { summary: aiReviewJson, issues: [], suggestions: [] };
        }

        // Save Review
        await step.run("save-review", async () => {
            await prisma.review.create({
                data: {
                    pullRequestId: dbPr.id,
                    summary: parsedReview.summary,
                    issues: parsedReview.issues || [],
                    architecturalImpact: parsedReview.architecturalImpact || "",
                    suggestions: parsedReview.suggestions || [],
                }
            });
            await prisma.pullRequest.update({ where: { id: dbPr.id }, data: { status: "COMPLETED" }});
        });

        // Post back to GitHub PR
        await step.run("post-github-comment", async () => {
            const octokit = await getInstallationOctokit(installationId);
            
            let commentBody = \`## AI PR Review ✨\\n\\n**Summary:**\\n\${parsedReview.summary}\\n\\n\`;
            
            if (parsedReview.architecturalImpact) {
                 commentBody += \`**Architecture Impact:**\\n\${parsedReview.architecturalImpact}\\n\\n\`;
            }

            if (parsedReview.issues && parsedReview.issues.length > 0) {
                 commentBody += \`**Found Issues:**\\n\`;
                 parsedReview.issues.forEach((iss: any) => {
                     commentBody += \`- **[\${iss.severity}]** \`${iss.file}\` (L\${iss.line}): \${iss.description}\\n\`;
                 });
            } else {
                 commentBody += \`**Found Issues:** None detected! 🎉\\n\\n\`;
            }

            await octokit.rest.issues.createComment({
                owner,
                repo: repoName,
                issue_number: pullNumber,
                body: commentBody
            });
        });

        return { success: true };

    } catch (e: any) {
        await step.run("flag-failed", async () => {
                 await prisma.pullRequest.update({ where: { id: dbPr.id }, data: { status: "FAILED" }});
        });
        return { success: false, error: e.message };
    }
  }
);
