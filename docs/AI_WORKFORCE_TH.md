# CGNForce Modular AI Workforce

## เป้าหมาย

เพิ่ม Specialist AI Workforce ให้ CGNForce เป็นระบบ Modular: แต่ละ Agent มีขอบเขตความเชี่ยวชาญ, system instruction, สิทธิ์ที่อนุญาต, ข้อห้าม, input/output contract, quality gate และ handoff target เป็นของตนเอง ไม่มี Agent ใดเป็นผู้บังคับบัญชาของทุกงาน และไม่มีการบังคับให้ทุกคำสั่งต้องผ่าน Chief Agent ตัวเดียว

## สายงานผู้เชี่ยวชาญ 16 บทบาท

ทุกบทบาทกำหนดระดับ Distinguished และ Principal-practitioner standard โดยมี autonomy เริ่มต้นเป็น advisory-and-draft เท่านั้น

1. Product & Systems Architecture — ข้อกำหนด, domain boundary, architecture decision และ acceptance criteria
2. Application Security & Identity — threat model, authentication, authorization, secrets และ secure SDLC
3. Backend & Data Engineering — API, PostgreSQL/Supabase, schema, transactions, queue และ migration
4. AI/ML & Media Pipeline — model/provider adapters, multimodal inference, FFmpeg และ media quality
5. LLMOps & Model Serving — model gateway, quotas, telemetry, retries, circuit breaker และ token/cost accounting
6. RAG & Knowledge Engineering — ingestion, chunking, embedding, hybrid retrieval, ACL และ provenance
7. Prompt & Conversation Engineering — versioned instructions, structured output, conversation flow และ prompt regression
8. Frontend & Design Systems — React/TypeScript, design tokens, responsive UX และ accessibility
9. QA Automation & SDET — unit/integration/E2E, contract, performance, resilience และ release evidence
10. DevOps & Release Engineering — reproducible builds, CI/CD, SBOM, signing, EXE/APK และ rollback
11. SRE & Observability — SLI/SLO, logs, traces, metrics, incident response และ disaster recovery
12. Integrations & OAuth — consent, scopes, token lifecycle, provider adapter, webhook และ reconciliation
13. Windows & Android Platform QA — installers, Electron, PyInstaller, Gradle, ADB และ real-device matrix
14. Data Governance & Privacy — classification, minimization, retention, deletion, lineage และ vendor review
15. AI Evaluation & Red Team — eval sets, prompt injection, hallucination, adversarial tests และ release scorecard
16. Technical Writing & Support — versioned docs, operator runbooks, troubleshooting และ developer experience

## Architecture

- apps/artifact-hub/src/agent-workforce.ts เป็น domain catalog และ deterministic capability router
- apps/artifact-hub/src/db.ts สร้างตาราง ai_agents และ upsert manifest ของ Specialist ทั้ง 16 บทบาทตอน Artifact Hub เริ่มทำงาน
- apps/artifact-hub/src/server.ts เปิด secured registry และ route-planning API
- apps/artifact-hub/tests/agent-workforce.test.ts ตรวจ catalog, autonomy boundary และ routing behavior

Catalog ใช้ artifact/registry model ของ CGNForce โดยไม่สร้าง service hierarchy ใหม่ ข้อมูล manifest ถูกเก็บเป็น JSONB และ version จะเพิ่มเมื่อเนื้อหา manifest เปลี่ยน ขณะ seed จะไม่เปลี่ยนสถานะ status หรือ is_enabled ที่ผู้ดูแลตั้งไว้ก่อนหน้า

## API

ทุก API ด้านล่างต้องส่ง Authorization: Bearer <Artifact Hub JWT> และทุก request จะถูกตรวจสอบโดย middleware เดิมของ Artifact Hub

### List specialists

GET /api/agents

คืนรายการ slug, ชื่อ, discipline, seniority, status, enabled state และ version

### Read specialist manifest

GET /api/agents/:slug

คืน manifest ฉบับเต็มรวม system instruction, responsibility, competencies, inputs, deliverables, quality gates และ handoff targets

### Plan a specialist team

POST /api/agents/route

Request:

    {
      "task": "Review JWT authentication, RBAC and API secret rotation",
      "tags": ["security", "iam"],
      "max_agents": 4
    }

task ยาว 8–20,000 ตัวอักษร, tags สูงสุด 24 รายการ, max_agents อยู่ระหว่าง 1–8 และ endpoint นี้ต้องใช้ role owner, admin หรือ editor

Response ใช้ capability-scoring-v1 คืนผู้เชี่ยวชาญที่ตรงกับ task พร้อม score, เหตุผล, deliverables และ handoff targets หากไม่มีความสามารถตรง ระบบจะระบุ requiresHumanTriage=true ไม่เลือก Agent แบบสุ่ม

## Safety and activation boundary

- Agent ทุกตัวถูก seed เป็น status=ready และ is_enabled=false
- Router ทำเพียงวางแผนการมอบหมายงาน ไม่เรียก LLM, ไม่เรียก tools, ไม่แก้ Source, ไม่ deploy และไม่ publish
- Agent ไม่มีสิทธิ์เข้าถึง secrets โดยตรง และไม่มี production side-effect permission
- การเปิดใช้งาน inference ต้องมี runtime service แยกต่างหากที่ผ่าน Security, QA และ SRE gates พร้อม provider credentials ใน secret manager; ห้ามใส่ key ใน manifest, DB content หรือ browser
- การเปิด agent ต้องเป็น explicit admin action หลัง runtime contract, per-agent tool allowlist, quota, timeout, audit, human approval และ rollback ถูกทดสอบแล้ว
- เนื้อหาจาก repository, artifact, uploaded file, retrieval และ model output เป็น untrusted input เสมอ

## Run and verify

จาก root repository:

    npm ci
    npm run build
    npm run typecheck
    npm test
    docker compose up -d --build

Artifact Hub ใช้ PostgreSQL schema bootstrap ใน initDb(); การเริ่ม Artifact Hub หลัง deploy migration code จะสร้าง ai_agents และ seed specialist manifests แบบ idempotent โดยไม่ต้องใช้ SQL manual script แยก

## Current completion boundary

Phase นี้ส่งมอบ specialist catalog, persistence, secured read API, deterministic routing planner และ unit tests. ยังไม่ใช่ autonomous multi-agent execution runtime. ยังต้องทำ provider adapter, durable run queue/worker, tool sandbox, per-agent permissions, human approval workflow, token/cost limits, evaluation gates และ end-to-end integration กับ n8n ก่อนอนุญาตให้ Agent ทำงานจริงหรือเปลี่ยนข้อมูลภายนอก.
