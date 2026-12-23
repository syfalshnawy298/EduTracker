const router = require('express').Router();
const asyncHandler = require('../middleware/asyncHandler');
const { requireStaff } = require('../middleware/auth');
const notifications = require('../services/notificationService');

router.get('/', asyncHandler(async (req, res) => res.json(await notifications.listFor(req.user))));
router.post('/read-all', asyncHandler(async (req, res) => res.json(await notifications.markAllRead(req.user))));
router.post('/:id/read', asyncHandler(async (req, res) => res.json(await notifications.markRead(req.user, req.params.id))));
router.post('/:id/resend', requireStaff, asyncHandler(async (req, res) => res.json(await notifications.resend(req.user, req.params.id))));
module.exports = router;
