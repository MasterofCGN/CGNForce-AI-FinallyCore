import { describe, expect, it } from "vitest";
import { processJob } from "../src/index.js";

describe("CGNReel processor validation", () => {
  it("requires an input video path", async () => {
    await expect(processJob({
      job_id: "00000000-0000-4000-8000-000000000005",
      job_type: "cgnreel.render_reel",
      payload: {}
    })).rejects.toThrow("source_video is required");
  });

  it("rejects an unsupported publishing platform", async () => {
    await expect(processJob({
      job_id: "00000000-0000-4000-8000-000000000006",
      job_type: "cgnreel.render_reel",
      payload: { source_video: "input.mp4", platform: "unknown" }
    })).rejects.toThrow("must be tiktok, reels, shorts, or facebook");
  });
});
