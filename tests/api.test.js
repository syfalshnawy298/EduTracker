// End-to-end smoke tests: they start the real app on a random port and call it with fetch.
process.env.NODE_ENV = 'test';
process.env.DB_FILE = ':memory:';   // tests never touch the real database file
process.env.JWT_SECRET = 'test-secret';
process.env.WHATSAPP_MODE = 'mock';
process.env.WHATSAPP_GAP_MS = '0';

const test = require('node:test');
const assert = require('node:assert/strict');
const app = require('../src/app');
const whatsapp = require('../src/services/whatsappService');
const { todayStr, monthStr } = require('../src/utils/dates');

let server, base;
test.before(async () => {
  await new Promise((r) => { server = app.listen(0, r); });
  base = 'http://127.0.0.1:' + server.address().port + '/api';
});
test.after(() => server.close());

async function call(method, path, token, body) {
  const res = await fetch(base + path, {
    method,
    headers: Object.assign({ 'Content-Type': 'application/json' }, token ? { Authorization: 'Bearer ' + token } : {}),
    body: body ? JSON.stringify(body) : undefined
  });
  const type = res.headers.get('content-type') || '';
  return { status: res.status, body: type.includes('json') ? await res.json() : await res.text() };
}
async function login(login, password, role) {
  const r = await call('POST', '/auth/login', null, { login, password, role });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return r.body.token;
}

test('auth: login, wrong password, wrong role, no token', async () => {
  assert.equal((await call('POST', '/auth/login', null, { login: 'admin@edutracker.com', password: 'nope', role: 'admin' })).status, 401);
  const wrongRole = await call('POST', '/auth/login', null, { login: 'admin@edutracker.com', password: 'admin123', role: 'teacher' });
  assert.equal(wrongRole.status, 403);
  assert.equal((await call('GET', '/students')).status, 401);
  const token = await login('admin@edutracker.com', 'admin123', 'admin');
  const me = await call('GET', '/auth/me', token);
  assert.equal(me.body.user.role, 'admin');
  assert.equal(me.body.user.passwordHash, undefined);
});

test('permissions: teacher sees only own groups, parent only own children and no staff pages', async () => {
  const admin = await login('admin@edutracker.com', 'admin123', 'admin');
  const teacher = await login('teacher@edutracker.com', 'teacher123', 'teacher');
  const parent = await login('01000001001', 'parent123', 'parent');

  assert.equal((await call('GET', '/groups', admin)).body.length, 5);
  assert.deepEqual((await call('GET', '/groups', teacher)).body.map((g) => g.id).sort(), ['G1', 'G3']);

  const kids = await call('GET', '/students', parent);
  assert.deepEqual(kids.body.map((s) => s.id).sort(), ['S1001', 'S1002']);
  assert.equal((await call('GET', '/students/S1003', parent)).status, 404);   // someone else's child
  assert.equal((await call('GET', '/groups', parent)).status, 403);
  assert.equal((await call('GET', '/attendance?groupId=G1', parent)).status, 403);
  assert.equal((await call('GET', '/payments?groupId=G1', parent)).status, 403);

  // teacher cannot touch another teacher's group
  assert.equal((await call('GET', '/attendance?groupId=G2', teacher)).status, 404);
});

test('students: create, validation, capacity, profile, group edit, report csv', async () => {
  const admin = await login('admin@edutracker.com', 'admin123', 'admin');
  const bad = await call('POST', '/students', admin, { name: 'X', grade: 'Grade 10', track: 'Math', parentPhone: '123', groups: ['G1'] });
  assert.equal(bad.status, 400);

  const ok = await call('POST', '/students', admin, { name: 'Test Student', grade: 'Grade 10', track: 'Math', school: 'S', parentName: 'P', parentPhone: '٠١٢٣٤٥٦٧٨٩٠', groups: ['G3'] });
  assert.equal(ok.status, 201, JSON.stringify(ok.body));
  assert.equal(ok.body.parentPhone, '01234567890');
  assert.match(ok.body.barcode, /^2026\d+$/);

  const prof = await call('GET', '/students/' + ok.body.id, admin);
  assert.equal(prof.status, 200);
  assert.equal(prof.body.groups.length, 1);
  assert.equal(prof.body.fees.unpaidGroups, 1);

  assert.equal((await call('PUT', '/students/' + ok.body.id + '/groups', admin, { groups: [] })).status, 400);
  const edit = await call('PUT', '/students/' + ok.body.id + '/groups', admin, { groups: ['G3', 'G5'] });
  assert.deepEqual(edit.body.groups.sort(), ['G3', 'G5']);

  const csv = await call('GET', '/students/S1001/report?format=csv&month=' + monthStr(), admin);
  assert.equal(csv.status, 200);
  assert.match(csv.body, /Monthly report/);
});

