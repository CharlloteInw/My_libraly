const { DEFAULT_DB_PATH, openDatabase, seedSampleData } = require('./database');

const reset = process.argv.includes('--reset');

let db = openDatabase(DEFAULT_DB_PATH);

if (reset) {
  db.exec(`
    PRAGMA foreign_keys = OFF;
    DROP TABLE IF EXISTS borrow_records;
    DROP TABLE IF EXISTS books;
    DROP TABLE IF EXISTS members;
    DROP TABLE IF EXISTS admins;
    PRAGMA foreign_keys = ON;
  `);
  db.close();
  db = openDatabase(DEFAULT_DB_PATH);
  console.log('Reset existing database tables cleanly:', DEFAULT_DB_PATH);
}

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
