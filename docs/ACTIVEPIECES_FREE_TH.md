# CGN Activepieces Free

## Flow

CGN AI Center ส่งงานที่ลงลายเซ็นไปยัง Catch Webhook ของ Activepieces แล้วส่งต่อไปยัง Supabase `/api/v1/workers/dispatch`

Flow: [CGN | Signed job dispatch](https://cloud.activepieces.com/projects/IamqYjkE7wOdUM3mTVEj4/flows/GFRbh8Yt1qt8DBopcW04D)

ใช้ Webhook แบบ synchronous โดยเติม `/sync` หลัง Live URL และเพิ่ม Return Response เป็นขั้นตอนสุดท้าย ขั้นตอน HTTP ต้องส่ง JSON และ header `X-CGN-Signature` จากขั้นตอนตรวจสอบไปยัง Edge Function

## ลายเซ็น

Edge Function ลงลายเซ็น HMAC ของ JSON ที่จัดเรียงชื่อฟิลด์ด้วยฟังก์ชัน canonical เพื่อให้การเรียงฟิลด์ใหม่ระหว่างส่งผ่าน Activepieces ไม่ทำให้ลายเซ็นเสีย ระบบยังยอมรับลายเซ็นของข้อความเดิมจาก n8n เพื่อรองรับการเปลี่ยนผ่าน ลายเซ็นจริงตรวจที่ Supabase และตรวจเทียบกับงานในฐานข้อมูลก่อนเปลี่ยนสถานะ

## เปิดใช้งาน

1. ตรวจสอบว่า flow มีการผูก inputs ของ Code กับ `trigger.headers["x-cgn-signature"]` และ `trigger.body` และ HTTP ส่ง payload จาก Code เป็น Raw JSON
2. Publish flow แล้วตรวจ Live URL ให้ตรงกับค่า webhook ใน Edge Function
3. Deploy Edge Function จาก source ด้วย `supabase functions deploy cgn-ai-center-free --no-verify-jwt` หลังตรวจการตั้งค่าปลายทาง
4. ใช้ user access token ของบัญชีที่ได้รับสิทธิ์เพื่อส่งงาน `cgn.system.health` และตรวจสถานะในฐานข้อมูล

ห้ามใส่ service role key ใน Activepieces หรือ GitHub ใช้เฉพาะ Supabase user token ใน client

## ข้อจำกัด

Activepieces Free มี 1,000 credits ต่อเดือน เมื่อหมดต้องรอรอบถัดไป ตาม [แผนบริการ](https://www.activepieces.com/pricing) การเรียก webhook ใช้เครดิตและอาจใช้เวลารอ ถ้าส่งไม่สำเร็จ งานจะคง queued ให้ส่งซ้ำด้วย idempotency key เดิม ตรวจ Runs ของ Activepieces และสถานะ Supabase ก่อนส่งซ้ำ