test('attendance: scan, status, finalize -> absent + notification + whatsapp, then locked', async () => {
  const admin = await login('admin@edutracker.com', 'admin123', 'admin');
  const q = { groupId: 'G4', date: todayStr(), makeup: false };

  const sheet = await call('GET', '/attendance?groupId=G4', admin);
  assert.equal(sheet.status, 200);
  const n = sheet.body.students.length;
  assert.equal(sheet.body.summary.unmarked, n);

  const scan = await call('POST', '/attendance/scan', admin, Object.assign({ code: '20261001' }, q)); // Omar
  assert.equal(scan.status, 200, JSON.stringify(scan.body));
  assert.equal((await call('POST', '/attendance/scan', admin, Object.assign({ code: '20261001' }, q))).status, 409); // already in
  assert.equal((await call('POST', '/attendance/scan', admin, Object.assign({ code: '99999' }, q))).status, 404);
  assert.equal((await call('POST', '/attendance/scan', admin, Object.assign({ code: '20261002' }, q))).status, 400); // Nour is not in G4

  assert.equal((await call('PUT', '/attendance/status', admin, Object.assign({ studentId: 'S1004', status: 'late' }, q))).status, 200);
  assert.equal((await call('PUT', '/attendance/status', admin, Object.assign({ studentId: 'S1004', status: 'flying' }, q))).status, 400);
  assert.equal((await call('PUT', '/attendance/homework', admin, Object.assign({ studentId: 'S1004', homework: true }, q))).status, 200);

  const before = (await call('GET', '/notifications', admin)).body.total;
  const fin = await call('POST', '/attendance/finalize', admin, q);
  assert.equal(fin.status, 200, JSON.stringify(fin.body));
  assert.equal(fin.body.markedAbsent, n - 2);
  assert.equal(fin.body.alertsCreated, n - 2);

  await whatsapp.idle();
  const after = await call('GET', '/notifications', admin);
  assert.equal(after.body.total, before + n - 2);
  assert.equal(after.body.items[0].whatsapp.status, 'mock');
  assert.match(after.body.items[0].whatsappLink, /^https:\/\/wa\.me\/20/);

  assert.equal((await call('POST', '/attendance/finalize', admin, q)).status, 409);
  assert.equal((await call('PUT', '/attendance/status', admin, Object.assign({ studentId: 'S1004', status: 'present' }, q))).status, 409);
  assert.equal((await call('PUT', '/attendance/homework', admin, Object.assign({ studentId: 'S1004', homework: false }, q))).status, 200);
});

test('payments: sheet, mark paid, overdue list, reminder is not duplicated', async () => {
  const admin = await login('admin@edutracker.com', 'admin123', 'admin');
  const month = monthStr();
  const s = await call('GET', '/payments?groupId=G1&month=' + month, admin);
  assert.equal(s.status, 200);
  const owing = s.body.students.find((x) => x.owes);
  assert.ok(owing);

  const set = await call('PUT', '/payments', admin, { studentId: owing.studentId, groupId: 'G1', month, status: 'paid' });
  assert.equal(set.status, 200);
  const s2 = await call('GET', '/payments?groupId=G1&month=' + month, admin);
  assert.equal(s2.body.students.find((x) => x.studentId === owing.studentId).owes, false);
  assert.equal((await call('PUT', '/payments', admin, { studentId: owing.studentId, groupId: 'G1', month, status: 'maybe' })).status, 400);

  const od = await call('GET', '/payments/overdue?month=' + month, admin);
  assert.ok(od.body.items.length > 0);
  assert.match(od.body.items[0].whatsappLink, /wa\.me/);

  const gid = od.body.items[0].groupId;   // a group that still has someone owing
  const r1 = await call('POST', '/payments/remind', admin, { month, groupId: gid });
  const r2 = await call('POST', '/payments/remind', admin, { month, groupId: gid });
  assert.ok(r1.body.reminded > 0);
  assert.equal(r2.body.reminded, 0);
  assert.equal(r2.body.skipped, r1.body.reminded);
  await whatsapp.idle();
});

