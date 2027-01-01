# CGN AI Center Free Edge

โหมดนี้ใช้ Supabase Edge Functions และฐานข้อมูล CGNWorkFlow เดิม ไม่ต้องเปิด Docker เพื่อใช้งาน API ชุดเล็กนี้

## Endpoint

Base URL `https://izegvdqxufqcovvazgks.supabase.co/functions/v1/cgn-ai-center-free`

- `GET /health` ตรวจการเชื่อมต่อฐานข้อมูล
- `GET /api/v1/projects` อ่านทะเบียนโครงการ
- `GET /api/v1/jobs` และ `GET /api/v1/jobs/:id` อ่านสถานะงาน
- `GET /api/v1/capabilities` ดูชนิดงานที่รองรับ
- `POST /api/v1/jobs` ส่งงานผ่าน n8n ที่กำหนดไว้

ทุกเส้นทางยกเว้น health และ signed dispatch ต้องใช้ Supabase user access token ใน Authorization Bearer โดย app_metadata.role ต้องเป็น owner, admin, editor หรือ viewer สำหรับอ่าน และ owner, admin หรือ editor สำหรับเขียน ให้ผู้ดูแลกำหนด role ผ่าน app metadata ฝั่งผู้ดูแลเท่านั้น

รองรับ `cgn.system.health` และ `cgn.metadata.normalize` เท่านั้น งานวิดีโอ AI และการเผยแพร่ยังต้องมี worker และ provider ของระบบเต็ม

ตัวอย่าง body สำหรับ POST

```json
{
  "project_slug": "cgn-ai-center",
  "job_type": "cgn.metadata.normalize",
  "idempotency_key": "metadata-001",
  "payload": { "name": " Example ", "slug": "example", "tags": [" news ", "news"] }
}
```

## n8n

ตั้ง URL ใน node `Forward to CGN AI Center` เป็น Base URL ตามด้วย `/api/v1/workers/dispatch` แล้ว Publish workflow `CGN | Cloud | Signed job dispatch` จาก `workflows/n8n/cgn-cloud-dispatch.json` หลัง import ให้คัดลอก Production URL ของ node `Receive signed job` ไปตั้งค่า `webhook` ใน Edge Function แล้ว deploy ใหม่ ค่าใน repository ตรงกับ workflow ปัจจุบันของ CGNWorkFlow

Edge Function ลงลายเซ็น HMAC ด้วยคีย์ที่ derive ภายในจาก service role key ของ Supabase จึงไม่ต้องใส่คีย์นั้นใน n8n งานที่ถูกส่งกลับจะถูกตรวจลายเซ็นและเทียบกับงานในฐานข้อมูลก่อนเปลี่ยนสถานะ หาก n8n ใช้งานไม่ได้ งานจะคง queued และสามารถส่งซ้ำด้วย idempotency key เดิม

## ค่าใช้จ่ายและข้อจำกัด

Supabase Free มีโควตาและอาจหยุดเมื่อไม่มีการใช้งาน n8n Cloud เป็นบริการมีค่าใช้จ่ายหลังช่วงทดลอง ใช้ n8n แบบ self-host บนเครื่องของตนเองหากต้องการหลีกเลี่ยงค่าบริการรายเดือน โดยต้องตั้ง webhook URL ที่เข้าถึงได้และปรับค่า webhook ใน Edge Function ก่อน deploy ห้ามเปิดแผนเสียเงินโดยอัตโนมัติ

## Deploy

ใช้ Supabase CLI ตามคำแนะนำของ Supabase ลิงก์ project ref `izegvdqxufqcovvazgks` แล้วรัน `supabase functions deploy cgn-ai-center-free --no-verify-jwt` การตรวจสิทธิ์ทำใน handler เองทุกเส้นทางที่ต้องใช้สิทธิ์ ห้ามนำ service role key ไปใส่ใน GitHub, n8n หรือแอป client

## เชื่อมจาก Command Deck

ใน Settings & Connections ใส่ Base URL เต็มจนถึง `/functions/v1/cgn-ai-center-free` แล้วใช้ Supabase user access token ที่มี `app_metadata.role` ที่ผู้ดูแลกำหนด ห้ามใช้ service role key ในโปรแกรม

Command Deck รุ่นที่รองรับ base path จะเรียก health, projects และ jobs จาก Edge ได้ โหมดนี้ยังไม่มี API สำหรับ Artifact Hub, Workforce หรือ BaeMoo และไม่รองรับงานสื่อ ให้ใช้ระบบ Server เต็มสำหรับหน้าดังกล่าว ต้นทางเว็บต้องอยู่ในรายการ CORS ที่อนุญาตใน Edge Function
