import { mkdir, readFile, realpath, writeFile } from "node:fs/promises";
import path from "node:path";

export type JsonObject = Record<string, unknown>;

function requiredEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value || value.startsWith("CHANGE_ME")) {
    throw new Error(`Missing required integration setting: ${name}`);
  }
  return value;
}

function endpoint(base: string, resource: string): URL {
  const parsed = new URL(base);
  const localHost = ["localhost", "127.0.0.1", "::1"].includes(parsed.hostname);
  if ((parsed.protocol !== "https:" && !(localHost && parsed.protocol === "http:")) || parsed.username || parsed.password) {
    throw new Error("Provider base URL must use HTTPS (HTTP is allowed only for localhost) and contain no URL credentials");
  }
  const normalized = base.endsWith("/") ? base : `${base}/`;
  return new URL(resource.replace(/^\/+/, ""), normalized);
}

export async function requestJson(
  url: string | URL,
  init: RequestInit = {},
  timeoutMs = 45_000
): Promise<JsonObject> {
  const response = await fetch(url, {
    ...init,
    redirect: "error",
    signal: AbortSignal.timeout(timeoutMs),
    headers: {
      accept: "application/json",
      ...(init.headers ?? {})
    }
  });
  const text = await response.text();
  if (text.length > 5_000_000) throw new Error("Provider response exceeded the 5 MB safety limit");
  let data: unknown;
  try {
    data = text ? JSON.parse(text) as unknown : {};
  } catch {
    throw new Error(`Provider returned invalid JSON (HTTP ${response.status})`);
  }
  if (!response.ok) {
    const message = typeof data === "object" && data !== null && "message" in data &&
      typeof data.message === "string" ? data.message : `HTTP ${response.status}`;
    throw new Error(`Provider request failed: ${message.slice(0, 500)}`);
  }
  if (typeof data !== "object" || data === null || Array.isArray(data)) {
    throw new Error("Provider response must be a JSON object");
  }
  return data as JsonObject;
}

export async function chatCompletion(
  prompt: string,
  options: { system?: string; json?: boolean; maxTokens?: number } = {}
): Promise<string> {
  const base = requiredEnv("AI_PROVIDER_BASE_URL");
  const key = requiredEnv("AI_PROVIDER_API_KEY");
  const model = requiredEnv("AI_PROVIDER_MODEL");
  const url = base.endsWith("/chat/completions")
    ? new URL(base)
    : endpoint(base, "chat/completions");
  const body: JsonObject = {
    model,
    temperature: 0.65,
    max_tokens: options.maxTokens ?? 2400,
    messages: [
      { role: "system", content: options.system ?? "You are a professional production assistant. Follow the user brief, return factual and structured work, and never invent provider results." },
      { role: "user", content: prompt }
    ]
  };
  if (options.json) body.response_format = { type: "json_object" };
  const response = await requestJson(url, {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify(body)
  }, Number(process.env.CGN_WORKER_PROVIDER_TIMEOUT_MS ?? 120_000));
  const choices = response.choices;
  if (!Array.isArray(choices) || choices.length === 0) {
    throw new Error("AI provider returned no completion choices");
  }
  const message = (choices[0] as JsonObject).message;
  const content = typeof message === "object" && message !== null
    ? (message as JsonObject).content
    : undefined;
  if (typeof content !== "string" || !content.trim()) {
    throw new Error("AI provider returned an empty text completion");
  }
  return content.trim();
}

