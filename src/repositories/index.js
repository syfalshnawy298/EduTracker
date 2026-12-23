/**
 * DATA ACCESS CONTRACT  (the only thing the rest of the backend knows about storage)
 * ---------------------------------------------------------------------------------
 * Every service talks to the data ONLY through the functions below. All of them are async.
 * Two implementations exist, both follow this same contract:
 *   ./sqlite  the REAL database (default). Saved in the file data/edutracker.db
 *   ./memory  temporary data in RAM (lost on restart), used for quick experiments: DB_DRIVER=memory in .env
 * To use another database (MySQL, PostgreSQL...): create a folder whose index.js exports the same
 * objects/functions with the same inputs and outputs, and add it to the selector at the bottom of this file.
 * Nothing else in the project has to change.
 *
 * Shapes
 *   account      { id, name, login, passwordHash, role: 'admin'|'teacher'|'parent', teacher? }
 *   group        { id, subject, teacher, days, time, place, capacity, price }
 *   student      { id, name, grade, track, school, groups: [groupId], parentName, parentPhone, barcode }
 *   sheet        { date, groupId, makeup, finalized, finalizedAt?, finalizedBy?,
 *                  records: { [studentId]: { status?, time?, hw?, notified? } } }
 *   exam         { id, groupId, type, title, date, max }
 *   score        { examId, studentId, score, notified }
 *   notification { id, type: 'absent'|'grade'|'info', studentId, groupId|null, text, ts, readBy: [accountId],
 *                  whatsapp: { status, providerId?, error?, at? }, meta|null }
 *
 * accounts       list() | findById(id) | findByLogin(login) | create(account) | update(id, patch)
 * groups         list() | findById(id) | create(group)
 * students       list() | findById(id) | create(student) | update(id, patch)
 * attendance     findSheet(date, groupId, makeup)                -> sheet | null
 *                listSheets({ groupIds?, groupId?, month?, date? }) -> [sheet]
 *                patchRecord({date, groupId, makeup}, studentId, patch)
 *                      creates the sheet if missing and MERGES patch into that student's record;
 *                      a field whose value is null is removed.
 *                finalize({date, groupId, makeup}, meta)         -> true | false
 *                      atomic "lock": returns false if the sheet was already finalized.
 * payments       get(month, studentId, groupId) -> status | null | set(month, studentId, groupId, status)
 *                remove(month, studentId, groupId) | list({ month? }) -> [{ month, studentId, groupId, status }]
 * exams          list({ groupId?, groupIds? }) | findById(id) | create(exam)
 * scores         get(examId, studentId) | save(examId, studentId, patch)   (patch is merged)
 *                list({ examIds?, studentIds? }) -> [score]
 * notifications  list() (newest first) | findById(id) | create(n) | update(id, patch)
 * settings       get() | update(patch)       -> { notifyAbsent, notifyLowGrade }
 * admin          resetActivity()             -> clears attendance, payments, exams, scores, notifications
 */
const cfg = require('../config');
module.exports = cfg.dbDriver === 'memory' ? require('./memory') : require('./sqlite');
