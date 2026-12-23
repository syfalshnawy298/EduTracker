const router = require('express').Router();
const asyncHandler = require('../middleware/asyncHandler');
const { requireStaff } = require('../middleware/auth');
const students = require('../services/studentService');
const reports = require('../services/reportService');
const v = require('../utils/validate');
const { monthStr } = require('../utils/dates');

router.get('/', asyncHandler(async (req, res) => res.json(await students.list(req.user, req.query.q))));
router.post('/', requireStaff, asyncHandler(async (req, res) => res.status(201).json(await students.create(req.user, req.body || {}))));
router.get('/:id', asyncHandler(async (req, res) => res.json(await students.profile(req.user, req.params.id))));
router.put('/:id/groups', requireStaff, asyncHandler(async (req, res) => res.json(await students.updateGroups(req.user, req.params.id, req.body || {}))));

// Monthly report. ?month=YYYY-MM (default: this month)  &format=csv to download for Excel
router.get('/:id/report', asyncHandler(async (req, res) => {
  const month = req.query.month ? v.month(req.query.month, 'month') : monthStr();
  const report = await reports.monthly(req.user, req.params.id, month);
  if (req.query.format === 'csv') {
    res.set('Content-Type', 'text/csv; charset=utf-8');
    res.set('Content-Disposition', 'attachment; filename="report-' + report.student.id + '-' + month + '.csv"');
    return res.send(reports.toCsvText(report));
  }
  res.json(report);
}));

module.exports = router;
