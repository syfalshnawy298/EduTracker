const router = require('express').Router();
const asyncHandler = require('../middleware/asyncHandler');
const payments = require('../services/paymentService');

// (staff-only, see app.js)
router.get('/', asyncHandler(async (req, res) => res.json(await payments.sheet(req.user, req.query))));
router.put('/', asyncHandler(async (req, res) => res.json(await payments.setStatus(req.user, req.body || {}))));
router.get('/overdue', asyncHandler(async (req, res) => res.json(await payments.overdue(req.user, req.query))));
router.post('/remind', asyncHandler(async (req, res) => res.json(await payments.remind(req.user, req.body || {}))));
module.exports = router;
