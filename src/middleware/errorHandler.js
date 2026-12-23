import { env } from '../config/env.js';

export function notFoundHandler(req, res) {
  return res.status(404).json({
    success: false,
    message: `API endpoint not found: ${req.method} ${req.originalUrl}`,
  });
}

export function errorHandler(err, _req, res, _next) {
  const isMulter = err && (err.name === 'MulterError' || err.message?.includes('Only JPEG, PNG'));
  const isDuplicateKey = err && (err.code === 11000 || err.cause?.code === 11000);
  const isCastError = err && err.name === 'CastError';
  const isValidation = err && err.name === 'ValidationError';

  let status = err.statusCode || err.status || 500;
  let message = err.message || 'Something went wrong.';

  if (isMulter) {
    status = 400;
  } else if (isDuplicateKey) {
    status = 409;
    message = 'A record with this unique value already exists. Please try again.';
  } else if (isCastError) {
    status = 400;
    message = 'Invalid record identifier provided.';
  } else if (isValidation) {
    status = 400;
    const first = Object.values(err.errors || {})[0];
    message = first?.message || 'Validation failed.';
  }

  if (!env.isProd && status >= 500) {
    console.error('[Error]', err);
  }

  return res.status(status).json({
    success: false,
    message:
      status >= 500 && env.isProd
        ? 'An internal server error occurred.'
        : message,
  });
}
