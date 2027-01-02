# CGN Media QC Checker

บริการตรวจคุณภาพไฟล์สื่อในโฟลเดอร์ที่กำหนด โดยใช้ FFprobe ผ่าน child process แบบ argument array (ไม่ใช้ shell) และตรวจ path traversal/symlink escape

## ความสามารถ
- ตรวจ duration, file size, video/audio streams, codec, resolution, frame rate, audio channels และ sample rate
- ผลลัพธ์ pass / warning / fail พร้อม finding codes
- กำหนดเกณฑ์ขั้นต่ำ/สูงสุดต่อ request ได้
- Bearer token, loopback binding, CORS allowlist, rate limit, body size limit และ FFprobe timeout
- อ่านไฟล์ใน MEDIA_QC_ROOT เท่านั้น; ไม่มี upload, delete หรือเผยแพร่ไฟล์

## Prerequisites
- Node.js 20+
- FFmpeg/FFprobe ติดตั้งจากแหล่งทางการและอยู่ใน PATH

## Windows PowerShell
```powershell
$bytes = New-Object byte[] 48
[Security.Cryptography.RandomNumberGenerator]::Fill($bytes)
$env:MEDIA_QC_ACCESS_TOKEN = [Convert]::ToBase64String($bytes)
$env:MEDIA_QC_HOST = "127.0.0.1"
$env:MEDIA_QC_PORT = "3032"
$env:MEDIA_QC_ROOT = (Resolve-Path ".\data\media").Path
npm run start:media-qc
```

## API
- GET /health
- POST /api/qc with Authorization: Bearer token and JSON body:
```json
{"filePath":"incoming/sample.mp4","policy":{"minWidth":720,"minHeight":1280,"maxDurationSeconds":90}}
```
filePath is resolved under MEDIA_QC_ROOT and cannot escape via traversal or symlink.

## Limitations
This checks technical metadata only. It does not judge visual quality, copyright, speech accuracy, brand compliance or platform policy. FFprobe must be installed separately. It is a local host service and is not exposed publicly by default.
