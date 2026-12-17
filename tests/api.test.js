const test = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('../server');

async function startTestServer() {
  const { server, db } = createServer({ dbPath: ':memory:', seed: true });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  return { server, db, baseUrl };
}

async function api(baseUrl, path, options = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  const data = await res.json();
  return { status: res.status, data };
}

test('2.1 Database schema, PK/FK, column widths, and >=3 seed records', async (t) => {
  const { server, db } = await startTestServer();
  t.after(() => server.close());

  const tables = db
    .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")
    .all()
    .map((r) => r.name);
  for (const name of ['members', 'admins', 'books', 'borrow_records']) {
    assert.ok(tables.includes(name), `Missing table: ${name}`);
  }

  // Verify column widths and PKs
  const bookCols = db.prepare('PRAGMA table_info(books)').all();
  const titleCol = bookCols.find((c) => c.name === 'title');
  const isbnCol = bookCols.find((c) => c.name === 'isbn');
  const pkCol = bookCols.find((c) => c.pk === 1);
  assert.equal(pkCol.name, 'book_id');
  assert.equal(titleCol.type, 'VARCHAR(150)');
  assert.equal(isbnCol.type, 'VARCHAR(20)');

  // Verify Foreign Keys
  const fks = db.prepare('PRAGMA foreign_key_list(borrow_records)').all();
  assert.equal(fks.length, 2);

  // Verify >= 3 sample records per table
  assert.ok(db.prepare('SELECT COUNT(*) AS c FROM admins').get().c >= 3);
  assert.ok(db.prepare('SELECT COUNT(*) AS c FROM members').get().c >= 3);
  assert.ok(db.prepare('SELECT COUNT(*) AS c FROM books').get().c >= 3);
  assert.ok(db.prepare('SELECT COUNT(*) AS c FROM borrow_records').get().c >= 3);
});

