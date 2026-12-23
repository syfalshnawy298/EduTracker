const repo = require('../repositories');
const v = require('../utils/validate');

const get = () => repo.settings.get();

async function update(body) {
  const patch = {};
  if (body.notifyAbsent !== undefined) patch.notifyAbsent = v.bool(body.notifyAbsent, 'notifyAbsent');
  if (body.notifyLowGrade !== undefined) patch.notifyLowGrade = v.bool(body.notifyLowGrade, 'notifyLowGrade');
  return repo.settings.update(patch);
}
// Admin only: wipes attendance, payments, exams, scores and notifications (students and groups stay)
async function resetActivity() {
  await repo.admin.resetActivity();
  return { cleared: true };
}
module.exports = { get, update, resetActivity };
