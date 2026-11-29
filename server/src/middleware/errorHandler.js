import { AppError, sendError } from '../utils/apiResponse.js';

export function notFoundHandler(req, res, next) {
  next(new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404, 'NOT_FOUND'));
}

export function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  if (err instanceof AppError) {
    return sendError(res, err.statusCode, err.code, err.message, err.details);
  }

  if (err.type === 'entity.parse.failed') {
    return sendError(res, 400, 'INVALID_JSON', 'Malformed JSON request body');
  }

  if (err.name === 'ValidationError') {
    const details = Object.values(err.errors || {}).map((e) => ({
      field: e.path,
      message: e.message
    }));
    return sendError(res, 400, 'VALIDATION_ERROR', 'Validation failed', details);
  }

  if (err.name === 'CastError') {
    return sendError(res, 400, 'INVALID_ID', `Invalid value for ${err.path}`);
  }

  if (err.code === 11000) {
    const fields = Object.keys(err.keyPattern || {});
    const fieldLabel = fields.length > 0 ? fields.join(', ') : 'resource';
    return sendError(
      res,
      409,
      'DUPLICATE_RESOURCE',
      `A record with this ${fieldLabel} already exists`
    );
  }

  if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
    return sendError(res, 401, 'INVALID_TOKEN', 'Invalid or expired authentication token');
  }

  const isProd = process.env.NODE_ENV === 'production';
  return sendError(
    res,
    500,
    'INTERNAL_ERROR',
    isProd ? 'An unexpected error occurred' : err.message || 'Internal server error'
  );
}
