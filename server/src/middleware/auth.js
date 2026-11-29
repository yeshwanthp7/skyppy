import { User } from '../models/User.js';
import { AppError } from '../utils/apiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { verifyAuthToken } from '../utils/jwt.js';

export const authenticate = asyncHandler(async (req, _res, next) => {
  const authHeader = req.headers.authorization || '';
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const cookieToken = req.cookies?.skyppy_token || '';
  const token = cookieToken || bearerToken;

  if (!token) {
    throw new AppError('Authentication token is required', 401, 'UNAUTHORIZED');
  }

  let payload;
  try {
    payload = verifyAuthToken(token);
  } catch (err) {
    if (err instanceof AppError) {
      throw err;
    }
    throw new AppError('Invalid or expired authentication token', 401, 'INVALID_TOKEN');
  }

  const user = await User.findById(payload.sub);
  if (!user) {
    throw new AppError('User account no longer exists', 401, 'UNAUTHORIZED');
  }

  req.user = user;
  next();
});

export function authorizeRoles(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new AppError('You do not have permission to perform this action', 403, 'FORBIDDEN')
      );
    }

    return next();
  };
}
