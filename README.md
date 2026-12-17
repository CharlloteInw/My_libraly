# WEBBOOK — ระบบการยืมคืนหนังสือบนอุปกรณ์เคลื่อนที่

เว็บแอปพลิเคชันระบบยืม-คืนหนังสือบนอุปกรณ์เคลื่อนที่ (Mobile-First Web App) ดีไซน์สไตล์ **LINE WEBTOON Thailand** (`https://www.webtoons.com/th/`) พัฒนาด้วย **Node.js + SQLite (`node:sqlite`)** แบบไม่ต้องติดตั้งแพ็กเกจภายนอกเพิ่มเติม

## วิธีเริ่มต้นใช้งาน

1. **เตรียมฐานข้อมูลและข้อมูลตัวอย่าง** (สร้างไฟล์ `data/library.db`):
   ```powershell
   node db/init.js
   ```
   *(หากต้องการรีเซ็ตฐานข้อมูลเริ่มต้นใหม่: `node db/init.js --reset`)*

2. **เปิดเซิร์ฟเวอร์เว็บแอปพลิเคชัน**:
   ```powershell
   node server.js
   ```
   จากนั้นเปิดเบราว์เซอร์ไปที่ `http://127.0.0.1:3000` (หรือเปิดโหมด Mobile DevTools เพื่อดูแถบนำทางด้านล่างสำหรับอุปกรณ์เคลื่อนที่)

3. **รันชุดทดสอบอัตโนมัติ**:
   ```powershell
   node --test tests/api.test.js
   ```

## บัญชีสำหรับทดสอบระบบ

- **สมาชิก (Member):** `somchai` / `123456` หรือ `kanya` / `123456` (หรือสมัครสมาชิกใหม่ได้ทันที)
- **ผู้ดูแลระบบ (Admin):** `admin` / `admin1234`

## โครงสร้างไฟล์

- `server.js` — HTTP Server และ REST API เชื่อมต่อฐานข้อมูล SQLite
- `db/schema.sql` — คำสั่งสร้างตารางทั้ง 4 ตาราง (`members`, `admins`, `books`, `borrow_records`) พร้อม PK และ FK
- `db/database.js` — จัดการการเชื่อมต่อฐานข้อมูล การเข้ารหัสรหัสผ่าน (`scrypt`) และข้อมูลตัวอย่าง
- `db/init.js` — สคริปต์สร้างและรีเซ็ตฐานข้อมูล
- `public/` — หน้าเว็บแอปพลิเคชัน (`index.html`, `css/style.css`, `js/app.js`, `js/covers.js`, `manifest.json`)
- `tests/api.test.js` — ชุดทดสอบ API และการทำงานของฐานข้อมูลอัตโนมัติ
- `docs/PROJECT_REPORT.md` — เอกสารประกอบโครงงานครบหัวข้อ `2.1` – `2.4` พร้อม ER-Diagram
