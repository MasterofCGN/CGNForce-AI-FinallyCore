# CGN MultiPhone Manager

บริการ Local Agent สำหรับค้นหาและอ่านสถานะ Android หลายเครื่องผ่าน Android Debug Bridge (ADB) บน Windows/Linux/macOS

## ความสามารถในรุ่นนี้
- ตรวจพบอุปกรณ์ USB และ ADB-over-Wi-Fi ที่เชื่อมต่อกับเครื่อง Host
- แสดง serial, connection state, model, manufacturer, Android version, SDK และระดับแบตเตอรี่
- API แบบ read-only พร้อม Bearer token, CORS allowlist, rate limit และ command timeout
- ไม่เก็บรหัสผ่าน Google, OTP หรือข้อมูลบัญชี และไม่ข้ามการยืนยันตัวตน/2FA

## ติดตั้งและเปิดใช้บน Windows
1. ติดตั้ง Android SDK Platform Tools จากเว็บไซต์ Android Developers และเพิ่มโฟลเดอร์ platform-tools ใน PATH
2. เปิด USB debugging บนอุปกรณ์ที่ผู้ใช้เป็นเจ้าของ และกดยอมรับ RSA prompt บนจออุปกรณ์
3. ตั้งค่า PowerShell:

```powershell
$bytes = New-Object byte[] 48
[Security.Cryptography.RandomNumberGenerator]::Fill($bytes)
$env:MULTIPHONE_ACCESS_TOKEN = [Convert]::ToBase64String($bytes)
$env:MULTIPHONE_ALLOWED_ORIGINS = "http://127.0.0.1:3000,http://localhost:3000,http://127.0.0.1:3030,http://localhost:3030"
$env:MULTIPHONE_HOST = "127.0.0.1"
$env:MULTIPHONE_PORT = "3030"
npm run start --workspace @cgn/multiphone-manager
```

4. ตรวจอุปกรณ์ด้วย `adb devices -l`
5. เรียก API โดยส่ง `Authorization: Bearer <token>` ไปที่ `http://127.0.0.1:3030/api/devices`

## API
- `GET /health` — health check ไม่แสดง token
- `GET /api/devices` — รายการอุปกรณ์และสถานะ ADB
- `GET /api/devices/:serial` — ข้อมูลรุ่น, Android, SDK และแบตเตอรี่

## ข้อจำกัด
บริการนี้เป็น local device agent ไม่ใช่ Android emulator farm และไม่สามารถควบคุมโทรศัพท์ที่ไม่ได้อนุญาต ADB ได้ การ mirror หน้าจอต้องติดตั้งและเรียกใช้ scrcpy แยกต่างหากต่อ serial; การเปิด mirror/ส่ง tap, swipe, install APK และจัดการบัญชีจะเพิ่มเป็นคำสั่งที่มี authorization และ audit เฉพาะก่อนเปิดใช้งาน ไม่สั่งงานอุปกรณ์โดยอัตโนมัติในรุ่นนี้

ห้าม bind บริการออก public network โดยตรง ห้ามเปิด ADB TCP/IP บนเครือข่ายสาธารณะ และห้ามใส่ access token ลง Git
