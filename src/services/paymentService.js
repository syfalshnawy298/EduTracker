const repo = require('../repositories');
const v = require('../utils/validate');
const fees = require('./fees');
const notifications = require('./notificationService');
const messages = require('../utils/messages');
const { getScope } = require('./accessService');
const { monthStr } = require('../utils/dates');
const { notFound, badRequest } = require('../utils/errors');

const STATUSES = ['paid', 'late', 'exempt'];
const DAY = 24 * 60 * 60 * 1000;
const monthOf = (q) => (q ? v.month(q, 'month') : monthStr());

async function sheet(user, query) {
  const month = monthOf(query.month);
  const scope = await getScope(user);
  const group = scope.groups.find((g) => g.id === v.str(query.groupId, 'groupId', { max: 50 }));
  if (!group) throw notFound('Group not found.');
  const payMap = await fees.loadPayMap(month);
  const list = scope.enrolledIn(group.id);
  let paid = 0, exempt = 0;
  const students = list.map((s) => {
    const status = fees.statusOf(payMap, s.id, group.id);
    if (status === 'paid') paid++; else if (status === 'exempt') exempt++;
    return { studentId: s.id, name: s.name, status: status, owes: fees.owes(payMap, s.id, group.id) };
  });
  const owe = list.length - paid - exempt;
  return {
    group: group, month: month,
    summary: { collected: paid * group.price, remaining: owe * group.price, paidCount: paid, oweCount: owe, exemptCount: exempt, total: list.length, price: group.price },
    students: students
  };
}

// Mark a student's fee for a month. status = null removes the record (same as tapping the active button again)
async function setStatus(user, body) {
  const month = v.month(body.month, 'month');
  const scope = await getScope(user);
  const group = scope.groups.find((g) => g.id === v.str(body.groupId, 'groupId', { max: 50 }));
  if (!group) throw notFound('Group not found.');
  const student = scope.enrolledIn(group.id).find((s) => s.id === v.str(body.studentId, 'studentId', { max: 50 }));
  if (!student) throw badRequest('This student is not enrolled in this group.');
  const status = body.status === null ? null : v.oneOf(body.status, 'status', STATUSES);
  if (status === null) await repo.payments.remove(month, student.id, group.id);
  else await repo.payments.set(month, student.id, group.id, status);
  return { studentId: student.id, groupId: group.id, month: month, status: status };
}

async function overdue(user, query) {
  const month = monthOf(query.month);
  const scope = await getScope(user);
  const payMap = await fees.loadPayMap(month);
  return { month: month, items: fees.overdueList(scope, payMap, month, true) };
}

async function findRecentReminder(month) {
  const all = await repo.notifications.list();
  return (item) => all.some((n) => n.meta && n.meta.kind === 'fee' && n.meta.month === month &&
    n.studentId === item.studentId && n.groupId === item.groupId && Date.now() - n.ts < DAY);
}

async function sendReminder(scope, item, month) {
  const student = scope.allStudents.find((s) => s.id === item.studentId);
  const group = scope.groups.find((g) => g.id === item.groupId);
  const fee = group.subject + ' (' + group.price + ' EGP)';
  await notifications.create({
    type: 'info', student, group,
    text: 'Fees reminder for ' + month + ' - ' + fee + ' for ' + student.name + '.',
    waText: messages.fee(student, group, month),
    meta: { kind: 'fee', month }
  });
}

// Send the fee reminder to parents on WhatsApp. Skips anyone reminded in the last 24h (unless force = true).
async function remind(user, body) {
  const month = monthOf(body.month);
  const scope = await getScope(user);
  const payMap = await fees.loadPayMap(month);
  const items = fees.overdueList(scope, payMap, month, false)
    .filter((x) => !body.groupId || x.groupId === body.groupId)
    .filter((x) => !body.studentId || x.studentId === body.studentId);
  const wasReminded = await findRecentReminder(month);
  const due = items.filter((x) => body.force === true || !wasReminded(x));
  for (const item of due) await sendReminder(scope, item, month);
  return { month, reminded: due.length, skipped: items.length - due.length };
}

module.exports = { sheet, setStatus, overdue, remind };
