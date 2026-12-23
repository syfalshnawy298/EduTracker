const router = require('express').Router();
const asyncHandler = require('../middleware/asyncHandler');
const dashboard = require('../services/dashboardService');

router.get('/', asyncHandler(async (req, res) => res.json(await dashboard.get(req.user))));
module.exports = router;
