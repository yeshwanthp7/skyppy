import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const serverRoot = path.resolve(__dirname, '../..');

dotenv.config({ path: path.join(serverRoot, '.env') });

const rawClientUrls = process.env.CLIENT_URL || 'http://localhost:5173';
const clientUrls = rawClientUrls
  .split(',')
  .map((u) => u.trim())
  .filter(Boolean);

const rawSameSite = (process.env.COOKIE_SAME_SITE || '').trim().toLowerCase();
const cookieSameSite = ['lax', 'strict', 'none'].includes(rawSameSite) ? rawSameSite : 'lax';

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 5000,
  mongoUri: process.env.MONGODB_URI || '',
  dbName: 'skyppy_track',
  clientUrl: clientUrls[0] || 'http://localhost:5173',
  clientUrls,
  cookieSecure:
    process.env.COOKIE_SECURE !== undefined
      ? process.env.COOKIE_SECURE === 'true'
      : process.env.NODE_ENV === 'production',
  cookieSameSite,
  jwtSecret: process.env.JWT_SECRET || '',
  googleClientId: process.env.GOOGLE_CLIENT_ID || '',
  adminAllowedEmail: (process.env.ADMIN_ALLOWED_EMAIL || 'yeshwanthp949@gmail.com')
    .trim()
    .toLowerCase()
};