test('exams: add exam, validate scores, low score alerts parent once, ranking', async () => {
  const teacher = await login('teacher@edutracker.com', 'teacher123', 'teacher');
  const parent = await login('01000001001', 'parent123', 'parent');

  const e = await call('POST', '/exams', teacher, { groupId: 'G1', type: 'Quiz', title: 'T1', date: todayStr(), max: 10 });
  assert.equal(e.status, 201, JSON.stringify(e.body));
  const sc = await call('GET', '/exams/' + e.body.id + '/scores', teacher);
  assert.ok(sc.body.students.length > 0);

  assert.equal((await call('PUT', '/exams/' + e.body.id + '/scores', teacher, { scores: [{ studentId: 'S1001', score: 11 }] })).status, 400);

  const body = { scores: [{ studentId: 'S1001', score: 3 }, { studentId: 'S1003', score: 9 }] };
  const first = await call('PUT', '/exams/' + e.body.id + '/scores', teacher, body);
  assert.deepEqual(first.body, { saved: 2, alerts: 1 });
  const again = await call('PUT', '/exams/' + e.body.id + '/scores', teacher, body);
  assert.deepEqual(again.body, { saved: 2, alerts: 0 });   // no duplicate alert

  await whatsapp.idle();
  const note = (await call('GET', '/notifications', parent)).body.items.find((n) => n.type === 'grade' && /3\/10/.test(n.text));
  assert.ok(note, 'parent should see the low grade alert');
  assert.equal(note.whatsappLink, undefined);               // parents do not get staff-only fields

  const rank = await call('GET', '/exams/ranking?groupId=G1', teacher);
  assert.equal(rank.status, 200);
  assert.equal(rank.body.students[0].rank, 1);
});

test('notifications: unread count and mark as read are per account', async () => {
  const parent = await login('01000001001', 'parent123', 'parent');
  const list = await call('GET', '/notifications', parent);
  const unread = list.body.unread;
  if (unread > 0) {
    const one = list.body.items.find((n) => n.unread);
    await call('POST', '/notifications/' + one.id + '/read', parent);
    assert.equal((await call('GET', '/notifications', parent)).body.unread, unread - 1);
  }
  await call('POST', '/notifications/read-all', parent);
  assert.equal((await call('GET', '/notifications', parent)).body.unread, 0);
});

test('register: parent needs a registered child, teacher name must be free; dashboard works', async () => {
  assert.equal((await call('POST', '/auth/register', null, { name: 'Fake', login: '01199999999', password: 'secret1', role: 'parent' })).status, 400);
  assert.equal((await call('POST', '/auth/register', null, { name: 'Mr. Ahmed Hassan', login: 'x@y.com', password: 'secret1', role: 'teacher' })).status, 409);
  const ok = await call('POST', '/auth/register', null, { name: 'New Teacher', login: 'new@y.com', password: 'secret1', role: 'teacher' });
  assert.equal(ok.status, 201);
  const admin = await login('admin@edutracker.com', 'admin123', 'admin');
  assert.equal((await call('GET', '/dashboard', admin)).status, 200);
  const parent = await login('01000001001', 'parent123', 'parent');
  const d = await call('GET', '/dashboard', parent);
  assert.equal(d.body.stats.children, 2);
  assert.equal((await call('PUT', '/auth/me', parent, { name: 'Hassan Mahmoud', login: '01555555555' })).status, 403);
});

test('settings: staff only, reset needs admin + confirm', async () => {
  const teacher = await login('teacher@edutracker.com', 'teacher123', 'teacher');
  const parent = await login('01000001001', 'parent123', 'parent');
  const admin = await login('admin@edutracker.com', 'admin123', 'admin');
  assert.equal((await call('GET', '/settings', parent)).status, 403);
  assert.equal((await call('PUT', '/settings', teacher, { notifyAbsent: false })).body.notifyAbsent, false);
  await call('PUT', '/settings', teacher, { notifyAbsent: true });
  assert.equal((await call('POST', '/settings/reset', teacher, { confirm: true })).status, 403);
  assert.equal((await call('POST', '/settings/reset', admin, {})).status, 400);
});
