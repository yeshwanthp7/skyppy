import mongoose from 'mongoose';
import { AppError } from '../utils/apiResponse.js';

export function requireDatabase(_req, _res, next) {
  if (mongoose.connection.readyState !== 1) {
    return next(
      new AppError(
        'Database is not connected. Verify MONGODB_URI and MongoDB Atlas Network Access IP whitelist.',
        503,
        'DATABASE_UNAVAILABLE'
      )
    );
  }
  return next();
}
