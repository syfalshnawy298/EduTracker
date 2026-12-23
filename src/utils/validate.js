// Tiny input validators. Every one returns the cleaned value or throws a 400 error with a readable message.
const { badRequest } = require('./errors');
const { isDate, isMonth } = require('./dates');

function rangeMsg(field, min, max) {
  if (isFinite(min) && isFinite(max)) return field + ' must be between ' + min + ' and ' + max + '.';
  if (isFinite(min)) return field + ' must be at least ' + min + '.';
  return field + ' must be at most ' + max + '.';
}

function str(v, field, o) {
  o = o || {};
  const min = o.min || 1, max = o.max || 200;
  const t = v == null ? '' : (typeof v === 'string' ? v.trim() : null);
  if (t === null) throw badRequest(field + ' must be text.');
  if (!t) { if (o.optional) return ''; throw badRequest(field + ' is required.'); }
  if (t.length < min) throw badRequest(field + ' must be at least ' + min + ' characters.');
  if (t.length > max) throw badRequest(field + ' must be at most ' + max + ' characters.');
  return t;
}
function num(v, field, o) {
  o = o || {};
  const min = o.min == null ? -Infinity : o.min, max = o.max == null ? Infinity : o.max;
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
  if (typeof n !== 'number' || !isFinite(n)) throw badRequest(field + ' must be a number.');
  if (o.integer && !Number.isInteger(n)) throw badRequest(field + ' must be a whole number.');
  if (n < min || n > max) throw badRequest(rangeMsg(field, min, max));
  return n;
}
function oneOf(v, field, list) {
  if (list.indexOf(v) < 0) throw badRequest(field + ' must be one of: ' + list.join(', ') + '.');
  return v;
}
function date(v, field) {
  if (!isDate(v)) throw badRequest(field + ' must be a valid date (YYYY-MM-DD).');
  return v;
}
function month(v, field) {
  if (!isMonth(v)) throw badRequest(field + ' must be a valid month (YYYY-MM).');
  return v;
}
function bool(v, field) {
  if (typeof v !== 'boolean') throw badRequest(field + ' must be true or false.');
  return v;
}
function idList(v, field, o) {
  o = o || {};
  if (!Array.isArray(v)) throw badRequest(field + ' must be a list.');
  const out = [];
  v.forEach(function (x) {
    const id = str(x, field, { max: 50 });
    if (out.indexOf(id) < 0) out.push(id);
  });
  if (o.min && out.length < o.min) throw badRequest('Choose at least ' + o.min + ' of ' + field + '.');
  if (out.length > 100) throw badRequest(field + ' has too many items.');
  return out;
}

module.exports = { str, num, oneOf, date, month, bool, idList };
