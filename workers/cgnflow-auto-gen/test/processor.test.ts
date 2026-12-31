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
