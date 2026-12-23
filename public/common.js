var PAGE = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
var ROLE_LABEL = { admin: 'Administrator', teacher: 'Teacher', parent: 'Parent' };
var STATUS = { present: ['Present', 'green'], absent: ['Absent', 'red'], late: ['Late', 'orange'], excused: ['Excused', 'blue'] };
var PAY = { paid: ['Paid', 'green'], late: ['Late', 'red'], exempt: ['Exempt', 'blue'] };
var WA_STATUS = { queued: 'sending...', sent: 'sent', mock: 'sent (test mode)', failed: 'failed', disabled: 'off' };
var STAFF_PAGES = ['groups.html', 'attendance.html', 'payments.html', 'exams.html'];

// The signed-in account. It is loaded from the backend (GET /api/auth/me) when the page starts.
var USER = null;

function $(s, r) { return (r || document).querySelector(s); }
function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
}
function initials(n) { return String(n || '?').trim().split(/\s+/).slice(0, 2).map(function (w) { return w.charAt(0); }).join(''); }
function pad2(n) { return String(n).padStart(2, '0'); }
function todayStr() { var d = new Date(); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
function monthStr(s) { return (s || todayStr()).slice(0, 7); }
function fmtDate(s) { var p = String(s).split('-'); return new Date(+p[0], +p[1] - 1, +p[2]).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); }
function fmtTs(ts) { return new Date(ts).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); }
function getParam(n) { return new URLSearchParams(location.search).get(n); }
function toast(msg) {
  var t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t);
  setTimeout(function () { t.remove(); }, 3200);
}
function fail(e) { toast((e && e.message) || 'Something went wrong.'); }   // used in every .catch(fail)
function isStaff() { return USER && USER.role !== 'parent'; }
function showPct(v) { return v == null ? '-' : v + '%'; }

/* ---------- Small view helpers ---------- */
function payBadge(p) { return PAY[p] ? '<span class="badge ' + PAY[p][1] + '">' + PAY[p][0] + '</span>' : '<span class="badge red">Not paid</span>'; }
function pctBadge(p) {
  p = Math.round(p);
  return '<span class="badge ' + (p < 50 ? 'red' : p < 70 ? 'orange' : p < 85 ? 'blue' : 'green') + '">' + p + '%</span>';
}
// WhatsApp button. The backend prepares the whole wa.me link (with the message text inside it)
function waBtn(url, label) {
  return '<a class="wa" target="_blank" rel="noopener" href="' + esc(url) + '">' + (label || 'WhatsApp') + '</a>';
}
function noteHTML(n) {
  var label = { absent: ['Absent', 'red'], grade: ['Grade', 'orange'], info: ['Info', 'blue'] }[n.type] || ['Info', 'blue'];
  var wa = n.whatsappLink ? ' ' + waBtn(n.whatsappLink, 'Send WhatsApp to parent') : '';
  var auto = n.whatsapp ? '<small>Automatic WhatsApp: ' + esc(WA_STATUS[n.whatsapp.status] || n.whatsapp.status) + '</small>' : '';
  return '<div class="note' + (n.unread ? ' unread' : '') + '" data-id="' + esc(n.id) + '"><span><span class="badge ' + label[1] + '">' + label[0] + '</span></span>' +
    '<div><div>' + esc(n.text) + '</div><small>' + fmtTs(n.ts) + '</small>' + auto + wa + '</div></div>';
}

/* ---------- Barcode Code 39 real (any scanner can read it) ---------- */
var C39 = { '0': 'nnnwwnwnn', '1': 'wnnwnnnnw', '2': 'nnwwnnnnw', '3': 'wnwwnnnnn', '4': 'nnnwwnnnw', '5': 'wnnwwnnnn', '6': 'nnwwwnnnn', '7': 'nnnwnnwnw', '8': 'wnnwnnwnn', '9': 'nnwwnnwnn', '*': 'nwnnwnwnn' };
function barcodeHTML(code) {
  var s = '*' + code + '*', x = 10, r = '';
  for (var i = 0; i < s.length; i++) {
    var p = C39[s.charAt(i)];
    for (var j = 0; j < 9; j++) { var w = p.charAt(j) === 'w' ? 5 : 2; if (j % 2 === 0) r += '<rect x="' + x + '" y="0" width="' + w + '" height="60"/>'; x += w; }
    x += 2;
  }
  var W = x + 8;
  return '<div class="barcode-wrap"><svg viewBox="0 0 ' + W + ' 60" width="' + W + '" height="60"><rect width="' + W + '" height="60" fill="#fff"/><g fill="#000">' + r + '</g></svg><div class="barcode-num">' + esc(code) + '</div></div>';
}

