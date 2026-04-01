import { NextRequest, NextResponse } from "next/server";
import { inngest } from "@/inngest/client";
import { Webhooks } from "@octokit/webhooks";

const webhooks = new Webhooks({
  secret: process.env.GITHUB_WEBHOOK_SECRET as string,
});

export async function POST(req: NextRequest) {
  try {
    const signature = req.headers.get("x-hub-signature-256") || "";
    const event = req.headers.get("x-github-event") || "";
    
    // Read the raw body as text for verification
    const bodyText = await req.text();

    const isVerified = await webhooks.verify(bodyText, signature);
    if (!isVerified) {
      return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
    }

    const payload = JSON.parse(bodyText);

    // We only care about pull request events that are opened or synchronized (updated)
    if (event === "pull_request" && (payload.action === "opened" || payload.action === "synchronize" || payload.action === "reopened")) {
        const pr = payload.pull_request;
        const repo = payload.repository;
        const installationId = payload.installation?.id;

        if (!installationId) {
            return NextResponse.json({ error: "No installation ID" }, { status: 400 });
        }

        // Trigger the Inngest background job
        await inngest.send({
            name: "github.pull_request",
            data: {
                installationId,
                repoId: repo.id,
                repoName: repo.name,
                owner: repo.owner.login,
                pullNumber: pr.number,
                headSha: pr.head.sha,
            }
        });
    }

    return NextResponse.json({ success: true });
    
  } catch (err: any) {
    console.error("Webhook error:", err);
    return NextResponse.json({ error: "Webhook handler failed" }, { status: 500 });
  }
}
