const cfg = require('./config');
const app = require('./app');

const server = app.listen(cfg.port, () => {
  console.log('EduTracker API running on http://localhost:' + cfg.port + '  (WhatsApp mode: ' + cfg.whatsapp.mode + ')');
});
function stop() { server.close(() => process.exit(0)); }
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
