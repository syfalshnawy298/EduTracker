/**
 * TEMPORARY in-memory implementation of the data contract (see ../index.js).
 * It exists only so the API can run and be tested before the real database is connected.
 * Data is lost when the server restarts. The database owner replaces this folder, nothing else.
 *
 * Every function returns COPIES (structuredClone), so services must call update/save to persist,
 * exactly like they will have to with a real database.
 */
const { buildSeed } = require('../seed');

const db = buildSeed();
const clone = (x) => (x === undefined || x === null ? null : structuredClone(x));
const sheetKey = (k) => k.date + '|' + k.groupId + (k.makeup ? '|m' : '');
const has = (list, v) => !list || list.indexOf(v) > -1;

function sheetFor(k) {
  const key = sheetKey(k);
  if (!db.attendance[key]) db.attendance[key] = { date: k.date, groupId: k.groupId, makeup: !!k.makeup, finalized: false, records: {} };
  return db.attendance[key];
}
function merge(target, patch) {
  Object.keys(patch).forEach((f) => { if (patch[f] === null) delete target[f]; else target[f] = structuredClone(patch[f]); });
}

module.exports = {
  accounts: {
    async list() { return clone(db.accounts); },
    async findById(id) { return clone(db.accounts.find((a) => a.id === id)); },
    async findByLogin(login) { return clone(db.accounts.find((a) => a.login === login)); },
    async create(a) { db.accounts.push(clone(a)); return clone(a); },
    async update(id, patch) {
      const a = db.accounts.find((x) => x.id === id);
      if (!a) return null;
      Object.assign(a, clone(patch));
      return clone(a);
    }
  },
  groups: {
    async list() { return clone(db.groups); },
    async findById(id) { return clone(db.groups.find((g) => g.id === id)); },
    async create(g) { db.groups.push(clone(g)); return clone(g); }
  },
  students: {
    async list() { return clone(db.students); },
    async findById(id) { return clone(db.students.find((s) => s.id === id)); },
    async create(s) { db.students.push(clone(s)); return clone(s); },
    async update(id, patch) {
      const s = db.students.find((x) => x.id === id);
      if (!s) return null;
      Object.assign(s, clone(patch));
      return clone(s);
    }
  },
  attendance: {
    async findSheet(date, groupId, makeup) { return clone(db.attendance[sheetKey({ date, groupId, makeup })]); },
    async listSheets(f) {
      f = f || {};
      return clone(Object.values(db.attendance).filter((s) =>
        has(f.groupIds, s.groupId) && (!f.groupId || s.groupId === f.groupId) &&
        (!f.month || s.date.slice(0, 7) === f.month) && (!f.date || s.date === f.date)
      )) || [];
    },
    async patchRecord(key, studentId, patch) {
      const sheet = sheetFor(key);
      const rec = sheet.records[studentId] || (sheet.records[studentId] = {});
      merge(rec, patch);
      return clone(rec);
    },
    async finalize(key, meta) {
      const sheet = sheetFor(key);
      if (sheet.finalized) return false;
      sheet.finalized = true;
      Object.assign(sheet, clone(meta || {}));
      return true;
    }
  },
  payments: {
    async get(month, sid, gid) { return db.payments[month + '|' + sid + '|' + gid] || null; },
    async set(month, sid, gid, status) { db.payments[month + '|' + sid + '|' + gid] = status; },
    async remove(month, sid, gid) { delete db.payments[month + '|' + sid + '|' + gid]; },
    async list(f) {
      f = f || {};
      return Object.keys(db.payments).map((k) => {
        const p = k.split('|');
        return { month: p[0], studentId: p[1], groupId: p[2], status: db.payments[k] };
      }).filter((r) => !f.month || r.month === f.month);
    }
  },
  exams: {
    async list(f) {
      f = f || {};
      return clone(db.exams.filter((e) => (!f.groupId || e.groupId === f.groupId) && has(f.groupIds, e.groupId))) || [];
    },
    async findById(id) { return clone(db.exams.find((e) => e.id === id)); },
    async create(e) { db.exams.push(clone(e)); return clone(e); }
  },
  scores: {
    async get(examId, sid) { return clone(db.scores[examId + '|' + sid]); },
    async save(examId, sid, patch) {
      const k = examId + '|' + sid;
      const cur = db.scores[k] || (db.scores[k] = {});
      merge(cur, patch);
      return clone(cur);
    },
    async list(f) {
      f = f || {};
      return Object.keys(db.scores).map((k) => {
        const p = k.split('|');
        return { examId: p[0], studentId: p[1], score: db.scores[k].score, notified: !!db.scores[k].notified };
      }).filter((r) => has(f.examIds, r.examId) && has(f.studentIds, r.studentId));
    }
  },
  notifications: {
    async list() { return clone(db.notifications.slice().sort((a, b) => b.ts - a.ts)) || []; },
    async findById(id) { return clone(db.notifications.find((n) => n.id === id)); },
    async create(n) { db.notifications.unshift(clone(n)); return clone(n); },
    async update(id, patch) {
      const n = db.notifications.find((x) => x.id === id);
      if (!n) return null;
      Object.assign(n, clone(patch));
      return clone(n);
    }
  },
  settings: {
    async get() { return clone(db.settings); },
    async update(patch) { Object.assign(db.settings, clone(patch)); return clone(db.settings); }
  },
  admin: {
    async resetActivity() {
      db.attendance = {}; db.payments = {}; db.exams = []; db.scores = {}; db.notifications = [];
    }
  }
};
