/**
 * In-app notifications + WhatsApp to the parent, "as it happens".
 * create() saves the notification first, then pushes the WhatsApp message to the background queue,
 * so the API answers immediately and a WhatsApp failure never breaks attendance/grades.
 * The result (sent / failed / mock / disabled) is written back on the notification.
 */
const repo = require('../repositories');
const whatsapp = require('./whatsappService');
const messages = require('../utils/messages');
const { getScope, isStaff } = require('./accessService');
const { notFound } = require('../utils/errors');

const newId = () => 'N' + Date.now() + Math.floor(Math.random() * 1000);

function dispatch(id, phone, text) {
  whatsapp.enqueue(async () => {
    const result = await whatsapp.send(phone, text);
    await repo.notifications.update(id, { whatsapp: Object.assign({}, result, { at: Date.now() }) });
  });
}

async function create(o) {
  const record = {
    id: newId(), type: o.type, studentId: o.student.id, groupId: o.group ? o.group.id : null,
    text: o.text, ts: Date.now(), readBy: [], whatsapp: { status: 'queued' }, meta: o.meta || null
  };
  await repo.notifications.create(record);
  dispatch(record.id, o.student.parentPhone, o.waText || messages.generic(o.student, o.text));
  return record;
}

// Notifications this user is allowed to see (staff: their groups, parent: their children)
async function visibleTo(user) {
  const scope = await getScope(user);
  const all = await repo.notifications.list();
  const list = all.filter((n) => scope.studentIdSet.has(n.studentId) && (!n.groupId || scope.groupIdSet.has(n.groupId)));
  return { scope, list };
}
const isUnread = (n, user) => n.readBy.indexOf(user.id) < 0;

function view(n, user, scope) {
  const s = scope.allStudents.find((x) => x.id === n.studentId);
  const out = { id: n.id, type: n.type, studentId: n.studentId, studentName: s ? s.name : null, text: n.text, ts: n.ts, unread: isUnread(n, user) };
  if (isStaff(user) && s) {
    out.whatsapp = { status: n.whatsapp && n.whatsapp.status };
    out.whatsappLink = whatsapp.link(s.parentPhone, messages.generic(s, n.text));
  }
  return out;
}

async function listFor(user, limit) {
  const v = await visibleTo(user);
  const items = limit ? v.list.slice(0, limit) : v.list;
  return { unread: v.list.filter((n) => isUnread(n, user)).length, total: v.list.length, items: items.map((n) => view(n, user, v.scope)) };
}

async function markRead(user, id) {
  const v = await visibleTo(user);
  const n = v.list.find((x) => x.id === id);
  if (!n) throw notFound('Notification not found.');
  if (isUnread(n, user)) await repo.notifications.update(id, { readBy: n.readBy.concat(user.id) });
  return { id: id, unread: false };
}
async function markAllRead(user) {
  const v = await visibleTo(user);
  let count = 0;
  for (const n of v.list) {
    if (isUnread(n, user)) { await repo.notifications.update(n.id, { readBy: n.readBy.concat(user.id) }); count++; }
  }
  return { marked: count };
}

// Staff can re-send a notification to the parent (for example after a failed send)
async function resend(user, id) {
  const v = await visibleTo(user);
  const n = v.list.find((x) => x.id === id);
  if (!n) throw notFound('Notification not found.');
  const s = v.scope.allStudents.find((x) => x.id === n.studentId);
  await repo.notifications.update(id, { whatsapp: { status: 'queued' } });
  dispatch(id, s.parentPhone, messages.generic(s, n.text));
  return { id: id, whatsapp: { status: 'queued' } };
}

module.exports = { create, listFor, markRead, markAllRead, resend };
