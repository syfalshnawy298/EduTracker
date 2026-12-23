/**
 * Attendance of ONE session = (date, group, makeup yes/no).
 * Flow in the classroom: scan barcodes / tap statuses -> "Finalize" locks the sheet,
 * marks everyone left as ABSENT and sends the absence alert to those parents.
 */
const repo = require('../repositories');
const v = require('../utils/validate');
const whatsapp = require('./whatsappService');
const messages = require('../utils/messages');
const fees = require('./fees');
const notifications = require('./notificationService');
const { getScope } = require('./accessService');
const { nowTime, todayStr } = require('../utils/dates');
const { notFound, conflict, badRequest } = require('../utils/errors');

const STATUSES = ['present', 'absent', 'late', 'excused'];

// Validates the session identity and loads everything we need about it
async function loadSession(user, src) {
  const makeup = src.makeup === true || src.makeup === 'true';
  const date = src.date ? v.date(src.date, 'date') : todayStr();
  const groupId = v.str(src.groupId, 'groupId', { max: 50 });
  const scope = await getScope(user);
  const group = scope.groups.find((g) => g.id === groupId);
  if (!group) throw notFound('Group not found.');
  const enrolled = scope.enrolledIn(group.id);
  const sheet = (await repo.attendance.findSheet(date, group.id, makeup)) || { date: date, groupId: group.id, makeup: makeup, finalized: false, records: {} };
  return { key: { date: date, groupId: group.id, makeup: makeup }, group, enrolled, sheet, scope };
}
function enrolledStudent(ctx, studentId) {
  const s = ctx.enrolled.find((x) => x.id === v.str(studentId, 'studentId', { max: 50 }));
  if (!s) throw badRequest('This student is not enrolled in this group.');
  return s;
}
const lockedError = () => conflict('Attendance is finalized and locked for this session.');

// The attendance sheet: one row per enrolled student with status, homework and fee state
async function getSheet(user, query) {
  const ctx = await loadSession(user, query);
  const payMap = await fees.loadPayMap(ctx.key.date.slice(0, 7));
  const summary = { present: 0, late: 0, absent: 0, excused: 0, unmarked: 0 };
  const students = ctx.enrolled.map((s) => {
    const r = ctx.sheet.records[s.id] || {};
    if (r.status) summary[r.status]++; else summary.unmarked++;
    return {
      studentId: s.id, name: s.name, status: r.status || null, time: r.time || '',
      homework: typeof r.hw === 'boolean' ? r.hw : null,
      fee: { status: fees.statusOf(payMap, s.id, ctx.group.id), owes: fees.owes(payMap, s.id, ctx.group.id) },
      whatsappLink: r.status === 'absent' ? whatsapp.link(s.parentPhone, messages.absent(s, ctx.group, ctx.key.date)) : null
    };
  });
  return { group: ctx.group, date: ctx.key.date, makeup: ctx.key.makeup, finalized: !!ctx.sheet.finalized, summary, students };
}

// Tap a status button. status = null clears it (same as tapping the active button again)
async function setStatus(user, body) {
  const ctx = await loadSession(user, body);
  if (ctx.sheet.finalized) throw lockedError();
  const s = enrolledStudent(ctx, body.studentId);
  const status = body.status === null ? null : v.oneOf(body.status, 'status', STATUSES);
  const patch = status === null ? { status: null, time: '' } : { status: status, time: (status === 'present' || status === 'late') ? nowTime() : '' };
  await repo.attendance.patchRecord(ctx.key, s.id, patch);
  return { studentId: s.id, status: status, time: patch.time };
}

// Homework done yes/no/unset. Still allowed after the sheet is finalized (as in the frontend)
async function setHomework(user, body) {
  const ctx = await loadSession(user, body);
  const s = enrolledStudent(ctx, body.studentId);
  const hw = body.homework === null ? null : v.bool(body.homework, 'homework');
  await repo.attendance.patchRecord(ctx.key, s.id, { hw: hw });
  return { studentId: s.id, homework: hw };
}

// Barcode scanner: scanner types the code and presses Enter
async function scan(user, body) {
  const ctx = await loadSession(user, body);
  const code = v.str(body.code, 'code', { max: 50 });
  if (ctx.sheet.finalized) throw lockedError();
  const s = ctx.scope.allStudents.find((x) => x.barcode === code || x.id.toLowerCase() === code.toLowerCase());
  if (!s) throw notFound('No student found with this barcode.');
  if (s.groups.indexOf(ctx.group.id) < 0) throw badRequest(s.name + ' is not enrolled in this group.');
  const cur = ctx.sheet.records[s.id];
  if (cur && (cur.status === 'present' || cur.status === 'late')) throw conflict(s.name + ' was already checked in (' + cur.time + ').');
  const time = nowTime();
  await repo.attendance.patchRecord(ctx.key, s.id, { status: 'present', time: time });
  const payMap = await fees.loadPayMap(ctx.key.date.slice(0, 7));
  const debt = fees.owes(payMap, s.id, ctx.group.id);
  return {
    level: debt ? 'warn' : 'ok', student: { id: s.id, name: s.name }, time: time, owesFees: debt,
    message: s.name + ' checked in at ' + time + (debt ? ' - Owes fees!' : '')
  };
}

// Lock the session. Everyone not marked becomes ABSENT and each absent student's parent is notified (once).
async function finalize(user, body) {
  const ctx = await loadSession(user, body);
  // Atomic lock first: if two people press Finalize together, only one continues (no double WhatsApp).
  const locked = await repo.attendance.finalize(ctx.key, { finalizedAt: Date.now(), finalizedBy: user.id });
  if (!locked) throw lockedError();

  const settings = await repo.settings.get();
  let markedAbsent = 0, alerts = 0;
  for (const s of ctx.enrolled) {
    let rec = ctx.sheet.records[s.id] || {};
    if (!rec.status) {
      await repo.attendance.patchRecord(ctx.key, s.id, { status: 'absent', time: '' });
      rec = { status: 'absent' };
      markedAbsent++;
    }
    if (rec.status === 'absent' && !rec.notified && settings.notifyAbsent) {
      await notifications.create({
        type: 'absent', student: s, group: ctx.group,
        text: s.name + ' was absent from ' + ctx.group.subject + ' on ' + ctx.key.date + '.',
        waText: messages.absent(s, ctx.group, ctx.key.date)
      });
      await repo.attendance.patchRecord(ctx.key, s.id, { notified: true });
      alerts++;
    }
  }
  return { finalized: true, markedAbsent: markedAbsent, alertsCreated: alerts };
}

module.exports = { getSheet, setStatus, setHomework, scan, finalize };
