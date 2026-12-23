// Small helpers about monthly fees, shared by several services.
// A student "owes" when the status is anything except paid / exempt (including "no record yet").
const repo = require('../repositories');
const whatsapp = require('./whatsappService');
const messages = require('../utils/messages');

const LABEL = { paid: 'Paid', late: 'Late', exempt: 'Exempt' };
const labelOf = (status) => LABEL[status] || 'Not paid';

async function loadPayMap(month) {
  const rows = await repo.payments.list({ month: month });
  const map = new Map();
  rows.forEach((r) => map.set(r.studentId + '|' + r.groupId, r.status));
  return map;
}
const statusOf = (map, sid, gid) => map.get(sid + '|' + gid) || null;
const owes = (map, sid, gid) => { const p = statusOf(map, sid, gid); return p !== 'paid' && p !== 'exempt'; };

// Everyone who owes fees in the groups this user can see, with the ready WhatsApp reminder link
function overdueList(scope, payMap, month, withLinks) {
  const out = [];
  scope.groups.forEach((g) => {
    scope.enrolledIn(g.id).forEach((s) => {
      if (!scope.studentIdSet.has(s.id) || !owes(payMap, s.id, g.id)) return;
      out.push({
        studentId: s.id, studentName: s.name, groupId: g.id, subject: g.subject, amount: g.price,
        status: statusOf(payMap, s.id, g.id),
        whatsappLink: withLinks ? whatsapp.link(s.parentPhone, messages.fee(s, g, month)) : undefined
      });
    });
  });
  return out;
}

module.exports = { labelOf, loadPayMap, statusOf, owes, overdueList };
