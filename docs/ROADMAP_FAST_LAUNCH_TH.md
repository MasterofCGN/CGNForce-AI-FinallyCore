# CGNForce AI FinallyCore — Roadmap เปิดตัว

ปรับปรุง 1 มกราคม 2027 อ้างอิงโค้ด main ที่ commit `c14ca73` และสถานะ GitHub ณ เวลาจัดทำ

## สถานะและหลักฐาน

| ส่วน | สถานะใน repository | เกณฑ์ยืนยันการใช้งาน |
|---|---|---|
| Command Deck | มี UI กลางและหน้าควบคุม MIRIN | เชื่อม API ด้วย user token และตรวจหน้าสถานะจากอุปกรณ์จริง |
| Supabase | มี Free Edge API สำหรับ health, projects, jobs และ capability | ตรวจ health ของ URL ที่ deploy และอ่านข้อมูลด้วยบัญชีที่มีสิทธิ์ |
| n8n | มี workflow สำหรับ signed dispatch และคู่มือ Cloud | ตรวจ execution และสถานะ job จนสำเร็จด้วยงานที่ได้รับอนุญาต |
| AI Workforce | มี 19 โปรไฟล์และ runtime ที่ควบคุมสิทธิ์ | ตั้ง provider ฝั่ง server อนุมัติข้อมูล เปิดเฉพาะบทบาทที่ต้องใช้ แล้วตรวจผล run |
| MIRIN v2 | มี API ประเมินคำสั่งและ release gate | ตรวจผลประเมินและหลักฐาน release ในสภาพแวดล้อมที่ได้รับอนุญาต |
| Windows / Android | มี workflow สร้าง EXE และ APK | ดาวน์โหลด artifact จาก build สำเร็จและตรวจบนอุปกรณ์เป้าหมาย |

Node.js CI, container smoke tests และ BaeMoo persistence/fail-closed inference ผ่านแล้วใน GitHub Actions run `53220141399` สำหรับ PR #49 ส่วน Hourly Engineering Audit ผ่านแล้วเช่นกัน

## ลำดับงานเปิดตัว

1. [PR #28](https://github.com/MasterofCGN/CGNForce-AI-FinallyCore/pull/28) รวมการรองรับ Edge base path แล้ว ตรวจ health และการอ่าน projects/jobs ด้วย user token บนระบบที่ deploy
2. migrations 0002–0006 ถูก apply และตรวจยืนยันบน Supabase project `CGNWorkFlow` แล้ว รวม worker idempotency RPC, pinned search_path, foreign-key indexes และการ revoke client grants บน internal tables; worker claim/complete/replay test ผ่านแล้ว ติดตาม warning เรื่อง Leaked Password Protection และหลักฐานล่าสุดใน [Issue #46](https://github.com/MasterofCGN/CGNForce-AI-FinallyCore/issues/46)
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

## เกณฑ์เปิดใช้งานที่ยังต้องยืนยัน

ติดตามหลักฐานจากระบบจริงใน [Issue #46](https://github.com/MasterofCGN/CGNForce-AI-FinallyCore/issues/46) โดย migration 0002–0006 ผ่านแล้ว; งานคงเหลือคือ n8n E2E, Android signing secrets, main branch protection, provider credentials/data approval, Supabase leaked-password protection และ Supabase Preview integration เก็บเฉพาะผลตรวจที่ไม่มี secrets
