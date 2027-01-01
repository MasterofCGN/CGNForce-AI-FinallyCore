# Version & Update Center — คู่มือภาษาไทย

## การทำงานในโปรแกรม

เปิด **Settings & Connections → เวอร์ชันและการอัปเดตโปรแกรม**

- โปรแกรมแสดงเวอร์ชันที่ติดตั้งจาก metadata ที่ถูกแพ็กไปกับแอป
- กด **ตรวจสอบเวอร์ชันล่าสุด** เพื่ออ่าน GitHub Releases ของ repository
- หน้าจอแสดง Release ล่าสุดและประวัติ 10 เวอร์ชันล่าสุดพร้อมวันที่และ release notes
- หากมีเวอร์ชันใหม่ ปุ่ม **ดาวน์โหลดอัปเดต** จะเปิดไฟล์ติดตั้งของแพลตฟอร์มปัจจุบัน
- Windows ดาวน์โหลด EXE แล้วรัน Installer; Android ดาวน์โหลด APK แล้วให้ Android Package Installer ขออนุญาตติดตั้ง

แอปไม่ติดตั้ง binary เงียบ ๆ และไม่ข้ามคำยืนยันของระบบปฏิบัติการ

## วิธีเผยแพร่เวอร์ชันใหม่

1. เพิ่มเลขเวอร์ชันใน `apps/control-panel/public/index.html` ที่ meta `application-version`
2. ปรับ `package.json` และ `desktop-app/package.json` ให้เป็นเลขเดียวกัน
3. เพิ่มหัวข้อเวอร์ชันใหม่ไว้บนสุดของ `CHANGELOG.md` พร้อมวันที่, Added, Changed, Fixed และ Security
4. ตรวจ CI และ Build ทั้งสองแพลตฟอร์ม
5. สร้างและ push annotated tag เช่น `v0.3.1`
6. Workflow `Publish CGNForce Release` จะสร้าง Windows EXE และ Android APK แล้วแนบทั้งสองไฟล์ใน GitHub Release
7. เมื่อ Release เผยแพร่แล้ว ปุ่มตรวจสอบในแอปจะเห็นเวอร์ชันใหม่

Android `versionCode` ถูกคำนวณจาก major/minor/patch เพื่อให้เพิ่มขึ้นตามเวอร์ชัน

## ตั้งค่ากุญแจลงนาม Android ครั้งเดียว

**จำเป็นสำหรับการอัปเดต APK ทับแอปเดิม** เพราะ Android ยอมให้อัปเดตได้เมื่อ APK ใหม่ลงนามด้วย certificate เดิมเท่านั้น

สร้าง keystore ครั้งเดียวบนเครื่องที่ปลอดภัย (เก็บสำรองแบบเข้ารหัส):

```powershell
keytool -genkeypair -v -keystore cgnforce-release.keystore -alias cgnforce -keyalg RSA -keysize 4096 -validity 10000
$bytes = [System.IO.File]::ReadAllBytes((Resolve-Path .\cgnforce-release.keystore))
[Convert]::ToBase64String($bytes) | Set-Clipboard
```

ใน GitHub repository ไปที่ **Settings → Secrets and variables → Actions → New repository secret** แล้วเพิ่ม:

- `CGN_ANDROID_KEYSTORE_BASE64` — Base64 จากคำสั่งด้านบน
- `CGN_ANDROID_KEYSTORE_PASSWORD` — รหัส keystore
- `CGN_ANDROID_KEY_ALIAS` — `cgnforce` (หรือ alias ที่คุณเลือก)
- `CGN_ANDROID_KEY_PASSWORD` — รหัส key

อย่า commit keystore, password หรือ Base64 ลง Git และอย่าสร้าง keystore ใหม่สำหรับ release ถัดไป

### เปลี่ยนจาก APK Debug ที่ติดตั้งอยู่ในปัจจุบัน

APK Debug รุ่นก่อนอาจลงนามด้วย debug key ที่ต่างกันในแต่ละ build ดังนั้นการอัปเดตครั้งแรกเป็น Release-signed APK อาจถูก Android ปฏิเสธว่า signature ไม่ตรง ต้องถอนการติดตั้ง APK Debug เดิมก่อนติดตั้ง Release APK ครั้งแรก หลังจากนั้น Release APK ทุกเวอร์ชันต้องใช้ keystore เดิมเพื่อให้อัปเดตทับได้

การถอนการติดตั้งอาจล้าง local app data เช่น API Base URL ที่บันทึกในอุปกรณ์ จึงควรจด URL API ไว้ก่อน

## ข้อจำกัด

- GitHub Releases ต้องเป็น public หรือ endpoint ต้องเข้าถึงได้จากอุปกรณ์
- Release ต้องมี asset `.exe` และ `.apk` ตามแพลตฟอร์ม
- APK release pipeline จะหยุดหากยังไม่ได้ตั้งค่า Android signing secrets
- Windows Installer ต้องให้ผู้ใช้ยืนยัน UAC/NSIS ตามการตั้งค่าระบบ
- การอัปเดตแอปไม่เปลี่ยนหรืออัปเดต Backend Server และฐานข้อมูลโดยอัตโนมัติ ต้อง deploy backend ตาม release notes แยกต่างหาก
