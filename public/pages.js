var P = {};
function head(t, p, a) { return '<div class="page-head"><div><h1>' + t + '</h1><p>' + (p || '') + '</p></div>' + (a || '') + '</div>'; }
function stat(l, v, n, bad) { return '<div class="stat"><small>' + l + '</small><strong>' + v + '</strong><em' + (bad ? ' class="bad"' : '') + '>' + n + '</em></div>'; }
function avatar(n) { return '<span class="avatar">' + esc(initials(n)) + '</span>'; }
function tableHTML(h, rows) {
  return '<table><thead><tr>' + h.map(function (x) { return '<th>' + x + '</th>'; }).join('') + '</tr></thead><tbody>' +
    rows.map(function (r) { return '<tr>' + r.map(function (c) { return '<td>' + c + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table>';
}
function groupLabel(g) { return esc(g.subject + ' - ' + g.days + ' ' + g.time); }
function emptyCard(t) { return '<div class="card empty muted">' + t + '</div>'; }
function showError(e) {
  $('#main').innerHTML = '<div class="card"><h3>Something went wrong</h3><div class="sub">' + esc(e.message) + '</div><a class="btn" href="">Try again</a></div>';
}

// One row of the students table (students page, parent dashboard). Numbers come ready from the backend.
function studentRows(list) {
  var h = '<thead><tr><th>Student</th><th class="hide-small">Grade</th><th>Attendance</th><th>Average grade</th><th>Fees</th></tr></thead>';
  if (!list.length) return h + '<tbody><tr><td colspan="5" class="empty">No students</td></tr></tbody>';
  return h + '<tbody>' + list.map(function (s) {
    var r = s.attendanceRate;
    return '<tr class="click" data-id="' + esc(s.id) + '"><td>' + avatar(s.name) + esc(s.name) + '</td><td class="hide-small">' + esc(s.grade + ' - ' + s.track) + '</td><td>' +
      (r == null ? '-' : '<span class="badge ' + (r < 75 ? 'red' : r < 90 ? 'orange' : 'green') + '">' + r + '%</span>') + '</td><td>' +
      (s.averageGrade == null ? '-' : pctBadge(s.averageGrade)) + '</td><td>' +
      (s.unpaidGroups ? '<span class="badge red">Unpaid: ' + s.unpaidGroups + '</span>' : '<span class="badge green">Paid up</span>') + '</td></tr>';
  }).join('') + '</tbody>';
}
function bindRowClicks(root) {
  root.addEventListener('click', function (e) { var tr = e.target.closest('tr.click'); if (tr) location.href = 'student.html?id=' + encodeURIComponent(tr.getAttribute('data-id')); });
}

/* ================= Login ================= */
P.login = function () {
  var mode = 'in', role = 'admin', M = $('#main');
  M.innerHTML = '<div class="login-box"><h1>EduTracker</h1><div class="tag">Tutoring and group management system</div>' +
    '<div class="tabs"><button type="button" id="tab-in" class="on">Sign in</button><button type="button" id="tab-up">New account</button></div>' +
    '<label>Sign in as</label><div class="roles" id="roles"><button type="button" data-role="admin">Administrator</button><button type="button" data-role="teacher">Teacher</button><button type="button" data-role="parent">Parent</button></div>' +
    '<div id="name-row" class="hidden"><label>Full name</label><input id="name" placeholder="Name"></div>' +
    '<label id="login-label"></label><input id="login" autocomplete="off">' +
    '<label>Password</label><input id="pass" type="password" placeholder="Password">' +
    '<div class="error" id="error"></div><button class="btn full" id="submit">Sign in</button>' +
    '<div class="hint">Demo: admin@edutracker.com / admin123<br>teacher@edutracker.com / teacher123<br>Parent: 01000001001 / parent123</div></div>';
  var errEl = $('#error'), loginEl = $('#login'), btn = $('#submit');
  function setRole(r) {
    role = r;
    $$('#roles button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-role') === r); });
    $('#login-label').textContent = r === 'parent' ? 'Mobile number' : 'Email';
    loginEl.placeholder = r === 'parent' ? '01xxxxxxxxx' : 'name@edutracker.com';
  }
  function setMode(m) {
    mode = m; $('#tab-in').classList.toggle('on', m === 'in'); $('#tab-up').classList.toggle('on', m === 'up');
    $('#name-row').classList.toggle('hidden', m === 'in'); btn.textContent = m === 'in' ? 'Sign in' : 'Create account'; errEl.textContent = '';
  }
  function showErr(t) { errEl.textContent = t; }
  function submit() {
    errEl.textContent = '';
    var login = loginEl.value.trim(), pass = $('#pass').value;
    if (!login || !pass) return showErr('Enter your login details and password.');
    var body = { login: login, password: pass, role: role };
    if (mode === 'up') { body.name = $('#name').value.trim(); if (!body.name) return showErr('Enter the name.'); }
    btn.disabled = true;
    // The backend checks everything (password, role, duplicates...) and answers with a token
    api('POST', mode === 'in' ? '/auth/login' : '/auth/register', body)
      .then(function (r) { setToken(r.token); location.href = 'dashboard.html'; })
      .catch(function (e) { showErr(e.message); btn.disabled = false; });
  }
  $$('#roles button').forEach(function (b) { b.addEventListener('click', function () { setRole(b.getAttribute('data-role')); }); });
  $('#tab-in').addEventListener('click', function () { setMode('in'); });
  $('#tab-up').addEventListener('click', function () { setMode('up'); });
  btn.addEventListener('click', submit);
  $$('#login,#pass,#name').forEach(function (el) { el.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); submit(); } }); });
  setRole('admin'); setMode('in');
};

