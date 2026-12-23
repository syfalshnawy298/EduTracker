const router = require('express').Router();
const asyncHandler = require('../middleware/asyncHandler');
const attendance = require('../services/attendanceService');

// (staff-only, see app.js)   Session = groupId + date + makeup
router.get('/', asyncHandler(async (req, res) => res.json(await attendance.getSheet(req.user, req.query))));
router.put('/status', asyncHandler(async (req, res) => res.json(await attendance.setStatus(req.user, req.body || {}))));
router.put('/homework', asyncHandler(async (req, res) => res.json(await attendance.setHomework(req.user, req.body || {}))));
router.post('/scan', asyncHandler(async (req, res) => res.json(await attendance.scan(req.user, req.body || {}))));
router.post('/finalize', asyncHandler(async (req, res) => res.json(await attendance.finalize(req.user, req.body || {}))));
module.exports = router;
