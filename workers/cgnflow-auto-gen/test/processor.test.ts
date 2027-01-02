import { describe, expect, it } from "vitest";
import { processJob } from "../src/index.js";

describe("CGNFlow processor validation", () => {
  it("rejects an empty film brief before invoking providers", async () => {
    await expect(processJob({
      job_id: "00000000-0000-4000-8000-000000000003",
      job_type: "cgnflow.create_film",
      payload: { brief: " " }
    })).rejects.toThrow("brief is required");
  });

  it("rejects scene lists outside the supported production bounds", async () => {
    await expect(processJob({
      job_id: "00000000-0000-4000-8000-000000000004",
      job_type: "cgnflow.create_film",
      payload: { brief: "Short film", scenes: [] }
    })).rejects.toThrow("between 1 and 12");
  });
});

  describe("AI image job validation", () => {
    const baseJob = {
      job_id: "00000000-0000-4000-8000-000000000005",
      job_type: "ai_image.generate",
      payload: { prompt: "A cinematic portrait" }
    } as const;

    it("rejects a missing prompt before provider configuration is accessed", async () => {
      await expect(processJob({ ...baseJob, payload: { prompt: " " } }))
        .rejects.toThrow("prompt is required");
    });

    it("rejects unsupported aspect ratios before provider configuration is accessed", async () => {
      await expect(processJob({ ...baseJob, payload: { prompt: "A portrait", aspect_ratio: "4:5" } }))
        .rejects.toThrow("aspect_ratio must be one of");
    });

    it("rejects image counts outside the supported range before provider configuration is accessed", async () => {
      await expect(processJob({ ...baseJob, payload: { prompt: "A portrait", count: 5 } }))
        .rejects.toThrow("count must be an integer from 1 to 4");
    });

    it("rejects unknown worker job types explicitly", async () => {
      await expect(processJob({
        job_id: "00000000-0000-4000-8000-000000000006",
        job_type: "pet_transform.video",
        payload: {}
      })).rejects.toThrow("Unsupported CGNFlow job type");
    });
  });
