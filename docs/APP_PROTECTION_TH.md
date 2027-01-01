# ระบบป้องกันแอป CGNForce AI FinallyCore

## สิ่งที่เปิดใช้ในเวอร์ชัน 0.4.0

### Android
- Native Android FLAG_SECURE ถูกตั้งค่าที่ Activity หลักก่อนแสดง UI
- Android จะปฏิเสธการจับภาพหน้าจอและการบันทึกหน้าจอผ่าน API มาตรฐาน และซ่อนหน้าตัวอย่างแอปใน Recent Apps
- สคริปต์ scripts/build-mobile.ps1 และ GitHub Actions ตรวจว่ามี FLAG_SECURE ใน MainActivity ก่อนสร้าง APK

### Windows
- Electron เรียก BrowserWindow.setContentProtection(true) เพื่อขอให้ระบบปฏิบัติการกันหน้าต่างออกจาก screen capture ที่รองรับ
- เป็น best-effort ตามความสามารถของ Windows/driver/โปรแกรมจับภาพ ไม่ใช่ DRM และไม่สามารถรับประกันกับทุก capture path

### API และข้อมูลลับ
- ห้ามฝัง Provider API keys, Supabase service-role key, webhook secrets หรือ server credentials ใน APK/EXE
- ให้เก็บ credential ไว้ใน environment/secret manager ของ backend เท่านั้น
- ให้ backend ตรวจ bearer token, RBAC, owner scope และ authorization ทุก request; UI hiding ไม่ใช่ access control
- ใช้ HTTPS กับ API ที่เผยแพร่ภายนอก

## ข้อจำกัดที่ต้องเข้าใจ

ไม่มีมาตรการฝั่ง client ที่ป้องกันการคัดลอกไฟล์ติดตั้ง, unpack, reverse engineering, patch หรือ clone ได้ 100% เมื่อผู้ใช้ควบคุมอุปกรณ์และมีสิทธิ์ระดับสูง ผู้โจมตียังอาจใช้ root, custom ROM, kernel-level capture, emulator หรือกล้องภายนอกได้ Android FLAG_SECURE และ Windows content protection ลดช่องทาง capture ปกติเท่านั้น

## สิ่งที่ยังต้องทำก่อนอ้างว่าป้องกันการโคลนด้วย License ได้

ระบบนี้ยังไม่มี production License Authority / device attestation end-to-end จึงยังไม่ควรแสดงสถานะว่า ผูกเครื่องแล้ว หรือ clone ไม่ได้ หากต้องการบังคับสิทธิ์ต่ออุปกรณ์ ให้เพิ่มบริการฝั่ง Server ที่มี:
1. ออก license แบบ signed และมีวันหมดอายุ/สถานะ revoke
2. ลงทะเบียนอุปกรณ์ด้วย public-key challenge-response; ห้ามใช้ hardware ID ที่ปลอมได้เป็นหลักฐานเดียว
3. จำกัดจำนวนอุปกรณ์ตาม entitlement และมี owner/admin recovery flow
4. ตรวจ license ทุก API request ที่มีผลต่อข้อมูลหรือค่าใช้จ่าย พร้อม rate limit และ audit log
5. ใช้ Play Integrity สำหรับ Android และ Windows code signing/attestation ที่เหมาะสม โดย verify token ที่ server เท่านั้น
6. รองรับ offline grace period ที่กำหนดชัดเจน และ revocation เมื่อกลับมาออนไลน์

การเพิ่ม license enforcement ต้องกำหนดนโยบายจำนวนเครื่อง, การย้ายเครื่อง, การกู้คืนเมื่อเครื่องเสีย และผู้ดูแลระบบก่อน ไม่ควร hard-lock ผู้ใช้โดยไม่มี recovery path

## ทดสอบ

### Android
- สร้าง APK ด้วย ./scripts/build-mobile.ps1 บน Windows หรือ workflow Build Android APK
- ติดตั้งบนอุปกรณ์จริง แล้วลอง Android screenshot และ screen recorder; ควรถูกบล็อกหรือได้ภาพว่างตาม Android/OEM
- ตรวจ Recent Apps ว่า preview ถูกซ่อน

### Windows
- สร้าง EXE ด้วย ./scripts/build-desktop.ps1
- ทดสอบด้วย Windows Snipping Tool และ screen capture API ที่รองรับ; ผลอาจต่างตาม Windows build, driver และ recorder
- การถ่ายด้วยมือถืออีกเครื่องยังทำได้ตามข้อจำกัดทางกายภาพ

## Failure modes
- Android ไม่มี FLAG_SECURE: workflow/build script ต้อง fail ก่อนส่งมอบ APK; ตรวจ Capacitor MainActivity template
- Windows capture ยังเห็นภาพ: ตรวจ Windows version, graphics driver และโปรแกรม capture; setContentProtection เป็น best-effort
- Clone/patch APK ยังเปิดได้: เป็นข้อจำกัดที่คาดหมายจนกว่า License Authority และ server-side device attestation จะถูกติดตั้ง
