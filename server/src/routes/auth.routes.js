import crypto from 'node:crypto';
import { Router } from 'express';
import bcrypt from 'bcrypt';
import { env } from '../config/env.js';
import { Rider } from '../models/Rider.js';
import { RiderApplication } from '../models/RiderApplication.js';
import { User } from '../models/User.js';
import { authenticate } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { verifyGoogleIdToken } from '../services/googleAuth.service.js';
import { AppError, sendSuccess } from '../utils/apiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { signAuthToken } from '../utils/jwt.js';

const router = Router();
const SALT_ROUNDS = 10;
export const AUTH_COOKIE_NAME = 'skyppy_token';

export function getAuthCookieOptions() {
  return {
    httpOnly: true,
    sameSite: env.cookieSameSite,
    secure: env.cookieSameSite === 'none' ? true : env.cookieSecure,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/'
  };
}

function setAuthCookie(res, token) {
  res.cookie(AUTH_COOKIE_NAME, token, getAuthCookieOptions());
}

export function sanitizeUser(user) {
  return {
    _id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    phone: user.phone,
    ...(user.savedAddress?.street || user.savedAddress?.coordinates?.lat !== null
      ? { savedAddress: user.savedAddress }
      : {}),
    createdAt: user.createdAt
  };
}

function validateRegisterBody(body) {
  const errors = [];
  if (!body.name || typeof body.name !== 'string' || body.name.trim().length < 2) {
    errors.push({ field: 'name', message: 'Name must be at least 2 characters' });
  }
  if (!body.email || typeof body.email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email.trim())) {
    errors.push({ field: 'email', message: 'Valid email is required' });
  }
  if (!body.password || typeof body.password !== 'string' || body.password.length < 6) {
    errors.push({ field: 'password', message: 'Password must be at least 6 characters' });
  }
  if (!body.phone || typeof body.phone !== 'string' || body.phone.trim().length < 7) {
    errors.push({ field: 'phone', message: 'Valid phone number is required' });
  }
  return errors;
}

function validateLoginBody(body) {
  const errors = [];
  if (!body.email || typeof body.email !== 'string') {
    errors.push({ field: 'email', message: 'Email is required' });
  }
  if (!body.password || typeof body.password !== 'string') {
    errors.push({ field: 'password', message: 'Password is required' });
  }
  return errors;
}

router.post(
  '/register',
  validateBody(validateRegisterBody),
  asyncHandler(async (req, res) => {
    const { name, email, password, phone, role } = req.body;

    if (role !== undefined && role !== 'CUSTOMER') {
      throw new AppError(
        'Public registration is restricted to CUSTOMER accounts',
        403,
        'ROLE_REGISTRATION_FORBIDDEN'
      );
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      throw new AppError('An account with this email already exists', 409, 'DUPLICATE_EMAIL');
    }

    const hashedPassword = await bcrypt.hash(password, SALT_ROUNDS);
    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      hashedPassword,
      role: 'CUSTOMER',
      phone: phone.trim()
    });

    const token = signAuthToken(user);
    setAuthCookie(res, token);
    sendSuccess(
      res,
      { user: sanitizeUser(user) },
      'Customer account registered successfully',
      201
    );
  })
);

router.post(
  '/login',
  validateBody(validateLoginBody),
  asyncHandler(async (req, res) => {
    const normalizedEmail = req.body.email.trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail }).select('+hashedPassword');

    if (!user) {
      const pendingOrRejected = await RiderApplication.findOne({ email: normalizedEmail }).select('status');
      if (pendingOrRejected?.status === 'PENDING') {
        throw new AppError(
          'Your delivery partner application is pending administrator approval',
          403,
          'APPLICATION_PENDING'
        );
      }
      if (pendingOrRejected?.status === 'REJECTED') {
        throw new AppError(
          'Your delivery partner application was not approved',
          403,
          'APPLICATION_REJECTED'
        );
      }
      throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
    }

    const isPasswordValid = await bcrypt.compare(req.body.password, user.hashedPassword);
    if (!isPasswordValid) {
      throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
    }

    const token = signAuthToken(user);
    setAuthCookie(res, token);
    sendSuccess(res, { user: sanitizeUser(user) }, 'Login successful');
  })
);

