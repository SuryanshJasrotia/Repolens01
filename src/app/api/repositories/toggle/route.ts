import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function POST(req: NextRequest) {
  try {
    const sessionResponse = await auth.api.getSession({ headers: req.headers });
    if (!sessionResponse?.session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { user } = sessionResponse;
    const body = await req.json();
    const { repo, isEnabled } = body;

    if (!repo || !repo.githubId) {
      return NextResponse.json({ error: "Invalid repository data" }, { status: 400 });
    }

    // Upsert the repository in our database
    const upsertedRepo = await prisma.repository.upsert({
      where: {
        githubId: repo.githubId,
      },
      update: {
        isAiEnabled: isEnabled,
        installationId: repo.installationId,
        name: repo.name,
        fullName: repo.fullName,
        owner: repo.owner,
      },
      create: {
        githubId: repo.githubId,
        name: repo.name,
        fullName: repo.fullName,
        owner: repo.owner,
        userId: user.id,
        isAiEnabled: isEnabled,
        installationId: repo.installationId,
      },
    });

    // NOTE: In a true GitHub App, webhooks are delivered to our endpoint for *all* installations.
    // We don't need to manually register a webhook via Octokit for each repo.
    // Our webhook handler will just check if `isAiEnabled` is true in the DB before processing a PR.

    if (isEnabled && !upsertedRepo.createdAt || Date.now() - upsertedRepo.createdAt.getTime() < 1000 * 60) {
        // Here we could trigger an initial indexing of the repository via Inngest (Phase 4 scope)
        // await inngest.send({ name: "app/repo.index", data: { repoId: upsertedRepo.id }});
    }

    return NextResponse.json({ success: true, repository: upsertedRepo });

  } catch (error: any) {
    console.error("Failed to toggle repository:", error);
    return NextResponse.json({ error: "Failed to update repository settings" }, { status: 500 });
  }
}
