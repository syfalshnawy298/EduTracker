// Fills an EMPTY database with the demo data (3 accounts, 5 groups, 8 students, attendance, fees, exams...).
// It runs only when the accounts table is empty, so your own data is never overwritten.
const { buildSeed } = require('../seed');

const norm = (v) => (v === undefined ? null : typeof v === 'boolean' ? (v ? 1 : 0) : v);

function seedIfEmpty(db) {
  if (db.prepare('SELECT COUNT(*) AS n FROM accounts').get().n > 0) return false;
  const s = buildSeed();
  const ins = (sql, ...p) => db.prepare(sql).run(...p.map(norm));

  db.exec('BEGIN');
  try {
    s.accounts.forEach((a) => ins('INSERT INTO accounts (id, name, login, password_hash, role, teacher) VALUES (?,?,?,?,?,?)', a.id, a.name, a.login, a.passwordHash, a.role, a.teacher));
    s.groups.forEach((g) => ins('INSERT INTO class_groups (id, subject, teacher, days, time, place, capacity, price) VALUES (?,?,?,?,?,?,?,?)', g.id, g.subject, g.teacher, g.days, g.time, g.place, g.capacity, g.price));
    s.students.forEach((st) => {
      ins('INSERT INTO students (id, name, grade, track, school, parent_name, parent_phone, barcode) VALUES (?,?,?,?,?,?,?,?)', st.id, st.name, st.grade, st.track, st.school, st.parentName, st.parentPhone, st.barcode);
      st.groups.forEach((gid) => ins('INSERT INTO student_groups (student_id, group_id) VALUES (?,?)', st.id, gid));
    });
    ins('INSERT INTO settings (id, notify_absent, notify_low_grade) VALUES (1,?,?)', s.settings.notifyAbsent, s.settings.notifyLowGrade);

    Object.keys(s.attendance).forEach((k) => {
      const sh = s.attendance[k];
      ins('INSERT INTO attendance_sheets (date, group_id, makeup, finalized) VALUES (?,?,?,?)', sh.date, sh.groupId, sh.makeup, sh.finalized);
      Object.keys(sh.records).forEach((sid) => {
        const r = sh.records[sid];
        ins('INSERT INTO attendance_records (date, group_id, makeup, student_id, status, time, hw, notified) VALUES (?,?,?,?,?,?,?,?)',
          sh.date, sh.groupId, sh.makeup, sid, r.status, r.time, r.hw, r.notified);
      });
    });
    Object.keys(s.payments).forEach((k) => {
      const p = k.split('|');
      ins('INSERT INTO payments (month, student_id, group_id, status) VALUES (?,?,?,?)', p[0], p[1], p[2], s.payments[k]);
    });
    s.exams.forEach((e) => ins('INSERT INTO exams (id, group_id, type, title, date, max_score) VALUES (?,?,?,?,?,?)', e.id, e.groupId, e.type, e.title, e.date, e.max));
    Object.keys(s.scores).forEach((k) => {
      const p = k.split('|');
      ins('INSERT INTO scores (exam_id, student_id, score, notified) VALUES (?,?,?,?)', p[0], p[1], s.scores[k].score, s.scores[k].notified);
    });
    s.notifications.forEach((n) => ins('INSERT INTO notifications (id, type, student_id, group_id, text, ts, whatsapp, meta) VALUES (?,?,?,?,?,?,?,?)',
      n.id, n.type, n.studentId, n.groupId, n.text, n.ts, JSON.stringify(n.whatsapp), null));
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
  return true;
}
module.exports = { seedIfEmpty };
