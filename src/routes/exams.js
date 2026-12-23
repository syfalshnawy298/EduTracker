const router = require('express').Router();
const asyncHandler = require('../middleware/asyncHandler');
const exams = require('../services/examService');

// (staff-only, see app.js)   NOTE: /ranking must be declared before /:id
router.get('/', asyncHandler(async (req, res) => res.json(await exams.list(req.user, req.query.groupId))));
router.post('/', asyncHandler(async (req, res) => res.status(201).json(await exams.create(req.user, req.body || {}))));
router.get('/ranking', asyncHandler(async (req, res) => res.json(await exams.ranking(req.user, req.query.groupId))));
router.get('/:id/scores', asyncHandler(async (req, res) => res.json(await exams.getScores(req.user, req.params.id))));
router.put('/:id/scores', asyncHandler(async (req, res) => res.json(await exams.saveScores(req.user, req.params.id, req.body || {}))));
module.exports = router;
