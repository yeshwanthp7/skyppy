import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { Rider } from '../src/models/Rider.js';
import { RiderApplication } from '../src/models/RiderApplication.js';
import { User } from '../src/models/User.js';
import { seedDatabase } from '../src/seed/seedData.js';

describe('Phase 5 Enhancement: Delivery Partner Application & Admin Approval', () => {
  let mongoServer;
  const app = createApp();

  beforeAll(async () => {
    process.env.JWT_SECRET = 'phase5-apply-test-secret';
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri(), { dbName: 'skyppy_track_apply_test' });
    await Promise.all([
      User.syncIndexes(),
      Rider.syncIndexes(),
      RiderApplication.syncIndexes()
    ]);
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      Rider.deleteMany({}),
      RiderApplication.deleteMany({})
    ]);
    await seedDatabase();
  });

  afterAll(async () => {
    await mongoose.disconnect();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  async function loginAgent(email, password = process.env.SEED_DEFAULT_PASSWORD || 'SkyppyDemo@123') {
    const agent = request.agent(app);
    const res = await agent.post('/api/auth/login').send({ email, password });
    return { agent, res };
  }

  it('validates application input, blocks role tampering, rejects duplicates, and keeps pending applicants blocked from login', async () => {
    const invalid = await request(app).post('/api/rider/apply').send({
      name: 'A',
      email: 'bad-email',
      phone: '123',
      password: '12',
      address: 'x',
      city: 'y',
      vehicleType: 'BIKE'
    });
    expect(invalid.status).toBe(400);

    const roleAttempt = await request(app).post('/api/rider/apply').send({
      name: 'Role Escalator',
      email: 'escalator@example.com',
      phone: '+919876543210',
      password: 'Password123',
      address: '10 Oak St',
      city: 'Bengaluru',
      vehicleType: 'BICYCLE',
      role: 'ADMIN'
    });
    expect(roleAttempt.status).toBe(403);

    const duplicateExistingEmail = await request(app).post('/api/rider/apply').send({
      name: 'Existing User',
      email: 'customer@skyppytrack.com',
      phone: '+919876543210',
      password: 'Password123',
      address: '10 Oak St',
      city: 'Bengaluru',
      vehicleType: 'BICYCLE'
    });
    expect(duplicateExistingEmail.status).toBe(409);

    const validApp = await request(app).post('/api/rider/apply').send({
      name: 'Rohan Applicant',
      email: 'Rohan.Rider@example.com',
      phone: '+919876543211',
      password: 'PartnerPass123',
      address: '22 Indiranagar 100ft Rd',
      city: 'Bengaluru',
      vehicleType: 'SCOOTER',
      vehicleRegistrationNumber: 'ka01ab1234'
    });
    expect(validApp.status).toBe(201);
    expect(validApp.body.data.application.status).toBe('PENDING');
    expect(validApp.body.data.application.email).toBe('rohan.rider@example.com');
    expect(validApp.body.data.application.vehicleRegistrationNumber).toBe('KA01AB1234');
    expect(validApp.body.data.application.hashedPassword).toBeUndefined();

    const duplicateApp = await request(app).post('/api/rider/apply').send({
      name: 'Rohan Applicant',
      email: 'rohan.rider@example.com',
      phone: '+919876543211',
      password: 'PartnerPass123',
      address: '22 Indiranagar 100ft Rd',
      city: 'Bengaluru',
      vehicleType: 'BICYCLE'
    });
    expect(duplicateApp.status).toBe(409);

    // Pending applicant cannot log in
    const pendingLogin = await request(app).post('/api/auth/login').send({
      email: 'rohan.rider@example.com',
      password: 'PartnerPass123'
    });
    expect(pendingLogin.status).toBe(403);
    expect(pendingLogin.body.error.code).toBe('APPLICATION_PENDING');
    expect(pendingLogin.headers['set-cookie']).toBeUndefined();
  });

  it('enforces admin-only review, prevents duplicate approval, blocks rejected riders, and activates approved riders', async () => {
    const app1Res = await request(app).post('/api/rider/apply').send({
      name: 'Approved Applicant',
      email: 'approved.rider@example.com',
      phone: '+919876543212',
      password: 'PartnerPass123',
      address: '15 Koramangala 4th Block',
      city: 'Bengaluru',
      vehicleType: 'BIKE',
      vehicleRegistrationNumber: 'KA03XY9988'
    });
    const app2Res = await request(app).post('/api/rider/apply').send({
      name: 'Rejected Applicant',
      email: 'rejected.rider@example.com',
      phone: '+919876543213',
      password: 'PartnerPass123',
      address: '88 Jayanagar',
      city: 'Bengaluru',
      vehicleType: 'BICYCLE'
    });
    const app1Id = app1Res.body.data.application._id;
    const app2Id = app2Res.body.data.application._id;

    const { agent: customerAgent } = await loginAgent('customer@skyppytrack.com');
    const { agent: adminAgent } = await loginAgent('admin@skyppytrack.com');

    // Non-admin cannot list or approve
    const custList = await customerAgent.get('/api/admin/rider-applications');
    expect(custList.status).toBe(403);
    const custApprove = await customerAgent.patch(`/api/admin/rider-applications/${app1Id}/approve`);
    expect(custApprove.status).toBe(403);

    // Admin inspects pending list & detail
    const pendingList = await adminAgent.get('/api/admin/rider-applications?status=PENDING');
    expect(pendingList.status).toBe(200);
    expect(pendingList.body.data.applications).toHaveLength(2);

    const detail = await adminAgent.get(`/api/admin/rider-applications/${app1Id}`);
    expect(detail.status).toBe(200);
    expect(detail.body.data.application.hashedPassword).toBeUndefined();

    // Concurrent duplicate approval: only one succeeds, second gets 409
    const [approveA, approveB] = await Promise.all([
      adminAgent.patch(`/api/admin/rider-applications/${app1Id}/approve`),
      adminAgent.patch(`/api/admin/rider-applications/${app1Id}/approve`)
    ]);
    expect([approveA.status, approveB.status].sort()).toEqual([200, 409]);

    const approvedPayload = approveA.status === 200 ? approveA.body : approveB.body;
    expect(approvedPayload.data.application.status).toBe('APPROVED');
    expect(approvedPayload.data.application.hashedPassword).toBeUndefined();

    // Admin rejects app2 -> no User/Rider created and login rejected
    const rejectRes = await adminAgent
      .patch(`/api/admin/rider-applications/${app2Id}/reject`)
      .send({ rejectionReason: 'Incomplete verification' });
    expect(rejectRes.status).toBe(200);
    expect(rejectRes.body.data.application.status).toBe('REJECTED');
    expect(rejectRes.body.data.application.reviewedAt).toBeTruthy();

    expect(await User.findOne({ email: 'rejected.rider@example.com' })).toBeNull();
    const rejectedLogin = await request(app).post('/api/auth/login').send({
      email: 'rejected.rider@example.com',
      password: 'PartnerPass123'
    });
    expect(rejectedLogin.status).toBe(403);
    expect(rejectedLogin.body.error.code).toBe('APPLICATION_REJECTED');

    // Approved rider can log in and access /api/rider/dashboard
    const { agent: newRiderAgent, res: loginRes } = await loginAgent(
      'approved.rider@example.com',
      'PartnerPass123'
    );
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.data.user.role).toBe('RIDER');

    const dash = await newRiderAgent.get('/api/rider/dashboard');
    expect(dash.status).toBe(200);
    expect(dash.body.data.rider.user.email).toBe('approved.rider@example.com');
  });
});
