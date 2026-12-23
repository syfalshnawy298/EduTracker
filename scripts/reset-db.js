// npm run db:reset  ->  deletes the database file. The next "npm start" creates a fresh one with the demo data.
const fs = require('fs');
const cfg = require('../src/config');

if (cfg.dbFile === ':memory:') { console.log('Nothing to reset (in-memory database).'); process.exit(0); }
let removed = 0;
['', '-wal', '-shm', '-journal'].forEach((ext) => {
  if (fs.existsSync(cfg.dbFile + ext)) { fs.unlinkSync(cfg.dbFile + ext); removed++; }
});
console.log(removed ? 'Database deleted: ' + cfg.dbFile + '\nStart the server again to create a fresh one with the demo data.' : 'No database file found at ' + cfg.dbFile);
