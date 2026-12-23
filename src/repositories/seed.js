// Demo data (same idea as the frontend's buildSeed). Used ONLY by the temporary in-memory repository.
const bcrypt = require('bcryptjs');
const { daysAgo, prevMonth, monthStr } = require('../utils/dates');

function buildSeed() {
  let seed = 7;
  const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
  const hash = (p) => bcrypt.hashSync(p, 10);

  const db = {
    accounts: [
      { id: 'A1', name: 'Admin User', login: 'admin@edutracker.com', passwordHash: hash('admin123'), role: 'admin' },
      { id: 'A2', name: 'Mr. Ahmed Hassan', login: 'teacher@edutracker.com', passwordHash: hash('teacher123'), role: 'teacher', teacher: 'Mr. Ahmed Hassan' },
      { id: 'A3', name: 'Hassan Mahmoud', login: '01000001001', passwordHash: hash('parent123'), role: 'parent' }
    ],
    groups: [
      { id: 'G1', subject: 'Physics', teacher: 'Mr. Ahmed Hassan', days: 'Sat and Tue', time: '4:00 PM', place: 'Al Nour Center - Hall 1', capacity: 20, price: 150 },
      { id: 'G2', subject: 'Chemistry', teacher: 'Mr. Sameh Nabil', days: 'Sun and Wed', time: '5:30 PM', place: 'Al Nour Center - Hall 2', capacity: 20, price: 140 },
      { id: 'G3', subject: 'Mathematics', teacher: 'Mr. Ahmed Hassan', days: 'Mon and Thu', time: '3:00 PM', place: 'Al Amal Center', capacity: 15, price: 160 },
      { id: 'G4', subject: 'Arabic Language', teacher: 'Mr. Tamer Wael', days: 'Saturday', time: '6:00 PM', place: 'Al Amal Center', capacity: 25, price: 100 },
      { id: 'G5', subject: 'English Language', teacher: 'Ms. Rania Salah', days: 'Tuesday', time: '7:00 PM', place: 'Al Nour Center - Hall 1', capacity: 25, price: 120 }
    ],
    students: [], attendance: {}, payments: {}, exams: [], scores: {}, notifications: [],
    settings: { notifyAbsent: true, notifyLowGrade: true }
  };

  const list = [
    ['Omar Hassan', 'Grade 12', 'Science', 'Al Nasr Secondary School', ['G1', 'G2', 'G4'], 'Hassan Mahmoud'],
    ['Nour Hassan', 'Grade 11', 'Math', 'Al Nasr Secondary School', ['G1', 'G3', 'G5'], 'Hassan Mahmoud'],
    ['Youssef Adel', 'Grade 12', 'Science', 'Al Shaheed School', ['G1', 'G2', 'G5'], 'Adel Fawzy'],
    ['Mariam Samir', 'Grade 12', 'Science', 'Al Shaheed School', ['G1', 'G2', 'G4'], 'Samir Aziz'],
    ['Ahmed Khaled', 'Grade 11', 'Math', 'Al Salam School', ['G1', 'G3', 'G4'], 'Khaled Younis'],
    ['Salma Mostafa', 'Grade 10', 'General', 'Al Salam School', ['G3', 'G4', 'G5'], 'Mostafa Gamal'],
    ['Hana Tarek', 'Grade 11', 'Arts', 'Al Nasr Secondary School', ['G4', 'G5'], 'Tarek Anwar'],
    ['Karim Essam', 'Grade 12', 'Math', 'Al Shaheed School', ['G1', 'G3', 'G4'], 'Essam Lotfy']
  ];
  list.forEach((r, i) => {
    db.students.push({
      id: 'S' + (1001 + i), name: r[0], grade: r[1], track: r[2], school: r[3], groups: r[4],
      parentName: r[5], parentPhone: i === 1 ? '01000001001' : '0100000' + (1001 + i), barcode: '2026' + (1001 + i)
    });
  });

  const events = [];
  for (let d = 1; d <= 5; d++) {
    const date = daysAgo(d);
    db.groups.forEach((g) => {
      const sheet = { date, groupId: g.id, makeup: false, finalized: true, records: {} };
      db.students.forEach((s) => {
        if (s.groups.indexOf(g.id) < 0) return;
        const r = rnd();
        let st = 'present', t = '16:0' + Math.floor(rnd() * 9);
        if (r > 0.95) { st = 'excused'; t = ''; }
        else if (r > 0.88) { st = 'absent'; t = ''; }
        else if (r > 0.78) { st = 'late'; t = '16:2' + Math.floor(rnd() * 9); }
        const x = { status: st, time: t, notified: true };
        if (st === 'present' || st === 'late') x.hw = rnd() > 0.25;
        sheet.records[s.id] = x;
        if (st === 'absent') events.push({ ts: new Date(date + 'T20:00:00').getTime(), type: 'absent', studentId: s.id, groupId: g.id,
          text: s.name + ' was absent from ' + g.subject + ' on ' + date + '.' });
      });
      db.attendance[date + '|' + g.id] = sheet;
    });
  }

  [prevMonth(), monthStr()].forEach((m, mi) => {
    db.students.forEach((s) => {
      s.groups.forEach((gid) => {
        const r = rnd();
        const k = m + '|' + s.id + '|' + gid;
        if (mi === 0) db.payments[k] = r < 0.8 ? 'paid' : r < 0.9 ? 'exempt' : 'late';
        else if (r < 0.5) db.payments[k] = 'paid';
        else if (r < 0.55) db.payments[k] = 'exempt';
      });
    });
  });

  let eid = 0;
  [['Monthly exam', 50, 20], ['Quiz', 10, 10], ['Weekly exam', 20, 3]].forEach((t) => {
    db.groups.forEach((g) => {
      const e = { id: 'E' + (++eid), groupId: g.id, type: t[0], title: '', date: daysAgo(t[2]), max: t[1] };
      db.exams.push(e);
      db.students.forEach((s) => {
        if (s.groups.indexOf(g.id) < 0) return;
        const sc = Math.round(e.max * (0.35 + rnd() * 0.65));
        db.scores[e.id + '|' + s.id] = { score: sc, notified: true };
        if (sc / e.max < 0.5) events.push({ ts: new Date(e.date + 'T21:00:00').getTime(), type: 'grade', studentId: s.id, groupId: g.id,
          text: s.name + ' scored ' + sc + '/' + e.max + ' (' + Math.round(sc / e.max * 100) + '%) in ' + g.subject + ' - ' + t[0] + '.' });
      });
    });
  });

  events.sort((a, b) => b.ts - a.ts);
  events.slice(0, 10).forEach((e, i) => {
    db.notifications.push({ id: 'N' + (i + 1), type: e.type, studentId: e.studentId, groupId: e.groupId, text: e.text, ts: e.ts,
      readBy: [], whatsapp: { status: 'sent' }, meta: null });
  });
  return db;
}

module.exports = { buildSeed };
