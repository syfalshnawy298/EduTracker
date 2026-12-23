/**
 * REAL DATABASE implementation of the data contract (see ../index.js): SQLite.
 * Uses the SQLite module that is built into Node.js (node:sqlite, Node 22.13 or newer) - nothing extra to install.
 * The whole database is ONE file (data/edutracker.db by default, change it with DB_FILE in .env).
 *
 * Why the functions are still "async": the contract says so, and it lets you swap in MySQL/PostgreSQL later.
 * SQLite itself answers instantly, so every function here finishes in one step, which also means two requests
 * can never run in the middle of each other (no lost updates).
 */
const fs = require('fs');
const path = require('path');
const cfg = require('../../config');

// Some Node versions print an "ExperimentalWarning" for node:sqlite. Hide only that one message.
const realEmit = process.emitWarning;
process.emitWarning = function (warning, ...rest) {
  if (/SQLite/i.test(String((warning && warning.message) || warning))) return undefined;
  return realEmit.call(process, warning, ...rest);
};
const { DatabaseSync } = require('node:sqlite');
process.emitWarning = realEmit;

const { seedIfEmpty } = require('./seedDb');

/* ---------- open the database and create the tables ---------- */
if (cfg.dbFile !== ':memory:') fs.mkdirSync(path.dirname(cfg.dbFile), { recursive: true });
const db = new DatabaseSync(cfg.dbFile);
db.exec('PRAGMA foreign_keys = ON;');
db.exec(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));
const seeded = seedIfEmpty(db);
if (seeded && !cfg.isTest) console.log('[database] new database created with demo data: ' + cfg.dbFile);

/* ---------- tiny helpers ---------- */
const norm = (v) => (v === undefined ? null : typeof v === 'boolean' ? (v ? 1 : 0) : v);
const cache = new Map();
function stmt(sql) {
  if (!cache.has(sql)) cache.set(sql, db.prepare(sql));
  return cache.get(sql);
}
const run = (sql, ...p) => stmt(sql).run(...p.map(norm));
const one = (sql, ...p) => stmt(sql).get(...p.map(norm)) || null;
const rows = (sql, ...p) => stmt(sql).all(...p.map(norm));
function tx(fn) {            // all-or-nothing: if anything fails, nothing is saved
  db.exec('BEGIN');
  try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
}
const marks = (list) => list.map(() => '?').join(',');

// UPDATE only the columns we know (a column whitelist, so a patch can never touch anything else)
function updateRow(table, idColumn, id, patch, columnMap) {
  const sets = [], params = [];
  Object.keys(patch).forEach((k) => {
    if (columnMap[k]) { sets.push(columnMap[k] + ' = ?'); params.push(patch[k]); }
  });
  if (sets.length) run('UPDATE ' + table + ' SET ' + sets.join(', ') + ' WHERE ' + idColumn + ' = ?', ...params, id);
}

/* ---------- row -> object converters (database names -> the names the services use) ---------- */
function toAccount(r) {
  if (!r) return null;
  const a = { id: r.id, name: r.name, login: r.login, passwordHash: r.password_hash, role: r.role };
  if (r.teacher != null) a.teacher = r.teacher;
  return a;
}
const toGroup = (r) => (r ? { id: r.id, subject: r.subject, teacher: r.teacher, days: r.days, time: r.time, place: r.place, capacity: r.capacity, price: r.price } : null);
const toStudent = (r, groups) => (r ? { id: r.id, name: r.name, grade: r.grade, track: r.track, school: r.school, groups, parentName: r.parent_name, parentPhone: r.parent_phone, barcode: r.barcode } : null);
const toExam = (r) => (r ? { id: r.id, groupId: r.group_id, type: r.type, title: r.title, date: r.date, max: r.max_score } : null);
function toRecord(r) {
  const o = {};
  if (r.status != null) o.status = r.status;
  if (r.time != null) o.time = r.time;
  if (r.hw != null) o.hw = !!r.hw;
  if (r.notified != null) o.notified = !!r.notified;
  return o;
}
function toSheet(r) {
  const s = { date: r.date, groupId: r.group_id, makeup: !!r.makeup, finalized: !!r.finalized, records: {} };
  if (r.finalized_at != null) { s.finalizedAt = r.finalized_at; s.finalizedBy = r.finalized_by; }
  return s;
}
function toNotification(r, readBy) {
  return {
    id: r.id, type: r.type, studentId: r.student_id, groupId: r.group_id, text: r.text, ts: r.ts,
    readBy: readBy || [], whatsapp: JSON.parse(r.whatsapp || '{}'), meta: r.meta ? JSON.parse(r.meta) : null
  };
}

