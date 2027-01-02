# CGN Domain Workers — Operations Guide (TH)

เอกสารนี้อธิบาย worker ที่รันได้จริงใน Docker Compose และ job contract ที่ AI Center/n8n ใช้ dispatch

## Services

| Service | Job types | งานหลัก | External integration |
|---|---|---|---|
| CGNMeta | `cgnmeta.sync_products`, `cgnmeta.create_affiliate_links`, `cgnmeta.draft_campaign` | ค้นสินค้า, บันทึก feed, สร้าง affiliate link, ร่างข้อความแคมเปญ | Official partner API และ AI provider ตาม job |
| CGNFlow | `cgnflow.create_film` | เขียนบท/scene plan, สร้างภาพฉาก, ประกอบวิดีโอแนวตั้ง | OpenAI-compatible Chat Completions, Images API, FFmpeg |
| CGNReel | `cgnreel.render_reel` | ตัดคลิป, crop/scale 9:16, สร้าง caption, ส่งต่อ publisher ที่ได้รับอนุมัติ | FFmpeg, AI provider, optional publisher API |
| Feline Universe | `feline.create_episode` | Character Bible, storyboard, scene images, ประกอบตอน | AI provider, Images API, FFmpeg |

แต่ละ service มี `GET /health` และรับงานที่ `POST /jobs` เท่านั้น ไม่มี public host port ใน Compose; n8n ติดต่อผ่าน Docker network

## Runtime contract

AI Center สร้าง job ใน Supabase และส่ง envelope ไป n8n:

```json
{
  "job_id": "UUID",
  "project_id": "UUID",
  "project_slug": "existing-project-slug",
  "job_type": "cgnflow.create_film",
  "idempotency_key": "unique-job-key",
  "payload": {}
}
```

n8n เลือก worker จาก `job_type` และส่ง `X-CGN-Signature` เทียบกับ `CGN_WORKER_SIGNATURE`. Worker เขียน job ลง persistent volume ก่อนตอบ HTTP 202 จากนั้นทำงานแบบ background และส่ง signed callback ไป `/api/v1/webhooks/job-callback` โดยใช้ `CGN_WEBHOOK_SECRET`.

Queue files อยู่ที่ `/data/queue`; media outputs อยู่ที่ `/data/media`. Callback ที่ส่งไม่สำเร็จจะ retry โดยไม่รัน provider/media job ซ้ำ; retry เกิน 8 รอบจะย้ายไป dead-letter volume. Completed job IDs ถูกเก็บเพื่อ deduplicate การ dispatch ซ้ำ

## Configuration

ตั้งค่าที่ root `.env` (ห้าม commit secrets):

- `CGN_WORKER_SIGNATURE`: shared secret สำหรับ n8n → worker, อย่างน้อย 24 ตัวอักษร
- `CGN_WEBHOOK_SECRET`: ต้องตรงกับ AI Center callback signing secret, อย่างน้อย 24 ตัวอักษร
- `AI_PROVIDER_BASE_URL`, `AI_PROVIDER_API_KEY`, `AI_PROVIDER_MODEL`: OpenAI-compatible Chat Completions
- `CGN_IMAGE_BASE_URL`, `CGN_IMAGE_API_KEY`, `CGN_IMAGE_MODEL`: OpenAI-compatible Images API
- `CGNMETA_API_BASE_URL`, `CGNMETA_API_TOKEN`: official affiliate/partner API ที่บัญชีได้รับอนุญาต
- `CGNREEL_PUBLISH_URL`, `CGNREEL_PUBLISH_TOKEN`: optional publisher adapter ที่องค์กรควบคุม

CGNMeta adapter ใช้ GET `CGNMETA_PRODUCT_SEARCH_PATH` (default `products/search`) พร้อม query `keyword,page,limit`; response ต้องมี `products`, `data.products` หรือ `data[]`. Affiliate link adapter ใช้ POST `CGNMETA_LINK_CREATE_PATH` (default `affiliate/links`) พร้อม `product_ids,campaign_id,approval_id`. ต้องใช้ endpoint/schema ตามเอกสาร official ของ partner จริง ห้ามใช้ scraping หรือ endpoint ที่ไม่ได้รับอนุญาต

## Job examples

### 1. CGNMeta — sync products

```json
{
  "project_slug": "your-existing-project",
  "job_type": "cgnmeta.sync_products",
  "idempotency_key": "meta-feed-2026-12-31-001",
  "payload": { "keyword": "wireless keyboard", "page": 1, "limit": 30 }
}
```

### 2. CGNMeta — create affiliate links

```json
{
  "project_slug": "your-existing-project",
  "job_type": "cgnmeta.create_affiliate_links",
  "idempotency_key": "meta-links-campaign-001",
  "payload": {
    "approved": true,
    "approval_id": "approval-record-id",
    "campaign_id": "campaign-001",
    "product_ids": ["partner-product-id-1", "partner-product-id-2"]
  }
}
```

### 3. CGNMeta — campaign draft

```json
{
  "project_slug": "your-existing-project",
  "job_type": "cgnmeta.draft_campaign",
  "idempotency_key": "meta-copy-001",
  "payload": {
    "platform": "facebook",
    "tone": "helpful",
    "products": [{ "name": "Product name", "price": "verified price", "url": "verified URL" }]
  }
}
```

### 4. CGNFlow — create vertical film

