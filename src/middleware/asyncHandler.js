// Express 4 does not catch errors thrown inside async handlers, so every handler goes through this wrapper.
module.exports = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