router.post('/logout', (_req, res) => {
  const { maxAge: _maxAge, ...clearOpts } = getAuthCookieOptions();
  res.clearCookie(AUTH_COOKIE_NAME, clearOpts);
  sendSuccess(res, null, 'Logged out successfully');
});

router.post(
  '/admin/google',
  asyncHandler(async (req, res) => {
    const credential = typeof req.body?.credential === 'string' ? req.body.credential.trim() : '';
    if (!credential) {
      throw new AppError('Google ID token credential is required', 400, 'VALIDATION_ERROR');
    }

    const payload = await verifyGoogleIdToken(credential);
    const verifiedEmail =
      payload?.email_verified && typeof payload?.email === 'string'
        ? payload.email.trim().toLowerCase()
        : '';

    const allowedAdminEmail = (process.env.ADMIN_ALLOWED_EMAIL || env.adminAllowedEmail || 'yeshwanthp949@gmail.com')
      .trim()
      .toLowerCase();

    if (!verifiedEmail || verifiedEmail !== allowedAdminEmail) {
      throw new AppError(
        'Access denied: this Google account is not authorized for administrator access',
        403,
        'ADMIN_UNAUTHORIZED'
      );
    }

    let user = await User.findOne({ email: allowedAdminEmail });
    if (!user) {
      const randomPasswordHash = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), SALT_ROUNDS);
      user = await User.create({
        name: typeof payload.name === 'string' && payload.name.trim().length >= 2 ? payload.name.trim() : 'Skyppy Admin',
        email: allowedAdminEmail,
        hashedPassword: randomPasswordHash,
        role: 'ADMIN',
        phone: '+0000000000'
      });
    } else if (user.role !== 'ADMIN') {
      throw new AppError(
        'This email is registered under a non-admin role',
        403,
        'ADMIN_UNAUTHORIZED'
      );
    }

    const token = signAuthToken(user);
    setAuthCookie(res, token);
    sendSuccess(res, { user: sanitizeUser(user) }, 'Admin Google login successful');
  })
);

router.get(
  '/me',
  authenticate,
  asyncHandler(async (req, res) => {
    let rider = null;
    if (req.user.role === 'RIDER') {
      rider = await Rider.findOne({ user: req.user._id });
    }

    sendSuccess(
      res,
      {
        user: sanitizeUser(req.user),
        ...(rider ? { rider } : {})
      },
      'Authenticated user profile retrieved'
    );
  })
);

router.patch(
  '/me/address',
  authenticate,
  asyncHandler(async (req, res) => {
    const addr = req.body || {};
    const errors = [];
    if (!addr.street || typeof addr.street !== 'string' || !addr.street.trim()) {
      errors.push({ field: 'street', message: 'Street address is required' });
    }
    if (!addr.city || typeof addr.city !== 'string' || !addr.city.trim()) {
      errors.push({ field: 'city', message: 'City is required' });
    }
    if (!addr.postalCode || typeof addr.postalCode !== 'string' || !addr.postalCode.trim()) {
      errors.push({ field: 'postalCode', message: 'Postal code is required' });
    }
    if (addr.coordinates !== undefined && addr.coordinates !== null) {
      const lat = Number(addr.coordinates.lat);
      const lng = Number(addr.coordinates.lng);
      if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
        errors.push({ field: 'coordinates', message: 'Valid numeric lat and lng coordinates are required' });
      }
    }
    if (errors.length > 0) {
      throw new AppError('Validation failed', 400, 'VALIDATION_ERROR', errors);
    }

    const savedAddress = {
      street: addr.street.trim(),
      city: addr.city.trim(),
      postalCode: addr.postalCode.trim(),
      instructions: typeof addr.instructions === 'string' ? addr.instructions.trim() : '',
      formattedAddress: typeof addr.formattedAddress === 'string' ? addr.formattedAddress.trim() : '',
      locationConfirmed: Boolean(addr.locationConfirmed && addr.coordinates),
      coordinates: addr.coordinates
        ? { lat: Number(addr.coordinates.lat), lng: Number(addr.coordinates.lng) }
        : { lat: null, lng: null }
    };

    const updated = await User.findByIdAndUpdate(
      req.user._id,
      { $set: { savedAddress } },
      { new: true, runValidators: true }
    );

    sendSuccess(res, { user: sanitizeUser(updated), savedAddress: updated.savedAddress }, 'Saved address updated');
  })
);

export default router;
