# CGNForce Central First-Run Setup (ภาษาไทย)

## เป้าหมาย
ตั้งค่าฝั่ง Server กลางครั้งเดียว จากนั้น APK, Windows EXE และ Web ใช้ API/AI/Worker/Database ชุดเดียวกัน อุปกรณ์ลูกข่ายไม่เก็บ Provider API Key หรือ Database Secret

## สิ่งที่ต้องเตรียม
1. เครื่อง Server ติดตั้ง Docker Engine + Docker Compose v2 และ PowerShell
2. Supabase Project URL และ service_role key
3. อีเมล/รหัสผ่าน Owner สำหรับ Artifact Hub (อย่างน้อย 12 ตัวอักษร)
4. n8n admin username/password
5. เลือกเตรียม AI Provider URL/API Key/Model, Image API และ CGNMeta Official Partner API
6. Domain สำหรับ API พร้อม HTTPS Reverse Proxy หากเชื่อมจากมือถือ/นอก LAN

## ตั้งค่าครั้งเดียว
เปิด PowerShell ที่โฟลเดอร์ Repository:

\`\`\`powershell
Set-ExecutionPolicy -Scope Process Bypass
.\\scripts\\setup-cgn.ps1
\`\`\`

สคริปต์ถามค่า Supabase, Owner, n8n และ Provider ที่เลือกใช้ ช่องรหัสผ่าน/API Key ไม่แสดงตัวอักษร สร้าง secrets ภายในเครื่อง และเขียนไฟล์ .env ที่ root

สร้างไฟล์ .env อย่างเดียวก่อน ยังไม่สั่ง Docker:

\`\`\`powershell
.\\scripts\\setup-cgn.ps1 -SkipDocker
\`\`\`

สคริปต์ไม่เขียนทับ .env เดิม หากต้องเริ่มใหม่ให้สำรองไฟล์ก่อน แล้วใช้ -Force อย่างระมัดระวัง

## เปิดระบบและตรวจสอบ
หากใช้ -SkipDocker ให้รัน:

\`\`\`powershell
docker compose config --quiet
docker compose up -d --build
docker compose ps
docker compose logs --tail=150 cgn-ai-center artifact-hub n8n
\`\`\`

Health checks:
- CGN AI Center: http://127.0.0.1:3000/health
- Liveness: http://127.0.0.1:3000/health/live
- Artifact Hub: http://127.0.0.1:3001/api/health

หาก Supabase migration ยังไม่ถูกนำเข้า ให้เปิด Supabase SQL Editor และรัน migration ตามลำดับใน supabase/migrations/ ก่อนคาดหวังว่า /health จะผ่าน

## เปิดให้ APK และ EXE เชื่อมต่อ
1. ตั้ง DNS ให้ api.your-domain.com ชี้มาที่ Server
2. ตั้ง Reverse Proxy (เช่น Caddy/Nginx) ให้ HTTPS 443 ส่งต่อไป 127.0.0.1:3000
3. อย่าเปิดพอร์ต 3000/3001/5678 สู่อินเทอร์เน็ตโดยตรง
4. เพิ่ม HTTPS origin ใน CORS_ORIGIN แล้ว restart service
5. ใน APK/EXE เปิด Settings & Connections → Change API ใส่ https://api.your-domain.com
6. Login ด้วย Supabase user access token (ไม่ใช่ service_role key)

ถ้าอยู่ LAN และไม่มี Domain/HTTPS ให้ใช้ VPN เช่น Tailscale ระหว่าง Server กับมือถือ และกำหนด CORS ให้ตรง origin ที่ client ใช้

## ตั้งค่า AI และ Domain Modules
- AI Text: AI_PROVIDER_BASE_URL, AI_PROVIDER_API_KEY, AI_PROVIDER_MODEL
- Image: CGN_IMAGE_BASE_URL, CGN_IMAGE_API_KEY, CGN_IMAGE_MODEL
- CGNMeta: CGNMETA_API_BASE_URL, CGNMETA_API_TOKEN (Official Partner API เท่านั้น)
- CGNReel publishing: CGNREEL_PUBLISH_URL, CGNREEL_PUBLISH_TOKEN
- n8n/Workers: secrets อยู่ฝั่ง Server เท่านั้น

หลังแก้ .env รัน docker compose up -d --build อีกครั้ง เปิด AI Worker และ AI_PROVIDER_DATA_APPROVED=true เฉพาะหลังทดสอบ Provider และอนุมัติ Data Processing แล้ว

## ข้อจำกัด
- Setup script สร้าง .env และเริ่ม Compose; ไม่สามารถสร้าง Supabase project, ออก credentials, อนุมัติ Data Processing, จดทะเบียน Affiliate Partner หรือสร้าง DNS/HTTPS แทนเจ้าของบัญชีได้
- Supabase service_role และ Provider secrets อยู่บน Server เท่านั้น ห้ามใส่ใน APK/EXE
- Artifact Hub admin credentials ใช้ bootstrap Artifact Hub; Command Deck ใช้ Supabase user access token
- n8n workflow ต้อง Import/Activate และตั้ง Credentials ใน n8n UI ก่อน Job Automation ทำงาน
- Windows/Android เป็น Client เท่านั้น ไม่ได้ bundle PostgreSQL, n8n หรือ AI Workers

## Backup
สำรอง .env ใน Secret Vault/Password Manager และใช้ scripts/backup-cgn.ps1 สำหรับข้อมูลฐานข้อมูล/volume ตามคู่มือเดิม อย่า commit .env หรือส่งค่าลับในแชท