/* ---------- students: the groups live in a separate table ---------- */
function groupsOfStudents(ids) {
  const map = {};
  const list = ids ? (ids.length ? rows('SELECT student_id, group_id FROM student_groups WHERE student_id IN (' + marks(ids) + ') ORDER BY rowid', ...ids) : [])
    : rows('SELECT student_id, group_id FROM student_groups ORDER BY rowid');
  list.forEach((x) => { (map[x.student_id] = map[x.student_id] || []).push(x.group_id); });
  return map;
}
function setStudentGroups(studentId, groupIds) {
  run('DELETE FROM student_groups WHERE student_id = ?', studentId);
  groupIds.forEach((g) => run('INSERT INTO student_groups (student_id, group_id) VALUES (?,?)', studentId, g));
}

/* ---------- attendance helpers ---------- */
const mk = (k) => (k.makeup ? 1 : 0);
function ensureSheet(k) {
  run('INSERT OR IGNORE INTO attendance_sheets (date, group_id, makeup) VALUES (?,?,?)', k.date, k.groupId, mk(k));
}
function sheetFilter(f, alias) {
  const where = [], params = [];
  if (f.groupIds) {
    if (!f.groupIds.length) return null;                       // an empty list matches nothing
    where.push(alias + '.group_id IN (' + marks(f.groupIds) + ')'); params.push(...f.groupIds);
  }
  if (f.groupId) { where.push(alias + '.group_id = ?'); params.push(f.groupId); }
  if (f.month) { where.push('substr(' + alias + '.date, 1, 7) = ?'); params.push(f.month); }
  if (f.date) { where.push(alias + '.date = ?'); params.push(f.date); }
  return { sql: where.length ? 'WHERE ' + where.join(' AND ') : '', params };
}
const RECORD_COLUMNS = { status: 'status', time: 'time', hw: 'hw', notified: 'notified' };

