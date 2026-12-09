export function notFound(req, res) {
  res.status(404).json({ error: `No route for ${req.method} ${req.path}` });
}

export function errorHandler(error, _req, res, _next) {
  if (error.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: 'The uploaded file is too large.' });
  if (error.name === 'MulterError') return res.status(400).json({ error: error.message });
  if (error.name === 'ValidationError') {
    return res.status(400).json({ error: 'Validation failed.', details: Object.values(error.errors).map((item) => item.message) });
  }
  if (error.name === 'CastError') return res.status(400).json({ error: 'Invalid resource identifier.' });
  if (error.code === 11000) return res.status(409).json({ error: 'A record with that value already exists.' });
  if (error.name === 'ZodError') {
    return res.status(400).json({ error: 'Invalid request.', details: error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`) });
  }
  const status = Number.isInteger(error.status) ? error.status : 500;
  if (status >= 500) console.error(error);
  res.status(status).json({ error: status >= 500 ? 'An unexpected server error occurred.' : error.message });
}

export function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}
