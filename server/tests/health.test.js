import http from 'node:http';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { getAuthCookieOptions } from '../src/routes/auth.routes.js';
import { getIo, initSocket } from '../src/socket/index.js';

describe('API Foundation & Health Check', () => {
  const app = createApp();

  it('returns 200 and consistent envelope on GET /api/health', async () => {
    const res = await request(app).get('/api/health');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.message).toBe('Skyppy Track API is running');
    expect(res.body.data).toMatchObject({
      status: 'ok',
      service: 'skyppy-track-api',
      database: {
        dbName: 'skyppy_track'
      }
    });
    expect(typeof res.body.data.timestamp).toBe('string');
  });

  it('initializes Socket.IO on the HTTP server', async () => {
    const server = http.createServer(app);
    const io = initSocket(server);
    app.set('io', io);

    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.data.socketInitialized).toBe(true);
    expect(getIo()).toBe(io);

    await new Promise((resolve) => io.close(resolve));
  });

  it('returns 404 with consistent error envelope for unknown routes', async () => {
    const res = await request(app).get('/api/does-not-exist');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      success: false,
      error: {
        code: 'NOT_FOUND',
        message: 'Route not found: GET /api/does-not-exist'
      }
    });
  });

  it('returns 400 INVALID_JSON on malformed JSON payload', async () => {
    const res = await request(app)
      .post('/api/health')
      .set('Content-Type', 'application/json')
      .send('{"broken":');

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      success: false,
      error: {
        code: 'INVALID_JSON',
        message: 'Malformed JSON request body'
      }
    });
  });

  it('returns 503 DATABASE_UNAVAILABLE instead of hanging when MongoDB is disconnected', async () => {
    const res = await request(app)
      .post('/api/auth/admin/google')
      .send({ credential: 'test-token' });

    expect(res.status).toBe(503);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('DATABASE_UNAVAILABLE');
  });

  it('keeps SameSite=Lax locally and enforces Secure when COOKIE_SAME_SITE=none', () => {
    const prevSameSite = env.cookieSameSite;
    const prevSecure = env.cookieSecure;
    try {
      env.cookieSameSite = 'lax';
      env.cookieSecure = false;
      expect(getAuthCookieOptions()).toMatchObject({ httpOnly: true, sameSite: 'lax', secure: false });

      env.cookieSameSite = 'none';
      env.cookieSecure = false;
      expect(getAuthCookieOptions()).toMatchObject({ httpOnly: true, sameSite: 'none', secure: true });
    } finally {
      env.cookieSameSite = prevSameSite;
      env.cookieSecure = prevSecure;
    }
  });
});
