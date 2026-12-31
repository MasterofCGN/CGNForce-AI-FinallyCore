import {
  chatJson,
  generateImageFile,
  renderVerticalSlideshow,
  resolveMediaPath,
  type WorkerEnvelope
} from "@cgn/worker-runtime";
import path from "node:path";

interface Scene { prompt: string; duration_seconds?: number; narration?: string; }
interface FilmPlan extends Record<string, unknown> { title: string; script: string; scenes: Scene[]; }

function scenesFrom(value: unknown): Scene[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > 12) {
    throw new Error("scenes must contain between 1 and 12 scene objects");
  }
  return value.map((item, index) => {
    if (typeof item !== "object" || item === null || Array.isArray(item)) {
      throw new Error(`scene ${index + 1} must be an object`);
    }
    const scene = item as Record<string, unknown>;
    if (typeof scene.prompt !== "string" || !scene.prompt.trim() || scene.prompt.length > 1800) {
      throw new Error(`scene ${index + 1} requires a prompt of at most 1800 characters`);
    }
    const duration = Number(scene.duration_seconds ?? 3);
    if (!Number.isFinite(duration) || duration < 1 || duration > 12) {
      throw new Error(`scene ${index + 1} duration_seconds must be from 1 to 12`);
    }
    return {
      prompt: scene.prompt.trim(),
      duration_seconds: duration,
      narration: typeof scene.narration === "string" ? scene.narration.slice(0, 1200) : undefined
    };
  });
}

async function createFilm(job: WorkerEnvelope): Promise<Record<string, unknown>> {
  const brief = typeof job.payload.brief === "string" ? job.payload.brief.trim() : "";
  if (!brief || brief.length > 8000) throw new Error("brief is required and must be at most 8000 characters");
  let plan: FilmPlan;
  if (Array.isArray(job.payload.scenes)) {
    plan = {
      title: typeof job.payload.title === "string" ? job.payload.title.slice(0, 160) : "CGNFlow Vertical Film",
      script: typeof job.payload.script === "string" ? job.payload.script.slice(0, 12000) : brief,
      scenes: scenesFrom(job.payload.scenes)
    };
  } else {
    plan = await chatJson<FilmPlan>(
      `Create a production-ready vertical short film plan from this brief. Return JSON exactly with title, script, and scenes; each scene must include prompt, duration_seconds (1-12), and narration. Keep the scene count between 3 and 10. Brief: ${brief}`,
      { system: "You are CGNFlow, a vertical-film director and storyboard artist. Produce coherent scenes, continuity, safe content, and practical image prompts. Do not claim a video has been rendered.", maxTokens: 3000 }
    );
    plan.scenes = scenesFrom(plan.scenes);
    if (typeof plan.title !== "string" || typeof plan.script !== "string") {
      throw new Error("AI film plan must include title and script");
    }
  }

  const suppliedImages = job.payload.scene_images;
  let images: string[];
  if (Array.isArray(suppliedImages)) {
    if (suppliedImages.length !== plan.scenes.length) {
      throw new Error("scene_images must have exactly one media path per scene");
    }
    images = await Promise.all(suppliedImages.map(resolveMediaPath));
  } else {
    const root = path.resolve(process.env.WORKER_MEDIA_DIR ?? "/data/media");
    images = [];
    for (let index = 0; index < plan.scenes.length; index += 1) {
      const scene = plan.scenes[index];
      const prompt = `Vertical cinematic film still, 9:16 composition. Film title: ${plan.title}. Scene ${index + 1}: ${scene.prompt}. Overall brief: ${brief}. Maintain consistent visual style, lighting and character details across the entire film. No text, captions, logos or watermarks.`;
      images.push(await generateImageFile(prompt, path.join(root, job.job_id, `scene-${String(index + 1).padStart(2, "0")}.png`)));
    }
  }
  const output = path.join(job.job_id, "cgnflow-vertical-film.mp4");
  const duration = plan.scenes.reduce((sum, scene) => sum + (scene.duration_seconds ?? 3), 0);
  const videoPath = await renderVerticalSlideshow(images, output, plan.scenes.map((scene) => scene.duration_seconds ?? 3));
  return {
    title: plan.title,
    script: plan.script,
    scenes: plan.scenes,
    scene_count: plan.scenes.length,
    duration_seconds: duration,
    scene_image_paths: images,
    video_path: videoPath,
    render: { format: "mp4", width: 1080, height: 1920, fps: 30, codec: "h264" }
  };
}

export async function processJob(job: WorkerEnvelope): Promise<Record<string, unknown>> {
  if (job.job_type !== "cgnflow.create_film") {
    throw new Error(`Unsupported CGNFlow job type: ${job.job_type}`);
  }
  return createFilm(job);
}
