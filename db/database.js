const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const SCHEMA_PATH = path.join(__dirname, 'schema.sql');
const DEFAULT_DB_PATH = path.join(__dirname, '..', 'data', 'library.db');

/**
 * Hash a plaintext password with a random 16-byte salt using scrypt.
 */
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

/**
 * Verify a plaintext password against a stored salt:hash string.
 */
function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

/**
 * Open (or create) SQLite database and ensure schema is applied.
 */
function openDatabase(dbPath = DEFAULT_DB_PATH) {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  const schemaSql = fs.readFileSync(SCHEMA_PATH, 'utf8');
  db.exec(schemaSql);
  return db;
}

/**
 * Seed sample data (>= 3 rows per table) if the database has no books or members yet.
 */
function seedSampleData(db) {
  const memberCount = db.prepare('SELECT COUNT(*) AS count FROM members').get().count;
  const bookCount = db.prepare('SELECT COUNT(*) AS count FROM books').get().count;
  if (memberCount > 0 || bookCount > 0) {
    return false;
  }

  db.exec('BEGIN IMMEDIATE;');
  try {
    const insertAdmin = db.prepare(`
      INSERT INTO admins (username, password_hash, full_name, role)
      VALUES (?, ?, ?, ?)
    `);
    const admin1 = insertAdmin.run('admin', hashPassword('admin1234'), 'อ.ศิริพร ใจดี', 'หัวหน้าบรรณารักษ์');
    insertAdmin.run('librarian', hashPassword('admin1234'), 'นายธนกฤต รักการอ่าน', 'เจ้าหน้าที่ดูแลระบบ');
    insertAdmin.run('staff01', hashPassword('admin1234'), 'นางสาวพิมพ์ชนก สว่างจิต', 'ผู้ช่วยบรรณารักษ์');

    const insertMember = db.prepare(`
      INSERT INTO members (username, password_hash, full_name, email, phone, avatar_color)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    const m1 = insertMember.run('somchai', hashPassword('123456'), 'สมชาย ใจกล้า', 'somchai@example.com', '081-234-5678', '#00DC64');
    const m2 = insertMember.run('kanya', hashPassword('123456'), 'กัญญา น่ารัก', 'kanya@example.com', '082-345-6789', '#3B82F6');
    const m3 = insertMember.run('nattapong', hashPassword('123456'), 'ณัฐพงษ์ พัฒนา', 'nattapong@example.com', '083-456-7890', '#F59E0B');
    const m4 = insertMember.run('pichaya', hashPassword('123456'), 'พิชญา วรรณศิลป์', 'pichaya@example.com', '084-567-8901', '#EC4899');

    const insertBook = db.prepare(`
      INSERT INTO books (
        isbn, title, author, category, description,
        cover_theme, cover_badge, status, borrow_count, added_by_admin_id
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const adminId = Number(admin1.lastInsertRowid);
    const b1 = insertBook.run(
      '978-616-0001-01',
      'ตำนานผู้กล้าแห่งหอคอยมรกต',
      'คีตะ นภากาศ',
      'แฟนตาซี',
      'การผจญภัยของนักอ่านหนุ่มที่หลุดเข้าไปในหอคอยหนังสือต้องห้าม และต้องไขปริศนาในแต่ละชั้นเพื่อกลับสู่โลกจริง',
      'emerald',
      'HOT',
      'available',
      48,
      adminId
    );
    const b2 = insertBook.run(
      '978-616-0001-02',
      'รักนี้ที่ห้องสมุดชั้นสี่',
      'ลลิตา ดวงจันทร์',
      'โรแมนติก',
      'เรื่องราวอบอุ่นหัวใจระหว่างนักศึกษาสถาปัตย์และบรรณารักษ์ฝึกหัด ที่เริ่มต้นจากโน้ตลับในหนังสือเล่มโปรด',
      'rose',
      'แนะนำ',
      'borrowed',
      62,
      adminId
    );
    const b3 = insertBook.run(
      '978-616-0001-03',
      'คู่มือพัฒนาเว็บและโมบายแอปยุคใหม่',
      'ดร.กิตติพงศ์ โค้ดดี',
      'เทคโนโลยี',
      'ปูพื้นฐานการออกแบบ UI/UX สำหรับสมาร์ตโฟน พร้อมโครงสร้างฐานข้อมูล SQLite และ REST API แบบจับมือทำ',
      'cobalt',
      'UP',
      'available',
      39,
      adminId
    );
    const b4 = insertBook.run(
      '978-616-0001-04',
      'คืนหลอนในตึกเก่า 23:59 น.',
      'ภาคิน เงาจันทร์',
      'ระทึกขวัญ',
      'บันทึกการสืบสวนเหตุการณ์ประหลาดในโรงเรียนประจำ เมื่อสมุดยืมคืนเก่าแก่ปรากฏชื่อของผู้ที่หายสาบสูญ',
      'obsidian',
      'HOT',
      'borrowed',
      55,
      adminId
    );
    const b5 = insertBook.run(
      '978-616-0001-05',
      'Atomic Habits ฉบับอ่านง่ายสไตล์การ์ตูน',
      'เจมส์ เคลียร์ (เรียบเรียง)',
      'พัฒนาตนเอง',
      'เปลี่ยนนิสัยเล็ก ๆ เพียงวันละ 1% เพื่อสร้างผลลัพธ์ที่ยิ่งใหญ่ พร้อมภาพประกอบเข้าใจง่ายเหมาะกับการอ่านบนมือถือ',
      'amber',
      'แนะนำ',
      'available',
      74,
      adminId
    );
    const b6 = insertBook.run(
      '978-616-0001-06',
      'อัลกอริทึมสนุกคิด พิชิตโจทย์',
      'วริศรา ตรรกะ',
      'การ์ตูนความรู้',
      'เรียนรู้โครงสร้างข้อมูล การเรียงลำดับ และตรรกะโปรแกรมมิ่งผ่านการ์ตูนช่องสี่สีที่อ่านเพลินทุกวัย',
      'violet',
      'NEW',
      'available',
      31,
      adminId
    );
    const b7 = insertBook.run(
      '978-616-0001-07',
      'เกิดใหม่เป็นเจ้าหญิงร้านหนังสือ',
      'มินตรา แสงดาว',
      'แฟนตาซี',
      'เมื่อพนักงานออฟฟิศตื่นขึ้นมาในโลกต่างมิติพร้อมระบบร้านหนังสือเวทมนตร์ เธอจึงต้องสร้างอาณาจักรแห่งความรู้',
      'teal',
      'UP',
      'available',
      44,
      adminId
    );
    const b8 = insertBook.run(
      '978-616-0001-08',
      'กาแฟอุ่นกับวันฝนพรำ',
      'อัญชลี สายฝน',
      'โรแมนติก',
      'รวมเรื่องสั้นละมุนใจในร้านกาแฟเล็ก ๆ ริมทางรถไฟ ที่หนังสือหนึ่งเล่มเปลี่ยนชีวิตผู้คนให้กลับมาพบกันอีกครั้ง',
      'sunset',
      'NEW',
      'available',
      27,
      adminId
    );

    const insertRecord = db.prepare(`
      INSERT INTO borrow_records (member_id, book_id, borrow_date, due_date, return_date, record_status, note)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    const today = new Date();
    const fmt = (offsetDays) => {
      const d = new Date(today.getTime() + offsetDays * 86400000);
      return d.toISOString().slice(0, 10);
    };

    // 3 ประวัติที่คืนแล้ว (Returned)
    insertRecord.run(Number(m1.lastInsertRowid), Number(b1.lastInsertRowid), fmt(-20), fmt(-13), fmt(-14), 'returned', 'คืนตรงเวลา สภาพสมบูรณ์');
    insertRecord.run(Number(m3.lastInsertRowid), Number(b3.lastInsertRowid), fmt(-15), fmt(-8), fmt(-9), 'returned', 'ยืมศึกษาโครงงาน');
    insertRecord.run(Number(m4.lastInsertRowid), Number(b5.lastInsertRowid), fmt(-10), fmt(-3), fmt(-4), 'returned', 'คืนเรียบร้อย');

    // 2 รายการที่กำลังยืมอยู่ (Active Borrowed — ตรงกับ status = 'borrowed' ของ b2 และ b4)
    insertRecord.run(Number(m2.lastInsertRowid), Number(b2.lastInsertRowid), fmt(-3), fmt(4), null, 'borrowed', 'ยืมอ่านช่วงสุดสัปดาห์');
    insertRecord.run(Number(m1.lastInsertRowid), Number(b4.lastInsertRowid), fmt(-9), fmt(-2), null, 'borrowed', 'เลยกำหนดคืน 2 วัน (ตัวอย่างแจ้งเตือน)');

    db.exec('COMMIT;');
    return true;
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}

module.exports = {
  DEFAULT_DB_PATH,
  hashPassword,
  verifyPassword,
  openDatabase,
  seedSampleData,
};
