import { describe, expect, it } from "vitest";
import { evaluateMedia } from "../src/qc.mjs";
describe("Media QC evaluation", () => {
  it("passes valid video and audio metadata", () => {
    const result = evaluateMedia({ format: { duration: "30.5", size: "4000000" }, streams: [{ codec_type: "video", codec_name: "h264", width: 1080, height: 1920, avg_frame_rate: "30/1" }, { codec_type: "audio", codec_name: "aac", channels: 2, sample_rate: "48000" }] });
    expect(result.status).toBe("pass");
    expect(result.summary.video.frameRate).toBe(30);
    expect(result.summary.audio.channels).toBe(2);
  });
  it("fails missing required video and undersized dimensions", () => {
    const missing = evaluateMedia({ format: { duration: "12" }, streams: [{ codec_type: "audio", codec_name: "aac" }] });
    expect(missing.findings.some((finding) => finding.code === "VIDEO_STREAM_MISSING")).toBe(true);
    const low = evaluateMedia({ format: { duration: "12" }, streams: [{ codec_type: "video", width: 160, height: 120, avg_frame_rate: "25/1" }] });
    expect(low.findings.some((finding) => finding.code === "RESOLUTION_TOO_LOW")).toBe(true);
  });
  it("fails when required audio is absent", () => {
    const result = evaluateMedia({ format: { duration: "12" }, streams: [{ codec_type: "video", width: 1280, height: 720, avg_frame_rate: "25/1" }] }, { requireAudio: true });
    expect(result.status).toBe("fail");
    expect(result.findings.some((finding) => finding.code === "AUDIO_STREAM_MISSING")).toBe(true);
  });
});
