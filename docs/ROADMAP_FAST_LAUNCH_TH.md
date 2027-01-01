# CGNForce AI FinallyCore — Roadmap เปิดตัว

ปรับปรุง 1 มกราคม 2027 อ้างอิงโค้ด main ที่ commit `b6b0fa1` และสถานะ GitHub ณ เวลาจัดทำ

## สถานะและหลักฐาน

| ส่วน | สถานะใน repository | เกณฑ์ยืนยันการใช้งาน |
|---|---|---|
| Command Deck | มี UI กลางและหน้าควบคุม MIRIN | เชื่อม API ด้วย user token และตรวจหน้าสถานะจากอุปกรณ์จริง |
| Supabase | มี Free Edge API สำหรับ health, projects, jobs และ capability | ตรวจ health ของ URL ที่ deploy และอ่านข้อมูลด้วยบัญชีที่มีสิทธิ์ |
| n8n | มี workflow สำหรับ signed dispatch และคู่มือ Cloud | ตรวจ execution และสถานะ job จนสำเร็จด้วยงานที่ได้รับอนุญาต |
| AI Workforce | มี 19 โปรไฟล์และ runtime ที่ควบคุมสิทธิ์ | ตั้ง provider ฝั่ง server อนุมัติข้อมูล เปิดเฉพาะบทบาทที่ต้องใช้ แล้วตรวจผล run |
| MIRIN v2 | มี API ประเมินคำสั่งและ release gate | ตรวจผลประเมินและหลักฐาน release ในสภาพแวดล้อมที่ได้รับอนุญาต |
| Windows / Android | มี workflow สร้าง EXE และ APK | ดาวน์โหลด artifact จาก build สำเร็จและตรวจบนอุปกรณ์เป้าหมาย |

CI ของ commit ที่อ้างอิงสำเร็จทั้ง Node.js, CI, Windows, Android และ hourly audit สถานะนี้ยืนยันการสร้างจากโค้ด ยังต้องตรวจการติดตั้งและบัญชีจริงแยกกัน

## ลำดับงานเปิดตัว

1. ตรวจและรวม [PR #28](https://github.com/MasterofCGN/CGNForce-AI-FinallyCore/pull/28) เมื่อผ่านการพิจารณา เพื่อให้ Command Deck เก็บ API base path ของ Edge ได้ จากนั้นตรวจ health และการอ่าน projects/jobs ด้วย user token
2. แก้ [Issue #24](https://github.com/MasterofCGN/CGNForce-AI-FinallyCore/issues/24) ด้วย migration ที่ผ่านการตรวจและขั้นตอน release ของฐานข้อมูล ตรวจคำเตือน Supabase หลังได้รับอนุญาตให้ใช้กับฐานข้อมูลจริง
3. ยืนยัน n8n Cloud workflow และ URL ตาม [คู่มือ Free Edge](FREE_EDGE_TH.md) ทดลองงาน metadata ด้วย idempotency key ใหม่ในสภาพแวดล้อมที่ได้รับอนุญาต ตรวจสถานะ queued ถึง succeeded
4. ตั้งค่า Google Drive OAuth ใน n8n ด้วยสิทธิ์เท่าที่จำเป็น และตรวจการเข้าถึงโฟลเดอร์ที่อนุญาตก่อนเปิด workflow
5. ตั้ง provider สำหรับ AI Workforce ตาม [คู่มือ](AI_WORKFORCE_TH.md) หลังผู้รับผิดชอบอนุมัติการส่งข้อมูล เปิดบทบาทที่จำเป็นและตรวจผล MIRIN กับ specialist
6. ตรวจ Artifact Hub, สื่อ และการเผยแพร่ผ่านระบบ server เต็มตาม [คู่มือกลาง](CENTRAL_SETUP_TH.md) เพราะ Free Edge รองรับเฉพาะงานที่ประกาศไว้
7. ตรวจการกู้คืนข้อมูล บันทึกเหตุการณ์ การเชื่อมต่อจากมือถือ และการติดตามงาน ก่อนอนุมัติเปิดใช้งาน

## งานที่ต้องใช้เจ้าของบัญชี

- ตั้งค่า Supabase user role ผ่าน app metadata ที่ผู้ดูแลควบคุม
- อนุญาต Google OAuth และกำหนดขอบเขตไฟล์ใน n8n
- ตั้ง provider credentials และอนุมัติประเภทข้อมูลก่อนเปิด AI
- อนุมัติการ deploy และ migration ของระบบจริงตามขั้นตอน release

## ขอบเขตและการติดตาม

Free Edge รองรับ `cgn.system.health` และ `cgn.metadata.normalize` เท่านั้น งานสื่อและ Workforce ต้องใช้ runtime ที่เกี่ยวข้อง ดูสถานะล่าสุดจาก GitHub Actions และบันทึกหลักฐานใน issue หรือ PR ของงานนั้น