/* ================= Dashboard ================= */
P.dashboard = async function () {
  var d = await api('GET', '/dashboard'), s = d.stats, html, left;
  if (!isStaff()) {
    html = stat('My Children', s.children, 'Linked to ' + esc(USER.login)) + stat('Attendance rate', showPct(s.attendanceRate), 'All groups') +
      stat('Average grade', showPct(s.averageGrade), s.lowGrades + ' grade(s) below 50%', s.lowGrades > 0) + stat('Overdue fees', s.overdueFees, s.overdueFees ? 'See the center' : 'No overdue payments', s.overdueFees > 0);
    left = '<h3>My Children</h3><div class="sub">Click a child to see attendance and grades</div><div class="table-wrap"><table>' + studentRows(d.children) + '</table></div>';
  } else {
    var a = s.attendanceToday;
    html = stat('Total students', s.totalStudents, 'in ' + s.groups + ' groups') +
      stat('Attendance today', a.ratePct == null ? '-' : a.ratePct + '%', a.present + a.absent ? a.present + ' present, ' + a.absent + ' absent' : 'Not taken yet') +
      stat('Overdue payments', s.overduePayments, 'for ' + d.month, s.overduePayments > 0) + stat('New alerts', d.unreadAlerts, d.unreadAlerts ? 'Needs follow-up' : 'Nothing new', d.unreadAlerts > 0);
    left = '<h3>Overdue fees</h3><div class="sub">Current month - click WhatsApp to remind</div>' + (d.overdueFees.length ?
      '<div class="table-wrap">' + tableHTML(['Student', 'Group', 'Amount', ''], d.overdueFees.map(function (x) { return [esc(x.studentName), esc(x.subject), x.amount + ' EGP', waBtn(x.whatsappLink, 'WhatsApp reminder')]; })) + '</div>' : '<div class="empty muted">No overdue payments 👌</div>');
  }
  $('#main').innerHTML = head('Welcome, ' + esc(USER.name), fmtDate(todayStr()), isStaff() ? '<a class="btn" href="attendance.html">Take attendance</a>' : '<a class="btn" href="notifications.html">Notifications</a>') +
    '<div class="stats">' + html + '</div><div class="two-cols"><div class="card">' + left + '</div><div class="card"><h3>Recent alerts</h3><div class="sub">&nbsp;</div>' +
    (d.recentAlerts.length ? d.recentAlerts.map(noteHTML).join('') : '<div class="empty muted">No notifications</div>') + '</div></div>';
  setBell(d.unreadAlerts);
  bindRowClicks($('#main'));
};

/* ================= Students ================= */
P.students = async function () {
  var staff = isStaff(), gs = staff ? await api('GET', '/groups') : [];
  var form = !staff ? '' : '<div class="card"><h3>Add student</h3><div class="sub">The parent phone number is what they use to sign in and follow their child</div><div class="form-grid">' +
    '<div><label>Student name</label><input id="n-name"></div>' +
    '<div><label>Grade</label><select id="n-grade"><option>Grade 10</option><option>Grade 11</option><option>Grade 12</option></select></div>' +
    '<div><label>Track</label><select id="n-track"><option>Science</option><option>Math</option><option>Arts</option><option>General</option></select></div>' +
    '<div><label>School</label><input id="n-school"></div><div><label>Parent name</label><input id="n-pname"></div>' +
    '<div><label>Parent phone</label><input id="n-phone" placeholder="01xxxxxxxxx"></div></div>' +
    '<label>Groups (you can pick more than one)</label><div class="chk-list">' + gs.map(function (g) {
      return '<label class="chk"><input type="checkbox" class="g-chk" value="' + g.id + '"' + (g.isFull ? ' disabled' : '') + '> ' + groupLabel(g) + (g.isFull ? ' (full)' : '') + '</label>'; }).join('') +
    '</div><button class="btn space-top" id="add-st">Add student</button></div>';
  $('#main').innerHTML = head('Students', 'Click a student to open the profile') + form +
    '<div class="card"><input id="filter" placeholder="Search by name, code or school" class="gap-bottom"><div class="table-wrap"><table id="table"></table></div></div>';
  var table = $('#table'), filter = $('#filter'), timer = null;
  filter.value = getParam('q') || '';
  // The search happens on the server: we ask the backend for the students that match
  function load() { return api('GET', '/students' + qs({ q: filter.value.trim() })).then(function (list) { table.innerHTML = studentRows(list); }).catch(fail); }
  filter.addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(load, 250); });
  bindRowClicks(table);
  await load();
  if (staff) $('#add-st').addEventListener('click', function () {
    var name = $('#n-name').value.trim(), ph = $('#n-phone').value.trim(), chosen = $$('.g-chk:checked').map(function (c) { return c.value; });
    if (!name) return toast('Enter the student name.');
    if (!chosen.length) return toast('Choose at least one group.');
    api('POST', '/students', { name: name, grade: $('#n-grade').value, track: $('#n-track').value, school: $('#n-school').value.trim(),
      parentName: $('#n-pname').value.trim(), parentPhone: ph, groups: chosen })
      .then(function () {
        ['#n-name', '#n-school', '#n-pname', '#n-phone'].forEach(function (i) { $(i).value = ''; });
        $$('.g-chk').forEach(function (c) { c.checked = false; });
        toast('Added ' + name); return load();
      }).catch(fail);
  });
};

