# CGN MultiPhone Manager

บริการ Local Agent สำหรับค้นหาและอ่านสถานะ Android หลายเครื่องผ่าน Android Debug Bridge (ADB) บน Windows/Linux/macOS

## ความสามารถในรุ่นนี้
- ตรวจพบอุปกรณ์ USB และ ADB-over-Wi-Fi ที่เชื่อมต่อกับเครื่อง Host
- แสดง serial, connection state, model, manufacturer, Android version, SDK และระดับแบตเตอรี่
- API inventory แบบ read-only พร้อม Bearer token, CORS allowlist, rate limit และ command timeout
- เปิด/ปิด Screen Mirror ผ่าน scrcpy แบบ read-only (`--no-control`) พร้อมจำกัดจำนวนหน้าต่างสูงสุด 4 เครื่อง
- ไม่เก็บรหัสผ่าน Google, OTP หรือข้อมูลบัญชี และไม่ข้ามการยืนยันตัวตน/2FA

## ติดตั้งและเปิดใช้บน Windows
1. ติดตั้ง Android SDK Platform Tools จากเว็บไซต์ Android Developers และเพิ่มโฟลเดอร์ platform-tools ใน PATH
2. ติดตั้ง scrcpy ด้วย `winget install --id Genymobile.scrcpy -e` หรือกำหนด `SCRCPY_PATH` ให้ชี้ไปยัง executable
3. เปิด USB debugging บนอุปกรณ์ที่ผู้ใช้เป็นเจ้าของ และกดยอมรับ RSA prompt บนจออุปกรณ์
4. ตั้งค่า PowerShell:

```powershell
$bytes = New-Object byte[] 48
[Security.Cryptography.RandomNumberGenerator]::Fill($bytes)
$env:MULTIPHONE_ACCESS_TOKEN = [Convert]::ToBase64String($bytes)
$env:MULTIPHONE_ALLOWED_ORIGINS = "http://127.0.0.1:3000,http://localhost:3000,http://127.0.0.1:3030,http://localhost:3030"
$env:MULTIPHONE_HOST = "127.0.0.1"
$env:MULTIPHONE_PORT = "3030"
npm run start --workspace @cgn/multiphone-manager
```

5. ตรวจอุปกรณ์ด้วย `adb devices -l`
6. เรียก API โดยส่ง `Authorization: Bearer <token>` ไปที่ `http://127.0.0.1:3030/api/devices`

## API
- `GET /health` — health check ไม่แสดง token พร้อมสถานะ ADB/scrcpy และจำนวน mirror
- `GET /api/system` — CPU load average (Unix), RAM, disk ของ filesystem ที่ Agent ทำงานอยู่, uptime และจำนวน mirror (ต้อง Bearer Token)
- `GET /api/devices` — รายการอุปกรณ์และสถานะ ADB
- `GET /api/devices/:serial` — ข้อมูลรุ่น, Android, SDK และแบตเตอรี่
- `GET /api/devices/:serial/mirror` — ตรวจสถานะ mirror
- `POST /api/devices/:serial/mirror` body `{"action":"start"}` — เปิดหน้าต่าง scrcpy แบบดูอย่างเดียว
- `POST /api/devices/:serial/mirror` body `{"action":"stop"}` — ปิด mirror ของอุปกรณ์นั้น

ติดตั้ง scrcpy แยกจาก Android Platform Tools และตั้ง `SCRCPY_PATH` หากไม่ได้อยู่ใน PATH ตั้งจำนวน mirror พร้อมกันด้วย `MULTIPHONE_MAX_MIRRORS` (1–4; ค่าเริ่มต้น 2) การ mirror ใช้ `--no-control` จึงไม่ส่ง tap/swipe หรือคำสั่งควบคุมกลับไปยังอุปกรณ์

## ข้อจำกัด
บริการนี้เป็น local device agent ไม่ใช่ Android emulator farm และไม่สามารถควบคุมโทรศัพท์ที่ไม่ได้อนุญาต ADB ได้ การ mirror ต้องติดตั้ง scrcpy บนเครื่อง Host และทำงานในโหมดดูอย่างเดียว; การส่ง tap, swipe, install APK และจัดการบัญชียังไม่เปิดใช้งาน

ห้าม bind บริการออก public network โดยตรง ห้ามเปิด ADB TCP/IP บนเครือข่ายสาธารณะ และห้ามใส่ access token ลง Git
