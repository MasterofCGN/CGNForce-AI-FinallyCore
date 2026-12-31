import { startWorkerService } from "@cgn/worker-runtime";
import { processJob } from "./index.js";

await startWorkerService({ serviceName: "cgnreel-auto-bot", jobTypes: ["cgnreel.render_reel"], processor: processJob });