/* ================= Student profile ================= */
var GH = ['Group', 'Present', 'Absent', 'Late', 'Excused', 'Homework', 'Fees'], EH = ['Subject', 'Exam', 'Date', 'Score', 'Percent'];
function escRows(rows) { return rows.map(function (r) { return r.map(esc); }); }
function chartHTML(list) {
  if (!list.length) return '<div class="empty muted">No scores yet</div>';
  return '<div class="bars">' + list.map(function (x) {
    var p = Math.round(x.percent);
    return '<div class="b"><span class="v">' + p + '%</span><i class="' + (p < 50 ? 'bad' : '') + '" style="height:' + Math.max(p, 3) + '%"></i><small>' + esc(x.subject) + '</small></div>';
  }).join('') + '</div>';
}
function reportHTML(r) {
  return '<div class="report"><h2>Monthly report - EduTracker</h2><p>Student: ' + esc(r.student.name) + ' | ' + esc(r.student.grade + ' - ' + r.student.track) + ' | Month: ' + esc(r.month) + '</p><h3>Attendance, homework and fees</h3>' +
    tableHTML(GH, escRows(r.groups.map(function (g) { return [g.subject, g.present, g.absent, g.late, g.excused, g.homework.done + ' of ' + g.homework.total, g.fees]; }))) + '<h3>Exams</h3>' +
    (r.exams.length ? tableHTML(EH, escRows(r.exams.map(function (x) { return [x.subject, x.exam, fmtDate(x.date), x.score + ' / ' + x.max, x.percent + '%']; }))) : '<p>No exams this month</p>') + '</div>';
}

P.student = async function () {
  var M = $('#main'), p;
  try { p = await api('GET', '/students/' + encodeURIComponent(getParam('id') || '')); }
  catch (e) {
    if (e.status !== 404) throw e;
    M.innerHTML = '<div class="card"><h3>Student not found</h3><div class="sub">This student does not exist or you do not have access.</div><a class="btn" href="students.html">Back</a></div>'; return;
  }
  var s = p.student, st = p.stats, staff = p.canEdit, m = p.fees.month, ow = p.fees.unpaidGroups;
  var allGroups = staff ? await api('GET', '/groups') : [];
  var mine = {}; p.groups.forEach(function (g) { mine[g.id] = 1; });
  var chrono = p.scores.slice().reverse();   // the backend sends newest first, the chart wants oldest first
  document.title = 'EduTracker - ' + s.name;
  M.innerHTML = '<div class="card"><div class="profile">' + avatar(s.name).replace('avatar', 'avatar big') + '<div class="grow"><h1>' + esc(s.name) + '</h1>' +
    '<p class="muted">' + esc(s.grade + ' | ' + s.track + ' | ' + s.school + ' | ID ' + s.id) + '</p>' +
    '<p class="parent-line">Parent: ' + esc(s.parentName) + ' | ' + esc(s.parentPhone) + ' ' + (p.whatsappLink ? waBtn(p.whatsappLink) : '') + '</p></div>' +
    '<div><small>Student barcode</small>' + barcodeHTML(s.barcode) + (staff ? '<button class="btn light" id="print-card">Print card</button>' : '') + '</div></div></div>' +
    '<div class="stats">' + stat('Attendance rate', showPct(st.attendanceRate), st.attendedSessions + ' sessions attended', st.attendanceRate != null && st.attendanceRate < 75) +
    stat('Average grade', showPct(st.averageGrade), st.examsCount + ' Exam') + stat('Absences', st.absences, 'Across all groups', st.absences > 0) +
    stat('Fees this month', ow ? 'Late' : 'Paid up', ow + ' group(s) with unpaid fees', ow > 0) + '</div>' +
    '<div class="card"><h3>Student groups</h3><div class="sub">Fee status for ' + esc(m) + '</div><div class="table-wrap">' +
    tableHTML(['Group', 'Teacher', 'Time', 'Fees'], p.groups.map(function (g) { return [esc(g.subject), esc(g.teacher), esc(g.days + ' ' + g.time), payBadge(g.fee.status)]; })) + '</div></div>' +
    (staff ? '<div class="card"><h3>Edit groups</h3><div class="chk-list">' + allGroups.map(function (g) {
      return '<label class="chk"><input type="checkbox" class="enr" value="' + g.id + '"' + (mine[g.id] ? ' checked' : '') + (g.isFull && !mine[g.id] ? ' disabled' : '') + '> ' + groupLabel(g) + '</label>'; }).join('') +
      '</div><button class="btn space-top" id="save-groups">Save</button></div>' : '') +
    '<div class="card"><h3>Progress over time</h3><div class="sub">Each exam percentage in time order (red is below 50%)</div>' + chartHTML(chrono) + '</div>' +
    '<div class="two-cols"><div class="card"><h3>Grades</h3><div class="table-wrap">' + (p.scores.length ? tableHTML(['Subject', 'Exam', 'Score', 'Percent'],
      p.scores.map(function (x) { return [esc(x.subject), esc(x.type + (x.title ? ' - ' + x.title : '')) + '<br><small>' + fmtDate(x.date) + '</small>', x.score + ' / ' + x.max, pctBadge(x.percent)]; })) : '<div class="empty muted">No scores</div>') + '</div></div>' +
    '<div class="card"><h3>Attendance history</h3><div class="sub">Last 10 sessions</div>' + (p.attendanceHistory.length ? p.attendanceHistory.map(function (h) {
      return '<div class="toggle-row"><span>' + fmtDate(h.date) + ' - ' + esc(h.subject) + (h.makeup ? ' (makeup)' : '') + '</span><span class="badge ' + STATUS[h.status][1] + '">' + STATUS[h.status][0] + '</span></div>'; }).join('') : '<div class="empty muted">No history</div>') + '</div></div>' +
    '<div class="card"><h3>Monthly report</h3><div class="sub">Attendance, grades and fees for the month - print or Excel</div><div class="toolbar"><div><label>Month</label><input type="month" id="rep-m" value="' + esc(m) + '"></div>' +
    '<div><button class="btn" id="rep-print">Print / PDF</button> <button class="btn light" id="rep-csv">Export Excel</button></div></div></div>';

  function repMonth() { return $('#rep-m').value || m; }
  $('#rep-print').addEventListener('click', function () {
    api('GET', '/students/' + encodeURIComponent(s.id) + '/report' + qs({ month: repMonth() })).then(function (r) { printArea(reportHTML(r)); }).catch(fail);
  });
  $('#rep-csv').addEventListener('click', function () {
    download('/students/' + encodeURIComponent(s.id) + '/report' + qs({ month: repMonth(), format: 'csv' }), 'Report_' + s.name + '_' + repMonth() + '.csv').catch(fail);
  });
  if (staff) {
    $('#print-card').addEventListener('click', function () {
      printArea('<div class="idcard"><h2>EduTracker</h2><h3>' + esc(s.name) + '</h3><p>' + esc(s.grade + ' - ' + s.track) + '</p><p>ID: ' + esc(s.id) + '</p>' + barcodeHTML(s.barcode) + '</div>');
    });
    $('#save-groups').addEventListener('click', function () {
      var chosen = $$('.enr:checked').map(function (c) { return c.value; });
      api('PUT', '/students/' + encodeURIComponent(s.id) + '/groups', { groups: chosen })
        .then(function () { toast('Groups saved'); setTimeout(function () { location.reload(); }, 600); }).catch(fail);
    });
  }
};

