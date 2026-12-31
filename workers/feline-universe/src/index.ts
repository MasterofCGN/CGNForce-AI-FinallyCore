import {
  chatJson,
  generateImageFile,
  renderVerticalSlideshow,
  resolveMediaPath,
  writeMediaJson,
  type WorkerEnvelope
} from "@cgn/worker-runtime";
import path from "node:path";

interface Character { id: string; name: string; description: string; visual_traits: string[]; }
interface Shot { prompt: string; duration_seconds?: number; narration?: string; }

function validateCharacters(value: unknown): Character[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > 8) {
    throw new Error("characters must contain between 1 and 8 character objects");
  }
  const ids = new Set<string>();
  return value.map((item, index) => {
    if (typeof item !== "object" || item === null || Array.isArray(item)) {
      throw new Error(`character ${index + 1} must be an object`);
    }
    const raw = item as Record<string, unknown>;
    const id = typeof raw.id === "string" ? raw.id.trim() : "";
    const name = typeof raw.name === "string" ? raw.name.trim() : "";
    const description = typeof raw.description === "string" ? raw.description.trim() : "";
    if (!/^[a-z0-9][a-z0-9_-]{1,39}$/i.test(id) || ids.has(id)) {
      throw new Error(`character ${index + 1} has an invalid or duplicate id`);
    }
    if (!name || name.length > 80 || !description || description.length > 1200) {
      throw new Error(`character ${index + 1} requires a name and detailed description`);
    }
    ids.add(id);
    return {
      id,
      name,
      description,
      visual_traits: Array.isArray(raw.visual_traits)
        ? raw.visual_traits.filter((trait): trait is string => typeof trait === "string").slice(0, 12)
        : []
    };
  });
}

function validateShots(value: unknown): Shot[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > 12) {
    throw new Error("scenes must contain between 1 and 12 shot objects");
  }
  return value.map((item, index) => {
    if (typeof item !== "object" || item === null || Array.isArray(item)) {
      throw new Error(`scene ${index + 1} must be an object`);
    }
    const raw = item as Record<string, unknown>;
    if (typeof raw.prompt !== "string" || !raw.prompt.trim() || raw.prompt.length > 1600) {
      throw new Error(`scene ${index + 1} requires a prompt of at most 1600 characters`);
    }
    return {
      prompt: raw.prompt.trim(),
      duration_seconds: Math.min(10, Math.max(2, Number(raw.duration_seconds ?? 3))),
      narration: typeof raw.narration === "string" ? raw.narration.slice(0, 1000) : undefined
    };
  });
}

export async function processJob(job: WorkerEnvelope): Promise<Record<string, unknown>> {
  if (job.job_type !== "feline.create_episode") {
    throw new Error(`Unsupported Feline Universe job type: ${job.job_type}`);
  }
  const title = typeof job.payload.title === "string" ? job.payload.title.trim().slice(0, 160) : "Feline Universe Episode";
  const brief = typeof job.payload.brief === "string" ? job.payload.brief.trim() : "";
  if (!brief || brief.length > 6000) throw new Error("brief is required and must be at most 6000 characters");
  const characters = validateCharacters(job.payload.characters);
  let scenes: Shot[];
  if (Array.isArray(job.payload.scenes)) {
    scenes = validateShots(job.payload.scenes);
  } else {
    const plan = await chatJson<{ scenes: Shot[] } & Record<string, unknown>>(
      `Create 4 to 10 coherent storyboard shots for a family-friendly cat animation. Return JSON with scenes array. Keep the cast identity and visual continuity exactly aligned with this character bible. Story brief: ${brief}. Character bible: ${JSON.stringify(characters)}`,
      { system: "You are Feline Universe Studio. Preserve each named character's fixed fur colors, markings, eye color, accessories, body proportions and personality in every shot. Never add an unlisted character.", maxTokens: 2600 }
    );
    scenes = validateShots(plan.scenes);
  }

  const biblePath = await writeMediaJson(`feline-character-bible-${job.job_id}.json`, {
    title,
    characters,
    continuity_rules: [
      "Character names, coat colors, markings and eye colors are immutable.",
      "Accessories and body proportions remain consistent across every shot.",
      "Do not introduce additional characters unless the brief explicitly requests them.",
      "Maintain the same animation style, lighting language and world palette."
    ]
  });
  const castPrompt = characters.map((character) =>
    `${character.name} (${character.id}): ${character.description}; fixed traits: ${character.visual_traits.join(", ")}`
  ).join("\n");

  let imagePaths: string[];
  if (Array.isArray(job.payload.scene_images)) {
    if (job.payload.scene_images.length !== scenes.length) {
      throw new Error("scene_images must have exactly one media path per scene");
    }
    imagePaths = await Promise.all(job.payload.scene_images.map(resolveMediaPath));
  } else {
    const root = path.resolve(process.env.WORKER_MEDIA_DIR ?? "/data/media");
    imagePaths = [];
    for (let index = 0; index < scenes.length; index += 1) {
      const shot = scenes[index];
      const prompt = `Feline Universe animated film frame, vertical 9:16. Episode: ${title}. Shot ${index + 1}: ${shot.prompt}. Fixed character bible (must not change):\n${castPrompt}\nStory context: ${brief}. Keep all listed cats visually consistent with the bible. No text, labels, logo or watermark.`;
      imagePaths.push(await generateImageFile(prompt, path.join(root, job.job_id, `shot-${String(index + 1).padStart(2, "0")}.png`)));
    }
  }
  const videoPath = await renderVerticalSlideshow(imagePaths, path.join(job.job_id, "feline-universe-episode.mp4"), scenes.map((scene) => scene.duration_seconds ?? 3));
  return {
    title,
    character_count: characters.length,
    characters,
    character_bible_path: biblePath,
    scenes,
    scene_count: scenes.length,
    scene_image_paths: imagePaths,
    video_path: videoPath,
    continuity: {
      bible_persisted: true,
      immutable_character_descriptions_in_every_image_prompt: true,
      pixel_identity_guarantee: false
    },
    render: { format: "mp4", width: 1080, height: 1920, fps: 30, codec: "h264" }
  };
}
