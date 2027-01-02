import { startWorkerService } from "@cgn/worker-runtime";
import { processJob } from "./index.js";

await startWorkerService({ serviceName: "cgnflow-auto-gen", jobTypes: ["cgnflow.create_film", "ai_image.generate"], processor: processJob });