export async function chatJson<T extends JsonObject>(
  prompt: string,
  options: { system?: string; maxTokens?: number } = {}
): Promise<T> {
  const content = await chatCompletion(prompt, { ...options, json: true });
  const normalized = content.replace(/^\`\`\`(?:json)?\s*/i, "").replace(/\s*\`\`\`$/, "");
  let parsed: unknown;
  try {
    parsed = JSON.parse(normalized) as unknown;
  } catch {
    throw new Error("AI provider did not return valid JSON");
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new Error("AI provider JSON response must be an object");
  }
  return parsed as T;
}

export async function generateImageFile(prompt: string, outputPath: string, requestedSize = process.env.CGN_IMAGE_SIZE ?? "1024x1536"): Promise<string> {
  const base = requiredEnv("CGN_IMAGE_BASE_URL");
  const key = requiredEnv("CGN_IMAGE_API_KEY");
  const model = requiredEnv("CGN_IMAGE_MODEL");
  const url = base.endsWith("/images/generations")
    ? new URL(base)
    : endpoint(base, "images/generations");
  const response = await requestJson(url, {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({
      model,
      prompt,
      size: requestedSize,
      n: 1,
      response_format: "b64_json"
    })
  }, Number(process.env.CGN_WORKER_PROVIDER_TIMEOUT_MS ?? 120_000));
  const data = response.data;
  if (!Array.isArray(data) || data.length === 0) throw new Error("Image provider returned no image");
  const item = data[0] as JsonObject;
  let bytes: Buffer;
  if (typeof item.b64_json === "string") {
    bytes = Buffer.from(item.b64_json, "base64");
  } else if (typeof item.url === "string") {
    const imageUrl = new URL(item.url);
    if (imageUrl.protocol !== "https:") throw new Error("Generated image URL must use HTTPS");
    const imageResponse = await fetch(imageUrl, { redirect: "error", signal: AbortSignal.timeout(60_000) });
    if (!imageResponse.ok) throw new Error(`Could not download generated image: HTTP ${imageResponse.status}`);
    const declaredSize = Number(imageResponse.headers.get("content-length") ?? 0);
    if (declaredSize > 25_000_000) throw new Error("Generated image exceeds 25 MB");
    bytes = Buffer.from(await imageResponse.arrayBuffer());
  } else {
    throw new Error("Image provider response must include b64_json or url");
  }
  if (bytes.length < 100 || bytes.length > 25_000_000) {
    throw new Error("Generated image has an invalid size");
  }
  await mkdir(path.dirname(outputPath), { recursive: true });
  await writeFile(outputPath, bytes, { flag: "wx" }).catch(async (error: NodeJS.ErrnoException) => {
    if (error.code !== "EEXIST") throw error;
    await writeFile(outputPath, bytes);
  });
  return outputPath;
}

export async function editImageFile(
  prompt: string,
  inputPath: string,
  outputPath: string,
  requestedSize = process.env.CGN_IMAGE_SIZE ?? "1024x1536"
): Promise<string> {
  const base = requiredEnv("CGN_IMAGE_BASE_URL");
  const key = requiredEnv("CGN_IMAGE_API_KEY");
  const model = requiredEnv("CGN_IMAGE_MODEL");
  const url = base.endsWith("/images/edits")
    ? new URL(base)
    : endpoint(base, "images/edits");
  const mediaRoot = await realpath(path.resolve(process.env.WORKER_MEDIA_DIR ?? "/data/media"));
  const safeInputPath = await realpath(inputPath);
  const relativeInput = path.relative(mediaRoot, safeInputPath);
  if (relativeInput.startsWith("..") || path.isAbsolute(relativeInput)) throw new Error("Source image must remain inside WORKER_MEDIA_DIR");
  const input = await readFile(safeInputPath);
  if (input.length < 100 || input.length > 25_000_000) throw new Error("Source image has an invalid size");
  if (input.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a") throw new Error("Source media must be a valid PNG image");
  const form = new FormData();
  form.set("model", model);
  form.set("prompt", prompt);
  form.set("size", requestedSize);
  form.set("n", "1");
  form.set("response_format", "b64_json");
  form.set("image", new Blob([new Uint8Array(input)], { type: "image/png" }), path.basename(inputPath));
  const response = await requestJson(url, {
    method: "POST",
    headers: { authorization: `Bearer ${key}` },
    body: form
  }, Number(process.env.CGN_WORKER_PROVIDER_TIMEOUT_MS ?? 120_000));
  const data = response.data;
  if (!Array.isArray(data) || data.length === 0) throw new Error("Image edit provider returned no image");
  const item = data[0] as JsonObject;
  if (typeof item.b64_json !== "string") throw new Error("Image edit provider must return b64_json");
  const bytes = Buffer.from(item.b64_json, "base64");
  if (bytes.length < 100 || bytes.length > 25_000_000) throw new Error("Edited image has an invalid size");
  await mkdir(path.dirname(outputPath), { recursive: true });
  await writeFile(outputPath, bytes);
  return outputPath;
}

export async function callApprovedJsonAdapter(
  url: string,
  token: string,
  payload: JsonObject,
  timeoutMs = 45_000
): Promise<JsonObject> {
  const target = new URL(url);
  const localHost = ["localhost", "127.0.0.1", "::1"].includes(target.hostname);
  if ((target.protocol !== "https:" && !(localHost && target.protocol === "http:")) || target.username || target.password) {
    throw new Error("Integration URL must use HTTPS (HTTP is allowed only for localhost) without embedded credentials");
  }
  return requestJson(target, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify(payload)
  }, timeoutMs);
}

export function integrationConfigured(names: string[]): boolean {
  return names.every((name) => {
    const value = process.env[name]?.trim();
    return Boolean(value && !value.startsWith("CHANGE_ME"));
  });
}
