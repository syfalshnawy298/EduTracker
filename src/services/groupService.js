const repo = require('../repositories');
const v = require('../utils/validate');
const { getScope } = require('./accessService');

function view(g, enrolled) {
  return Object.assign({}, g, {
    enrolled: enrolled,
    percentFull: Math.min(100, Math.round(enrolled / g.capacity * 100)),
    isFull: enrolled >= g.capacity
  });
}

async function list(user) {
  const scope = await getScope(user);
  return scope.groups.map((g) => view(g, scope.enrolledIn(g.id).length));
}

async function create(user, body) {
  const g = {
    id: null,
    subject: v.str(body.subject, 'Subject', { max: 100 }),
    teacher: user.role === 'admin' ? v.str(body.teacher, 'Teacher', { max: 100 }) : user.teacher, // a teacher can only create groups for themself
    days: v.str(body.days, 'Days', { max: 60 }),
    time: v.str(body.time, 'Time', { max: 30 }),
    place: v.str(body.place, 'Place', { max: 150, optional: true }),
    capacity: v.num(body.capacity, 'Capacity', { min: 1, max: 500, integer: true }),
    price: v.num(body.price, 'Price', { min: 0, max: 100000 })
  };
  const all = await repo.groups.list();
  const n = all.reduce((m, x) => { const k = /^G(\d+)$/.exec(x.id); return k ? Math.max(m, +k[1]) : m; }, 0) + 1;
  g.id = 'G' + n;
  await repo.groups.create(g);
  return view(g, 0);
}

module.exports = { list, create };
