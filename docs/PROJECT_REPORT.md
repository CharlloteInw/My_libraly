# เอกสารประกอบโครงงาน: การพัฒนาระบบการยืมคืนหนังสือบนอุปกรณ์เคลื่อนที่ (WEBBOOK)

> รูปแบบเว็บแอปพลิเคชัน Mobile-First Web App (Responsive + PWA Manifest) ออกแบบหน้าจอแรงบันดาลใจจาก LINE WEBTOON Thailand (`https://www.webtoons.com/th/`)

---

## 2.1 การสร้างฐานข้อมูลสำหรับเขียนโปรแกรมบนอุปกรณ์เคลื่อนที่

### 2.1.1 การศึกษาความต้องการของระบบการยืมคืนหนังสือบนอุปกรณ์เคลื่อนที่
ระบบ **WEBBOOK** ถูกออกแบบให้ใช้งานได้สะดวกบนสมาร์ตโฟน แท็บเล็ต และคอมพิวเตอร์ โดยมีกลุ่มผู้ใช้งาน 2 กลุ่มหลัก:

1. **ผู้ใช้งานระบบ (สมาชิก / Member)**
   - สมัครสมาชิกใหม่และเข้าสู่ระบบด้วยบัญชีส่วนตัว
   - เรียกดูรายการหนังสือทั้งหมด ค้นหาตามชื่อเรื่อง ผู้แต่ง ISBN และกรองตามหมวดหมู่หรือสถานะ (`ว่าง` / `ถูกยืมแล้ว`)
   - ดูรายละเอียดหนังสือและกดยืมหนังสือที่สถานะ `available` (ว่าง) พร้อมกำหนดวันส่งคืน
   - ป้องกันการยืมหนังสือที่ถูกผู้อื่นยืมไปแล้ว (`borrowed`)
   - ดูรายการหนังสือที่กำลังยืมอยู่และกดคืนหนังสือได้ด้วยตนเอง
   - ตรวจสอบประวัติการยืมคืนทั้งหมดของตนเอง (กำลังยืม / คืนแล้ว / เกินกำหนด)
2. **ผู้ดูแลระบบ (บรรณารักษ์ / Admin)**
   - เข้าสู่ระบบแยกสิทธิ์เฉพาะผู้ดูแลระบบ
   - ดูสถิติภาพรวมห้องสมุด (หนังสือทั้งหมด, ว่าง, ถูกยืม, เกินกำหนดคืน, สมาชิกทั้งหมด)
   - ค้นหาและแสดงข้อมูลสมาชิกทั้งหมด พร้อมจำนวนหนังสือที่กำลังยืมและประวัติยืมสะสม
   - เพิ่มรายการหนังสือใหม่เข้าสู่ฐานข้อมูล พร้อมพรีวิวปกหนังสือแบบ Webtoon
   - ตรวจสอบรายการหนังสือที่กำลังถูกยืม พร้อมข้อมูลผู้ยืม กำหนดคืน สถานะเกินกำหนด และปุ่มรับคืนหนังสือ

---

### 2.1.2 การออกแบบ ER-Diagram (Entity Relationship Diagram)

ระบบประกอบด้วย 4 ตารางหลัก เชื่อมโยงด้วย Primary Key (PK) และ Foreign Key (FK) ดังนี้:

```mermaid
erDiagram
    ADMINS ||--o{ BOOKS : "เพิ่มรายการ (added_by_admin_id)"
    MEMBERS ||--o{ BORROW_RECORDS : "ทำรายการยืม (member_id)"
    BOOKS ||--o{ BORROW_RECORDS : "ถูกยืมในรายการ (book_id)"

    ADMINS {
        INTEGER admin_id PK
        TEXT username UK
        TEXT password_hash
        TEXT full_name
        TEXT role
        TEXT created_at
    }

    MEMBERS {
        INTEGER member_id PK
        TEXT username UK
        TEXT password_hash
        TEXT full_name
        TEXT email UK
        TEXT phone
        TEXT avatar_color
        TEXT created_at
    }

    BOOKS {
        INTEGER book_id PK
        TEXT isbn UK
        TEXT title
        TEXT author
        TEXT category
        TEXT description
        TEXT cover_theme
        TEXT cover_badge
        TEXT status
        INTEGER borrow_count
        INTEGER added_by_admin_id FK
        TEXT created_at
    }

    BORROW_RECORDS {
        INTEGER record_id PK
        INTEGER member_id FK
        INTEGER book_id FK
        TEXT borrow_date
        TEXT due_date
        TEXT return_date
        TEXT record_status
        TEXT note
    }
```

---

### 2.1.3 โครงสร้างฐานข้อมูล (ไม่น้อยกว่า 3 ตารางข้อมูล)
ไฟล์กำหนดโครงสร้าง: `db/schema.sql` (SQLite โดยเปิดใช้ `PRAGMA foreign_keys = ON;`)

