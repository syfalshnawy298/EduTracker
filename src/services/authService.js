const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const cfg = require('../config');
const repo = require('../repositories');
const v = require('../utils/validate');
const { normalizeDigits, isEgyptMobile } = require('../utils/phone');
const { badRequest, unauthorized, forbidden, conflict } = require('../utils/errors');

const ROLES = ['admin', 'teacher', 'parent'];
const ROLE_LABEL = { admin: 'Administrator', teacher: 'Teacher', parent: 'Parent' };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Used so a wrong email takes as long as a wrong password (no way to guess which emails exist by timing)
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);

const normalizeLogin = (raw) => normalizeDigits(raw).trim().toLowerCase();

function checkLoginFormat(role, login) {
  if (role === 'parent') {
    if (!isEgyptMobile(login)) throw badRequest('Mobile number must be 11 digits and start with 01.');
  } else if (login.length > 254 || !EMAIL_RE.test(login)) {
    throw badRequest('Enter a valid email.');
  }
}
function checkPassword(pw) {
  if (typeof pw !== 'string' || pw.length < 6) throw badRequest('Password must be at least 6 characters.');
  if (pw.length > 72) throw badRequest('Password is too long (max 72 characters).');
}
const publicUser = (a) => ({ id: a.id, name: a.name, login: a.login, role: a.role, teacher: a.teacher });
const makeToken = (a) => jwt.sign({ sub: a.id, role: a.role }, cfg.jwtSecret, { algorithm: 'HS256', expiresIn: cfg.jwtExpiresIn });
const session = (a) => ({ token: makeToken(a), user: publicUser(a) });

async function login(body) {
  const role = v.oneOf(body.role, 'role', ROLES);
  const login = normalizeLogin(body.login);
  const password = typeof body.password === 'string' ? body.password : '';
  if (!login || !password) throw badRequest('Enter your login details and password.');
  checkLoginFormat(role, login);
  const found = await repo.accounts.findByLogin(login);
  const ok = await bcrypt.compare(password, found ? found.passwordHash : DUMMY_HASH);
  if (!found || !ok) throw unauthorized('Wrong login details.');
  if (found.role !== role) throw forbidden('This account is registered as ' + ROLE_LABEL[found.role] + '. Select the correct role.');
  return session(found);
}

// Public sign-up: teacher or parent only
async function register(body) {
  const role = v.oneOf(body.role, 'role', ROLES);
  if (role === 'admin') throw forbidden('Administrator accounts can only be created by an administrator.');
  const name = v.str(body.name, 'Name', { max: 100 });
  const login = normalizeLogin(body.login);
  checkLoginFormat(role, login);
  checkPassword(body.password);
  if (await repo.accounts.findByLogin(login)) throw conflict('This account already exists.');

  const account = { id: 'A' + crypto.randomUUID(), name: name, login: login, passwordHash: await bcrypt.hash(body.password, 10), role: role };
  if (role === 'teacher') {
    const groups = await repo.groups.list();
    const accounts = await repo.accounts.list();
    const used = groups.some((g) => g.teacher === name) || accounts.some((a) => a.teacher === name);
    if (used) throw conflict('This teacher name is already in use.');
    account.teacher = name;
  } else {
    // A parent can only sign up if the center already registered a child with this phone.
    // Otherwise anyone could register any phone number and read another family's data.
    const students = await repo.students.list();
    if (!students.some((s) => s.parentPhone === login)) {
      throw badRequest('No student is registered with this mobile number. Please contact the center.');
    }
  }
  await repo.accounts.create(account);
  return session(account);
}

// Admin creates any account (for example the login of a teacher who already has groups)
async function createAccount(body) {
  const role = v.oneOf(body.role, 'role', ROLES);
  const name = v.str(body.name, 'Name', { max: 100 });
  const login = normalizeLogin(body.login);
  checkLoginFormat(role, login);
  checkPassword(body.password);
  if (await repo.accounts.findByLogin(login)) throw conflict('This account already exists.');
  const account = { id: 'A' + crypto.randomUUID(), name: name, login: login, passwordHash: await bcrypt.hash(body.password, 10), role: role };
  if (role === 'teacher') account.teacher = v.str(body.teacher || name, 'Teacher', { max: 100 });
  await repo.accounts.create(account);
  return publicUser(account);
}

async function updateMe(user, body) {
  const name = v.str(body.name, 'Name', { max: 100 });
  const login = normalizeLogin(body.login);
  if (user.role === 'parent' && login !== user.login) {
    // The mobile number is what links a parent to their children, so only the center can change it
    throw forbidden('Please contact the center to change your mobile number.');
  }
  checkLoginFormat(user.role, login);
  const other = await repo.accounts.findByLogin(login);
  if (other && other.id !== user.id) throw conflict('This information is used by another account.');
  const updated = await repo.accounts.update(user.id, { name: name, login: login });
  return publicUser(updated);
}

module.exports = { login, register, createAccount, updateMe, publicUser };