/* ================= Groups ================= */
P.groups = async function () {
  var M = $('#main'), admin = USER.role === 'admin';
  function render() {
    return api('GET', '/groups').then(function (list) {
      $('#grid').innerHTML = list.map(function (g) {
        return '<div class="course"><div class="code"><span>' + esc(g.teacher) + '</span><span>' + g.price + ' EGP / month</span></div><h3>' + esc(g.subject) + '</h3>' +
          '<p>📅 ' + esc(g.days) + ' - ' + esc(g.time) + '</p><p>📍 ' + esc(g.place) + '</p><div class="bar"><div' + (g.isFull ? ' class="full"' : '') + ' style="width:' + g.percentFull + '%"></div></div>' +
          '<span class="badge ' + (g.isFull ? 'red' : 'blue') + '">' + g.enrolled + ' / ' + g.capacity + ' students' + (g.isFull ? ' - full' : '') + '</span></div>';
      }).join('') || '<div class="empty muted">No groups yet</div>';
    }).catch(fail);
  }
  M.innerHTML = head('Groups', 'Subject, teacher, schedule, place and maximum capacity') +
    '<div class="card"><h3>Add group</h3><div class="form-grid"><div><label>Subject</label><input id="g-sub"></div>' +
    '<div><label>Teacher</label><input id="g-teacher" ' + (admin ? '' : 'disabled value="' + esc(USER.teacher) + '"') + '></div>' +
    '<div><label>Days</label><input id="g-days" placeholder="Sat and Tue"></div><div><label>Time</label><input id="g-time" placeholder="4:00 PM"></div>' +
    '<div><label>Place</label><input id="g-place"></div><div><label>Max capacity</label><input id="g-cap" type="number" min="1" value="20"></div>' +
    '<div><label>Monthly price (EGP)</label><input id="g-price" type="number" min="0" value="100"></div></div><button class="btn space-top" id="g-add">Add group</button></div>' +
    '<div class="course-grid" id="grid"></div>';
  $('#g-add').addEventListener('click', function () {
    var body = { subject: $('#g-sub').value.trim(), days: $('#g-days').value.trim(), time: $('#g-time').value.trim(), place: $('#g-place').value.trim(),
      capacity: $('#g-cap').value, price: $('#g-price').value };
    if (admin) body.teacher = $('#g-teacher').value.trim();
    api('POST', '/groups', body).then(function () {
      ['#g-sub', '#g-days', '#g-time', '#g-place'].forEach(function (i) { $(i).value = ''; });
      toast('Group added'); return render();
    }).catch(fail);
  });
  await render();
};

