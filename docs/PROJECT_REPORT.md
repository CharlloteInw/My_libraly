# เอกสารประกอบโครงงาน: การพัฒนาระบบการยืมคืนหนังสือบนอุปกรณ์เคลื่อนที่ (WEBBOOK)

> รูปแบบเว็บแอปพลิเคชัน Mobile-First Web App (Responsive + PWA Manifest) ออกแบบหน้าจอสไตล์ LINE WEBTOON Thailand (`https://www.webtoons.com/th/`)

---

## ตารางสรุปความครบถ้วนตามเกณฑ์การประเมิน (40 คะแนนเต็ม)

| หัวข้อ | รายการประเมิน | คะแนนเต็ม | จุดอ้างอิงในระบบ |
|---|---|---:|---|
| 2.1.1 | ออกแบบ ER-Diagram พร้อมกำหนด PK และ FK | 4 | หัวข้อ 2.1.1 ด้านล่าง |
| 2.1.2 | สร้างฐานข้อมูล ≥ 3 ตาราง กำหนด PK, ชนิดข้อมูล และความกว้างเหมาะสม | 4 | [schema.sql](file:///c:/My_libraly/db/schema.sql) (4 ตาราง, `VARCHAR(...)` + `CHECK`) |
| 2.1.3 | เตรียมข้อมูลตัวอย่าง ≥ 3 รายการต่อตาราง | 2 | [database.js](file:///c:/My_libraly/db/database.js) (`admins` 3, `members` 4, `books` 8, `borrow_records` 5) |
| 2.2.1 | เชื่อมต่อฐานข้อมูลครบทุกตาราง | 2 | [server.js](file:///c:/My_libraly/server.js) + [database.js](file:///c:/My_libraly/db/database.js) |
| 2.2.2 | สร้างหน้าจอหลัก (Home Page) สวยงาม | 1 | `renderHomeView()` ใน [app.js](file:///c:/My_libraly/public/js/app.js) |
| 2.2.3 | การสมัครสมาชิกและบันทึกลงฐานข้อมูล | 1 | `openRegisterModal()` + `POST /api/auth/register` |
| 2.2.4 | การเข้าสู่ระบบของสมาชิก | 1 | `openLoginModal()` + `POST /api/auth/login` |
| 2.2.5 | แสดงรายการหนังสือทั้งหมดจากฐานข้อมูล | 2 | `GET /api/books` + หน้าหลัก/หมวดหมู่ |
| 2.2.6 | แสดงสถานะหนังสือ (ว่าง / ถูกยืม) | 2 | ป้ายสถานะ `ว่าง • ยืมได้` / `ถูกยืมแล้ว` บนการ์ดและหน้ารายละเอียด |
| 2.2.7 | หน้าจอการยืมหนังสือและบันทึกลงฐานข้อมูล | 2 | `openBookModal()` (`หน้าจอการยืมหนังสือ`) + `POST /api/borrow` |
| 2.2.8 | หน้าจอการคืนหนังสือและบันทึกลงฐานข้อมูล | 2 | `renderMyBooksView()` + `POST /api/return` |
| 2.2.9 | หน้าจอประวัติการยืมคืนหนังสือ | 2 | `renderHistoryView()` + `GET /api/history` |
| 2.2.10 | การเข้าสู่ระบบของผู้ดูแลระบบ | 1 | `renderAdminView()` + `POST /api/admin/login` |
| 2.2.11 | แสดงข้อมูลสมาชิก (ผู้ดูแลระบบ) | 1 | แท็บ `ข้อมูลสมาชิก` + `GET /api/admin/members` |
| 2.2.12 | การเพิ่มรายการหนังสือ (ผู้ดูแลระบบ) | 1 | แท็บ `+ เพิ่มรายการหนังสือ` + `POST /api/admin/books` |
| 2.2.13 | แสดงรายการหนังสือที่ถูกยืม (ผู้ดูแลระบบ) | 2 | แท็บ `รายการหนังสือที่ถูกยืม` + `GET /api/admin/borrowed` |
| 2.3.1 | ทดสอบทุกฟังก์ชันและตรวจพบข้อผิดพลาด | 2 | [api.test.js](file:///c:/My_libraly/tests/api.test.js) + หัวข้อ 2.3 ด้านล่าง |
| 2.3.2 | จดบันทึกข้อผิดพลาด ประเภท และสาเหตุ | 3 | ตารางบันทึกข้อผิดพลาด หัวข้อ 2.3.2 |
| 2.4.1 | แก้ไขคำสั่งที่ส่งผลให้เกิดข้อผิดพลาด | 3 | หัวข้อ 2.4.1 ด้านล่าง |
| 2.4.2 | ทดสอบซ้ำหลังแก้ไขเพื่อยืนยันความถูกต้อง | 2 | หัวข้อ 2.4.2 (`node --test tests/api.test.js` ผ่าน 100%) |

---

## 2.1 การสร้างฐานข้อมูลสำหรับเขียนโปรแกรมบนอุปกรณ์เคลื่อนที่

### 2.1.1 การออกแบบ ER-Diagram (Entity Relationship Diagram)

```mermaid
erDiagram
    ADMINS ||--o{ BOOKS : "เพิ่มรายการหนังสือ (added_by_admin_id)"
    MEMBERS ||--o{ BORROW_RECORDS : "ยืมหนังสือ (member_id)"
    BOOKS ||--o{ BORROW_RECORDS : "รายการยืมคืน (book_id)"

    ADMINS {
        INTEGER admin_id PK
        VARCHAR_30 username UK
        VARCHAR_200 password_hash
        VARCHAR_100 full_name
        VARCHAR_60 role
        VARCHAR_25 created_at
    }

    MEMBERS {
        INTEGER member_id PK
        VARCHAR_30 username UK
        VARCHAR_200 password_hash
        VARCHAR_100 full_name
        VARCHAR_120 email UK
        VARCHAR_20 phone
        VARCHAR_16 avatar_color
        VARCHAR_25 created_at
    }

    BOOKS {
        INTEGER book_id PK
        VARCHAR_20 isbn UK
        VARCHAR_150 title
        VARCHAR_100 author
        VARCHAR_40 category
        TEXT description
        VARCHAR_20 cover_theme
        VARCHAR_20 cover_badge
        VARCHAR_15 status
        INTEGER borrow_count
        INTEGER added_by_admin_id FK
        VARCHAR_25 created_at
    }

    BORROW_RECORDS {
        INTEGER record_id PK
        INTEGER member_id FK
        INTEGER book_id FK
        VARCHAR_10 borrow_date
        VARCHAR_10 due_date
        VARCHAR_10 return_date
        VARCHAR_15 record_status
        VARCHAR_255 note
    }
```

### 2.1.2 โครงสร้างฐานข้อมูล ชนิดข้อมูล และความกว้างของฟิลด์ (`db/schema.sql`)
เปิดใช้งาน `PRAGMA foreign_keys = ON;` พร้อมกำหนด Primary Key, Foreign Key, ชนิดข้อมูล และความกว้างที่เหมาะสม (`VARCHAR(n)` และ `CHECK (length(...) <= n)`):

- **`members`**: `member_id` (`INTEGER PK`), `username` (`VARCHAR(30) UNIQUE`), `password_hash` (`VARCHAR(200)`), `full_name` (`VARCHAR(100)`), `email` (`VARCHAR(120) UNIQUE`), `phone` (`VARCHAR(20)`), `avatar_color` (`VARCHAR(16)`), `created_at` (`VARCHAR(25)`)
- **`admins`**: `admin_id` (`INTEGER PK`), `username` (`VARCHAR(30) UNIQUE`), `password_hash` (`VARCHAR(200)`), `full_name` (`VARCHAR(100)`), `role` (`VARCHAR(60)`), `created_at` (`VARCHAR(25)`)
- **`books`**: `book_id` (`INTEGER PK`), `isbn` (`VARCHAR(20) UNIQUE`), `title` (`VARCHAR(150)`), `author` (`VARCHAR(100)`), `category` (`VARCHAR(40)`), `description` (`TEXT`), `cover_theme` (`VARCHAR(20)`), `cover_badge` (`VARCHAR(20)`), `status` (`VARCHAR(15)` `'available'|'borrowed'`), `borrow_count` (`INTEGER`), `added_by_admin_id` (`INTEGER FK`), `created_at` (`VARCHAR(25)`)
- **`borrow_records`**: `record_id` (`INTEGER PK`), `member_id` (`INTEGER FK`), `book_id` (`INTEGER FK`), `borrow_date` (`VARCHAR(10)`), `due_date` (`VARCHAR(10)`), `return_date` (`VARCHAR(10)`), `record_status` (`VARCHAR(15)` `'borrowed'|'returned'`), `note` (`VARCHAR(255)`)

### 2.1.3 ข้อมูลตัวอย่างในตารางข้อมูล (≥ 3 รายการต่อตาราง)
- **`admins`**: 3 รายการ (`admin`, `librarian`, `staff01`)
- **`members`**: 4 รายการ (`somchai`, `kanya`, `nattapong`, `pichaya`)
- **`books`**: 8 รายการ (สถานะ `available` 6 เล่ม และ `borrowed` 2 เล่ม)
- **`borrow_records`**: 5 รายการ (สถานะ `returned` 3 รายการ และ `borrowed` 2 รายการ)

---

## 2.3 การตรวจสอบข้อผิดพลาดของโปรแกรม

### 2.3.1 การทดสอบฟังก์ชันของระบบ
ดำเนินการทดสอบครบทุกฟังก์ชัน ได้แก่ การสร้างและรีเซ็ตฐานข้อมูล (`node db/init.js --reset`), การตรวจสอบไวยากรณ์ (`node --check`), การรันชุดทดสอบ API และกรณีทดสอบเชิงลบ (`tests/api.test.js`) เช่น การกรอกข้อมูลไม่ครบ การยืมหนังสือที่ถูกยืมไปแล้ว การยืมวันที่ย้อนหลัง การคืนหนังสือซ้ำ และการเข้าถึงสิทธิ์แอดมินโดยไม่ได้รับอนุญาต

### 2.3.2 บันทึกข้อผิดพลาดที่พบ ประเภท และสาเหตุ

| ลำดับ | อาการ / ข้อผิดพลาดที่ตรวจพบ | ประเภทข้อผิดพลาด | สาเหตุของข้อผิดพลาด |
|---:|---|---|---|
| 1 | คำสั่ง `fs.unlinkSync(DEFAULT_DB_PATH)` ใน `db/init.js --reset` เกิด Error `EBUSY: resource busy or locked` บน Windows | **Runtime Error** | ไฟล์ `data/library.db` อาจถูกเปิดค้างไว้โดยตัวจัดการฐานข้อมูลหรือ Process อื่น ทำให้ลบไฟล์โดยตรงไม่ได้ |
| 2 | คลาส `.wt-book-card` ใน `public/css/style.css` มีพร็อพเพอร์ตี้ `group: true;` | **Compile-time / Syntax Error** (CSS Invalid Property) | ระบุคีย์เวิร์ดที่ไม่มีอยู่ในมาตรฐาน CSS3 |
| 3 | เมื่อเลือกกรองหมวดหมู่หนังสือในหน้าหลัก แบนเนอร์สไลด์ (Hero Carousel) และอันดับยอดนิยมลดจำนวนตามตัวกรองไปด้วย | **Logic Error** | ฟังก์ชัน `renderHomeView()` ใช้ `state.books` ชุดเดียวกับตารางแสดงผลที่ผ่านการกรองแล้ว แทนที่จะแยก `state.allBooks` ไว้แสดงแบนเนอร์และอันดับรวม |
| 4 | ช่องค้นหาสมาชิกหน้าผู้ดูแลระบบ (`#adminMemberSearch`) ไม่ค้นหาเมื่อกดปุ่มบนมือถือบางรุ่น | **Logic Error** | ผูก Event เฉพาะ `change` โดยไม่มี `<form>` และปุ่มส่งคำค้นหา `submit` |

---

## 2.4 การแก้ไขข้อผิดพลาดของโปรแกรม

### 2.4.1 การแก้ไขคำสั่งที่ส่งผลให้เกิดข้อผิดพลาด
1. **แก้ `EBUSY` ใน `db/init.js`:** เปลี่ยนจากการลบไฟล์ `.db` ด้วย `fs.unlinkSync` เป็นการรันคำสั่ง SQL `DROP TABLE IF EXISTS ...` ภายใน SQLite แล้วสร้างตารางและข้อมูลตัวอย่างใหม่ ซึ่งทำงานได้ทันทีโดยไม่ติดล็อกไฟล์ของระบบปฏิบัติการ
2. **แก้ CSS Syntax ใน `public/css/style.css`:** ลบ `group: true;` ออกจาก `.wt-book-card` และเพิ่มป้าย `.wt-book-cta` ให้แสดงปุ่มสถานะ `ยืมหนังสือเล่มนี้` / `ถูกยืมแล้ว` อย่างชัดเจนบนทุกการ์ด
3. **แก้ Logic Error ใน `public/js/app.js`:** เพิ่ม `state.allBooks` ให้ `renderHomeView()` ใช้แสดง Hero Carousel และอันดับยอดนิยมคงเดิมตลอดเวลา ขณะที่กรองรายการใน Grid ด้วย `state.books` และปรับการแสดงผลเมื่อล็อกอินในสิทธิ์ผู้ดูแลระบบให้แจ้งเตือนสลับบัญชีสมาชิกได้ชัดเจน
4. **แก้ UX ค้นหาสมาชิกใน `public/js/app.js`:** เปลี่ยนเป็น `<form id="adminMemberSearchForm">` พร้อมปุ่ม `ค้นหา`

### 2.4.2 ผลการทดสอบซ้ำหลังแก้ไข
- `node db/init.js --reset` สร้างตารางใหม่และใส่ข้อมูลตัวอย่างสำเร็จ (`{ admins: 3, members: 4, books: 8, borrow_records: 5 }`)
- `node --check` ผ่านทุกไฟล์ JavaScript
- `node --test tests/api.test.js` ทดสอบซ้ำทั้งส่วน Schema (2.1) และฟังก์ชันการทำงาน + กรณีข้อผิดพลาดทั้งหมด (2.2 – 2.4) **ผ่านครบทุกเคส (0 Failures)**
