const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { URL } = require('node:url');
const {
  DEFAULT_DB_PATH,
  hashPassword,
  verifyPassword,
  openDatabase,
  seedSampleData,
} = require('./db/database');

const PUBLIC_DIR = path.join(__dirname, 'public');
const TOKEN_SECRET = process.env.APP_SECRET || 'webbook-mobile-library-secret-2026';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
};

function signToken(payload) {
  const data = {
    ...payload,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7, // 7 days
  };
  const encoded = Buffer.from(JSON.stringify(data), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [encoded, sig] = token.split('.');
  const expectedSig = crypto.createHmac('sha256', TOKEN_SECRET).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const data = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!data.exp || data.exp < Date.now()) return null;
    return data;
  } catch {
    return null;
  }
}

function extractToken(req) {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  const cookieHeader = req.headers.cookie || '';
  for (const part of cookieHeader.split(';')) {
    const [k, ...rest] = part.trim().split('=');
    if (k === 'webbook_token') {
      return decodeURIComponent(rest.join('='));
    }
  }
  return null;
}

function sendJson(res, statusCode, body) {
  const json = JSON.stringify(body);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(json);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 1024 * 1024) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      raw += chunk.toString('utf8');
    });
    req.on('end', () => {
      if (!raw.trim()) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('INVALID_JSON'));
      }
    });
    req.on('error', reject);
  });
}

function todayIsoDate(offsetDays = 0) {
  const d = new Date(Date.now() + offsetDays * 86400000);
  return d.toISOString().slice(0, 10);
}

function cleanText(val) {
  return typeof val === 'string' ? val.trim() : '';
}

function isValidDateString(str) {
  return /^\d{4}-\d{2}-\d{2}$/.test(str) && !Number.isNaN(Date.parse(str));
}

