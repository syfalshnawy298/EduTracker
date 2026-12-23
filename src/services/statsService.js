// Attendance rate, average grade, history... computed in ONE pass for many students (fast for lists).
const repo = require('../repositories');

const pctOf = (score, max) => score / max * 100;

async function buildStats(studentIds, groupIds) {
  const idSet = new Set(studentIds);
  const out = {};
  studentIds.forEach((id) => { out[id] = { counts: { present: 0, late: 0, absent: 0, excused: 0 }, history: [], scores: [] }; });

  const sheets = await repo.attendance.listSheets({ groupIds: groupIds });
  sheets.forEach((sh) => {
    Object.keys(sh.records).forEach((sid) => {
      const rec = sh.records[sid];
      if (!idSet.has(sid) || !rec.status) return;
      out[sid].counts[rec.status]++;
      out[sid].history.push({ date: sh.date, groupId: sh.groupId, makeup: !!sh.makeup, status: rec.status, time: rec.time || '' });
    });
  });

  const exams = await repo.exams.list({ groupIds: groupIds });
  const examMap = {};
  exams.forEach((e) => { examMap[e.id] = e; });
  const scores = await repo.scores.list({ examIds: exams.map((e) => e.id), studentIds: studentIds });
  scores.forEach((sc) => {
    const e = examMap[sc.examId];
    if (!e || !out[sc.studentId]) return;
    out[sc.studentId].scores.push({ examId: e.id, groupId: e.groupId, type: e.type, title: e.title, date: e.date, max: e.max, score: sc.score, percent: pctOf(sc.score, e.max) });
  });

  studentIds.forEach((id) => {
    const o = out[id], c = o.counts;
    o.history.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
    o.scores.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    const counted = c.present + c.late + c.absent;
    o.rate = counted ? Math.round((c.present + c.late) / counted * 100) : null;   // late counts as attended, excused is ignored
    o.avg = o.scores.length ? Math.round(o.scores.reduce((a, x) => a + x.percent, 0) / o.scores.length) : null;
    o.low = o.scores.filter((x) => x.percent < 50).length;
  });
  return out;
}

// "Weak" = the last two exams (oldest -> newest list) are both below 50%
function isWeak(list) {
  const n = list.length;
  return n >= 2 && list[n - 1].percent < 50 && list[n - 2].percent < 50;
}

module.exports = { buildStats, isWeak, pctOf };
