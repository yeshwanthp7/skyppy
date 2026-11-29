import { OAuth2Client } from 'google-auth-library';
import { env } from '../config/env.js';
import { AppError } from '../utils/apiResponse.js';

let cachedClient = null;
let cachedClientId = '';

function getOAuthClient(clientId) {
  if (!cachedClient || cachedClientId !== clientId) {
    cachedClient = new OAuth2Client(clientId);
    cachedClientId = clientId;
  }
  return cachedClient;
}

export async function verifyGoogleIdToken(idToken) {
  const clientId =
    process.env.GOOGLE_CLIENT_ID !== undefined ? process.env.GOOGLE_CLIENT_ID : env.googleClientId;
  if (!clientId) {
    throw new AppError(
      'Google OAuth Client ID (GOOGLE_CLIENT_ID) is not configured on the server',
      503,
      'GOOGLE_OAUTH_NOT_CONFIGURED'
    );
  }

  try {
    const ticket = await getOAuthClient(clientId).verifyIdToken({
      idToken,
      audience: clientId
    });
    return ticket.getPayload();
  } catch (err) {
    console.warn('[GoogleAuth] ID token verification failed:', err?.message || 'Unknown error');
    throw new AppError('Invalid or expired Google ID token', 401, 'INVALID_GOOGLE_TOKEN');
  }
}