/* ================= Attendance ================= */
P.attendance = async function () {
  var gs = await api('GET', '/groups'), M = $('#main');
  if (!gs.length) { M.innerHTML = head('Attendance', '') + emptyCard('No groups yet. Create a group from the Groups page.'); return; }
  M.innerHTML = head('Attendance', 'Record attendance by barcode or manually, with homework and payment status', '<button class="btn" id="finish"></button>') +
    '<div class="toolbar"><div><label>Group</label><select id="grp">' + gs.map(function (g) { return '<option value="' + g.id + '">' + groupLabel(g) + '</option>'; }).join('') + '</select></div>' +
    '<div><label>Session date</label><input type="date" id="date"></div><div><label class="chk"><input type="checkbox" id="mk"> Makeup session</label></div></div>' +
    '<div class="scan-box"><b>Barcode check-in</b><p class="scan-help">Click here and scan the student barcode</p><div class="row"><input id="scan" placeholder="Scan barcode" autocomplete="off" dir="ltr"><button class="btn" id="scan-btn">Check in</button></div><div class="scan-msg" id="scan-msg"></div></div>' +
    '<div class="card"><h3>Attendance sheet</h3><div class="sub" id="summary"></div><div class="table-wrap"><table id="sheet"></table></div></div>';
  var gSel = $('#grp'), dEl = $('#date'), mk = $('#mk'), scanEl = $('#scan'), scanMsg = $('#scan-msg'), sheetEl = $('#sheet'), finish = $('#finish');
  var ORDER = ['present', 'absent', 'late', 'excused'], sheet = null;
  dEl.value = todayStr();

  // The session = group + date + makeup. Every request carries these three values.
  function session(extra) {
    var b = { groupId: gSel.value, date: dEl.value || todayStr(), makeup: mk.checked };
    Object.keys(extra || {}).forEach(function (k) { b[k] = extra[k]; });
    return b;
  }
  function msg(t, c) { scanMsg.textContent = t; scanMsg.className = 'scan-msg ' + c; }
  function load() {
    return api('GET', '/attendance' + qs(session())).then(function (s) { sheet = s; render(); }).catch(fail);
  }
  function render() {
    var c = sheet.summary, month = sheet.date.slice(0, 7);
    $('#summary').innerHTML = 'Present ' + c.present + ' | Late ' + c.late + ' | Absent ' + c.absent + ' | Excused ' + c.excused + ' | Unmarked ' + c.unmarked + (sheet.finalized ? ' &nbsp;<span class="badge green">Finalized</span>' : '');
    var h = '<thead><tr><th>Student</th><th>Status</th><th>Fees</th><th>Homework</th><th class="hide-small">Check-in time</th><th></th></tr></thead>';
    sheetEl.innerHTML = !sheet.students.length ? h + '<tbody><tr><td colspan="6" class="empty">No students in this group</td></tr></tbody>' : h + '<tbody>' + sheet.students.map(function (r) {
      var btns = ORDER.map(function (st) { return '<button type="button" data-id="' + r.studentId + '" data-s="' + st + '"' + (r.status === st ? ' class="' + st + '"' : '') + (sheet.finalized ? ' disabled' : '') + '>' + STATUS[st][0] + '</button>'; }).join('');
      var pay = r.fee.owes ? '<button type="button" class="badge red" data-pay="' + r.studentId + '" data-month="' + month + '" title="Click to mark as paid">⚠ Owes fees</button>' : payBadge(r.fee.status);
      var hw = '<div class="status-btns hw"><button type="button" data-id="' + r.studentId + '" data-hw="1"' + (r.homework === true ? ' class="present"' : '') + '>Yes</button><button type="button" data-id="' + r.studentId + '" data-hw="0"' + (r.homework === false ? ' class="absent"' : '') + '>No</button></div>';
      return '<tr><td>' + avatar(r.name) + esc(r.name) + '</td><td><div class="status-btns">' + btns + '</div></td><td>' + pay + '</td><td>' + hw + '</td><td class="hide-small">' + (r.time || '-') + '</td><td>' + (r.whatsappLink ? waBtn(r.whatsappLink) : '') + '</td></tr>';
    }).join('') + '</tbody>';
    finish.disabled = sheet.finalized; finish.textContent = sheet.finalized ? 'Attendance finalized' : 'Finalize attendance'; finish.style.opacity = sheet.finalized ? '.6' : '';
  }

  sheetEl.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b || b.disabled || !sheet) return;
    var id = b.getAttribute('data-id'), row = sheet.students.filter(function (x) { return x.studentId === id; })[0], call;
    if (b.hasAttribute('data-pay')) {
      call = api('PUT', '/payments', { studentId: b.getAttribute('data-pay'), groupId: gSel.value, month: b.getAttribute('data-month'), status: 'paid' });
    } else if (b.hasAttribute('data-hw')) {
      var v = b.getAttribute('data-hw') === '1';
      call = api('PUT', '/attendance/homework', session({ studentId: id, homework: row.homework === v ? null : v }));   // same button again = clear
    } else {
      var st = b.getAttribute('data-s');
      call = api('PUT', '/attendance/status', session({ studentId: id, status: row.status === st ? null : st }));      // same button again = clear
    }
    call.then(load).catch(fail);
  });

  function checkIn() {
    var code = scanEl.value.trim(); scanEl.value = ''; scanEl.focus();
    if (!code) return msg('Scan or type the barcode first.', 'no');
    api('POST', '/attendance/scan', session({ code: code }))
      .then(function (r) { msg(r.message, r.level); return load(); })
      .catch(function (e) { msg(e.message, 'no'); });
  }
  $('#scan-btn').addEventListener('click', checkIn);
  scanEl.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); checkIn(); } });

  finish.addEventListener('click', function () {
    if (!sheet || sheet.finalized) return;
    var un = sheet.summary.unmarked;
    if (!confirm(un ? un + ' student(s) are not marked and will be recorded as ABSENT. Finalize attendance?' : 'Finalize attendance? You will not be able to edit it afterwards.')) return;
    api('POST', '/attendance/finalize', session()).then(function (r) {
      toast('Finalized' + (r.alertsCreated ? ' - ' + r.alertsCreated + ' absence alert(s) sent to the parents on WhatsApp' : ''));
      return load();
    }).catch(fail);
  });
  [gSel, dEl, mk].forEach(function (el) { el.addEventListener('change', function () { if (!dEl.value) dEl.value = todayStr(); scanMsg.textContent = ''; load(); }); });
  await load(); scanEl.focus();
};