test('2.2 - 2.4 Full member, admin, validation, error handling & re-test suite', async (t) => {
  const { server, baseUrl } = await startTestServer();
  t.after(() => server.close());

  // Static UI routes check
  for (const asset of ['/', '/css/style.css', '/js/covers.js', '/js/app.js', '/manifest.json']) {
    const res = await fetch(`${baseUrl}${asset}`);
    assert.equal(res.status, 200, `Expected 200 for ${asset}`);
  }

  // 2.2.3 & 2.3.1 Incomplete registration & invalid email
  const badReg = await api(baseUrl, '/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ username: 'newuser', password: '123' }),
  });
  assert.equal(badReg.status, 400);

  const badEmail = await api(baseUrl, '/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      username: 'tester01',
      password: 'password123',
      full_name: 'ทดสอบ ระบบ',
      email: 'not-an-email',
      phone: '089-999-8888',
    }),
  });
  assert.equal(badEmail.status, 400);

  // 2.2.3 Successful registration + duplicate check
  const regRes = await api(baseUrl, '/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      username: 'tester01',
      password: 'password123',
      full_name: 'ทดสอบ ระบบ',
      email: 'tester01@example.com',
      phone: '089-999-8888',
    }),
  });
  assert.equal(regRes.status, 201);
  const memberToken = regRes.data.token;
  assert.ok(memberToken);

  const dupReg = await api(baseUrl, '/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      username: 'tester01',
      password: 'password123',
      full_name: 'ซ้ำ',
      email: 'tester01@example.com',
      phone: '089-000-0000',
    }),
  });
  assert.equal(dupReg.status, 409);

  // 2.2.4 Member login (wrong password vs valid)
  const wrongLogin = await api(baseUrl, '/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username: 'tester01', password: 'wrong' }),
  });
  assert.equal(wrongLogin.status, 401);

  const loginRes = await api(baseUrl, '/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username: 'tester01', password: 'password123' }),
  });
  assert.equal(loginRes.status, 200);
  assert.equal(loginRes.data.user.username, 'tester01');

  // 2.2.5 & 2.2.6 Books listing, statuses, category & keyword filtering
  const allBooks = await api(baseUrl, '/api/books');
  assert.equal(allBooks.status, 200);
  assert.ok(allBooks.data.books.length >= 8);

  const availFilter = await api(baseUrl, '/api/books?status=available');
  assert.ok(availFilter.data.books.every((b) => b.status === 'available'));

  const borrowedFilter = await api(baseUrl, '/api/books?status=borrowed');
  assert.ok(borrowedFilter.data.books.length >= 2);
  assert.ok(borrowedFilter.data.books.every((b) => b.status === 'borrowed'));

  const searchFilter = await api(baseUrl, '/api/books?q=' + encodeURIComponent('หอคอยมรกต'));
  assert.equal(searchFilter.data.books.length, 1);

  const availableBook = availFilter.data.books[0];
  const alreadyBorrowedBook = borrowedFilter.data.books[0];

  // 2.3.1 Error cases for borrowing
  const unauthBorrow = await api(baseUrl, '/api/borrow', {
    method: 'POST',
    body: JSON.stringify({ book_id: availableBook.book_id }),
  });
  assert.equal(unauthBorrow.status, 401);

  const doubleBorrow = await api(baseUrl, '/api/borrow', {
    method: 'POST',
    headers: { Authorization: `Bearer ${memberToken}` },
    body: JSON.stringify({ book_id: alreadyBorrowedBook.book_id }),
  });
  assert.equal(doubleBorrow.status, 409);

  const pastDueBorrow = await api(baseUrl, '/api/borrow', {
    method: 'POST',
    headers: { Authorization: `Bearer ${memberToken}` },
    body: JSON.stringify({ book_id: availableBook.book_id, due_date: '2000-01-01' }),
  });
  assert.equal(pastDueBorrow.status, 400);

  const missingBookBorrow = await api(baseUrl, '/api/borrow', {
    method: 'POST',
    headers: { Authorization: `Bearer ${memberToken}` },
    body: JSON.stringify({ book_id: 999999 }),
  });
  assert.equal(missingBookBorrow.status, 404);

  // 2.2.7 Successful borrow
  const dueDate = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
  const borrowRes = await api(baseUrl, '/api/borrow', {
    method: 'POST',
    headers: { Authorization: `Bearer ${memberToken}` },
    body: JSON.stringify({ book_id: availableBook.book_id, due_date: dueDate, note: 'ทดสอบยืม' }),
  });
  assert.equal(borrowRes.status, 201);
  const borrowedRecordId = borrowRes.data.record.record_id;

  const afterBorrow = await api(baseUrl, `/api/books/${availableBook.book_id}`);
  assert.equal(afterBorrow.data.book.status, 'borrowed');

  // Cannot return another member's book
  const returnOthers = await api(baseUrl, '/api/return', {
    method: 'POST',
    headers: { Authorization: `Bearer ${memberToken}` },
    body: JSON.stringify({ book_id: alreadyBorrowedBook.book_id }),
  });
  assert.equal(returnOthers.status, 403);

  // 2.2.8 Return own borrowed book + verify cannot return twice
  const returnRes = await api(baseUrl, '/api/return', {
    method: 'POST',
    headers: { Authorization: `Bearer ${memberToken}` },
    body: JSON.stringify({ record_id: borrowedRecordId }),
  });
  assert.equal(returnRes.status, 200);

  const returnAgain = await api(baseUrl, '/api/return', {
    method: 'POST',
    headers: { Authorization: `Bearer ${memberToken}` },
    body: JSON.stringify({ record_id: borrowedRecordId }),
  });
  assert.equal(returnAgain.status, 404);

  // 2.2.9 History reflects returned record
  const histRes = await api(baseUrl, '/api/history', {
    headers: { Authorization: `Bearer ${memberToken}` },
  });
  assert.equal(histRes.status, 200);
  assert.equal(histRes.data.records.length, 1);
  assert.equal(histRes.data.records[0].record_status, 'returned');

  // 2.2.10 Admin guard & login
  const forbiddenAdmin = await api(baseUrl, '/api/admin/members', {
    headers: { Authorization: `Bearer ${memberToken}` },
  });
  assert.equal(forbiddenAdmin.status, 403);

  const badAdminLogin = await api(baseUrl, '/api/admin/login', {
    method: 'POST',
    body: JSON.stringify({ username: 'admin', password: 'wrong' }),
  });
  assert.equal(badAdminLogin.status, 401);

  const adminLogin = await api(baseUrl, '/api/admin/login', {
    method: 'POST',
    body: JSON.stringify({ username: 'admin', password: 'admin1234' }),
  });
  assert.equal(adminLogin.status, 200);
  const adminToken = adminLogin.data.token;

  // 2.2.11 Admin members list & search
  const adminMembers = await api(baseUrl, '/api/admin/members?q=tester01', {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(adminMembers.status, 200);
  assert.equal(adminMembers.data.members.length, 1);
  assert.equal(adminMembers.data.members[0].password_hash, undefined);

  // 2.2.12 Admin add book validation + duplicate ISBN + success
  const badAddBook = await api(baseUrl, '/api/admin/books', {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ title: 'Incomplete Book' }),
  });
  assert.equal(badAddBook.status, 400);

  const addBookRes = await api(baseUrl, '/api/admin/books', {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      isbn: '978-616-9999-99',
      title: 'Webtoon Architecture Guide',
      author: 'นักพัฒนา ทดสอบ',
      category: 'เทคโนโลยี',
      description: 'คู่มือการออกแบบระบบเว็บแอปพลิเคชัน',
      cover_theme: 'emerald',
      cover_badge: 'NEW',
    }),
  });
  assert.equal(addBookRes.status, 201);

  const dupIsbn = await api(baseUrl, '/api/admin/books', {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      isbn: '978-616-9999-99',
      title: 'Duplicate ISBN',
      author: 'นักพัฒนา ทดสอบ',
      category: 'เทคโนโลยี',
      description: 'ซ้ำ',
    }),
  });
  assert.equal(dupIsbn.status, 409);

  // 2.2.13 Admin borrowed books & admin return
  const borrowedList = await api(baseUrl, '/api/admin/borrowed', {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(borrowedList.status, 200);
  assert.ok(borrowedList.data.borrowed.length >= 2);

  const firstBorrowedRecord = borrowedList.data.borrowed[0].record_id;
  const adminReturn = await api(baseUrl, '/api/return', {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ record_id: firstBorrowedRecord }),
  });
  assert.equal(adminReturn.status, 200);
});
