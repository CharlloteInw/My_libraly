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

test('2.1 & 2.2: Full library borrow/return & admin workflow', async (t) => {
  const { server, db, baseUrl } = await startTestServer();
  t.after(() => {
    server.close();
  });

  // Verify database tables & seeded counts >= 3
  const memberCount = db.prepare('SELECT COUNT(*) AS c FROM members').get().c;
  const adminCount = db.prepare('SELECT COUNT(*) AS c FROM admins').get().c;
  const bookCount = db.prepare('SELECT COUNT(*) AS c FROM books').get().c;
  const recordCount = db.prepare('SELECT COUNT(*) AS c FROM borrow_records').get().c;
  assert.ok(memberCount >= 3);
  assert.ok(adminCount >= 3);
  assert.ok(bookCount >= 3);
  assert.ok(recordCount >= 3);

  // 2.2.4 Register validation (incomplete fields)
  const badReg = await api(baseUrl, '/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ username: 'newuser', password: '123' }),
  });
  assert.equal(badReg.status, 400);

  // 2.2.4 Successful registration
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
  assert.ok(regRes.data.token);
  const memberToken = regRes.data.token;

  // 2.2.5 Member login
  const loginRes = await api(baseUrl, '/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username: 'tester01', password: 'password123' }),
  });
  assert.equal(loginRes.status, 200);
  assert.equal(loginRes.data.user.username, 'tester01');

  // 2.2.6 & 2.2.7 List books and verify available/borrowed statuses
  const booksRes = await api(baseUrl, '/api/books');
  assert.equal(booksRes.status, 200);
  assert.ok(booksRes.data.books.length >= 8);
  const availableBook = booksRes.data.books.find((b) => b.status === 'available');
  const alreadyBorrowedBook = booksRes.data.books.find((b) => b.status === 'borrowed');
  assert.ok(availableBook);
  assert.ok(alreadyBorrowedBook);

  // 2.3.2 Test borrowing a book that is already borrowed -> 409 Conflict
  const doubleBorrow = await api(baseUrl, '/api/borrow', {
    method: 'POST',
    headers: { Authorization: `Bearer ${memberToken}` },
    body: JSON.stringify({ book_id: alreadyBorrowedBook.book_id }),
  });
  assert.equal(doubleBorrow.status, 409);

  // 2.2.8 Borrow an available book
  const dueDate = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
  const borrowRes = await api(baseUrl, '/api/borrow', {
    method: 'POST',
    headers: { Authorization: `Bearer ${memberToken}` },
    body: JSON.stringify({ book_id: availableBook.book_id, due_date: dueDate, note: 'ทดสอบยืม' }),
  });
  assert.equal(borrowRes.status, 201);
  const borrowedRecordId = borrowRes.data.record.record_id;

  // Verify book status changed to 'borrowed'
  const checkAfterBorrow = await api(baseUrl, `/api/books/${availableBook.book_id}`);
  assert.equal(checkAfterBorrow.data.book.status, 'borrowed');

  // 2.2.10 Member history contains the new active borrow
  const histRes = await api(baseUrl, '/api/history', {
    headers: { Authorization: `Bearer ${memberToken}` },
  });
  assert.equal(histRes.status, 200);
  assert.equal(histRes.data.records.length, 1);
  assert.equal(histRes.data.records[0].record_status, 'borrowed');

  // 2.2.9 Return the borrowed book
  const returnRes = await api(baseUrl, '/api/return', {
    method: 'POST',
    headers: { Authorization: `Bearer ${memberToken}` },
    body: JSON.stringify({ record_id: borrowedRecordId }),
  });
  assert.equal(returnRes.status, 200);

  // Verify book status returned to 'available'
  const checkAfterReturn = await api(baseUrl, `/api/books/${availableBook.book_id}`);
  assert.equal(checkAfterReturn.data.book.status, 'available');

  // Security check: member cannot access admin endpoints
  const forbiddenAdmin = await api(baseUrl, '/api/admin/members', {
    headers: { Authorization: `Bearer ${memberToken}` },
  });
  assert.equal(forbiddenAdmin.status, 403);

  // 2.2.11 Admin login
  const adminLogin = await api(baseUrl, '/api/admin/login', {
    method: 'POST',
    body: JSON.stringify({ username: 'admin', password: 'admin1234' }),
  });
  assert.equal(adminLogin.status, 200);
  const adminToken = adminLogin.data.token;

  // 2.2.12 Admin lists members (password_hash must never be exposed)
  const adminMembers = await api(baseUrl, '/api/admin/members', {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(adminMembers.status, 200);
  assert.ok(adminMembers.data.members.length >= 5);
  assert.equal(adminMembers.data.members[0].password_hash, undefined);

  // 2.2.13 Admin add book validation (incomplete fields)
  const badAddBook = await api(baseUrl, '/api/admin/books', {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ title: 'Incomplete Book' }),
  });
  assert.equal(badAddBook.status, 400);

  // 2.2.13 Admin add book success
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
  assert.equal(addBookRes.data.book.status, 'available');

  // 2.2.14 Admin lists currently borrowed books
  const borrowedList = await api(baseUrl, '/api/admin/borrowed', {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(borrowedList.status, 200);
  assert.ok(borrowedList.data.borrowed.length >= 2);
});