/* ================= Fees ================= */
P.payments = async function () {
  var gs = await api('GET', '/groups'), M = $('#main');
  if (!gs.length) { M.innerHTML = head('Fees', '') + emptyCard('No groups yet.'); return; }
  M.innerHTML = head('Fees', 'Record each student monthly payment and track overdue fees') +
    '<div class="toolbar"><div><label>Group</label><select id="grp">' + gs.map(function (g) { return '<option value="' + g.id + '">' + groupLabel(g) + '</option>'; }).join('') + '</select></div>' +
    '<div><label>Month</label><input type="month" id="mon" value="' + monthStr() + '"></div></div><div class="stats" id="sum"></div>' +
    '<div class="card"><h3>Fees sheet</h3><div class="table-wrap"><table id="tbl"></table></div></div>' +
    '<div class="card"><h3>Overdue for this month (all groups)</h3><div class="sub">Remind the parent with a ready WhatsApp message, or send all reminders automatically</div>' +
    '<button class="btn light gap-bottom" id="remind">Send reminders on WhatsApp</button><div class="table-wrap" id="late"></div></div>';
  var gSel = $('#grp'), mon = $('#mon'), data = null;
  function month() { return mon.value || monthStr(); }
  function load() {
    return Promise.all([api('GET', '/payments' + qs({ groupId: gSel.value, month: month() })), api('GET', '/payments/overdue' + qs({ month: month() }))]).then(function (r) {
      data = r[0]; render(r[1]);
    }).catch(fail);
  }
  function render(od) {
    var g = data.group, sm = data.summary;
    $('#sum').innerHTML = stat('Collected', sm.collected + ' EGP', sm.paidCount + ' students paid') + stat('Remaining', sm.remaining + ' EGP', sm.oweCount + ' students', sm.oweCount > 0) +
      stat('Exempt', sm.exemptCount, 'of ' + sm.total + ' students') + stat('Monthly price', g.price + ' EGP', esc(g.subject));
    $('#tbl').innerHTML = '<thead><tr><th>Student</th><th>Status</th></tr></thead><tbody>' + (data.students.map(function (s) {
      return '<tr><td>' + avatar(s.name) + esc(s.name) + '</td><td><div class="status-btns">' + ['paid', 'late', 'exempt'].map(function (k) {
        return '<button type="button" data-id="' + s.studentId + '" data-p="' + k + '"' + (s.status === k ? ' class="' + (k === 'paid' ? 'present' : k === 'late' ? 'absent' : 'excused') + '"' : '') + '>' + PAY[k][0] + '</button>'; }).join('') + '</div></td></tr>';
    }).join('') || '<tr><td colspan="2" class="empty">No students</td></tr>') + '</tbody>';
    $('#late').innerHTML = od.items.length ? tableHTML(['Student', 'Group', 'Amount', ''], od.items.map(function (x) { return [esc(x.studentName), esc(x.subject), x.amount + ' EGP', waBtn(x.whatsappLink, 'WhatsApp reminder')]; })) : '<div class="empty muted">No overdue payments 👌</div>';
  }
  $('#tbl').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-p]'); if (!b || !data) return;
    var id = b.getAttribute('data-id'), v = b.getAttribute('data-p');
    var cur = data.students.filter(function (s) { return s.studentId === id; })[0].status;
    api('PUT', '/payments', { studentId: id, groupId: gSel.value, month: month(), status: cur === v ? null : v }).then(load).catch(fail);   // same button again = clear
  });
  $('#remind').addEventListener('click', function () {
    api('POST', '/payments/remind', { month: month() }).then(function (r) {
      toast(r.reminded + ' reminder(s) sent to the parents' + (r.skipped ? ' (' + r.skipped + ' skipped: already reminded in the last 24 hours)' : ''));
    }).catch(fail);
  });
  gSel.addEventListener('change', load); mon.addEventListener('change', load);
  await load();
};

