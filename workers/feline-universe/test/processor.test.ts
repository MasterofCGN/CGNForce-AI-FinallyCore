import { describe, expect, it } from "vitest";
import { processJob } from "../src/index.js";

describe("Feline Universe processor validation", () => {
  it("requires a story brief", async () => {
    await expect(processJob({
      job_id: "00000000-0000-4000-8000-000000000007",
      job_type: "feline.create_episode",
      payload: { characters: [{ id: "milo", name: "Milo", description: "Orange tabby" }] }
    })).rejects.toThrow("brief is required");
  });

  it("requires a defined cast", async () => {
    await expect(processJob({
      job_id: "00000000-0000-4000-8000-000000000008",
      job_type: "feline.create_episode",
      payload: { brief: "A cat story", characters: [] }
    })).rejects.toThrow("between 1 and 8");
  });
});
