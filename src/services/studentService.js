const repo = require('../repositories');
const v = require('../utils/validate');
const whatsapp = require('./whatsappService');
const messages = require('../utils/messages');
const fees = require('./fees');
const { getScope, isStaff } = require('./accessService');
const { buildStats } = require('./statsService');
const { monthStr } = require('../utils/dates');
const { normalizeDigits, isEgyptMobile } = require('../utils/phone');
const { badRequest, notFound, conflict } = require('../utils/errors');

const basic = (s) => ({ id: s.id, name: s.name, grade: s.grade, track: s.track, school: s.school, parentName: s.parentName, parentPhone: s.parentPhone, barcode: s.barcode });

// Students table: attendance rate, average grade and how many groups have unpaid fees this month
async function list(user, q) {
  const scope = await getScope(user);
  const text = q ? v.str(q, 'q', { max: 100, optional: true }).toLowerCase() : '';
  let students = scope.students;
  if (text) students = students.filter((s) => (s.name + ' ' + s.id + ' ' + s.barcode + ' ' + s.school).toLowerCase().indexOf(text) > -1);
  const stats = await buildStats(students.map((s) => s.id), scope.groupIds);
  const payMap = await fees.loadPayMap(monthStr());
  return students.map((s) => ({
    id: s.id, name: s.name, grade: s.grade, track: s.track, school: s.school,
    attendanceRate: stats[s.id].rate,
    averageGrade: stats[s.id].avg,
    unpaidGroups: s.groups.filter((g) => scope.groupIdSet.has(g) && fees.owes(payMap, s.id, g)).length
  }));
}

async function create(user, body) {
  const phone = normalizeDigits(v.str(body.parentPhone, 'Parent phone', { max: 20 })).trim();
  if (!isEgyptMobile(phone)) throw badRequest('Parent phone must be 11 digits and start with 01.');
  const data = {
    name: v.str(body.name, 'Student name', { max: 100 }),
    grade: v.str(body.grade, 'Grade', { max: 30 }),
    track: v.str(body.track, 'Track', { max: 30 }),
    school: v.str(body.school, 'School', { max: 150, optional: true }),
    parentName: v.str(body.parentName, 'Parent name', { max: 100, optional: true }),
    parentPhone: phone
  };
  const groupIds = v.idList(body.groups, 'groups', { min: 1 });
  const scope = await getScope(user);
  groupIds.forEach((id) => { if (!scope.groupIdSet.has(id)) throw notFound('Group ' + id + ' not found.'); });
  groupIds.forEach((id) => {
    const g = scope.groups.find((x) => x.id === id);
    if (scope.enrolledIn(id).length >= g.capacity) throw conflict('Group ' + g.subject + ' is full.');
  });
  // id and barcode follow the frontend rule: S<number> and 2026<number>
  const n = Math.max.apply(null, scope.allStudents.map((s) => +s.id.slice(1)).concat([1000])) + 1;
  const student = Object.assign({ id: 'S' + n, groups: groupIds, barcode: '2026' + n }, data);
  await repo.students.create(student);
  return basic(student);
}

async function profile(user, id) {
  const scope = await getScope(user);
  const s = scope.students.find((x) => x.id === id);
  if (!s) throw notFound('Student not found.');
  const stats = (await buildStats([s.id], scope.groupIds))[s.id];
  const month = monthStr();
  const payMap = await fees.loadPayMap(month);
  const groups = s.groups.filter((g) => scope.groupIdSet.has(g)).map((gid) => scope.allGroups.find((g) => g.id === gid)).filter(Boolean);
  const groupName = {};
  scope.allGroups.forEach((g) => { groupName[g.id] = g.subject; });
  const unpaid = groups.filter((g) => fees.owes(payMap, s.id, g.id)).length;
  const staff = isStaff(user);
  return {
    student: basic(s),
    whatsappLink: staff ? whatsapp.link(s.parentPhone, messages.greet(s)) : null,
    stats: {
      attendanceRate: stats.rate, attendedSessions: stats.counts.present + stats.counts.late, absences: stats.counts.absent,
      counts: stats.counts, averageGrade: stats.avg, examsCount: stats.scores.length, lowGrades: stats.low
    },
    fees: { month: month, unpaidGroups: unpaid },
    groups: groups.map((g) => ({
      id: g.id, subject: g.subject, teacher: g.teacher, days: g.days, time: g.time, place: g.place, price: g.price,
      fee: { status: fees.statusOf(payMap, s.id, g.id), owes: fees.owes(payMap, s.id, g.id) }
    })),
    scores: stats.scores.slice().reverse().map((x) => Object.assign({ subject: groupName[x.groupId] }, x, { percent: Math.round(x.percent) })),
    attendanceHistory: stats.history.slice(0, 10).map((h) => Object.assign({ subject: groupName[h.groupId] }, h)),
    canEdit: staff
  };
}

// Change which groups a student is in. A teacher only changes THEIR groups; groups of other teachers stay untouched.
async function updateGroups(user, id, body) {
  const chosen = v.idList(body.groups, 'groups');
  const scope = await getScope(user);
  const s = scope.students.find((x) => x.id === id);
  if (!s) throw notFound('Student not found.');
  chosen.forEach((gid) => { if (!scope.groupIdSet.has(gid)) throw notFound('Group ' + gid + ' not found.'); });
  const next = s.groups.filter((g) => !scope.groupIdSet.has(g)).concat(chosen);
  if (!next.length) throw badRequest('A student must stay in at least one group.');
  chosen.forEach((gid) => {
    const g = scope.groups.find((x) => x.id === gid);
    if (s.groups.indexOf(gid) < 0 && scope.enrolledIn(gid).length >= g.capacity) throw conflict('Group ' + g.subject + ' is full.');
  });
  const updated = await repo.students.update(s.id, { groups: next });
  return { id: updated.id, groups: updated.groups };
}

module.exports = { list, create, profile, updateGroups };