/* ================= Exams ================= */
P.exams = async function () {
  var gs = await api('GET', '/groups'), M = $('#main');
  if (!gs.length) { M.innerHTML = head('Exams', '') + emptyCard('No groups yet.'); return; }
  M.innerHTML = head('Exams and follow-up', 'Weekly and monthly exams, student ranking, and top students') +
    '<div class="toolbar"><div><label>Group</label><select id="grp">' + gs.map(function (g) { return '<option value="' + g.id + '">' + groupLabel(g) + '</option>'; }).join('') + '</select></div></div>' +
    '<div class="card"><h3>Add exam</h3><div class="grade-form"><div><label>Type</label><select id="e-type"><option>Quiz</option><option>Weekly exam</option><option>Monthly exam</option></select></div>' +
    '<div><label>Title (optional)</label><input id="e-title"></div><div><label>Date</label><input type="date" id="e-date" value="' + todayStr() + '"></div>' +
    '<div><label>Max score</label><input type="number" id="e-max" min="1" value="20"></div><button class="btn" id="e-add">Add</button></div></div>' +
    '<div class="card"><h3>Group exams</h3><div class="table-wrap" id="exlist"></div></div><div class="card" id="score-card"></div>' +
    '<div class="card"><h3>Student ranking</h3><div class="sub" id="rank-sub"></div><div class="table-wrap" id="rank"></div></div>';
  var gSel = $('#grp'), sel = null, exams = [];

  function renderList() {
    $('#exlist').innerHTML = exams.length ? tableHTML(['Date', 'Exam', 'Max', 'Scored', ''], exams.map(function (e) {
      return [fmtDate(e.date), esc(e.type + (e.title ? ' - ' + e.title : '')), e.max, e.scored, '<button class="btn light" data-e="' + e.id + '">' + (sel === e.id ? 'Open' : 'Grades') + '</button>'];
    })) : '<div class="empty muted">No exams yet</div>';
  }
  function loadExams() {
    return api('GET', '/exams' + qs({ groupId: gSel.value })).then(function (list) {
      exams = list;
      if (!sel || !exams.some(function (e) { return e.id === sel; })) sel = exams.length ? exams[0].id : null;
      renderList();
      return renderScores();
    }).catch(fail);
  }
  function renderScores() {
    var c = $('#score-card');
    if (!sel) { c.innerHTML = '<h3>Enter scores</h3><div class="empty muted">Add or choose an exam</div>'; return Promise.resolve(); }
    return api('GET', '/exams/' + encodeURIComponent(sel) + '/scores').then(function (d) {
      var e = d.exam;
      c.innerHTML = '<h3>Scores: ' + esc(e.type + (e.title ? ' - ' + e.title : '')) + '</h3><div class="sub">' + fmtDate(e.date) + ' | of ' + e.max + ' | Scores below 50% notify the parent</div><div class="table-wrap">' +
        tableHTML(['Student', 'Score'], d.students.map(function (s) {
          return [avatar(s.name) + esc(s.name), '<input type="number" class="sc" data-id="' + s.studentId + '" min="0" max="' + e.max + '" step="0.5" value="' + (s.score == null ? '' : s.score) + '">']; })) +
        '</div><button class="btn space-top" id="save-sc">Save scores</button>';
      $('#save-sc').addEventListener('click', function () {
        var bad = false;
        $$('.sc').forEach(function (i) { if (i.value !== '' && (isNaN(+i.value) || +i.value < 0 || +i.value > e.max)) bad = true; });
        if (bad) return toast('Invalid score (must be from 0 to ' + e.max + ').');
        var scores = $$('.sc').map(function (i) { return { studentId: i.getAttribute('data-id'), score: i.value === '' ? null : +i.value }; });
        api('PUT', '/exams/' + encodeURIComponent(e.id) + '/scores', { scores: scores }).then(function (r) {
          toast('Saved ' + r.saved + ' score(s)' + (r.alerts ? ' - ' + r.alerts + ' parent alert(s) sent on WhatsApp' : ''));
          return Promise.all([loadExams(), renderRank()]);
        }).catch(fail);
      });
    });
  }
  function renderRank() {
    return api('GET', '/exams/ranking' + qs({ groupId: gSel.value })).then(function (d) {
      $('#rank-sub').textContent = d.students.length ? 'Group average: ' + d.groupAverage + '%' : 'No scores yet';
      $('#rank').innerHTML = d.students.length ? tableHTML(['#', 'Student', 'Average', 'Exams', 'Note'], d.students.map(function (r) {
        return [['🥇', '🥈', '🥉'][r.rank - 1] || r.rank, esc(r.name), pctBadge(r.average), r.exams, r.weak ? '<span class="badge red">Weak</span>' : (r.top ? '<span class="badge green">Top student</span>' : '')]; })) : '<div class="empty muted">No scores</div>';
    }).catch(fail);
  }
  $('#e-add').addEventListener('click', function () {
    var max = parseFloat($('#e-max').value), d = $('#e-date').value;
    if (!(max > 0) || !d) return toast('Enter the date and maximum score.');
    api('POST', '/exams', { groupId: gSel.value, type: $('#e-type').value, title: $('#e-title').value.trim(), date: d, max: max }).then(function (e) {
      sel = e.id; $('#e-title').value = ''; toast('Exam added'); return loadExams();
    }).catch(fail);
  });
  $('#exlist').addEventListener('click', function (ev) {
    var b = ev.target.closest('button[data-e]'); if (!b) return;
    sel = b.getAttribute('data-e'); renderList(); renderScores().catch(fail);
  });
  gSel.addEventListener('change', function () { sel = null; loadExams(); renderRank(); });
  await loadExams(); await renderRank();
};

