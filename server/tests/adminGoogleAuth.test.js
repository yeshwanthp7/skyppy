import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { OAuth2Client } from 'google-auth-library';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { User } from '../src/models/User.js';

describe('Google-Only Admin Authentication', () => {
  let mongoServer;
  const app = createApp();
  const originalGoogleClientId = process.env.GOOGLE_CLIENT_ID;

  beforeAll(async () => {
    process.env.JWT_SECRET = 'google-admin-test-secret';
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri(), { dbName: 'skyppy_track_google_admin_test' });
    await User.syncIndexes();
  });

  beforeEach(async () => {
    process.env.GOOGLE_CLIENT_ID = 'test-google-client-id.apps.googleusercontent.com';
    await User.deleteMany({});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    if (originalGoogleClientId === undefined) delete process.env.GOOGLE_CLIENT_ID;
    else process.env.GOOGLE_CLIENT_ID = originalGoogleClientId;
    await mongoose.disconnect();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  it('rejects missing credential and missing GOOGLE_CLIENT_ID server config', async () => {
    const missingCred = await request(app).post('/api/auth/admin/google').send({});
    expect(missingCred.status).toBe(400);

    process.env.GOOGLE_CLIENT_ID = '';
    const unconfigured = await request(app)
      .post('/api/auth/admin/google')
      .send({ credential: 'fake-token' });
    expect(unconfigured.status).toBe(503);
    expect(unconfigured.body.error.code).toBe('GOOGLE_OAUTH_NOT_CONFIGURED');
  });

  it('rejects invalid Google ID tokens, unverified emails, and unauthorized Google accounts', async () => {
    vi.spyOn(OAuth2Client.prototype, 'verifyIdToken').mockRejectedValueOnce(new Error('Invalid token'));
    const invalidTokenRes = await request(app)
      .post('/api/auth/admin/google')
      .send({ credential: 'bad-token' });
    expect(invalidTokenRes.status).toBe(401);

    vi.spyOn(OAuth2Client.prototype, 'verifyIdToken').mockResolvedValueOnce({
      getPayload: () => ({
        email: 'otheruser@gmail.com',
        email_verified: true,
        name: 'Other User'
      })
    });
    const wrongEmailRes = await request(app)
      .post('/api/auth/admin/google')
      .send({ credential: 'valid-other-token' });
    expect(wrongEmailRes.status).toBe(403);
    expect(wrongEmailRes.body.error.code).toBe('ADMIN_UNAUTHORIZED');
    expect(await User.findOne({ email: 'otheruser@gmail.com' })).toBeNull();

    vi.spyOn(OAuth2Client.prototype, 'verifyIdToken').mockResolvedValueOnce({
      getPayload: () => ({
        email: 'yeshwanthp949@gmail.com',
        email_verified: false,
        name: 'Yeshwanth'
      })
    });
    const unverifiedRes = await request(app)
      .post('/api/auth/admin/google')
      .send({ credential: 'unverified-token' });
    expect(unverifiedRes.status).toBe(403);
  });

  it('authenticates the authorized verified Google admin via HttpOnly cookie and grants /api/admin access', async () => {
    vi.spyOn(OAuth2Client.prototype, 'verifyIdToken').mockResolvedValueOnce({
      getPayload: () => ({
        email: 'yeshwanthp949@gmail.com',
        email_verified: true,
        name: 'Yeshwanth P'
      })
    });

    const agent = request.agent(app);
    const res = await agent
      .post('/api/auth/admin/google')
      .send({ credential: 'valid-admin-google-token' });

    expect(res.status).toBe(200);
    expect(res.body.data.user.email).toBe('yeshwanthp949@gmail.com');
    expect(res.body.data.user.role).toBe('ADMIN');
    expect(res.body.data.user.hashedPassword).toBeUndefined();
    expect(res.body.data.token).toBeUndefined();
    expect(
      res.headers['set-cookie']?.some((c) => c.startsWith('skyppy_token=') && c.includes('HttpOnly'))
    ).toBe(true);

    const dash = await agent.get('/api/admin/dashboard');
    expect(dash.status).toBe(200);
  });
});