1. **`members`** — เก็บข้อมูลสมาชิกห้องสมุด (`member_id` PK)
2. **`admins`** — เก็บข้อมูลผู้ดูแลระบบ (`admin_id` PK)
3. **`books`** — เก็บข้อมูลหนังสือและสถานะ `available` / `borrowed` (`book_id` PK, `added_by_admin_id` FK → `admins.admin_id`)
4. **`borrow_records`** — เก็บประวัติและรายการยืมคืน (`record_id` PK, `member_id` FK → `members.member_id`, `book_id` FK → `books.book_id`)

---

### 2.1.4 ข้อมูลตัวอย่างสำหรับทดสอบ (ไม่น้อยกว่า 3 รายการต่อตาราง)
ไฟล์สร้างข้อมูลเริ่มต้น: `db/database.js` (`seedSampleData`) และสคริปต์ `db/init.js`

| ตาราง | จำนวนข้อมูลเริ่มต้น | ตัวอย่างข้อมูล |
|---|---:|---|
| `admins` | 3 รายการ | `admin` (หัวหน้าบรรณารักษ์), `librarian`, `staff01` (รหัสผ่านทดสอบ: `admin1234`) |
| `members` | 4 รายการ | `somchai`, `kanya`, `nattapong`, `pichaya` (รหัสผ่านทดสอบ: `123456`) |
| `books` | 8 รายการ | 6 เล่มสถานะ `available` (ว่าง) และ 2 เล่มสถานะ `borrowed` (ถูกยืมแล้ว) ครบ 6 หมวดหมู่ |
| `borrow_records` | 5 รายการ | คืนแล้ว 3 รายการ (`returned`) และกำลังยืมอยู่ 2 รายการ (`borrowed`, มี 1 รายการเกินกำหนดคืน) |

---

## 2.2 การเขียนโปรแกรมสำหรับอุปกรณ์เคลื่อนที่

### 2.2.1 เครื่องมือและ Framework ที่ใช้
- **Backend & Database:** Node.js v26 (`node:http`, `node:sqlite`, `node:crypto`) + ฐานข้อมูล SQLite (`data/library.db`)
- **Frontend Mobile-First Web App:** HTML5, CSS3 (Responsive Grid + Sticky Header + Mobile Bottom Navigation Bar), JavaScript (SPA) พร้อม `public/manifest.json`
- **UI/UX Design:** ใช้โทนสีเขียว `#00DC64`, พื้นหลังขาว `#FFFFFF`, แบนเนอร์สไลด์แนะนำด้านบน, แถบหมวดหมู่เลื่อนแนวนอน, การ์ดปกแนวตั้งอัตราส่วน `3:4` พร้อมภาพปก SVG เฉพาะหมวดหมู่ (`public/js/covers.js`) และตารางอันดับยอดนิยมตามสไตล์ `webtoons.com/th/`

### 2.2.2 – 2.2.14 การเชื่อมโยงหน้าจอและ API กับฐานข้อมูล

| ข้อ | ฟังก์ชันการทำงาน | Endpoint / ส่วนประกอบหน้าจอ |
|---|---|---|
| 2.2.2 | เชื่อมต่อฐานข้อมูล SQLite และจัดการ Transaction | `db/database.js` + `server.js` |
| 2.2.3 | หน้าจอหลัก (Home Page) สไตล์ Webtoon TH | `renderHomeView()` ใน `public/js/app.js` |
| 2.2.4 | การสมัครสมาชิกเพื่อใช้งานระบบ | `POST /api/auth/register` + `openRegisterModal()` |
| 2.2.5 | การเข้าสู่ระบบของสมาชิก | `POST /api/auth/login` + `openLoginModal()` |
| 2.2.6 | แสดงรายการหนังสือทั้งหมดจากฐานข้อมูล | `GET /api/books` + `renderHomeView()` / `renderCatalogView()` |
| 2.2.7 | แสดงสถานะหนังสือ (`ว่าง • ยืมได้` / `ถูกยืมแล้ว`) | ป้ายสถานะ `.wt-status-pill` บนการ์ดและหน้ารายละเอียด |
| 2.2.8 | หน้าจอการยืมหนังสือ | `POST /api/borrow` + `openBookModal()` |
| 2.2.9 | หน้าจอการคืนหนังสือ | `POST /api/return` + `renderMyBooksView()` |
| 2.2.10 | หน้าจอประวัติการยืมคืนหนังสือ | `GET /api/history` + `renderHistoryView()` |
| 2.2.11 | การเข้าสู่ระบบของผู้ดูแลระบบ | `POST /api/admin/login` + `renderAdminView()` |
| 2.2.12 | แสดงข้อมูลสมาชิก (ผู้ดูแลระบบ) | `GET /api/admin/members` + แท็บ `ข้อมูลสมาชิก` |
| 2.2.13 | การเพิ่มรายการหนังสือ (ผู้ดูแลระบบ) | `POST /api/admin/books` + แท็บ `+ เพิ่มรายการหนังสือ` |
| 2.2.14 | แสดงรายการหนังสือที่ถูกยืม (ผู้ดูแลระบบ) | `GET /api/admin/borrowed` + แท็บ `รายการหนังสือที่ถูกยืม` |