module.exports = {
  accounts: {
    async list() { return rows('SELECT * FROM accounts ORDER BY rowid').map(toAccount); },
    async findById(id) { return toAccount(one('SELECT * FROM accounts WHERE id = ?', id)); },
    async findByLogin(login) { return toAccount(one('SELECT * FROM accounts WHERE login = ?', login)); },
    async create(a) {
      run('INSERT INTO accounts (id, name, login, password_hash, role, teacher) VALUES (?,?,?,?,?,?)', a.id, a.name, a.login, a.passwordHash, a.role, a.teacher);
      return toAccount(one('SELECT * FROM accounts WHERE id = ?', a.id));
    },
    async update(id, patch) {
      updateRow('accounts', 'id', id, patch, { name: 'name', login: 'login', passwordHash: 'password_hash', role: 'role', teacher: 'teacher' });
      return toAccount(one('SELECT * FROM accounts WHERE id = ?', id));
    }
  },

  groups: {
    async list() { return rows('SELECT * FROM class_groups ORDER BY rowid').map(toGroup); },
    async findById(id) { return toGroup(one('SELECT * FROM class_groups WHERE id = ?', id)); },
    async create(g) {
      run('INSERT INTO class_groups (id, subject, teacher, days, time, place, capacity, price) VALUES (?,?,?,?,?,?,?,?)', g.id, g.subject, g.teacher, g.days, g.time, g.place || '', g.capacity, g.price);
      return toGroup(one('SELECT * FROM class_groups WHERE id = ?', g.id));
    }
  },

  students: {
    async list() {
      const g = groupsOfStudents();
      return rows('SELECT * FROM students ORDER BY rowid').map((r) => toStudent(r, g[r.id] || []));
    },
    async findById(id) {
      const r = one('SELECT * FROM students WHERE id = ?', id);
      return r ? toStudent(r, groupsOfStudents([id])[id] || []) : null;
    },
    async create(s) {
      tx(() => {
        run('INSERT INTO students (id, name, grade, track, school, parent_name, parent_phone, barcode) VALUES (?,?,?,?,?,?,?,?)',
          s.id, s.name, s.grade, s.track, s.school || '', s.parentName || '', s.parentPhone, s.barcode);
        setStudentGroups(s.id, s.groups || []);
      });
      return module.exports.students.findById(s.id);
    },
    async update(id, patch) {
      if (!one('SELECT id FROM students WHERE id = ?', id)) return null;
      tx(() => {
        updateRow('students', 'id', id, patch, { name: 'name', grade: 'grade', track: 'track', school: 'school', parentName: 'parent_name', parentPhone: 'parent_phone', barcode: 'barcode' });
        if (patch.groups) setStudentGroups(id, patch.groups);
      });
      return module.exports.students.findById(id);
    }
  },

  attendance: {
    async findSheet(date, groupId, makeup) {
      const r = one('SELECT * FROM attendance_sheets WHERE date = ? AND group_id = ? AND makeup = ?', date, groupId, makeup ? 1 : 0);
      if (!r) return null;
      const sheet = toSheet(r);
      rows('SELECT * FROM attendance_records WHERE date = ? AND group_id = ? AND makeup = ?', date, groupId, makeup ? 1 : 0)
        .forEach((x) => { sheet.records[x.student_id] = toRecord(x); });
      return sheet;
    },
    async listSheets(f) {
      const flt = sheetFilter(f || {}, 's');
      if (!flt) return [];
      const sheets = rows('SELECT s.* FROM attendance_sheets s ' + flt.sql + ' ORDER BY s.date, s.group_id, s.makeup', ...flt.params);
      const map = {};
      const out = sheets.map((r) => { const s = toSheet(r); map[r.date + '|' + r.group_id + '|' + r.makeup] = s; return s; });
      rows('SELECT r.* FROM attendance_records r JOIN attendance_sheets s ON s.date = r.date AND s.group_id = r.group_id AND s.makeup = r.makeup ' + flt.sql, ...flt.params)
        .forEach((x) => { const s = map[x.date + '|' + x.group_id + '|' + x.makeup]; if (s) s.records[x.student_id] = toRecord(x); });
      return out;
    },
    // Creates the sheet/record if missing, then changes ONLY the fields in the patch (null = clear that field)
    async patchRecord(key, studentId, patch) {
      tx(() => {
        ensureSheet(key);
        run('INSERT OR IGNORE INTO attendance_records (date, group_id, makeup, student_id) VALUES (?,?,?,?)', key.date, key.groupId, mk(key), studentId);
        const sets = [], params = [];
        Object.keys(patch).forEach((k) => { if (RECORD_COLUMNS[k]) { sets.push(RECORD_COLUMNS[k] + ' = ?'); params.push(patch[k]); } });
        if (sets.length) run('UPDATE attendance_records SET ' + sets.join(', ') + ' WHERE date = ? AND group_id = ? AND makeup = ? AND student_id = ?', ...params, key.date, key.groupId, mk(key), studentId);
      });
      return toRecord(one('SELECT * FROM attendance_records WHERE date = ? AND group_id = ? AND makeup = ? AND student_id = ?', key.date, key.groupId, mk(key), studentId));
    },
    // The "WHERE finalized = 0" makes this an atomic lock: only the first caller changes a row, the second gets false.
    async finalize(key, meta) {
      ensureSheet(key);
      const m = meta || {};
      const r = run('UPDATE attendance_sheets SET finalized = 1, finalized_at = ?, finalized_by = ? WHERE date = ? AND group_id = ? AND makeup = ? AND finalized = 0',
        m.finalizedAt, m.finalizedBy, key.date, key.groupId, mk(key));
      return r.changes === 1;
    }
  },

  payments: {
    async get(month, sid, gid) {
      const r = one('SELECT status FROM payments WHERE month = ? AND student_id = ? AND group_id = ?', month, sid, gid);
      return r ? r.status : null;
    },
    async set(month, sid, gid, status) {
      run('INSERT INTO payments (month, student_id, group_id, status) VALUES (?,?,?,?) ON CONFLICT (month, student_id, group_id) DO UPDATE SET status = excluded.status', month, sid, gid, status);
    },
    async remove(month, sid, gid) { run('DELETE FROM payments WHERE month = ? AND student_id = ? AND group_id = ?', month, sid, gid); },
    async list(f) {
      f = f || {};
      const list = f.month ? rows('SELECT * FROM payments WHERE month = ?', f.month) : rows('SELECT * FROM payments');
      return list.map((r) => ({ month: r.month, studentId: r.student_id, groupId: r.group_id, status: r.status }));
    }
  },

  exams: {
    async list(f) {
      f = f || {};
      const where = [], params = [];
      if (f.groupId) { where.push('group_id = ?'); params.push(f.groupId); }
      if (f.groupIds) {
        if (!f.groupIds.length) return [];
        where.push('group_id IN (' + marks(f.groupIds) + ')'); params.push(...f.groupIds);
      }
      return rows('SELECT * FROM exams ' + (where.length ? 'WHERE ' + where.join(' AND ') : '') + ' ORDER BY rowid', ...params).map(toExam);
    },
    async findById(id) { return toExam(one('SELECT * FROM exams WHERE id = ?', id)); },
    async create(e) {
      run('INSERT INTO exams (id, group_id, type, title, date, max_score) VALUES (?,?,?,?,?,?)', e.id, e.groupId, e.type, e.title || '', e.date, e.max);
      return toExam(one('SELECT * FROM exams WHERE id = ?', e.id));
    }
  },

  scores: {
    async get(examId, sid) {
      const r = one('SELECT score, notified FROM scores WHERE exam_id = ? AND student_id = ?', examId, sid);
      return r ? { score: r.score, notified: !!r.notified } : null;
    },
    async save(examId, sid, patch) {
      tx(() => {
        run('INSERT OR IGNORE INTO scores (exam_id, student_id) VALUES (?,?)', examId, sid);
        const sets = [], params = [];
        if (patch.score !== undefined) { sets.push('score = ?'); params.push(patch.score); }
        if (patch.notified !== undefined) { sets.push('notified = ?'); params.push(patch.notified ? 1 : 0); }
        if (sets.length) run('UPDATE scores SET ' + sets.join(', ') + ' WHERE exam_id = ? AND student_id = ?', ...params, examId, sid);
      });
      return module.exports.scores.get(examId, sid);
    },
    async list(f) {
      f = f || {};
      const where = [], params = [];
      if (f.examIds) { if (!f.examIds.length) return []; where.push('exam_id IN (' + marks(f.examIds) + ')'); params.push(...f.examIds); }
      if (f.studentIds) { if (!f.studentIds.length) return []; where.push('student_id IN (' + marks(f.studentIds) + ')'); params.push(...f.studentIds); }
      return rows('SELECT * FROM scores ' + (where.length ? 'WHERE ' + where.join(' AND ') : ''), ...params)
        .map((r) => ({ examId: r.exam_id, studentId: r.student_id, score: r.score, notified: !!r.notified }));
    }
  },

  notifications: {
    async list() {
      const reads = {};
      rows('SELECT notification_id, account_id FROM notification_reads').forEach((x) => { (reads[x.notification_id] = reads[x.notification_id] || []).push(x.account_id); });
      return rows('SELECT * FROM notifications ORDER BY ts DESC, rowid DESC').map((r) => toNotification(r, reads[r.id]));
    },
    async findById(id) {
      const r = one('SELECT * FROM notifications WHERE id = ?', id);
      if (!r) return null;
      return toNotification(r, rows('SELECT account_id FROM notification_reads WHERE notification_id = ?', id).map((x) => x.account_id));
    },
    async create(n) {
      tx(() => {
        run('INSERT INTO notifications (id, type, student_id, group_id, text, ts, whatsapp, meta) VALUES (?,?,?,?,?,?,?,?)',
          n.id, n.type, n.studentId, n.groupId, n.text, n.ts, JSON.stringify(n.whatsapp || {}), n.meta ? JSON.stringify(n.meta) : null);
        (n.readBy || []).forEach((a) => run('INSERT OR IGNORE INTO notification_reads (notification_id, account_id) VALUES (?,?)', n.id, a));
      });
      return module.exports.notifications.findById(n.id);
    },
    async update(id, patch) {
      if (!one('SELECT id FROM notifications WHERE id = ?', id)) return null;
      tx(() => {
        if (patch.whatsapp !== undefined) run('UPDATE notifications SET whatsapp = ? WHERE id = ?', JSON.stringify(patch.whatsapp), id);
        if (patch.text !== undefined) run('UPDATE notifications SET text = ? WHERE id = ?', patch.text, id);
        if (patch.readBy !== undefined) {
          run('DELETE FROM notification_reads WHERE notification_id = ?', id);
          patch.readBy.forEach((a) => run('INSERT OR IGNORE INTO notification_reads (notification_id, account_id) VALUES (?,?)', id, a));
        }
      });
      return module.exports.notifications.findById(id);
    }
  },

  settings: {
    async get() {
      const r = one('SELECT * FROM settings WHERE id = 1');
      return { notifyAbsent: !!r.notify_absent, notifyLowGrade: !!r.notify_low_grade };
    },
    async update(patch) {
      updateRow('settings', 'id', 1, patch, { notifyAbsent: 'notify_absent', notifyLowGrade: 'notify_low_grade' });
      return module.exports.settings.get();
    }
  },

  admin: {
    // Clears everything that is "activity". Students, groups and accounts stay.
    async resetActivity() {
      tx(() => {
        ['notification_reads', 'notifications', 'scores', 'exams', 'payments', 'attendance_records', 'attendance_sheets'].forEach((t) => run('DELETE FROM ' + t));
      });
    }
  }
};
