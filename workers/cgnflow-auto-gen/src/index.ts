import {
  chatJson,
  generateImageFile,
  editImageFile,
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
    scene_image_urls: images.map((_image, index) => `/api/v1/media/${job.job_id}/scene-${String(index + 1).padStart(2, "0")}.png`),
    video_path: videoPath,
    video_url: `/api/v1/media/${job.job_id}/cgnflow-vertical-film.mp4`,
    render: { format: "mp4", width: 1080, height: 1920, fps: 30, codec: "h264" }
  };
}

async function generateSingleImage(job: WorkerEnvelope): Promise<Record<string, unknown>> {
  const prompt = typeof job.payload.prompt === "string" ? job.payload.prompt.trim() : "";
  if (!prompt || prompt.length > 4000) throw new Error("prompt is required and must be at most 4000 characters");
  const negative = typeof job.payload.negative_prompt === "string" ? job.payload.negative_prompt.trim().slice(0, 1500) : "";
  const ratio = typeof job.payload.aspect_ratio === "string" ? job.payload.aspect_ratio : "1:1";
  const sizes: Record<string, string> = { "1:1": "1024x1024", "3:2": "1536x1024", "2:3": "1024x1536", "16:9": "1536x1024", "9:16": "1024x1536" };
  if (!Object.hasOwn(sizes, ratio)) throw new Error("aspect_ratio must be one of 1:1, 3:2, 2:3, 16:9, or 9:16");
  const count = Number(job.payload.count ?? 1);
  if (!Number.isInteger(count) || count < 1 || count > 4) throw new Error("count must be an integer from 1 to 4");
  const root = path.resolve(process.env.WORKER_MEDIA_DIR ?? "/data/media");
  const paths: string[] = [];
  for (let index = 0; index < count; index += 1) {
    const fullPrompt = negative ? `${prompt}. Avoid: ${negative}` : prompt;
    const output = path.join(root, job.job_id, `image-${String(index + 1).padStart(2, "0")}.png`);
    paths.push(await generateImageFile(fullPrompt, output, sizes[ratio]));
  }
  return {
    format: "png",
    aspect_ratio: ratio,
    count: paths.length,
    image_paths: paths,
    media_urls: paths.map((_image, index) => `/api/v1/media/${job.job_id}/image-${String(index + 1).padStart(2, "0")}.png`),
    provider: "configured-openai-compatible-images-api"
  };
}

async function editSingleImage(job: WorkerEnvelope, petTransform: boolean): Promise<Record<string, unknown>> {
  const source = typeof job.payload.source_media_path === "string" ? job.payload.source_media_path.trim() : "";
  if (!source || source.length > 500 || !/^[a-zA-Z0-9][a-zA-Z0-9._/-]*\\.png$/i.test(source)) {
    throw new Error("source_media_path must be a relative PNG path inside WORKER_MEDIA_DIR");
  }
  const prompt = typeof job.payload.prompt === "string" ? job.payload.prompt.trim() : "";
  if (!prompt || prompt.length > 3000) throw new Error("prompt is required and must be at most 3000 characters");
  let finalPrompt = prompt;
  if (petTransform) {
    const petType = typeof job.payload.pet_type === "string" ? job.payload.pet_type : "cat";
    const style = typeof job.payload.style === "string" ? job.payload.style : "cinematic_portrait";
    const allowedPets = new Set(["cat", "dog", "rabbit", "bird", "other"]);
    const allowedStyles = new Set(["cinematic_portrait", "storybook", "watercolor", "anime", "royal_portrait", "fantasy", "studio_photo"]);
    if (!allowedPets.has(petType)) throw new Error("pet_type must be cat, dog, rabbit, bird, or other");
    if (!allowedStyles.has(style)) throw new Error("Unsupported pet transformation style");
    finalPrompt = `Transform this ${petType} photograph into a ${style} style image. Preserve the pet's identity, facial features, markings, pose and recognizable appearance. ${prompt}`;
  }
  const root = path.resolve(process.env.WORKER_MEDIA_DIR ?? "/data/media");
  const input = await resolveMediaPath(source);
  const outputName = petTransform ? "pet-transform.png" : "image-edit.png";
  const output = path.join(root, job.job_id, outputName);
  await editImageFile(finalPrompt, input, output);
  return {
    format: "png",
    source_media_path: source,
    image_path: output,
    media_url: `/api/v1/media/${job.job_id}/${outputName}`,
    transformation: petTransform ? "pet_transform.image" : "ai_image.edit",
    provider: "configured-openai-compatible-image-edits-api"
  };
}

export async function processJob(job: WorkerEnvelope): Promise<Record<string, unknown>> {
  if (job.job_type === "cgnflow.create_film") return createFilm(job);
  if (job.job_type === "ai_image.generate") return generateSingleImage(job);
  if (job.job_type === "ai_image.edit") return editSingleImage(job, false);
  if (job.job_type === "pet_transform.image") return editSingleImage(job, true);
  throw new Error(`Unsupported CGNFlow job type: ${job.job_type}`);
}
