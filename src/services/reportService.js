// Monthly report of one student: attendance, homework, fees per group + exams of the month (JSON or CSV)
const repo = require('../repositories');
const fees = require('./fees');
const { getScope } = require('./accessService');
const { buildStats } = require('./statsService');
const { toCSV } = require('../utils/csv');
const { notFound } = require('../utils/errors');

const GROUP_HEAD = ['Group', 'Present', 'Absent', 'Late', 'Excused', 'Homework', 'Fees'];
const EXAM_HEAD = ['Subject', 'Exam', 'Date', 'Score', 'Percent'];

async function monthly(user, studentId, month) {
  const scope = await getScope(user);
  const s = scope.students.find((x) => x.id === studentId);
  if (!s) throw notFound('Student not found.');
  const myGroups = s.groups.filter((g) => scope.groupIdSet.has(g)).map((gid) => scope.allGroups.find((g) => g.id === gid)).filter(Boolean);
  const sheets = await repo.attendance.listSheets({ groupIds: myGroups.map((g) => g.id), month: month });
  const payMap = await fees.loadPayMap(month);
  const stats = (await buildStats([s.id], myGroups.map((g) => g.id)))[s.id];

  const groups = myGroups.map((g) => {
    const c = { present: 0, absent: 0, late: 0, excused: 0 };
    let hy = 0, hn = 0;
    sheets.filter((sh) => sh.groupId === g.id).forEach((sh) => {
      const r = sh.records[s.id];
      if (!r || !r.status) return;
      c[r.status]++;
      if (r.hw === true) hy++;
      if (r.hw === false) hn++;
    });
    return { subject: g.subject, present: c.present, absent: c.absent, late: c.late, excused: c.excused,
      homework: { done: hy, total: hy + hn }, fees: fees.labelOf(fees.statusOf(payMap, s.id, g.id)) };
  });
  const subjectOf = {};
  myGroups.forEach((g) => { subjectOf[g.id] = g.subject; });
  const exams = stats.scores.filter((x) => x.date.slice(0, 7) === month).map((x) => ({
    subject: subjectOf[x.groupId], exam: x.type + (x.title ? ' - ' + x.title : ''), date: x.date, score: x.score, max: x.max, percent: Math.round(x.percent)
  }));
  return { student: { id: s.id, name: s.name, grade: s.grade, track: s.track }, month: month, groups: groups, exams: exams };
}

function toCsvText(r) {
  const rows = [['Monthly report', r.student.name, r.month], [], GROUP_HEAD]
    .concat(r.groups.map((g) => [g.subject, g.present, g.absent, g.late, g.excused, g.homework.done + ' of ' + g.homework.total, g.fees]))
    .concat([[], EXAM_HEAD])
    .concat(r.exams.map((e) => [e.subject, e.exam, e.date, e.score + ' / ' + e.max, e.percent + '%']));
  return toCSV(rows);
}

module.exports = { monthly, toCsvText };
