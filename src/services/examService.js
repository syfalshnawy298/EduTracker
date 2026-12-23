const repo = require('../repositories');
const v = require('../utils/validate');
const notifications = require('./notificationService');
const messages = require('../utils/messages');
const { getScope } = require('./accessService');
const { buildStats, isWeak } = require('./statsService');
const { notFound, badRequest } = require('../utils/errors');

const TYPES = ['Quiz', 'Weekly exam', 'Monthly exam'];
const PASS_RATIO = 0.5;
const MAX_SCORE_ITEMS = 500;

function groupOf(scope, id) {
  const g = scope.groups.find((x) => x.id === id);
  if (!g) throw notFound('Group not found.');
  return g;
}
async function examOf(scope, examId) {
  const e = await repo.exams.findById(examId);
  if (!e || !scope.groupIdSet.has(e.groupId)) throw notFound('Exam not found.');
  return e;
}

async function list(user, groupId) {
  const scope = await getScope(user);
  const g = groupOf(scope, v.str(groupId, 'groupId', { max: 50 }));
  const enrolled = scope.enrolledIn(g.id);
  const ids = new Set(enrolled.map((s) => s.id));
  const exams = (await repo.exams.list({ groupId: g.id })).sort((a, b) => (a.date < b.date ? 1 : -1));
  const scores = await repo.scores.list({ examIds: exams.map((e) => e.id) });
  return exams.map((e) => Object.assign({}, e, {
    enrolled: enrolled.length,
    scored: scores.filter((sc) => sc.examId === e.id && ids.has(sc.studentId)).length
  }));
}

async function create(user, body) {
  const scope = await getScope(user);
  const g = groupOf(scope, v.str(body.groupId, 'groupId', { max: 50 }));
  const e = {
    id: 'E' + Date.now() + Math.floor(Math.random() * 1000), groupId: g.id,
    type: v.oneOf(body.type, 'type', TYPES),
    title: v.str(body.title, 'Title', { max: 100, optional: true }),
    date: v.date(body.date, 'date'),
    max: v.num(body.max, 'Max score', { min: 1, max: 1000 })
  };
  await repo.exams.create(e);
  return e;
}

async function getScores(user, examId) {
  const scope = await getScope(user);
  const e = await examOf(scope, examId);
  const scores = await repo.scores.list({ examIds: [e.id] });
  return {
    exam: e,
    students: scope.enrolledIn(e.groupId).map((s) => {
      const r = scores.find((x) => x.studentId === s.id);
      return { studentId: s.id, name: s.name, score: r ? r.score : null };
    })
  };
}

// Checks the whole list before anything is written. A blank score is skipped.
function validateScores(rawItems, enrolled, maxScore) {
  const items = Array.isArray(rawItems) ? rawItems : [];
  if (!items.length || items.length > MAX_SCORE_ITEMS) throw badRequest('scores must be a non-empty list.');
  const clean = [];
  items.forEach((item) => {
    const studentId = v.str(item && item.studentId, 'studentId', { max: 50 });
    const student = enrolled.find((x) => x.id === studentId);
    if (!student) throw badRequest('Student ' + studentId + ' is not enrolled in this group.');
    if (item.score === null || item.score === '') return;
    const score = v.num(item.score, 'Score for ' + student.name, { min: 0, max: maxScore });
    clean.push({ student, score });
  });
  return clean;
}

async function alertLowGrade({ student, score }, exam, group) {
  const percent = Math.round(score / exam.max * 100);
  const result = score + '/' + exam.max + ' (' + percent + '%)';
  await notifications.create({
    type: 'grade', student, group,
    text: student.name + ' scored ' + result + ' in ' + group.subject + ' - ' + exam.type + '.',
    waText: messages.grade(student, group, exam, score, percent)
  });
  await repo.scores.save(exam.id, student.id, { notified: true });
}

// Saves one score. Returns true if the parent was alerted (only once per score).
async function saveScore(entry, exam, group, notifyLowGrade) {
  const old = await repo.scores.get(exam.id, entry.student.id);
  const alreadyNotified = Boolean(old && old.notified);
  await repo.scores.save(exam.id, entry.student.id, { score: entry.score, notified: alreadyNotified });
  const isLow = entry.score / exam.max < PASS_RATIO;
  const shouldAlert = isLow && notifyLowGrade && !alreadyNotified;
  if (shouldAlert) await alertLowGrade(entry, exam, group);
  return shouldAlert;
}

async function saveScores(user, examId, body) {
  const scope = await getScope(user);
  const exam = await examOf(scope, examId);
  const group = groupOf(scope, exam.groupId);
  const entries = validateScores(body.scores, scope.enrolledIn(group.id), exam.max);
  const settings = await repo.settings.get();
  let alerts = 0;
  for (const entry of entries) {
    if (await saveScore(entry, exam, group, settings.notifyLowGrade)) alerts++;
  }
  return { saved: entries.length, alerts };
}

// Ranking of a group by average percentage. "weak" = last two exams both below 50%
async function ranking(user, groupId) {
  const scope = await getScope(user);
  const g = groupOf(scope, v.str(groupId, 'groupId', { max: 50 }));
  const enrolled = scope.enrolledIn(g.id);
  const stats = await buildStats(enrolled.map((s) => s.id), [g.id]);
  const rows = enrolled.map((s) => {
    const sc = stats[s.id].scores;
    return { s: s, n: sc.length, avg: sc.length ? sc.reduce((a, x) => a + x.percent, 0) / sc.length : null, weak: isWeak(sc) };
  }).filter((r) => r.avg != null).sort((a, b) => b.avg - a.avg);
  const total = rows.reduce((a, r) => a + r.avg, 0);
  return {
    groupAverage: rows.length ? Math.round(total / rows.length) : null,
    students: rows.map((r, i) => ({ rank: i + 1, studentId: r.s.id, name: r.s.name, average: Math.round(r.avg), exams: r.n, weak: r.weak, top: i < 3 }))
  };
}

module.exports = { list, create, getScores, saveScores, ranking };
