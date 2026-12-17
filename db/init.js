const fs = require('node:fs');
const { DEFAULT_DB_PATH, openDatabase, seedSampleData } = require('./database');

const reset = process.argv.includes('--reset');

if (reset && fs.existsSync(DEFAULT_DB_PATH)) {
  fs.unlinkSync(DEFAULT_DB_PATH);
  console.log('Removed existing database:', DEFAULT_DB_PATH);
}

const db = openDatabase(DEFAULT_DB_PATH);
const seeded = seedSampleData(db);

const counts = {
  admins: db.prepare('SELECT COUNT(*) AS c FROM admins').get().c,
  members: db.prepare('SELECT COUNT(*) AS c FROM members').get().c,
  books: db.prepare('SELECT COUNT(*) AS c FROM books').get().c,
  borrow_records: db.prepare('SELECT COUNT(*) AS c FROM borrow_records').get().c,
};

console.log(seeded ? 'Seeded sample data successfully.' : 'Database already initialized.');
console.log('Table row counts:', counts);
db.close();