```json
{
  "project_slug": "your-existing-project",
  "job_type": "cgnflow.create_film",
  "idempotency_key": "flow-film-001",
  "payload": {
    "brief": "A 20-second educational film about safe password practices.",
    "scenes": [
      { "prompt": "A person using a password manager at a bright desk", "duration_seconds": 5, "narration": "Use a unique password." },
      { "prompt": "A close-up of a two-factor authentication prompt", "duration_seconds": 5, "narration": "Turn on two-factor authentication." }
    ]
  }
}
```

When `scenes` is omitted, the AI provider generates the plan. When `scene_images` is omitted, the Images API generates scene images. For deterministic/offline rendering, provide one `scene_images` path per scene; paths must be inside `WORKER_MEDIA_DIR`.

### 5. CGNReel — render a short video

Place the source video under the host directory configured by `CGN_MEDIA_HOST_DIR` (default `./data/media`), then submit its relative path:

```json
{
  "project_slug": "your-existing-project",
  "job_type": "cgnreel.render_reel",
  "idempotency_key": "reel-001",
  "payload": {
    "source_video": "incoming/source.mp4",
    "start_seconds": 4,
    "duration_seconds": 28,
    "platform": "reels",
    "topic": "behind the scenes"
  }
}
```

Rendering creates a 1080×1920 H.264 MP4 under the same host media directory. For example, place the input at `./data/media/incoming/source.mp4` and use `incoming/source.mp4` in the job payload. Publishing is draft-only unless `publish_approved=true`, `video_url` is a public HTTPS URL, and the publisher URL/token are configured. The adapter receives `job_id,platform,video_url,caption,idempotency_key`.

### 6. Feline Universe — create an episode

```json
{
  "project_slug": "your-existing-project",
  "job_type": "feline.create_episode",
  "idempotency_key": "feline-episode-001",
  "payload": {
    "title": "The Little Lighthouse",
    "brief": "A gentle story about three cats helping a lost kitten.",
    "characters": [
      { "id": "milo", "name": "Milo", "description": "Small orange tabby cat with green eyes and a blue scarf.", "visual_traits": ["orange stripes", "green eyes", "blue scarf"] },
      { "id": "luna", "name": "Luna", "description": "White long-haired cat with amber eyes and a purple collar.", "visual_traits": ["white fur", "amber eyes", "purple collar"] }
    ],
    "scenes": [
      { "prompt": "Milo and Luna find a kitten near a lighthouse at sunset.", "duration_seconds": 4 },
      { "prompt": "The cats guide the kitten safely home along the shore.", "duration_seconds": 5 }
    ]
  }
}
```

Feline Universe persists a Character Bible and injects immutable character descriptions into every generated scene prompt. This improves prompt consistency but does not guarantee pixel-identical character rendering; use a reference-image-capable provider when strict identity locking is required.

## Start and verify

```bash
cp .env.example .env
# Fill secrets and the provider settings required by the job types you will use.
docker compose config --quiet
docker compose build cgnmeta-auto-bot cgnflow-auto-gen cgnreel-auto-bot feline-universe
docker compose up -d cgnmeta-auto-bot cgnflow-auto-gen cgnreel-auto-bot feline-universe
docker compose ps
docker compose logs -f cgnmeta-auto-bot cgnflow-auto-gen cgnreel-auto-bot feline-universe
```

Import `workflows/n8n/cgn-job-loop.json` into n8n and activate it after verifying all four worker URLs and the shared signature. The workflow is intentionally not auto-activated by source control.


## Operator health endpoint

Command Deck Settings reads the authenticated AI Center endpoint:

```http
GET /api/v1/workers/health
Authorization: Bearer <SUPABASE_USER_ACCESS_TOKEN>
```

The endpoint probes the four configured worker `/health` endpoints with a 2.5-second timeout per worker and reports `healthy`, `unhealthy`, `unreachable`, `invalid_configuration`, or `not_configured`. It returns only worker names and status; internal service URLs and credentials are never returned. Overall status is `healthy` only when all four workers are configured and healthy; otherwise it is `degraded`.

This is an operational health probe, not proof that provider credentials, partner APIs, image generation, FFmpeg rendering, publishing approvals or signed callback delivery are all valid. Those require the final end-to-end verification run.

## Failure modes

- HTTP 401 from worker: `CGN_WORKER_SIGNATURE` differs between n8n and worker.
- Callback HTTP 401: `CGN_WEBHOOK_SECRET` differs from AI Center.
- Provider HTTP 401/403: wrong token, model permission, partner account approval or endpoint.
- HTTP 503 from AI/image provider: retryable upstream outage; callback delivery and job callback are retried separately.
- FFmpeg not found: use the supplied `workers/Dockerfile` image; local development must install FFmpeg and set `FFMPEG_PATH` if not on PATH.
- Media path rejected: place the source file under the host `CGN_MEDIA_HOST_DIR` bind mount (default `./data/media`); absolute paths outside that directory are blocked.
- Publisher not configured: reel remains a rendered draft; no external post is sent.
- Dead letter count increases: inspect `docker compose exec <service> sh` and the `/data/queue/dead-letter` volume; repair callback connectivity before replay.

External provider access, OAuth approval, public media hosting and platform-specific publishing credentials remain account-side configuration. No worker fabricates affiliate links, product prices, sales metrics or successful publication receipts.
