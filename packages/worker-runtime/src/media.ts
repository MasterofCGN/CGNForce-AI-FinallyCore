import { execFile } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";

const execute = promisify(execFile);
const mediaRoot = (): string => path.resolve(process.env.WORKER_MEDIA_DIR ?? "/data/media");

export async function ensureMediaRoot(): Promise<string> {
  const root = mediaRoot();
  await mkdir(root, { recursive: true });
  return root;
}

export async function resolveMediaPath(input: unknown): Promise<string> {
  if (typeof input !== "string" || !input.trim()) throw new Error("A media file path is required");
  const root = await ensureMediaRoot();
  const resolved = path.resolve(root, input);
  const relative = path.relative(root, resolved);
  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new Error("Media path must stay inside WORKER_MEDIA_DIR");
  }
  return resolved;
}

export async function writeMediaJson(fileName: string, value: unknown): Promise<string> {
  const root = await ensureMediaRoot();
  const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, "-");
  const output = path.join(root, safeName);
  await writeFile(output, JSON.stringify(value, null, 2), "utf8");
  return output;
}

export async function readMediaFile(filePath: string): Promise<Buffer> {
  const safePath = await resolveMediaPath(filePath);
  return readFile(safePath);
}

export async function runFfmpeg(args: string[]): Promise<void> {
  try {
    await execute(process.env.FFMPEG_PATH ?? "ffmpeg", [
      "-hide_banner",
      "-loglevel",
      "error",
      "-y",
      ...args
    ], { timeout: 600_000, maxBuffer: 4 * 1024 * 1024 });
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Unknown FFmpeg error";
    throw new Error(`FFmpeg processing failed: ${detail.slice(0, 1200)}`);
  }
}

export async function assertFfmpegAvailable(): Promise<boolean> {
  try {
    await execute(process.env.FFMPEG_PATH ?? "ffmpeg", ["-version"], { timeout: 10_000 });
    return true;
  } catch {
    return false;
  }
}

export async function renderVerticalSlideshow(
  imagePaths: string[],
  outputPath: string,
  secondsPerImage: number | number[] = 3
): Promise<string> {
  if (imagePaths.length < 1 || imagePaths.length > 20) {
    throw new Error("A film must contain between 1 and 20 scene images");
  }
  const durations = Array.isArray(secondsPerImage) ? secondsPerImage : imagePaths.map(() => secondsPerImage);
  if (durations.length !== imagePaths.length || durations.some((value) => !Number.isFinite(value) || value < 1 || value > 12)) {
    throw new Error("Each scene duration must be between 1 and 12 seconds and match the image count");
  }
  const safeImages = await Promise.all(imagePaths.map(resolveMediaPath));
  const output = await resolveMediaPath(outputPath);
  const filterParts = safeImages.map((_, index) =>
    `[${index}:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30,setsar=1,format=yuv420p[v${index}]`
  );
  const inputs = safeImages.flatMap((file, index) => ["-loop", "1", "-t", String(durations[index]), "-i", file]);
  const concatInputs = safeImages.map((_, index) => `[v${index}]`).join("");
  filterParts.push(`${concatInputs}concat=n=${safeImages.length}:v=1:a=0[outv]`);
  await mkdir(path.dirname(output), { recursive: true });
  await runFfmpeg([
    ...inputs,
    "-filter_complex", filterParts.join(";"),
    "-map", "[outv]",
    "-an",
    "-c:v", "libx264",
    "-preset", process.env.FFMPEG_PRESET ?? "veryfast",
    "-crf", "23",
    "-movflags", "+faststart",
    output
  ]);
  return output;
}

export async function renderVerticalReel(
  sourcePath: string,
  outputPath: string,
  options: { startSeconds?: number; durationSeconds?: number } = {}
): Promise<string> {
  const input = await resolveMediaPath(sourcePath);
  const output = await resolveMediaPath(outputPath);
  const start = options.startSeconds ?? 0;
  const duration = options.durationSeconds ?? 30;
  if (!Number.isFinite(start) || start < 0 || start > 3600) throw new Error("start_seconds must be from 0 to 3600");
  if (!Number.isFinite(duration) || duration < 3 || duration > 180) throw new Error("duration_seconds must be from 3 to 180");
  await mkdir(path.dirname(output), { recursive: true });
  await runFfmpeg([
    "-ss", String(start),
    "-i", input,
    "-t", String(duration),
    "-vf", "scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30,setsar=1",
    "-c:v", "libx264",
    "-preset", process.env.FFMPEG_PRESET ?? "veryfast",
    "-crf", "23",
    "-c:a", "aac",
    "-b:a", "128k",
    "-pix_fmt", "yuv420p",
    "-movflags", "+faststart",
    output
  ]);
  return output;
}
