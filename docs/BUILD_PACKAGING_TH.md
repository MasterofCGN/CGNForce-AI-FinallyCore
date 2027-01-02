# Build และติดตั้ง CGNForce AI FinallyCore (Windows / Android / Web)

เวอร์ชันแอป: **0.6.3**

## ติดตั้งเป็นแอปบน Android โดยไม่ต้อง sideload APK (PWA)

1. เปิด Command Deck ผ่าน HTTPS ด้วย Chrome บน Android (ต้องเป็น secure origin)
2. รอให้โหลดหน้าแรกเสร็จ ปุ่ม **ติดตั้งแอป** จะปรากฏเมื่อ Chrome ยืนยันว่าเข้าเงื่อนไขการติดตั้ง
3. แตะ **ติดตั้งแอป** แล้วเลือก Install; หาก Chrome ไม่ส่ง install prompt ให้เปิดเมนู ⋮ แล้วเลือก **Add to Home screen**
4. เปิด CGNForce จากไอคอนหน้า Home ได้ในหน้าต่าง standalone

PWA cache เฉพาะ app shell/static assets; ไม่ cache API response, access token หรือข้อมูลผู้ใช้ การทำงานที่ต้องใช้ API, Supabase และ AI provider ยังคงต้องเชื่อมต่ออินเทอร์เน็ต

บน iOS Safari ใช้ Share → Add to Home Screen; native install prompt ของ Chrome ไม่รองรับ Safari.

## Windows Desktop (.exe)

ข้อกำหนด: Windows 10/11 x64, Node.js 20+, npm และอินเทอร์เน็ตสำหรับดาวน์โหลด Electron runtime

```powershell
Set-ExecutionPolicy -Scope Process Bypass
.\scripts\build-desktop.ps1
```

ไฟล์ติดตั้ง NSIS จะอยู่ที่ `dist\desktop\CGNForce-AI-FinallyCore-Setup-1.0.0-x64.exe`.

Desktop shell ให้บริการ Control Panel และ BaeMoo AI ผ่าน local HTTP origin ที่ผูกกับ loopback เท่านั้น และ proxy เฉพาะ `/health` กับ `/api/*` ไปยัง CGN AI Center เพื่อหลีกเลี่ยง CORS ในเครื่อง ค่าเริ่มต้นคือ `http://127.0.0.1:3000`; หาก API ใช้พอร์ตอื่น ให้ตั้ง `CGN_DESKTOP_API_URL` ก่อนเปิดแอป

## Android (.apk)

ข้อกำหนด: Node.js 20+, JDK 21, Android SDK Platform/Build Tools ที่ Capacitor 7 รองรับ และ ANDROID_HOME

```powershell
.\scripts\build-mobile.ps1
```

ไฟล์ที่สร้างคือ `dist\mobile\CGNForce-AI-FinallyCore-debug.apk`. เป็น Debug APK ที่ติดตั้งและทดสอบบนอุปกรณ์ Android ได้; การเผยแพร่ Play Store ต้องสร้าง Release keystore และลงลายเซ็นแยกต่างหาก

## ตั้งค่า API หลังติดตั้ง

เปิด Command Deck → ตั้งค่า Access Token:
- Desktop: เว้น API Base URL ว่างเพื่อใช้ local proxy; ค่าเริ่มต้นพอร์ต 3000
- Android: ใส่ HTTPS URL ของ CGN AI Center เช่น `https://api.example.com`
- ใส่ Supabase user access token เท่านั้น ห้ามใส่ service-role key หรือ provider key

สำหรับ Android ให้ตั้ง `CORS_ORIGIN=https://localhost,capacitor://localhost,http://localhost` ที่ฝั่ง API หรือกำหนด origin ที่ตรงกับ build จริงก่อนเปิดใช้งาน การตั้ง API URL ในแอปไม่ได้เปิดสิทธิ์ CORS ให้อัตโนมัติ

## GitHub Actions

การเปลี่ยนแปลง Control Panel, BaeMoo AI หรือ build config จะเรียก Windows Desktop และ Android APK workflows โดยอัตโนมัติ ไฟล์ผลลัพธ์อยู่ใน Actions → workflow run → Artifacts (เก็บ 14 วัน)

## ขอบเขต

- EXE เป็น Electron installer สำหรับ Windows x64; ไม่ได้รวม Docker, PostgreSQL, n8n หรือ Supabase server ไว้ในตัว
- APK เป็น Capacitor debug build; ไม่ใช่ signed Play Store release.
- AI inference ยังต้องใช้ provider credentials, data approval และเปิด worker/profile ตาม governance.
- ตรวจสอบ API health, authentication และ workflow permissions หลังตั้งค่า .env ของเจ้าของระบบ
