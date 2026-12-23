const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const cfg = require('./config');
const { authenticate, requireStaff } = require('./middleware/auth');
const { errorHandler, notFoundHandler } = require('./middleware/errorHandler');

const app = express();
app.disable('x-powered-by');
// "upgrade-insecure-requests" is removed because the demo runs on plain http://localhost
const csp = helmet.contentSecurityPolicy.getDefaultDirectives();
delete csp['upgrade-insecure-requests'];
app.use(helmet({ contentSecurityPolicy: { directives: csp } }));
app.use(cors({ origin: cfg.corsOrigins.indexOf('*') > -1 ? '*' : cfg.corsOrigins }));
app.use(express.json({ limit: '100kb' }));

app.get('/api/health', (req, res) => res.json({ status: 'ok', time: new Date().toISOString() }));

// Slow down password guessing
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false,
  message: { error: 'Too many attempts. Please try again later.' }, skip: () => cfg.isTest
});
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);

app.use('/api/auth', require('./routes/auth'));

// Everything below needs a valid token
app.use('/api', authenticate);
app.use('/api/dashboard', require('./routes/dashboard'));
app.use('/api/students', require('./routes/students'));
app.use('/api/notifications', require('./routes/notifications'));
app.use('/api/settings', require('./routes/settings'));
// Staff-only areas (parents get 403) - same pages the frontend hides from parents
app.use('/api/groups', requireStaff, require('./routes/groups'));
app.use('/api/attendance', requireStaff, require('./routes/attendance'));
app.use('/api/payments', requireStaff, require('./routes/payments'));
app.use('/api/exams', requireStaff, require('./routes/exams'));

// The frontend (HTML/CSS/JS) is served by this same server, so there is nothing to configure: open http://localhost:4000
app.get('/', (req, res) => res.redirect('/login.html'));
app.use(express.static(path.join(__dirname, '..', 'public')));

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
