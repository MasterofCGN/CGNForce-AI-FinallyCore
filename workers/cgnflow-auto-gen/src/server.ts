import { startWorkerService } from "@cgn/worker-runtime";
import { processJob } from "./index.js";

await startWorkerService({ serviceName: "cgnflow-auto-gen", jobTypes: ["cgnflow.create_film", "ai_image.generate", "ai_image.edit", "pet_transform.image"], processor: processJob });
