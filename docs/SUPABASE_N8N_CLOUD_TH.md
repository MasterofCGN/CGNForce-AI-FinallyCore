# เชื่อม CGNForce กับ Supabase และ n8n Cloud

## สถาปัตยกรรม

CGN AI Center ตรวจสอบผู้ใช้กับ Supabase แล้วบันทึกงานใน `public.jobs` จากนั้นส่ง JSON พร้อม HMAC ไปยัง n8n Cloud เวิร์กโฟลว์ส่งเนื้อหาและลายเซ็นกลับไปยัง CGN AI Center ผ่าน HTTPS ซึ่งตรวจลายเซ็นและเทียบกับงานในฐานข้อมูลก่อนส่งต่อไปยัง worker บนเครือข่าย Docker เดียวกัน Worker ส่งผลกลับผ่าน callback ที่ลงลายเซ็น

n8n Cloud เข้าถึงชื่อบริการภายใน Docker ไม่ได้ จึงต้องมี CGN AI Center ที่เข้าถึงได้ผ่าน HTTPS และมี worker ที่ทำงานจริง การตั้งค่า URL อย่างเดียวไม่ทำให้บริการเหล่านี้ถูก deploy

## Supabase

โปรเจกต์ที่ตรวจพบคือ `CGNWorkFlow` (`izegvdqxufqcovvazgks`) มีตาราง core และเปิด RLS อยู่แล้ว ตรวจได้ด้วย `db/supabase/check_cgn_cloud.sql` ซึ่งอ่านข้อมูลอย่างเดียว อย่ารัน seed หรือ migration ทับฐานข้อมูลที่มีอยู่โดยไม่ตรวจสอบ

ใน environment ส่วนตัวของ CGN AI Center ตั้งค่า `SUPABASE_URL` เป็น URL ของโปรเจกต์ และ `SUPABASE_SERVICE_ROLE_KEY` เป็นคีย์ฝั่งเซิร์ฟเวอร์ของโปรเจกต์ ตั้ง `CGN_WEBHOOK_SECRET`, `N8N_WEBHOOK_SECRET` และ `CGN_WORKER_SIGNATURE` เป็นค่าสุ่มแยกกันอย่างน้อย 32 ตัวอักษร เก็บค่าเดียวกันในบริการที่ต้องตรวจลายเซ็นตาม Docker Compose ห้ามใส่คีย์ลง GitHub หรือแอปไคลเอนต์

## n8n แบบ Docker ในเครื่อง / Self-hosted

- Import `workflows/n8n/cgn-job-loop.json` เป็น draft สำหรับ Compose ใน repository นี้
- Webhook path คือ `/webhook/cgn-job`; node ส่งต่อไปยัง `http://cgn-ai-center:3000/api/v1/workers/dispatch` ผ่าน private Docker network
- Compose กำหนด URL ของ worker ทั้ง 4 ตัวใน AI Center ให้อัตโนมัติ และ workflow retry การ dispatch ที่ล้มเหลวชั่วคราว 5 ครั้ง
- ห้ามเปลี่ยน node ให้ยิงไปยัง domain worker โดยตรง เพราะ AI Center ต้องตรวจ HMAC และตรวจ envelope กับแถว `public.jobs` ก่อน dispatch

## n8n Cloud

1. เข้า https://cgnworkflow.app.n8n.cloud/ ด้วยบัญชีที่มีสิทธิ์จัดการเวิร์กโฟลว์
2. Import `workflows/n8n/cgn-cloud-dispatch.json` เป็น draft
3. กำหนดตัวแปร `CGN_AI_CENTER_DISPATCH_URL` ในหน้า Variables ของ n8n (ต้องใช้แผนที่รองรับ Variables เช่น Cloud Pro/Enterprise) โดยใส่ HTTPS URL ของ CGN AI Center ตามด้วย `/api/v1/workers/dispatch` เวิร์กโฟลว์อ่านค่าด้วย expression `$vars.CGN_AI_CENTER_DISPATCH_URL` หากแผนไม่มี Variables ให้ใส่ HTTPS URL จริงลงในช่อง URL ของ node **Forward to CGN AI Center** โดยตรงก่อน Import/Activate และอย่าใส่ secret ใน URL
4. Publish เวิร์กโฟลว์ แล้วตรวจ Production URL ของ webhook ให้ตรงกับ `CGN_N8N_CLOUD_WEBHOOK_URL`
5. คัดลอกค่าที่ไม่เป็นความลับจาก `.env.cgn-cloud.example` ไปยัง `.env` ส่วนตัวของเซิร์ฟเวอร์ ตั้งค่า worker URLs ตาม Compose เดิม และตรวจว่า CGN AI Center ติดต่อ worker ได้

