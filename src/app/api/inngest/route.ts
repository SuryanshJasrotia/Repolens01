import { serve } from "inngest/next";
import { inngest } from "../../../inngest/client";
import { indexRepository } from "../../../inngest/functions/index_repository";
import { processPullRequest } from "../../../inngest/functions/process_pull_request";

export const { GET, POST, PUT } = serve({
  client: inngest,
  functions: [indexRepository, processPullRequest],
});
