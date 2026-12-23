const repo = require('../repositories');
const fees = require('./fees');
const notifications = require('./notificationService');
const studentService = require('./studentService');
const { getScope, isStaff } = require('./accessService');
const { buildStats } = require('./statsService');
const { monthStr, todayStr } = require('../utils/dates');

const mean = (a) => (a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : null);

async function get(user) {
  const scope = await getScope(user);
  const month = monthStr();
  const payMap = await fees.loadPayMap(month);
  const alerts = await notifications.listFor(user, 4);
  const base = { role: user.role, month: month, unreadAlerts: alerts.unread, recentAlerts: alerts.items };

  if (!isStaff(user)) {
    const ids = scope.students.map((s) => s.id);
    const stats = await buildStats(ids, scope.groupIds);
    const rates = [], avgs = [];
    let low = 0, overdue = 0;
    scope.students.forEach((s) => {
      const st = stats[s.id];
      if (st.rate != null) rates.push(st.rate);
      if (st.avg != null) avgs.push(st.avg);
      low += st.low;
      overdue += s.groups.filter((g) => fees.owes(payMap, s.id, g)).length;
    });
    return Object.assign(base, {
      children: await studentService.list(user),
      stats: { children: scope.students.length, attendanceRate: mean(rates), averageGrade: mean(avgs), lowGrades: low, overdueFees: overdue }
    });
  }

  // Staff: attendance of today (present + late vs absent, excused ignored), overdue fees, alerts
  const sheets = await repo.attendance.listSheets({ date: todayStr(), groupIds: scope.groupIds });
  let present = 0, absent = 0;
  sheets.forEach((sh) => Object.keys(sh.records).forEach((sid) => {
    const st = sh.records[sid].status;
    if (!st || st === 'excused') return;
    if (st === 'absent') absent++; else present++;
  }));
  const overdue = fees.overdueList(scope, payMap, month, true);
  return Object.assign(base, {
    stats: {
      totalStudents: scope.students.length, groups: scope.groups.length,
      attendanceToday: { present: present, absent: absent, ratePct: present + absent ? Math.round(present / (present + absent) * 100) : null },
      overduePayments: overdue.length
    },
    overdueFees: overdue.slice(0, 8)
  });
}

module.exports = { get };
