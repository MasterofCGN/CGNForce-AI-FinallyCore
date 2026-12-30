# CGN AI Agent Profiles — คู่มือนำเข้า

เอกสารนี้บรรจุ role definitions ที่แปลงจากไฟล์ต้นฉบับในโปรเจกต์:
- `mirin-chief-of-staff.md`
- `fullbuild-promax-agent.md`
- `chief-analyst-engineer.md`
- `ai-team-lean.md`

## สถานะ
ไฟล์เหล่านี้ถูก version-control ใน GitHub แล้ว และพร้อมใช้เป็น agent/skill definitions ใน runtime ที่รองรับ แต่การ commit ไม่ได้ลงทะเบียนเข้าฐานข้อมูล Artifact Hub โดยอัตโนมัติ

Artifact Hub ปัจจุบันมี API สำหรับ artifact type `agent`, `skill`, `prompt`, `workflow`, `model`, `tool`, `knowledge`, `template`, `output`, `shared` และมี version history/status แต่ schema ที่ตรวจพบยังไม่มี field `is_enabled` ตาม baseline ที่วางไว้ จึงต้องทำ migration และ API/RBAC contract ให้ตรงกันก่อนเปิดใช้งาน/ปิดใช้งานจาก Hub

## วิธีนำเข้า
1. เปิด Artifact Hub และลงชื่อเข้าใช้ด้วย owner/admin ที่ตั้งไว้ใน environment
2. สร้าง Artifact ใหม่ตาม slug/type ที่ระบุใน front matter ของแต่ละไฟล์
3. เก็บเนื้อหา Markdown ใน content payload และตั้ง version เป็น 1.0.0 ตาม manifest
4. อย่าตั้ง status เป็น active จนกว่า runtime adapter, permissions และ smoke test จะผ่าน
5. เมื่อต้องการใช้งานใน ChatGPT ให้เพิ่ม/เปิดใช้ skill ผ่านกลไก Skills ของแพลตฟอร์ม; การ commit ลง GitHub ไม่ได้ติดตั้ง custom GPT/ChatGPT skill ให้อัตโนมัติ

## ขอบเขตการทำงาน
Mirin เป็น coordination profile, Fullbuild และ Analyst เป็น specialist profiles, AI Team Lean เป็น checklist เดียว ทั้งหมดอยู่ภายใต้ Modular AI Platform ไม่ใช่ลำดับชั้นควบคุมแบบ Pyramid.
