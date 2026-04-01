import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { Octokit } from "octokit";

export async function GET(req: NextRequest) {
  try {
    const sessionResponse = await auth.api.getSession({ headers: req.headers });
    if (!sessionResponse?.session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { user, session } = sessionResponse;

    const account = await prisma.account.findFirst({
      where: { userId: user.id, providerId: "github" },
    });

    if (!account?.accessToken) {
      return NextResponse.json({ error: "GitHub account not linked" }, { status: 400 });
    }

    const octokit = new Octokit({ auth: account.accessToken });

    // For a GitHub App, list the installations the user has access to
    const installationsResponse = await octokit.rest.apps.listInstallationsForAuthenticatedUser();
    const installations = installationsResponse.data.installations;

    let allRepositories: any[] = [];
    
    // Fetch repos for each installation
    for (const installation of installations) {
      const reposResponse = await octokit.rest.apps.listInstallationReposForAuthenticatedUser({
        installation_id: installation.id,
      });

      const reposWithInstallation = reposResponse.data.repositories.map(repo => ({
        ...repo,
        installationId: installation.id
      }));

      allRepositories = [...allRepositories, ...reposWithInstallation];
    }

    // Now, synchronize these repos with our Database states
    const dbRepos = await prisma.repository.findMany({
      where: { userId: user.id },
    });
    
    const dbRepoMap = new Map<number, any>(dbRepos.map((r: any) => [r.githubId, r]));

    const repositories = processRepos(allRepositories, dbRepoMap);

    return NextResponse.json({ repositories });

  } catch (error: any) {
    console.error("Failed to fetch repositories:", error);
    return NextResponse.json({ error: "Failed to fetch repositories" }, { status: 500 });
  }
}

function processRepos(allRepositories: any[], dbRepoMap: Map<number, any>) {
  return allRepositories.map((repo) => {
    const dbStatus = dbRepoMap.get(repo.id);
    return {
      githubId: repo.id,
      name: repo.name,
      fullName: repo.full_name,
      owner: repo.owner?.login,
      url: repo.html_url,
      private: repo.private,
      installationId: repo.installationId,
      isAiEnabled: dbStatus?.isAiEnabled || false,
      dbId: dbStatus?.id || null, // Will be null if it hasn't been toggled yet
    };
  });
}
