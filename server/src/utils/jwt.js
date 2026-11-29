import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { AppError } from './apiResponse.js';

function getJwtSecret() {
  const secret = process.env.JWT_SECRET || env.jwtSecret;
  if (!secret) {
    throw new AppError('JWT_SECRET is not configured on the server', 500, 'AUTH_CONFIG_ERROR');
  }
  return secret;
}

export function signAuthToken(user) {
  return jwt.sign(
    {
      sub: String(user._id),
      role: user.role
    },
    getJwtSecret(),
    { expiresIn: '7d' }
  );
}

export function verifyAuthToken(token) {
  return jwt.verify(token, getJwtSecret());
}