/* ================= Notifications ================= */
P.notifications = async function () {
  $('#main').innerHTML = head('Notifications', '<span id="intro"></span>', '<button class="btn light" id="read-all">Mark all as read</button>') + '<div class="card flush" id="list"></div>';
  function load() {
    return api('GET', '/notifications').then(function (d) {
      $('#intro').textContent = d.total ? (d.unread ? 'You have ' + d.unread + ' new alert(s)' : 'Nothing new') + ' - ' + d.total + ' alerts' : 'Nothing here yet';
      $('#read-all').disabled = !d.unread;
      $('#list').innerHTML = d.items.length ? d.items.map(noteHTML).join('') : '<div class="empty muted">No notifications</div>';
      setBell(d.unread);
    }).catch(fail);
  }
  $('#list').addEventListener('click', function (e) {
    if (e.target.closest('a')) return;
    var el = e.target.closest('.note'); if (!el || !el.classList.contains('unread')) return;
    api('POST', '/notifications/' + encodeURIComponent(el.getAttribute('data-id')) + '/read').then(load).catch(fail);
  });
  $('#read-all').addEventListener('click', function () {
    api('POST', '/notifications/read-all').then(function () { toast('All notifications marked as read'); return load(); }).catch(fail);
  });
  await load();
};

/* ================= Settings ================= */
P.settings = async function () {
  var staff = isStaff(), admin = USER.role === 'admin', parent = !staff;
  var st = staff ? await api('GET', '/settings') : null;
  $('#main').innerHTML = head('Account and settings', 'Your account details and notification options') +
    '<div class="card"><h3>Account</h3><label>Name</label><input id="name"><label>' + (parent ? 'Mobile number' : 'Email') + '</label><input id="login"' + (parent ? ' disabled' : '') + '>' +
    (parent ? '<div class="sub">Please contact the center if you need to change your mobile number.</div>' : '') +
    '<label>Role</label><input id="role" disabled><button class="btn space-top" id="save">Save</button></div>' +
    (staff ? '<div class="card"><h3>Notifications</h3><div class="sub">Choose what the parent gets notified about (in the app and on WhatsApp)</div><div class="toggle-row"><span>When the student is absent</span><input type="checkbox" class="checkbox"></div><div class="toggle-row"><span>When an exam or quiz grade is below 50%</span><input type="checkbox" class="checkbox"></div></div>' : '') +
    (admin ? '<div class="card"><h3>Clear data</h3><div class="sub">This clears attendance, payments, exams and notifications saved on the server</div><button class="btn light" id="reset">Clear data</button></div>' : '');
  $('#name').value = USER.name; $('#login').value = USER.login; $('#role').value = ROLE_LABEL[USER.role];
  var keys = ['notifyAbsent', 'notifyLowGrade'];
  $$('.checkbox').forEach(function (b, i) {
    b.checked = !!st[keys[i]];
    b.addEventListener('change', function () {
      var body = {}; body[keys[i]] = b.checked;
      api('PUT', '/settings', body).then(function () { toast('Saved'); }).catch(function (e) { b.checked = !b.checked; fail(e); });
    });
  });
  $('#save').addEventListener('click', function () {
    api('PUT', '/auth/me', { name: $('#name').value.trim(), login: $('#login').value.trim() }).then(function (r) {
      USER = r.user; $('.sidebar .me b').textContent = USER.name; toast('Account updated');
    }).catch(fail);
  });
  if (admin) $('#reset').addEventListener('click', function () {
    if (!confirm('Clear all attendance, payments, exams and notifications? This cannot be undone.')) return;
    api('POST', '/settings/reset', { confirm: true }).then(function () { toast('Cleared'); setBell(0); }).catch(fail);
  });
};

/* ================= Start ================= */
(async function () {
  var name = PAGE.replace('.html', '');
  if (PAGE === 'login.html') {
    if (getToken()) { try { await api('GET', '/auth/me'); location.replace('dashboard.html'); return; } catch (e) { clearToken(); } }
    P.login(); return;
  }
  if (!getToken()) { location.replace('login.html'); return; }
  try {
    USER = (await api('GET', '/auth/me')).user;
    if (USER.role === 'parent' && STAFF_PAGES.indexOf(PAGE) > -1) { location.replace('dashboard.html'); return; }
    renderShell((await api('GET', '/notifications')).unread);
  } catch (e) { if (e.status !== 401) showError(e); return; }
  if (!P[name]) return;
  $('#main').innerHTML = '<div class="empty muted">Loading...</div>';
  try { await P[name](); } catch (e) { showError(e); }
})();
