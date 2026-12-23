require('dotenv').config();
const path = require('path');
// Egypt time zone, so "today" and check-in times are correct even if the server runs in UTC
process.env.TZ = process.env.TZ || 'Africa/Cairo';

const isProd = process.env.NODE_ENV === 'production';
if (isProd && !process.env.JWT_SECRET) throw new Error('JWT_SECRET must be set in production.');

const waMode = ['cloud', 'mock', 'off'].includes(process.env.WHATSAPP_MODE) ? process.env.WHATSAPP_MODE : 'mock';
const wa = {
  mode: waMode,
  token: process.env.WHATSAPP_TOKEN || '',
  phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID || '',
  apiVersion: process.env.WHATSAPP_API_VERSION || 'v21.0',
  gapMs: process.env.WHATSAPP_GAP_MS !== undefined ? Number(process.env.WHATSAPP_GAP_MS) : 250
};
if (wa.mode === 'cloud' && (!wa.token || !wa.phoneNumberId)) {
  throw new Error('WHATSAPP_MODE=cloud needs WHATSAPP_TOKEN and WHATSAPP_PHONE_NUMBER_ID.');
}

module.exports = {
  isProd,
  isTest: process.env.NODE_ENV === 'test',
  port: Number(process.env.PORT) || 4000,
  jwtSecret: process.env.JWT_SECRET || 'dev-only-secret-change-me',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  // Database: sqlite (default, real database saved in a file) or memory (temporary, lost on restart)
  dbDriver: process.env.DB_DRIVER === 'memory' ? 'memory' : 'sqlite',
  dbFile: process.env.DB_FILE || path.join(__dirname, '..', '..', 'data', 'edutracker.db'),
  corsOrigins: (process.env.CORS_ORIGIN || '*').split(',').map(function (s) { return s.trim(); }),
  messageLang: process.env.MESSAGE_LANG === 'ar' ? 'ar' : 'en',
  whatsapp: wa
};
