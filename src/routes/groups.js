const router = require('express').Router();
const asyncHandler = require('../middleware/asyncHandler');
const groups = require('../services/groupService');

// (the whole router is staff-only, see app.js)
router.get('/', asyncHandler(async (req, res) => res.json(await groups.list(req.user))));
router.post('/', asyncHandler(async (req, res) => res.status(201).json(await groups.create(req.user, req.body || {}))));
module.exports = router;
