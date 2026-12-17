PRAGMA foreign_keys = ON;

-- 1. ตารางข้อมูลสมาชิก (Members)
CREATE TABLE IF NOT EXISTS members (
  member_id INTEGER PRIMARY KEY AUTOINCREMENT,
  username VARCHAR(30) NOT NULL UNIQUE CHECK (length(username) BETWEEN 3 AND 30),
  password_hash VARCHAR(200) NOT NULL,
  full_name VARCHAR(100) NOT NULL CHECK (length(full_name) <= 100),
  email VARCHAR(120) NOT NULL UNIQUE CHECK (length(email) <= 120),
  phone VARCHAR(20) NOT NULL CHECK (length(phone) <= 20),
  avatar_color VARCHAR(16) NOT NULL DEFAULT '#00DC64',
  created_at VARCHAR(25) NOT NULL DEFAULT (datetime('now', 'localtime'))
);

-- 2. ตารางข้อมูลผู้ดูแลระบบ (Admins)
CREATE TABLE IF NOT EXISTS admins (
  admin_id INTEGER PRIMARY KEY AUTOINCREMENT,
  username VARCHAR(30) NOT NULL UNIQUE CHECK (length(username) BETWEEN 3 AND 30),
  password_hash VARCHAR(200) NOT NULL,
  full_name VARCHAR(100) NOT NULL CHECK (length(full_name) <= 100),
  role VARCHAR(60) NOT NULL DEFAULT 'ผู้ดูแลระบบห้องสมุด',
  created_at VARCHAR(25) NOT NULL DEFAULT (datetime('now', 'localtime'))
);

-- 3. ตารางข้อมูลหนังสือ (Books)
CREATE TABLE IF NOT EXISTS books (
  book_id INTEGER PRIMARY KEY AUTOINCREMENT,
  isbn VARCHAR(20) NOT NULL UNIQUE CHECK (length(isbn) <= 20),
  title VARCHAR(150) NOT NULL CHECK (length(title) <= 150),
  author VARCHAR(100) NOT NULL CHECK (length(author) <= 100),
  category VARCHAR(40) NOT NULL CHECK (length(category) <= 40),
  description TEXT NOT NULL,
  cover_theme VARCHAR(20) NOT NULL DEFAULT 'emerald',
  cover_badge VARCHAR(20) NOT NULL DEFAULT 'NEW',
  status VARCHAR(15) NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'borrowed')),
  borrow_count INTEGER NOT NULL DEFAULT 0,
  added_by_admin_id INTEGER,
  created_at VARCHAR(25) NOT NULL DEFAULT (datetime('now', 'localtime')),
  FOREIGN KEY (added_by_admin_id) REFERENCES admins(admin_id) ON DELETE SET NULL
);

-- 4. ตารางประวัติการยืมคืนหนังสือ (Borrow Records)
CREATE TABLE IF NOT EXISTS borrow_records (
  record_id INTEGER PRIMARY KEY AUTOINCREMENT,
  member_id INTEGER NOT NULL,
  book_id INTEGER NOT NULL,
  borrow_date VARCHAR(10) NOT NULL,
  due_date VARCHAR(10) NOT NULL,
  return_date VARCHAR(10),
  record_status VARCHAR(15) NOT NULL DEFAULT 'borrowed' CHECK (record_status IN ('borrowed', 'returned')),
  note VARCHAR(255) NOT NULL DEFAULT '',
  FOREIGN KEY (member_id) REFERENCES members(member_id) ON DELETE CASCADE,
  FOREIGN KEY (book_id) REFERENCES books(book_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_books_status ON books(status);
CREATE INDEX IF NOT EXISTS idx_books_category ON books(category);
CREATE INDEX IF NOT EXISTS idx_borrow_member ON borrow_records(member_id);
CREATE INDEX IF NOT EXISTS idx_borrow_book ON borrow_records(book_id);
CREATE INDEX IF NOT EXISTS idx_borrow_status ON borrow_records(record_status);
