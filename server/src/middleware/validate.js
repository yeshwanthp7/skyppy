import mongoose from 'mongoose';
import { AppError } from '../utils/apiResponse.js';

export function validateObjectId(paramName = 'id') {
  return (req, _res, next) => {
    const value = req.params[paramName];
    if (!mongoose.Types.ObjectId.isValid(value)) {
      return next(new AppError(`Invalid ${paramName} format`, 400, 'INVALID_ID'));
    }
    return next();
  };
}

export function validateBody(validator) {
  return (req, _res, next) => {
    const errors = validator(req.body || {});
    if (errors.length > 0) {
      return next(new AppError('Validation failed', 400, 'VALIDATION_ERROR', errors));
    }
    return next();
  };
}
