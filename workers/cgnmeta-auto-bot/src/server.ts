import { startWorkerService } from "@cgn/worker-runtime";
import { processJob } from "./index.js";

await startWorkerService({
  serviceName: "cgnmeta-auto-bot",
  jobTypes: ["cgnmeta.sync_products", "cgnmeta.create_affiliate_links", "cgnmeta.draft_campaign"],
  processor: processJob
});
