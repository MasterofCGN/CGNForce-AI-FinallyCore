export const jobTypes = ["cgn.system.health", "cgn.metadata.normalize"] as const;
export type JobType = typeof jobTypes[number];
export type JsonObject = Record<string, unknown>;

export function isObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

export function canonical(value: unknown): string {
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  if (isObject(value)) {
    return "{" + Object.keys(value).sort().map(k => JSON.stringify(k) + ":" + canonical(value[k])).join(",") + "}";
  }
  return JSON.stringify(value) ?? "null";
}

export function validJob(type: unknown, payload: unknown): type is JobType {
  if (!isObject(payload)) return false;
  if (type === "cgn.system.health") return Object.keys(payload).length === 0;
  if (type !== "cgn.metadata.normalize") return false;
  if (Object.keys(payload).some(k => !["name", "slug", "tags"].includes(k))) return false;
  if (typeof payload.name !== "string" || !payload.name.trim() || payload.name.trim().length > 200) return false;
  if (typeof payload.slug !== "string" || payload.slug.length > 100 ||
      !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(payload.slug)) return false;
  return payload.tags === undefined || (Array.isArray(payload.tags) && payload.tags.length <= 50 &&
    payload.tags.every(t => typeof t === "string" && t.length <= 100));
}

export function runJob(type: JobType, payload: JsonObject, now: string): JsonObject {
  if (!validJob(type, payload)) throw new Error("Invalid job");
  if (type === "cgn.system.health") return { status: "ok", service: "cgn-ai-center-free", checked_at: now };
  const tags = (payload.tags ?? []) as string[];
  return {
    name: (payload.name as string).trim(),
    slug: payload.slug,
    tags: [...new Set(tags.map(t => t.trim()).filter(Boolean))]
  };
}
