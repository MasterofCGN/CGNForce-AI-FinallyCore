import {
  callApprovedJsonAdapter,
  chatCompletion,
  renderVerticalReel,
  type WorkerEnvelope
} from "@cgn/worker-runtime";
import path from "node:path";

function optionalText(value: unknown, name: string, max: number): string {
  if (typeof value !== "string" || !value.trim()) throw new Error(`${name} is required`);
  if (value.length > max) throw new Error(`${name} exceeds ${max} characters`);
  return value.trim();
}

export async function processJob(job: WorkerEnvelope): Promise<Record<string, unknown>> {
  if (job.job_type !== "cgnreel.render_reel") {
    throw new Error(`Unsupported CGNReel job type: ${job.job_type}`);
  }
  const source = optionalText(job.payload.source_video, "source_video", 1000);
  const duration = Number(job.payload.duration_seconds ?? 30);
  const start = Number(job.payload.start_seconds ?? 0);
  const platform = typeof job.payload.platform === "string" ? job.payload.platform : "reels";
  const allowedPlatforms = new Set(["tiktok", "reels", "shorts", "facebook"]);
  if (!allowedPlatforms.has(platform)) throw new Error("platform must be tiktok, reels, shorts, or facebook");
  const output = path.join(job.job_id, "cgnreel-vertical.mp4");
  const videoPath = await renderVerticalReel(source, output, {
    startSeconds: start,
    durationSeconds: duration
  });

  let caption = typeof job.payload.caption === "string" ? job.payload.caption.trim() : "";
  if (!caption) {
    caption = await chatCompletion(
      `Write a concise Thai short-video caption and 5 relevant hashtags for this topic: ${String(job.payload.topic ?? "short video")}. Do not invent claims or offers.`,
      { system: "You are CGNReel, a short-form video editor and social copywriter. Return only the caption and hashtags.", maxTokens: 500 }
    );
  }

  let publishing: Record<string, unknown> = { status: "draft_only", approval_required: true };
  if (job.payload.publish_approved === true) {
    const publishUrl = process.env.CGNREEL_PUBLISH_URL?.trim();
    const publishToken = process.env.CGNREEL_PUBLISH_TOKEN?.trim();
    const videoUrl = typeof job.payload.video_url === "string" ? job.payload.video_url.trim() : "";
    if (!publishUrl || !publishToken) {
      publishing = { status: "not_configured", reason: "CGNREEL_PUBLISH_URL and CGNREEL_PUBLISH_TOKEN are required" };
    } else if (!/^https:\/\//i.test(videoUrl)) {
      publishing = { status: "blocked", reason: "A public HTTPS video_url is required by the publishing adapter" };
    } else {
      const response = await callApprovedJsonAdapter(publishUrl, publishToken, {
        job_id: job.job_id,
        platform,
        video_url: videoUrl,
        caption,
        idempotency_key: job.job_id
      });
      publishing = { status: "submitted", provider_response: response };
    }
  }
  return {
    video_path: videoPath,
    video_url: `/api/v1/media/${job.job_id}/cgnreel-vertical.mp4`,
    media: {
      format: "mp4",
      content_type: "video/mp4",
      filename: "cgnreel-vertical.mp4",
      width: 1080,
      height: 1920,
      fps: 30,
      codec: "h264"
    },
    caption,
    platform,
    source_video: source,
    start_seconds: start,
    duration_seconds: duration,
    publishing
  };
}
