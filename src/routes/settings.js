const router = require('express').Router();
const asyncHandler = require('../middleware/asyncHandler');
const { requireStaff, requireAdmin } = require('../middleware/auth');
const settings = require('../services/settingsService');

router.get('/', requireStaff, asyncHandler(async (req, res) => res.json(await settings.get())));
router.put('/', requireStaff, asyncHandler(async (req, res) => res.json(await settings.update(req.body || {}))));
router.post('/reset', requireAdmin, asyncHandler(async (req, res) => {
  if (!req.body || req.body.confirm !== true) return res.status(400).json({ error: 'Send { "confirm": true } to clear the data.' });
  res.json(await settings.resetActivity());
}));
module.exports = router;
