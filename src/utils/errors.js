// One error type for every "expected" failure. The error handler turns it into a JSON response.
class AppError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
module.exports = {
  AppError,
  badRequest: (m) => new AppError(400, m),
  unauthorized: (m) => new AppError(401, m || 'Please sign in.'),
  forbidden: (m) => new AppError(403, m || 'You do not have permission to do this.'),
  notFound: (m) => new AppError(404, m || 'Not found.'),
  conflict: (m) => new AppError(409, m)
};