function createServer(options = {}) {
  const dbPath = options.dbPath || DEFAULT_DB_PATH;
  const db = openDatabase(dbPath);
  if (options.seed !== false) {
    seedSampleData(db);
  }

  function getAuthUser(req) {
    const token = extractToken(req);
    const decoded = verifyToken(token);
    if (!decoded) return null;

    if (decoded.role === 'member') {
      const member = db
        .prepare(
          'SELECT member_id, username, full_name, email, phone, avatar_color, created_at FROM members WHERE member_id = ?'
        )
        .get(decoded.id);
      if (!member) return null;
      return { role: 'member', ...member };
    }
    if (decoded.role === 'admin') {
      const admin = db
        .prepare('SELECT admin_id, username, full_name, role AS admin_title, created_at FROM admins WHERE admin_id = ?')
        .get(decoded.id);
      if (!admin) return null;
      return { role: 'admin', ...admin };
    }
    return null;
  }

  function serveStatic(req, res, pathname) {
    const safePath = pathname === '/' ? '/index.html' : pathname;
    const normalized = path.normalize(safePath).replace(/^(\.\.[/\\])+/, '');
    let filePath = path.join(PUBLIC_DIR, normalized);

    if (!filePath.startsWith(PUBLIC_DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      filePath = path.join(PUBLIC_DIR, 'index.html');
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    const content = fs.readFileSync(filePath);
    res.writeHead(200, { 'Content-Type': contentType });
    res.end(content);
  }

  const server = http.createServer(async (req, res) => {
    const reqUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = reqUrl.pathname;
    const method = req.method.toUpperCase();

    try {
      // Static files for non-API routes
      if (!pathname.startsWith('/api/')) {
        if (method !== 'GET' && method !== 'HEAD') {
          sendJson(res, 405, { error: 'Method not allowed' });
          return;
        }
        serveStatic(req, res, pathname);
        return;
      }

      // Health check
      if (method === 'GET' && pathname === '/api/health') {
        sendJson(res, 200, { status: 'ok', database: 'sqlite', timestamp: new Date().toISOString() });
        return;
      }

      // Auth: current user
      if (method === 'GET' && pathname === '/api/auth/me') {
        const user = getAuthUser(req);
        sendJson(res, 200, { user });
        return;
      }

      // 2.2.4 สมัครสมาชิก (Register)
      if (method === 'POST' && pathname === '/api/auth/register') {
        const body = await readJsonBody(req);
        const username = cleanText(body.username).toLowerCase();
        const password = cleanText(body.password);
        const fullName = cleanText(body.full_name);
        const email = cleanText(body.email).toLowerCase();
        const phone = cleanText(body.phone);

        if (!username || !password || !fullName || !email || !phone) {
          sendJson(res, 400, { error: 'กรุณากรอกข้อมูลให้ครบทุกช่อง (ชื่อผู้ใช้, รหัสผ่าน, ชื่อ-นามสกุล, อีเมล, เบอร์โทร)' });
          return;
        }
        if (username.length < 3 || !/^[a-z0-9_]+$/.test(username)) {
          sendJson(res, 400, { error: 'ชื่อผู้ใช้ต้องมีอย่างน้อย 3 ตัวอักษร (ภาษาอังกฤษ ตัวเลข หรือ _)' });
          return;
        }
        if (password.length < 6) {
          sendJson(res, 400, { error: 'รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร' });
          return;
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          sendJson(res, 400, { error: 'รูปแบบอีเมลไม่ถูกต้อง' });
          return;
        }

        const existing = db
          .prepare('SELECT member_id FROM members WHERE username = ? OR email = ?')
          .get(username, email);
        if (existing) {
          sendJson(res, 409, { error: 'ชื่อผู้ใช้หรืออีเมลนี้ถูกใช้งานแล้ว' });
          return;
        }

        const palette = ['#00DC64', '#3B82F6', '#F59E0B', '#EC4899', '#8B5CF6', '#10B981'];
        const avatarColor = palette[Math.floor(Math.random() * palette.length)];
        const result = db
          .prepare(
            'INSERT INTO members (username, password_hash, full_name, email, phone, avatar_color) VALUES (?, ?, ?, ?, ?, ?)'
          )
          .run(username, hashPassword(password), fullName, email, phone, avatarColor);

        const memberId = Number(result.lastInsertRowid);
        const member = db
          .prepare(
            'SELECT member_id, username, full_name, email, phone, avatar_color, created_at FROM members WHERE member_id = ?'
          )
          .get(memberId);
        const user = { role: 'member', ...member };
        const token = signToken({ role: 'member', id: memberId, username });

        sendJson(res, 201, { message: 'สมัครสมาชิกสำเร็จ', token, user });
        return;
      }

      // 2.2.5 เข้าสู่ระบบสมาชิก (Member Login)
      if (method === 'POST' && pathname === '/api/auth/login') {
        const body = await readJsonBody(req);
        const username = cleanText(body.username).toLowerCase();
        const password = cleanText(body.password);

        if (!username || !password) {
          sendJson(res, 400, { error: 'กรุณากรอกชื่อผู้ใช้และรหัสผ่าน' });
          return;
        }

        const row = db.prepare('SELECT * FROM members WHERE username = ?').get(username);
        if (!row || !verifyPassword(password, row.password_hash)) {
          sendJson(res, 401, { error: 'ชื่อผู้ใช้หรือรหัสผ่านสมาชิกไม่ถูกต้อง' });
          return;
        }

        const { password_hash, ...safeMember } = row;
        const user = { role: 'member', ...safeMember };
        const token = signToken({ role: 'member', id: row.member_id, username: row.username });
        sendJson(res, 200, { message: 'เข้าสู่ระบบสำเร็จ', token, user });
        return;
      }

      // 2.2.11 เข้าสู่ระบบผู้ดูแลระบบ (Admin Login)
      if (method === 'POST' && pathname === '/api/admin/login') {
        const body = await readJsonBody(req);
        const username = cleanText(body.username).toLowerCase();
        const password = cleanText(body.password);

        if (!username || !password) {
          sendJson(res, 400, { error: 'กรุณากรอกชื่อผู้ใช้และรหัสผ่านผู้ดูแลระบบ' });
          return;
        }

        const row = db.prepare('SELECT * FROM admins WHERE username = ?').get(username);
        if (!row || !verifyPassword(password, row.password_hash)) {
          sendJson(res, 401, { error: 'ชื่อผู้ใช้หรือรหัสผ่านผู้ดูแลระบบไม่ถูกต้อง' });
          return;
        }

        const { password_hash, role: adminTitle, ...safeAdmin } = row;
        const user = { role: 'admin', admin_title: adminTitle, ...safeAdmin };
        const token = signToken({ role: 'admin', id: row.admin_id, username: row.username });
        sendJson(res, 200, { message: 'เข้าสู่ระบบผู้ดูแลระบบสำเร็จ', token, user });
        return;
      }

      // 2.2.6 & 2.2.7 แสดงรายการหนังสือทั้งหมดและสถานะ
      if (method === 'GET' && pathname === '/api/books') {
        const category = cleanText(reqUrl.searchParams.get('category'));
        const status = cleanText(reqUrl.searchParams.get('status'));
        const q = cleanText(reqUrl.searchParams.get('q'));
        const sort = cleanText(reqUrl.searchParams.get('sort'));

        const conditions = [];
        const params = [];

        if (category && category !== 'ทั้งหมด') {
          conditions.push('b.category = ?');
          params.push(category);
        }
        if (status === 'available' || status === 'borrowed') {
          conditions.push('b.status = ?');
          params.push(status);
        }
        if (q) {
          conditions.push('(b.title LIKE ? OR b.author LIKE ? OR b.isbn LIKE ? OR b.category LIKE ?)');
          const like = `%${q}%`;
          params.push(like, like, like, like);
        }

        const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
        const orderClause =
          sort === 'popular' ? 'ORDER BY b.borrow_count DESC, b.book_id DESC' : 'ORDER BY b.book_id DESC';

        const books = db
          .prepare(
            `
            SELECT
              b.*,
              br.record_id AS active_record_id,
              br.member_id AS active_borrower_id,
              br.due_date AS active_due_date,
              m.full_name AS active_borrower_name
            FROM books b
            LEFT JOIN borrow_records br
              ON br.book_id = b.book_id AND br.record_status = 'borrowed'
            LEFT JOIN members m
              ON m.member_id = br.member_id
            ${whereClause}
            ${orderClause}
          `
          )
          .all(...params);

        const summary = db
          .prepare(
            `
            SELECT
              COUNT(*) AS total,
              SUM(CASE WHEN status = 'available' THEN 1 ELSE 0 END) AS available,
              SUM(CASE WHEN status = 'borrowed' THEN 1 ELSE 0 END) AS borrowed
            FROM books
          `
          )
          .get();

        const categories = db
          .prepare('SELECT category, COUNT(*) AS count FROM books GROUP BY category ORDER BY count DESC')
          .all();

        sendJson(res, 200, { books, summary, categories });
        return;
      }

      // Single book detail
      if (method === 'GET' && /^\/api\/books\/\d+$/.test(pathname)) {
        const bookId = Number(pathname.split('/').pop());
        const book = db
          .prepare(
            `
            SELECT
              b.*,
              br.record_id AS active_record_id,
              br.member_id AS active_borrower_id,
              br.borrow_date AS active_borrow_date,
              br.due_date AS active_due_date,
              m.full_name AS active_borrower_name
            FROM books b
            LEFT JOIN borrow_records br
              ON br.book_id = b.book_id AND br.record_status = 'borrowed'
            LEFT JOIN members m
              ON m.member_id = br.member_id
            WHERE b.book_id = ?
          `
          )
          .get(bookId);

        if (!book) {
          sendJson(res, 404, { error: 'ไม่พบข้อมูลหนังสือที่ระบุ' });
          return;
        }
        sendJson(res, 200, { book });
        return;
      }

      // 2.2.8 ยืมหนังสือ (Member Borrow Book)
      if (method === 'POST' && pathname === '/api/borrow') {
        const user = getAuthUser(req);
        if (!user || user.role !== 'member') {
          sendJson(res, 401, { error: 'กรุณาเข้าสู่ระบบสมาชิกก่อนทำการยืมหนังสือ' });
          return;
        }

        const body = await readJsonBody(req);
        const bookId = Number(body.book_id);
        const dueDate = cleanText(body.due_date) || todayIsoDate(7);
        const note = cleanText(body.note);

        if (!Number.isInteger(bookId) || bookId <= 0) {
          sendJson(res, 400, { error: 'รหัสหนังสือไม่ถูกต้อง' });
          return;
        }
        if (!isValidDateString(dueDate)) {
          sendJson(res, 400, { error: 'รูปแบบวันที่กำหนดคืนไม่ถูกต้อง (YYYY-MM-DD)' });
          return;
        }

        const borrowDate = todayIsoDate(0);
        if (dueDate < borrowDate) {
          sendJson(res, 400, { error: 'วันที่กำหนดคืนต้องไม่น้อยกว่าวันที่ยืม' });
          return;
        }

        db.exec('BEGIN IMMEDIATE;');
        try {
          const book = db.prepare('SELECT * FROM books WHERE book_id = ?').get(bookId);
          if (!book) {
            db.exec('ROLLBACK;');
            sendJson(res, 404, { error: 'ไม่พบหนังสือในระบบ' });
            return;
          }
          if (book.status !== 'available') {
            db.exec('ROLLBACK;');
            sendJson(res, 409, { error: `หนังสือ "${book.title}" ถูกยืมไปแล้ว ไม่สามารถยืมซ้ำได้` });
            return;
          }

          db.prepare("UPDATE books SET status = 'borrowed', borrow_count = borrow_count + 1 WHERE book_id = ?").run(
            bookId
          );

          const insertRes = db
            .prepare(
              `
              INSERT INTO borrow_records (member_id, book_id, borrow_date, due_date, return_date, record_status, note)
              VALUES (?, ?, ?, ?, NULL, 'borrowed', ?)
            `
            )
            .run(user.member_id, bookId, borrowDate, dueDate, note);

          const record = db
            .prepare(
              `
              SELECT br.*, b.title, b.author, b.category, b.isbn, b.cover_theme, b.cover_badge
              FROM borrow_records br
              JOIN books b ON b.book_id = br.book_id
              WHERE br.record_id = ?
            `
            )
            .get(Number(insertRes.lastInsertRowid));

          db.exec('COMMIT;');
          sendJson(res, 201, { message: `ยืมหนังสือ "${book.title}" สำเร็จ`, record });
        } catch (err) {
          db.exec('ROLLBACK;');
          throw err;
        }
        return;
      }

      // 2.2.9 คืนหนังสือ (Return Book - member returns own, admin can return any)
      if (method === 'POST' && pathname === '/api/return') {
        const user = getAuthUser(req);
        if (!user) {
          sendJson(res, 401, { error: 'กรุณาเข้าสู่ระบบก่อนทำรายการคืนหนังสือ' });
          return;
        }

        const body = await readJsonBody(req);
        const recordId = Number(body.record_id);
        const bookId = Number(body.book_id);

        if ((!Number.isInteger(recordId) || recordId <= 0) && (!Number.isInteger(bookId) || bookId <= 0)) {
          sendJson(res, 400, { error: 'กรุณาระบุรายการยืมหรือรหัสหนังสือที่ต้องการคืน' });
          return;
        }

        db.exec('BEGIN IMMEDIATE;');
        try {
          const record = Number.isInteger(recordId) && recordId > 0
            ? db.prepare("SELECT * FROM borrow_records WHERE record_id = ? AND record_status = 'borrowed'").get(recordId)
            : db.prepare("SELECT * FROM borrow_records WHERE book_id = ? AND record_status = 'borrowed'").get(bookId);

          if (!record) {
            db.exec('ROLLBACK;');
            sendJson(res, 404, { error: 'ไม่พบรายการที่กำลังยืมอยู่ หรือหนังสือถูกคืนไปแล้ว' });
            return;
          }

          if (user.role === 'member' && record.member_id !== user.member_id) {
            db.exec('ROLLBACK;');
            sendJson(res, 403, { error: 'คุณไม่มีสิทธิ์คืนหนังสือของสมาชิกท่านอื่น' });
            return;
          }

          const returnDate = todayIsoDate(0);
          db.prepare(
            "UPDATE borrow_records SET return_date = ?, record_status = 'returned' WHERE record_id = ?"
          ).run(returnDate, record.record_id);

          db.prepare("UPDATE books SET status = 'available' WHERE book_id = ?").run(record.book_id);

          const book = db.prepare('SELECT title FROM books WHERE book_id = ?').get(record.book_id);
          db.exec('COMMIT;');
          sendJson(res, 200, {
            message: `คืนหนังสือ "${book ? book.title : ''}" เรียบร้อยแล้ว`,
            record_id: record.record_id,
            book_id: record.book_id,
            return_date: returnDate,
          });
        } catch (err) {
          db.exec('ROLLBACK;');
          throw err;
        }
        return;
      }

      // 2.2.10 ประวัติการยืมคืนหนังสือ (Member History)
      if (method === 'GET' && pathname === '/api/history') {
        const user = getAuthUser(req);
        if (!user || user.role !== 'member') {
          sendJson(res, 401, { error: 'กรุณาเข้าสู่ระบบสมาชิกเพื่อดูประวัติการยืมคืน' });
          return;
        }

        const filterStatus = cleanText(reqUrl.searchParams.get('status'));
        const params = [user.member_id];
        let extra = '';
        if (filterStatus === 'borrowed' || filterStatus === 'returned') {
          extra = 'AND br.record_status = ?';
          params.push(filterStatus);
        }

        const records = db
          .prepare(
            `
            SELECT
              br.*,
              b.title,
              b.author,
              b.isbn,
              b.category,
              b.cover_theme,
              b.cover_badge,
              CASE
                WHEN br.record_status = 'borrowed' AND br.due_date < date('now', 'localtime') THEN 1
                ELSE 0
              END AS is_overdue
            FROM borrow_records br
            JOIN books b ON b.book_id = br.book_id
            WHERE br.member_id = ? ${extra}
            ORDER BY
              CASE WHEN br.record_status = 'borrowed' THEN 0 ELSE 1 END,
              br.record_id DESC
          `
          )
          .all(...params);

        sendJson(res, 200, { records });
        return;
      }

      // Admin-only routes guard
      if (pathname.startsWith('/api/admin/')) {
        const user = getAuthUser(req);
        if (!user || user.role !== 'admin') {
          sendJson(res, 403, { error: 'เฉพาะผู้ดูแลระบบเท่านั้นที่สามารถเข้าถึงส่วนนี้ได้' });
          return;
        }

        // Admin dashboard stats
        if (method === 'GET' && pathname === '/api/admin/stats') {
          const bookStats = db
            .prepare(
              `
              SELECT
                COUNT(*) AS total_books,
                SUM(CASE WHEN status = 'available' THEN 1 ELSE 0 END) AS available_books,
                SUM(CASE WHEN status = 'borrowed' THEN 1 ELSE 0 END) AS borrowed_books
              FROM books
            `
            )
            .get();
          const memberStats = db.prepare('SELECT COUNT(*) AS total_members FROM members').get();
          const overdueStats = db
            .prepare(
              "SELECT COUNT(*) AS overdue_books FROM borrow_records WHERE record_status = 'borrowed' AND due_date < date('now', 'localtime')"
            )
            .get();

          sendJson(res, 200, {
            stats: {
              ...bookStats,
              ...memberStats,
              ...overdueStats,
            },
          });
          return;
        }

        // 2.2.12 แสดงข้อมูลสมาชิก (Admin Members List)
        if (method === 'GET' && pathname === '/api/admin/members') {
          const q = cleanText(reqUrl.searchParams.get('q'));
          const params = [];
          let where = '';
          if (q) {
            where = 'WHERE m.full_name LIKE ? OR m.username LIKE ? OR m.email LIKE ? OR m.phone LIKE ?';
            const like = `%${q}%`;
            params.push(like, like, like, like);
          }

          const members = db
            .prepare(
              `
              SELECT
                m.member_id,
                m.username,
                m.full_name,
                m.email,
                m.phone,
                m.avatar_color,
                m.created_at,
                COUNT(br.record_id) AS total_borrows,
                SUM(CASE WHEN br.record_status = 'borrowed' THEN 1 ELSE 0 END) AS active_borrows
              FROM members m
              LEFT JOIN borrow_records br ON br.member_id = m.member_id
              ${where}
              GROUP BY m.member_id
              ORDER BY m.member_id DESC
            `
            )
            .all(...params);

          sendJson(res, 200, { members });
          return;
        }

        // 2.2.13 เพิ่มรายการหนังสือ (Admin Add Book)
        if (method === 'POST' && pathname === '/api/admin/books') {
          const body = await readJsonBody(req);
          const isbn = cleanText(body.isbn);
          const title = cleanText(body.title);
          const author = cleanText(body.author);
          const category = cleanText(body.category);
          const description = cleanText(body.description);
          const coverTheme = cleanText(body.cover_theme) || 'emerald';
          const coverBadge = cleanText(body.cover_badge) || 'NEW';

          if (!isbn || !title || !author || !category || !description) {
            sendJson(res, 400, {
              error: 'กรุณากรอกข้อมูลหนังสือให้ครบทุกช่อง (ISBN, ชื่อหนังสือ, ผู้แต่ง, หมวดหมู่, เรื่องย่อ)',
            });
            return;
          }

          const dupIsbn = db.prepare('SELECT book_id FROM books WHERE isbn = ?').get(isbn);
          if (dupIsbn) {
            sendJson(res, 409, { error: `รหัส ISBN "${isbn}" มีอยู่ในระบบแล้ว` });
            return;
          }

          const resInsert = db
            .prepare(
              `
              INSERT INTO books (isbn, title, author, category, description, cover_theme, cover_badge, status, borrow_count, added_by_admin_id)
              VALUES (?, ?, ?, ?, ?, ?, ?, 'available', 0, ?)
            `
            )
            .run(isbn, title, author, category, description, coverTheme, coverBadge, user.admin_id);

          const book = db.prepare('SELECT * FROM books WHERE book_id = ?').get(Number(resInsert.lastInsertRowid));
          sendJson(res, 201, { message: `เพิ่มหนังสือ "${title}" เรียบร้อยแล้ว`, book });
          return;
        }

        // 2.2.14 แสดงรายการหนังสือที่ถูกยืม (Admin Borrowed Books)
        if (method === 'GET' && pathname === '/api/admin/borrowed') {
          const borrowed = db
            .prepare(
              `
              SELECT
                br.record_id,
                br.borrow_date,
                br.due_date,
                br.note,
                b.book_id,
                b.isbn,
                b.title,
                b.author,
                b.category,
                b.cover_theme,
                m.member_id,
                m.username,
                m.full_name AS member_name,
                m.phone AS member_phone,
                m.email AS member_email,
                CASE
                  WHEN br.due_date < date('now', 'localtime') THEN 1
                  ELSE 0
                END AS is_overdue
              FROM borrow_records br
              JOIN books b ON b.book_id = br.book_id
              JOIN members m ON m.member_id = br.member_id
              WHERE br.record_status = 'borrowed'
              ORDER BY br.due_date ASC, br.record_id DESC
            `
            )
            .all();

          sendJson(res, 200, { borrowed });
          return;
        }
      }

      sendJson(res, 404, { error: 'ไม่พบ API Endpoint ที่ร้องขอ' });
    } catch (err) {
      if (err && err.message === 'INVALID_JSON') {
        sendJson(res, 400, { error: 'รูปแบบข้อมูล JSON ไม่ถูกต้อง' });
        return;
      }
      if (err && err.message === 'PAYLOAD_TOO_LARGE') {
        sendJson(res, 413, { error: 'ขนาดข้อมูลใหญ่เกินกำหนด' });
        return;
      }
      console.error('Server error:', err);
      sendJson(res, 500, { error: 'เกิดข้อผิดพลาดภายในเซิร์ฟเวอร์' });
    }
  });

  server.on('close', () => {
    try {
      db.close();
    } catch {
      // already closed
    }
  });

  return { server, db };
}

if (require.main === module) {
  const port = Number(process.env.PORT || 3000);
  const { server } = createServer();
  server.listen(port, '127.0.0.1', () => {
    console.log(`WEBBOOK Mobile Library Web App running at http://127.0.0.1:${port}`);
  });
}

module.exports = { createServer };