---

## 2.3 การตรวจสอบข้อผิดพลาดของโปรแกรม

### 2.3.1 การรันและทดสอบระบบ
- ทดสอบการทำงานของฐานข้อมูล SQLite ด้วย `node db/init.js`
- ทดสอบ API และ Transaction ทั้งระบบด้วย `node --test tests/api.test.js`
- ตรวจสอบไวยากรณ์ JavaScript ทุกไฟล์ด้วย `node --check` และตรวจสอบการให้บริการ Static + API routes ผ่าน HTTP

### 2.3.2 – 2.3.3 บันทึกข้อผิดพลาดที่พบ ประเภท และสาเหตุ

| ลำดับ | กรณีที่ตรวจสอบ | ประเภทข้อผิดพลาด | สาเหตุที่พบ |
|---:|---|---|---|
| 1 | คำสั่งสไตล์การ์ด `.wt-book-card` ใน `public/css/style.css` มีพร็อพเพอร์ตี้ `group: true;` | **Compile-time / Syntax Error** (CSS Invalid Property) | เผลอใส่คีย์เวิร์ดที่ไม่มีอยู่ในมาตรฐาน CSS3 |
| 2 | ช่องค้นหาสมาชิกในหน้าผู้ดูแลระบบ (`#adminMemberSearch`) ตอบสนองเฉพาะ event `change` | **Logic Error** (UX/Behavior) | บนเบราว์เซอร์มือถือบางรุ่นเมื่อผู้ใช้พิมพ์คำค้นหาและกดปุ่มค้นหาโดยตรง ไม่เกิด event `change` ทันที |
| 3 | การยืมหนังสือเล่มที่ถูกยืมไปแล้วพร้อมกัน หรือยิงซ้ำผ่าน API | **Logic Error (ป้องกันล่วงหน้า)** | หากไม่อ่านสถานะและอัปเดตใน SQLite Transaction (`BEGIN IMMEDIATE`) อาจเกิด Race Condition ให้ยืมซ้ำได้ |
| 4 | การกรอกข้อมูลสมัครสมาชิกหรือเพิ่มหนังสือไม่ครบถ้วน | **Runtime / Validation Case** | หากส่งค่าว่างไปยัง SQLite โดยตรงอาจเกิด Error Constraint `NOT NULL` หรือสถานะ HTTP 500 |

---

## 2.4 การแก้ไขข้อผิดพลาดของโปรแกรม

### 2.4.1 – 2.4.2 แนวทางและการแก้ไขคำสั่ง
1. **แก้ไข CSS (`public/css/style.css`):** ลบ `group: true;` ออกจาก `.wt-book-card` โดยไม่กระทบต่อการจัดวาง Grid หรือ Responsive บนมือถือ
2. **แก้ไข UX การค้นหาสมาชิกของแอดมิน (`public/js/app.js`):** เปลี่ยนจาก `<div ...>` เป็น `<form id="adminMemberSearchForm">` พร้อมปุ่ม `ค้นหา` เพื่อรองรับทั้งการกด Enter และกดปุ่มบนหน้าจอสัมผัสของอุปกรณ์เคลื่อนที่
3. **ใช้ SQLite Transaction (`server.js`):** ในเส้นทาง `POST /api/borrow` และ `POST /api/return` ใช้ `BEGIN IMMEDIATE ... COMMIT / ROLLBACK` ตรวจสอบ `book.status === 'available'` ก่อนอัปเดต หากถูกยืมแล้วระบบจะส่ง HTTP `409 Conflict` พร้อมข้อความแจ้งเตือนภาษาไทยทันที
4. **Input Validation (`server.js`):** ตรวจสอบค่าว่าง รูปแบบอีเมล ความยาวรหัสผ่าน วันที่กำหนดคืน และ ISBN ซ้ำก่อนบันทึกลงฐานข้อมูล โดยส่ง HTTP `400` / `409` อย่างเหมาะสม

### 2.4.3 ผลการทดสอบซ้ำหลังแก้ไข
- ตรวจสอบไวยากรณ์ JavaScript (`node --check`) ผ่านทุกไฟล์
- รันชุดทดสอบอัตโนมัติ `node --test tests/api.test.js` ครอบคลุมการสมัครสมาชิก เข้าสู่ระบบ แสดงรายการ/สถานะ การยืม การปฏิเสธการยืมซ้ำ (`409`) การคืน การดูประวัติ การป้องกันสิทธิ์แอดมิน (`403`) การเพิ่มหนังสือ และการดูข้อมูลสมาชิก/หนังสือที่ถูกยืม **ผ่าน 100%**