เวิร์กโฟลว์ตรวจรูปแบบลายเซ็นก่อนส่งต่อ การตรวจ HMAC จริงเกิดที่ CGN AI Center ไม่ต้องส่ง service role key ให้ n8n จำกัดสิทธิ์เข้าถึง execution logs และตั้งระยะเวลาเก็บข้อมูลตามความเหมาะสม เพราะ payload อาจมีข้อมูลส่วนตัว

## ตรวจสอบ

- รัน `docker compose config --quiet` แล้ว `docker compose up -d --build` บนเซิร์ฟเวอร์ที่ตั้ง secrets และ HTTPS reverse proxy แล้ว
- ตรวจ `/health` ของ CGN AI Center และ `docker compose ps`
- ส่งงานทดสอบที่ได้รับอนุญาตผ่าน API โดยใช้ idempotency key ใหม่ ตรวจ execution ของ n8n และสถานะงานใน Supabase
- ถ้าได้ 401 ให้ตรวจ `N8N_WEBHOOK_SECRET` และการส่ง raw JSON หากได้ 502 ให้ตรวจ HTTPS, worker และ `CGN_WORKER_SIGNATURE` หาก callback ล้มเหลวให้ตรวจ `CGN_WEBHOOK_SECRET` และ URL ที่ worker เข้าถึงได้
- การเปิด AI, การสร้างสื่อ และการเผยแพร่ต้องมี provider credentials และสิทธิ์ที่เกี่ยวข้อง ดู `docs/DOMAIN_WORKERS_TH.md`


## Supabase Free Edge Relay ผ่าน n8n Cloud

ส่วนนี้เป็น workflow แยกจาก `cgn-cloud-dispatch.json` ซึ่งใช้กับ Docker AI Center โดยตรง สำหรับ Free Edge Function ให้ใช้ `workflows/n8n/cgn-free-edge-relay.json` เท่านั้น

1. Import `cgn-free-edge-relay.json` เข้า n8n Cloud เป็น Draft
2. ตรวจว่า Webhook เปิดตัวเลือก **Raw Body** และ Code node อ่าน binary body เดิม จากนั้น HTTP Request ส่ง `rawBody` เดิมพร้อม `X-CGN-Signature` ไปยัง Supabase โดยไม่สร้าง JSON ใหม่
3. Publish workflow แล้วคัดลอก Production URL ของ Webhook
4. ตั้ง Supabase Function Secret ด้วยคำสั่ง:

   `supabase secrets set CGN_FREE_EDGE_N8N_WEBHOOK_URL="<n8n-production-webhook-url>" --project-ref izegvdqxufqcovvazgks`

5. Deploy Function: `supabase functions deploy cgn-ai-center-free --no-verify-jwt --project-ref izegvdqxufqcovvazgks`
6. ส่งงานทดสอบด้วย idempotency key ใหม่ ตรวจ n8n Executions และแถว `public.jobs` ว่าจบสถานะ `succeeded`

ลายเซ็นของ Free Edge ถูกสร้างและตรวจด้วย HMAC จาก service-role key ภายใน Supabase Function เท่านั้น n8n ทำหน้าที่ relay แบบไม่แก้ไข byte และไม่ต้องได้รับ service-role key หรือ HMAC secret หาก webhook ไม่พร้อม งานจะคงสถานะ `queued` และตอบ 503 ให้ retry ด้วย idempotency key เดิม