/* ---------- Print ---------- */
function printArea(html) {
  var d = document.createElement('div');
  d.id = 'print-area'; d.innerHTML = html; document.body.appendChild(d);
  document.body.classList.add('printing');
  window.onafterprint = function () { document.body.classList.remove('printing'); d.remove(); window.onafterprint = null; };
  window.print();
}

/* ---------- General UI ---------- */
var ICONS = {
  grid: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/>',
  users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
  check: '<polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>',
  cash: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="3"/>',
  award: '<circle cx="12" cy="8" r="6"/><path d="M8.2 13.9 7 23l5-3 5 3-1.2-9.1"/>',
  bell: '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>',
  settings: '<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/>',
  menu: '<line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="18" x2="21" y2="18"/>',
  search: '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>'
};
function icon(n) { return '<svg class="ico" viewBox="0 0 24 24">' + ICONS[n] + '</svg>'; }
function logout() { clearToken(); location.href = 'login.html'; }

// Red number on the bell. Called with the unread count that the backend returns.
function setBell(n) {
  var bell = $('.bell'); if (!bell) return;
  var old = $('span', bell); if (old) old.remove();
  if (n) { var s = document.createElement('span'); s.textContent = n; bell.appendChild(s); }
}

function renderShell(unread) {
  var sidebar = $('#sidebar'), topbar = $('#topbar');
  if (!sidebar || !topbar || !USER) return;
  var items = isStaff() ? [
    ['dashboard.html', 'grid', 'Dashboard'], ['students.html', 'users', 'Students'], ['groups.html', 'book', 'Groups'],
    ['attendance.html', 'check', 'Attendance'], ['payments.html', 'cash', 'Fees'], ['exams.html', 'award', 'Exams'],
    ['notifications.html', 'bell', 'Notifications'], ['settings.html', 'settings', 'Settings']
  ] : [
    ['dashboard.html', 'grid', 'Home'], ['students.html', 'users', 'My Children'], ['notifications.html', 'bell', 'Notifications'], ['settings.html', 'settings', 'Settings']
  ];
  var cur = PAGE === 'student.html' ? 'students.html' : PAGE;
  sidebar.innerHTML = '<div class="app-name"><b>EduTracker</b><small>Tutoring and group management</small></div><nav>' +
    items.map(function (it) { return '<a href="' + it[0] + '"' + (it[0] === cur ? ' class="active"' : '') + '>' + icon(it[1]) + '<span>' + it[2] + '</span></a>'; }).join('') +
    '</nav><div class="me"><b>' + esc(USER.name) + '</b><br>' + esc(ROLE_LABEL[USER.role]) + '<br><a href="#" id="logout">Log out</a></div>';
  topbar.innerHTML = '<button type="button" class="menu-btn" id="menu-btn" aria-label="Menu">' + icon('menu') + '</button>' +
    '<div class="search">' + icon('search') + '<input id="global-search" placeholder="Search by student name..." autocomplete="off"></div><div class="spacer"></div>' +
    '<a class="bell" href="notifications.html" aria-label="Notifications">' + icon('bell') + '</a>' +
    '<span class="chip">' + esc(ROLE_LABEL[USER.role]) + '</span>';
  setBell(unread);
  $('#logout').addEventListener('click', function (e) { e.preventDefault(); logout(); });
  $('#global-search').addEventListener('keydown', function (e) { if (e.key === 'Enter') location.href = 'students.html?q=' + encodeURIComponent(this.value.trim()); });
  $('#menu-btn').addEventListener('click', function (e) { e.stopPropagation(); sidebar.classList.toggle('open'); });
  document.addEventListener('click', function (e) { if (sidebar.classList.contains('open') && !sidebar.contains(e.target)) sidebar.classList.remove('open'); });
}
