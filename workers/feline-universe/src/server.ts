import { startWorkerService } from "@cgn/worker-runtime";
import { processJob } from "./index.js";

await startWorkerService({ serviceName: "feline-universe", jobTypes: ["feline.create_episode"], processor: processJob });
