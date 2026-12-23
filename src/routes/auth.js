const router = require('express').Router();
const asyncHandler = require('../middleware/asyncHandler');
const { authenticate, requireAdmin } = require('../middleware/auth');
const auth = require('../services/authService');

router.post('/login', asyncHandler(async (req, res) => res.json(await auth.login(req.body || {}))));
router.post('/register', asyncHandler(async (req, res) => res.status(201).json(await auth.register(req.body || {}))));

router.get('/me', authenticate, (req, res) => res.json({ user: auth.publicUser(req.user) }));
router.put('/me', authenticate, asyncHandler(async (req, res) => res.json({ user: await auth.updateMe(req.user, req.body || {}) })));
router.post('/accounts', authenticate, requireAdmin, asyncHandler(async (req, res) => res.status(201).json({ user: await auth.createAccount(req.body || {}) })));

module.exports = router;
