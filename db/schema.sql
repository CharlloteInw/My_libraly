PRAGMA foreign_keys = ON;

-- 1. ตารางข้อมูลสมาชิก (Members)
CREATE TABLE IF NOT EXISTS members (
  member_id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  phone TEXT NOT NULL,
  avatar_color TEXT NOT NULL DEFAULT '#00DC64',
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

-- 2. ตารางข้อมูลผู้ดูแลระบบ (Admins)
CREATE TABLE IF NOT EXISTS admins (
  admin_id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'ผู้ดูแลระบบห้องสมุด',
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

-- 3. ตารางข้อมูลหนังสือ (Books)
CREATE TABLE IF NOT EXISTS books (
  book_id INTEGER PRIMARY KEY AUTOINCREMENT,
  isbn TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  author TEXT NOT NULL,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  cover_theme TEXT NOT NULL DEFAULT 'emerald',
  cover_badge TEXT NOT NULL DEFAULT 'NEW',
  status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'borrowed')),
  borrow_count INTEGER NOT NULL DEFAULT 0,
  added_by_admin_id INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  FOREIGN KEY (added_by_admin_id) REFERENCES admins(admin_id) ON DELETE SET NULL
);

-- 4. ตารางประวัติการยืมคืนหนังสือ (Borrow Records)
CREATE TABLE IF NOT EXISTS borrow_records (
  record_id INTEGER PRIMARY KEY AUTOINCREMENT,
  member_id INTEGER NOT NULL,
  book_id INTEGER NOT NULL,
  borrow_date TEXT NOT NULL,
  due_date TEXT NOT NULL,
  return_date TEXT,
  record_status TEXT NOT NULL DEFAULT 'borrowed' CHECK (record_status IN ('borrowed', 'returned')),
  note TEXT NOT NULL DEFAULT '',
  FOREIGN KEY (member_id) REFERENCES members(member_id) ON DELETE CASCADE,
  FOREIGN KEY (book_id) REFERENCES books(book_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_books_status ON books(status);
CREATE INDEX IF NOT EXISTS idx_books_category ON books(category);
CREATE INDEX IF NOT EXISTS idx_borrow_member ON borrow_records(member_id);
CREATE INDEX IF NOT EXISTS idx_borrow_book ON borrow_records(book_id);
CREATE INDEX IF NOT EXISTS idx_borrow_status ON borrow_records(record_status);
