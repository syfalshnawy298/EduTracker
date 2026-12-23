const jwt = require('jsonwebtoken');
const cfg = require('../config');
const repo = require('../repositories');
const asyncHandler = require('./asyncHandler');
const { unauthorized, forbidden } = require('../utils/errors');

// Reads "Authorization: Bearer <token>", verifies it, loads the account and puts it on req.user
const authenticate = asyncHandler(async (req, res, next) => {
  const parts = (req.headers.authorization || '').split(' ');
  if (parts[0] !== 'Bearer' || !parts[1]) throw unauthorized();
  let payload;
  try { payload = jwt.verify(parts[1], cfg.jwtSecret, { algorithms: ['HS256'] }); }
  catch (e) { throw unauthorized('Session expired. Please sign in again.'); }
  const user = await repo.accounts.findById(payload.sub);
  if (!user) throw unauthorized();
  req.user = user;
  next();
});

const requireRole = (...roles) => (req, res, next) => (roles.indexOf(req.user.role) > -1 ? next() : next(forbidden()));
const requireStaff = requireRole('admin', 'teacher'); // same rule as STAFF_PAGES in the frontend
const requireAdmin = requireRole('admin');

module.exports = { authenticate, requireRole, requireStaff, requireAdmin };
