import { App } from "octokit";

// Initialize the GitHub App
export const githubApp = new App({
  appId: process.env.GITHUB_APP_ID as string,
  privateKey: process.env.GITHUB_APP_PRIVATE_KEY as string,
});

export async function getInstallationOctokit(installationId: number) {
  return await githubApp.getInstallationOctokit(installationId);
}
