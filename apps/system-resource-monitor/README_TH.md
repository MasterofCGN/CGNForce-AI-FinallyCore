# CGN System Resource Monitor

Local host agent สำหรับอ่านทรัพยากรของเครื่องที่รัน CGNForce-AI-FinallyCore ด้วย Node.js 20 ขึ้นไป ไม่ต้องติดตั้ง native dependency

## Metrics
- CPU: รุ่น CPU, logical cores และ load average 1/5/15 นาที (เป็น load average ไม่ใช่เปอร์เซ็นต์ CPU utilization)
- Memory: RAM รวม/ว่าง/ใช้แล้ว และเปอร์เซ็นต์
- Disk: ความจุ/พื้นที่ว่าง/ใช้แล้วของ filesystem ที่กำหนด
- Network: จำนวน network interfaces โดยไม่เปิดเผย IP address
- Process: PID, Node.js version, RSS และ heap usage

## Windows PowerShell
```powershell
$bytes = New-Object byte[] 48
[Security.Cryptography.RandomNumberGenerator]::Fill($bytes)
$env:CGN_MONITOR_ACCESS_TOKEN = [Convert]::ToBase64String($bytes)
$env:CGN_MONITOR_HOST = "127.0.0.1"
$env:CGN_MONITOR_PORT = "3031"
npm run start:monitor
```

เปิด PowerShell หน้าต่างเดิมค้างไว้เพื่อให้ agent ทำงาน

## API
- `GET /health` — service liveness
- `GET /api/metrics` — metrics; ต้องส่ง `Authorization: Bearer <token>`

ตัวอย่าง:
```powershell
$headers = @{ Authorization = "Bearer $env:CGN_MONITOR_ACCESS_TOKEN" }
Invoke-RestMethod -Uri "http://127.0.0.1:3031/api/metrics" -Headers $headers
```

## Security
- Bind loopback เท่านั้นโดยค่าเริ่มต้น
- Token ต้องยาวอย่างน้อย 32 ตัวอักษร มิฉะนั้น service จะไม่ start
- CORS allowlist, rate limit, no-store และ read-only API
- ไม่เปิดเผย IP address, process command lines หรือ environment variables
- ห้าม reverse proxy ออกอินเทอร์เน็ตโดยไม่มี gateway authentication และ TLS

## Limitations
CPU ใช้ load average ของ OS ไม่ใช่ utilization percentage แบบ sampling; disk metric อ้างอิง filesystem ของ `CGN_MONITOR_DISK_PATH`; network วัดจำนวน interface ไม่ใช่ throughput. Agent นี้ยังไม่ส่ง metrics เข้า Command Deck อัตโนมัติจนกว่าจะตั้งค่า endpoint/token ใน UI integration.
