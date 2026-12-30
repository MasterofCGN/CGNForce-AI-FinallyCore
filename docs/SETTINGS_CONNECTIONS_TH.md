# Settings & Connections Hub — คู่มือผู้ดูแล

เอกสารนี้อธิบายหน้าจอ **Settings & Connections** ใน Command Deck และขอบเขตของค่าที่ผู้ดูแลต้องตั้งค่าฝั่ง Server

## 1. ขอบเขตความปลอดภัย

- Command Deck รับเฉพาะ Supabase user access token สำหรับ session ของผู้ใช้
- ห้ามนำ `SUPABASE_SERVICE_ROLE_KEY`, Cloudflare API Token, JWT secret, webhook secret, database password หรือ n8n encryption key มาใส่ใน Browser
- Access token ถูกเก็บใน `sessionStorage`; API Base URL ถูกเก็บใน `localStorage` หลังตรวจว่าเป็น HTTP/HTTPS URL ที่ไม่มี username/password
- ค่า Provider และ service credentials ต้องกำหนดใน secret store หรือไฟล์ `.env` ที่ไม่ถูก commit
- ใช้ HTTPS สำหรับ API ที่เข้าถึงจาก Android หรือเครือข่ายภายนอก

## 2. ตั้งค่า API Endpoint

### Desktop บนเครื่องเดียวกับ Backend

เว้นช่อง API Base URL ว่างเพื่อใช้ local proxy ของ Desktop ไปยัง `http://127.0.0.1:3000`.

### Web หรือ Android

กำหนด URL ของ CGN AI Center เช่น `https://api.example.com` แล้วตั้ง CORS allowlist ฝั่ง Server ให้รวม origin ที่แอปใช้จริง ได้แก่ `https://localhost`, `capacitor://localhost` และ `http://localhost` สำหรับ Capacitor ตาม build target

จากนั้นเข้าสู่ระบบด้วย Supabase user access token ที่ยังไม่หมดอายุ ห้ามใช้ service-role key แทน user token

## 3. สถานะ AI Runtime

หน้า Settings อ่านข้อมูลจาก authenticated endpoint `GET /api/v1/workforce/status` และแสดงค่าต่อไปนี้

| Field | ความหมาย |
|---|---|
| Worker process | `AI_AGENT_WORKER_ENABLED` เปิดหรือปิด worker |
| Provider credentials | Server ตรวจพบ base URL, API key และ model ที่ครบถ้วน |
| Data processing approval | ผู้ดูแลตั้ง `AI_PROVIDER_DATA_APPROVED=true` หลังอนุมัติการส่งข้อมูลไป Provider |
| Specialists enabled | จำนวน agent ที่สถานะ active และ `is_enabled=true` |
| Runtime READY | Worker, Provider configuration และ data approval ผ่านครบทุก gate |

การแสดง Provider ว่า CONFIGURED ไม่ได้ยืนยันว่า API key ใช้งานได้หรือ quota ยังเหลือ ต้องทดสอบ inference จริงด้วยงานความเสี่ยงต่ำก่อนเปิดใช้งาน

## 4. ตัวแปร Server ที่เกี่ยวข้อง

กำหนดใน `.env` ของ deployment เท่านั้น:

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `CGN_INTERNAL_AUTH_SECRET`
- `AI_AGENT_WORKER_ENABLED`
- `AI_PROVIDER_BASE_URL`
- `AI_PROVIDER_API_KEY`
- `AI_PROVIDER_MODEL`
- `AI_PROVIDER_DATA_APPROVED`
- `AI_AGENT_DAILY_RUN_LIMIT`
- `AI_AGENT_TIMEOUT_MS`
- `AI_AGENT_MAX_OUTPUT_TOKENS`
- `AI_AGENT_POLL_MS`

เริ่มต้นด้วย worker ปิดและ data approval ปิดเสมอ จากนั้นทดสอบ provider, ตรวจนโยบายข้อมูล, เปิด worker แล้วเปิด Specialist ทีละตัว

## 5. เชื่อมต่อบริการภายนอก

- **Supabase:** ตั้ง project URL และ service role key ที่ CGN AI Center Server; client ใช้ user access token เท่านั้น
- **Artifact Hub:** ตั้ง PostgreSQL URL, JWT secret, admin bootstrap และ internal auth secret ใน Server Environment
- **n8n:** ตั้ง encryption key, basic auth และ webhook secret ใน Server Environment; นำเข้า workflow และกำหนด credentials ใน n8n UI ก่อน Activate
- **Cloudflare Workers AI:** ใช้ API token ที่จำกัดสิทธิ์ Workers AI invocation และเลือก model ที่บัญชีใช้งานได้จริง
- **Google Drive:** ตั้ง OAuth credentials ผ่าน n8n credential manager; ไม่ฝัง OAuth secret ใน workflow JSON หรือหน้าเว็บ

## 6. Troubleshooting

| อาการ | ตรวจสอบ |
|---|---|
| API ไม่เชื่อมต่อ | URL, HTTPS, CORS, DNS, reverse proxy และ service health |
| 401 Unauthorized | token หมดอายุ, ใช้ token ผิดประเภท หรือผู้ใช้ยังไม่ได้ sign-in |
| 403 Forbidden | role ใน Supabase app metadata ไม่อนุญาต action |
| Runtime GATED | ตรวจ Worker, Provider credentials และ data approval |
| Provider error / quota | ตรวจ model ID, token scope, quota และ provider response ใน server logs |
| Android เรียก API ไม่ได้ | ใช้ HTTPS endpoint ที่มี certificate ถูกต้องและ CORS origin ตรงกับ Capacitor |

## 7. ข้อจำกัดที่ต้องทราบ

หน้าจอนี้เป็น operator status/configuration hub ไม่ใช่ secret manager และไม่แก้ค่า `.env` จาก Browser โดยตรง การเปลี่ยนค่า Server Environment ต้องทำผ่าน deployment secret store หรือแก้ `.env` บนเครื่องผู้ดูแลแล้ว restart service

สถานะเชื่อมต่อที่แสดงต้องตีความตามข้อมูลที่ endpoint ส่งกลับเท่านั้น ไม่ถือว่ามี integration ทำงานจริงเพียงเพราะมีรายการบริการใน UI หรือ workflow manifest ใน Repository
