# การเปิดใช้งาน AI Specialist ทั้งระบบ

เอกสารนี้อธิบายการเปิด Specialist ใน Artifact Hub หลังจาก Provider และ Worker Runtime ผ่าน preflight แล้ว การเปิดใช้งานทั้งหมดเป็นการเปลี่ยน registry เท่านั้น ไม่ได้อนุญาตให้ Specialist ทำ side effect ภายนอกหรือเผยแพร่เนื้อหาโดยอัตโนมัติ

## เงื่อนไขก่อนเปิดใช้งาน

1. ตั้งค่า `AI_PROVIDER_BASE_URL`, `AI_PROVIDER_API_KEY` และ `AI_PROVIDER_MODEL` ในไฟล์ environment ที่อยู่นอก Git
2. อนุมัติการส่งข้อมูลให้ Provider โดยผู้รับผิดชอบข้อมูล และตั้ง `AI_PROVIDER_DATA_APPROVED=true`
3. ทดสอบ Provider inference ด้วย preflight script บนเครื่องที่รัน Docker เท่านั้น
4. เปิด `AI_AGENT_WORKER_ENABLED=true` และ restart Artifact Hub
5. ตรวจ `GET /api/workforce/status` ต้องพบ worker heartbeat ล่าสุดภายใน 45 วินาที
6. ตรวจสอบ quota, rate limit และ daily run limit ให้เหมาะสมกับ Provider account

## เปิดใช้งาน Specialist ทั้งหมด

เรียก API ด้วย access token ของผู้ใช้ role owner หรือ admin:

```http
POST /api/agents/enable-all-approved
Authorization: Bearer <ACCESS_TOKEN>
Content-Type: application/json

{}
```

Endpoint จะปฏิเสธคำขอเมื่อ runtime worker ปิดอยู่, provider config หรือ data approval ไม่ผ่าน, หรือไม่มี heartbeat สด จากนั้นจะเปิดใช้งานเฉพาะ Specialist ที่อยู่ใน `AGENT_CATALOG` และไม่ใช่ archived โดยทำใน transaction เดียว พร้อมบันทึก activity log

การเรียกซ้ำปลอดภัยในเชิง idempotency สำหรับ registry state

## ตรวจสอบหลังเปิด

- `GET /api/agents`: Specialist ที่เปิดต้องแสดง `status=active` และ `is_enabled=true`
- `GET /api/workforce/status`: `inference_ready=true`, worker online และ active_agents ตรงกับจำนวนที่เปิดได้
- ส่งงานทดสอบความเสี่ยงต่ำผ่าน Workforce UI/API และรอจนสถานะเป็น `succeeded`
- ตรวจ token usage, queue depth, retry และ dead-letter
- หาก Provider ตอบ 401/403/429 หรือ timeout ให้หยุดเพิ่มโหลดและแก้สาเหตุก่อน

## ขอบเขตความปลอดภัย

- Endpoint นี้ไม่เปลี่ยน environment variable และไม่ restart container
- ไม่เปิด domain workers ใน Supabase registry โดยอัตโนมัติ เพราะต้องมี endpoint จริงและ signed dispatch/callback ที่ผ่านการทดสอบก่อน
- ไม่เผยแพร่โพสต์, สร้าง affiliate link หรือทำ action ภายนอกโดยไม่มี workflow-specific authorization
- ห้ามส่ง API key, service-role key หรือข้อมูลลับใน request body, GitHub issue หรือแชท
