import { runJob as runWorkerJob, requestJson, chatCompletion, writeMediaJson, type WorkerEnvelope } from "@cgn/worker-runtime";

type Product = Record<string, unknown>;

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value || value.startsWith("CHANGE_ME")) throw new Error(`CGNMeta integration requires ${name}`);
  return value;
}

function apiUrl(resource: string): URL {
  const base = required("CGNMETA_API_BASE_URL");
  const parsed = new URL(base);
  const localHost = ["localhost", "127.0.0.1", "::1"].includes(parsed.hostname);
  if ((parsed.protocol !== "https:" && !(localHost && parsed.protocol === "http:")) || parsed.username || parsed.password) {
    throw new Error("CGNMeta API must use HTTPS (HTTP is allowed only for localhost) and contain no URL credentials");
  }
  const normalized = base.endsWith("/") ? base : `${base}/`;
  return new URL(resource.replace(/^\\/+/, ""), normalized);
}

function asProducts(response: Record<string, unknown>): Product[] {
  const nested = response.data;
  const candidates = [
    response.products,
    Array.isArray(nested) ? nested : undefined,
    typeof nested === "object" && nested !== null ? (nested as Record<string, unknown>).products : undefined
  ];
  const products = candidates.find(Array.isArray);
  if (!Array.isArray(products)) throw new Error("CGNMeta API response does not contain a products array");
  return products.filter((item): item is Product =>
    typeof item === "object" && item !== null && !Array.isArray(item)
  );
}

async function syncProducts(job: WorkerEnvelope): Promise<Record<string, unknown>> {
  const keyword = typeof job.payload.keyword === "string" ? job.payload.keyword.trim() : "";
  const page = Number(job.payload.page ?? 1);
  const limit = Number(job.payload.limit ?? 30);
  if (!keyword || keyword.length > 160) throw new Error("keyword is required and must be at most 160 characters");
  if (!Number.isInteger(page) || page < 1 || page > 1000) throw new Error("page must be from 1 to 1000");
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw new Error("limit must be from 1 to 100");
  const token = required("CGNMETA_API_TOKEN");
  const url = apiUrl(process.env.CGNMETA_PRODUCT_SEARCH_PATH ?? "products/search");
  url.searchParams.set("keyword", keyword);
  url.searchParams.set("page", String(page));
  url.searchParams.set("limit", String(limit));
  const response = await requestJson(url, {
    headers: { authorization: `Bearer ${token}`, "x-idempotency-key": job.job_id }
  }, 45_000);
  const products = asProducts(response);
  const valid = products.filter((item) =>
    typeof item.product_id === "string" || typeof item.item_id === "string" || typeof item.id === "string"
  );
  const feedPath = await writeMediaJson(`cgnmeta-${job.job_id}.json`, {
    job_id: job.job_id,
    keyword,
    fetched_at: new Date().toISOString(),
    products: valid
  });
  return {
    provider: "configured-official-affiliate-api",
    keyword,
    fetched_count: products.length,
    valid_product_count: valid.length,
    feed_path: feedPath,
    products: valid
  };
}

async function createAffiliateLinks(job: WorkerEnvelope): Promise<Record<string, unknown>> {
  if (job.payload.approved !== true || typeof job.payload.approval_id !== "string" || !job.payload.approval_id.trim()) {
    throw new Error("Affiliate link creation requires approved=true and a non-empty approval_id");
  }
  const productIds = job.payload.product_ids;
  if (!Array.isArray(productIds) || productIds.length < 1 || productIds.length > 50 ||
      productIds.some((id) => typeof id !== "string" || !id.trim())) {
    throw new Error("product_ids must contain between 1 and 50 non-empty product identifiers");
  }
  const token = required("CGNMETA_API_TOKEN");
  const response = await requestJson(apiUrl(process.env.CGNMETA_LINK_CREATE_PATH ?? "affiliate/links"), {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
      "idempotency-key": job.job_id
    },
    body: JSON.stringify({
      product_ids: productIds,
      campaign_id: typeof job.payload.campaign_id === "string" ? job.payload.campaign_id : undefined,
      approval_id: job.payload.approval_id
    })
  }, 45_000);
  return { provider: "configured-official-affiliate-api", approval_id: job.payload.approval_id, ...response };
}

async function draftCampaign(job: WorkerEnvelope): Promise<Record<string, unknown>> {
  const products = job.payload.products;
  if (!Array.isArray(products) || products.length < 1 || products.length > 30) {
    throw new Error("draft_campaign requires 1 to 30 product objects");
  }
  const platform = typeof job.payload.platform === "string" ? job.payload.platform : "social";
  const tone = typeof job.payload.tone === "string" ? job.payload.tone : "helpful and trustworthy";
  const draft = await chatCompletion(
    `Create a Thai affiliate campaign draft for platform ${platform}. Tone: ${tone}. Use only supplied product facts. Return JSON with headline, caption, call_to_action, hashtags, and product_disclosures. Products: ${JSON.stringify(products)}`,
    { system: "You are CGNMeta, an ethical affiliate content strategist. Do not invent prices, discounts, commissions, availability, product claims, or endorsements. Clearly disclose affiliate links.", json: true, maxTokens: 1800 }
  );
  let parsed: unknown;
  try { parsed = JSON.parse(draft); } catch { throw new Error("AI campaign draft was not valid JSON"); }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new Error("AI campaign draft must be a JSON object");
  }
  return { draft: parsed, publishing_status: "draft_only", approval_required: true };
}

export async function processJob(job: WorkerEnvelope): Promise<Record<string, unknown>> {
  switch (job.job_type) {
    case "cgnmeta.sync_products": return syncProducts(job);
    case "cgnmeta.create_affiliate_links": return createAffiliateLinks(job);
    case "cgnmeta.draft_campaign": return draftCampaign(job);
    default: throw new Error(`Unsupported CGNMeta job type: ${job.job_type}`);
  }
}

export function runJob<TPayload extends Record<string, unknown>, TResult extends Record<string, unknown>>(
  jobId: string,
  payload: TPayload,
  processor: (payload: TPayload) => Promise<TResult>,
  callbackUrl: string,
  webhookSecret: string
): Promise<TResult> {
  return runWorkerJob(jobId, payload, processor, { callbackUrl, webhookSecret });
}
