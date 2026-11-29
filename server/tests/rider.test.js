import http from 'node:http';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { io as createSocketClient } from 'socket.io-client';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { Order } from '../src/models/Order.js';
import { OrderActivity } from '../src/models/OrderActivity.js';
import { Product } from '../src/models/Product.js';
import { Rider } from '../src/models/Rider.js';
import { RiderLocation } from '../src/models/RiderLocation.js';
import { User } from '../src/models/User.js';
import { seedDatabase } from '../src/seed/seedData.js';
import { initSocket } from '../src/socket/index.js';

describe('Phase 5: Delivery Partner APIs, Concurrency, GPS & Socket.IO Authorization', () => {
  let mongoServer;
  const app = createApp();

  beforeAll(async () => {
    process.env.JWT_SECRET = 'phase5-test-jwt-secret';
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri(), { dbName: 'skyppy_track_rider_test' });
    await Promise.all([
      User.syncIndexes(),
      Product.syncIndexes(),
      Order.syncIndexes(),
      Rider.syncIndexes(),
      OrderActivity.syncIndexes(),
      RiderLocation.syncIndexes()
    ]);
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      Product.deleteMany({}),
      Order.deleteMany({}),
      Rider.deleteMany({}),
      OrderActivity.deleteMany({}),
      RiderLocation.deleteMany({})
    ]);
    await seedDatabase();
  });

  afterAll(async () => {
    await mongoose.disconnect();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  async function loginAgent(email) {
    const agent = request.agent(app);
    const res = await agent.post('/api/auth/login').send({
      email,
      password: process.env.SEED_DEFAULT_PASSWORD || 'SkyppyDemo@123'
    });
    expect(res.status).toBe(200);
    agent._authCookie = res.headers['set-cookie']?.[0]?.split(';')[0] || '';
    agent._user = res.body.data.user;
    return agent;
  }

  async function createPlacedOrder(customerAgent) {
    const product = await Product.findOne({ availability: true });
    const res = await customerAgent.post('/api/orders').send({
      items: [{ productId: String(product._id), quantity: 1 }],
      deliveryAddress: {
        street: '42 MG Road',
        city: 'Bengaluru',
        postalCode: '560001',
        instructions: 'Call on arrival'
      }
    });
    expect(res.status).toBe(201);
    return res.body.data.order;
  }

  it('allows rider login, rejects non-rider roles, and blocks rider from admin APIs', async () => {
    const customerAgent = await loginAgent('customer@skyppytrack.com');
    const adminAgent = await loginAgent('admin@skyppytrack.com');
    const riderAgent = await loginAgent('rider1@skyppytrack.com');

    const unauth = await request(app).get('/api/rider/dashboard');
    expect(unauth.status).toBe(401);

    const custDenied = await customerAgent.get('/api/rider/dashboard');
    expect(custDenied.status).toBe(403);

    const adminDenied = await adminAgent.get('/api/rider/dashboard');
    expect(adminDenied.status).toBe(403);

    const riderAdminDenied = await riderAgent.get('/api/admin/dashboard');
    expect(riderAdminDenied.status).toBe(403);

    const dash = await riderAgent.get('/api/rider/dashboard');
    expect(dash.status).toBe(200);
    expect(dash.body.data.rider.user.email).toBe('rider1@skyppytrack.com');
    expect(dash.body.data.stats.availability).toBe(true);
  });

  it('handles availability toggle without cancelling active delivery and prevents offline acceptance', async () => {
    const customerAgent = await loginAgent('customer@skyppytrack.com');
    const riderAgent = await loginAgent('rider1@skyppytrack.com');

    const order1 = await createPlacedOrder(customerAgent);
    const accept1 = await riderAgent.post(`/api/rider/assignments/${order1._id}/accept`);
    expect(accept1.status).toBe(200);
    expect(accept1.body.data.order.status).toBe('ACCEPTED');

    // Going offline preserves existing ACCEPTED delivery
    const offlineRes = await riderAgent
      .patch('/api/rider/availability')
      .send({ availability: false });
    expect(offlineRes.status).toBe(200);
    expect(offlineRes.body.data.rider.availability).toBe(false);

    const dashWhileOffline = await riderAgent.get('/api/rider/dashboard');
    expect(dashWhileOffline.body.data.activeDelivery._id).toBe(order1._id);
    expect(dashWhileOffline.body.data.activeDelivery.status).toBe('ACCEPTED');

    // Offline rider cannot accept a new order
    const order2 = await createPlacedOrder(customerAgent);
    const offlineAccept = await riderAgent.post(`/api/rider/assignments/${order2._id}/accept`);
    expect(offlineAccept.status).toBe(400);
    expect(offlineAccept.body.error.code).toBe('RIDER_UNAVAILABLE');
  });

  it('prevents simultaneous rider acceptance conflicts, duplicate acceptance, and unauthorized ownership', async () => {
    const customerAgent = await loginAgent('customer@skyppytrack.com');
    const rider1Agent = await loginAgent('rider1@skyppytrack.com');
    const rider2Agent = await loginAgent('rider2@skyppytrack.com');

    const order = await createPlacedOrder(customerAgent);

    // Simultaneous race between rider1 and rider2
    const [r1Res, r2Res] = await Promise.all([
      rider1Agent.post(`/api/rider/assignments/${order._id}/accept`),
      rider2Agent.post(`/api/rider/assignments/${order._id}/accept`)
    ]);
    expect([r1Res.status, r2Res.status].sort()).toEqual([200, 409]);

    const winnerAgent = r1Res.status === 200 ? rider1Agent : rider2Agent;
    const loserAgent = r1Res.status === 200 ? rider2Agent : rider1Agent;

    // Duplicate accept by winner -> 409
    const dupAccept = await winnerAgent.post(`/api/rider/assignments/${order._id}/accept`);
    expect(dupAccept.status).toBe(409);

    // Unauthorized accept / pickup / reject by loser -> 409 or 403
    const loserAccept = await loserAgent.post(`/api/rider/assignments/${order._id}/accept`);
    expect(loserAccept.status).toBe(409);
    const loserPickup = await loserAgent.post(`/api/rider/assignments/${order._id}/pickup`);
    expect(loserPickup.status).toBe(403);
    const loserDetail = await loserAgent.get(`/api/rider/assignments/${order._id}`);
    expect(loserDetail.status).toBe(403);
  });

  it('enforces pickup -> deliver workflow, rejects invalid transitions, validates GPS & stops sharing after delivery', async () => {
    const customerAgent = await loginAgent('customer@skyppytrack.com');
    const rider1Agent = await loginAgent('rider1@skyppytrack.com');
    const rider2Agent = await loginAgent('rider2@skyppytrack.com');
    const adminAgent = await loginAgent('admin@skyppytrack.com');

    const order = await createPlacedOrder(customerAgent);

    // Invalid direct pickup/deliver from PLACED
    const rider2Profile = await Rider.findOne({ user: rider2Agent._user._id });
    await adminAgent
      .post(`/api/admin/orders/${order._id}/assign-rider`)
      .send({ riderId: String(rider2Profile._id) });

    // Reject assignment works while PLACED
    const rejectRes = await rider2Agent.post(`/api/rider/assignments/${order._id}/reject`);
    expect(rejectRes.status).toBe(200);
    expect(rejectRes.body.data.order.assignedRider).toBeNull();

    // Invalid pickup while PLACED (after accept skipped)
    await rider1Agent.post(`/api/rider/assignments/${order._id}/accept`);
    const invalidDeliver = await rider1Agent.post(`/api/rider/assignments/${order._id}/deliver`);
    expect(invalidDeliver.status).toBe(400);
    expect(invalidDeliver.body.error.code).toBe('INVALID_STATUS_TRANSITION');

    // Invalid GPS coordinates rejected
    const badCoords = await rider1Agent.post('/api/rider/location').send({
      orderId: order._id,
      latitude: 190,
      longitude: 77.5946
    });
    expect(badCoords.status).toBe(400);

    // Rider cannot spoof another riderId or post for another rider's order
    const spoofRider = await rider1Agent.post('/api/rider/location').send({
      orderId: order._id,
      riderId: String(rider2Profile._id),
      latitude: 12.9716,
      longitude: 77.5946
    });
    expect(spoofRider.status).toBe(403);

    const otherOrderLoc = await rider2Agent.post('/api/rider/location').send({
      orderId: order._id,
      latitude: 12.9716,
      longitude: 77.5946
    });
    expect(otherOrderLoc.status).toBe(403);

    // Valid pickup + location + deliver
    const pickup = await rider1Agent.post(`/api/rider/assignments/${order._id}/pickup`);
    expect(pickup.status).toBe(200);
    expect(pickup.body.data.order.status).toBe('PICKED_UP');

    const validLoc = await rider1Agent.post('/api/rider/location').send({
      orderId: order._id,
      latitude: 12.9721,
      longitude: 77.5952,
      source: 'SIMULATED'
    });
    expect(validLoc.status).toBe(200);
    expect(validLoc.body.data.currentLocation).toEqual({ lat: 12.9721, lng: 77.5952 });

    const deliver = await rider1Agent.post(`/api/rider/assignments/${order._id}/deliver`);
    expect(deliver.status).toBe(200);
    expect(deliver.body.data.order.status).toBe('DELIVERED');

    // Location sharing must be rejected once order is DELIVERED
    const postDeliverLoc = await rider1Agent.post('/api/rider/location').send({
      orderId: order._id,
      latitude: 12.975,
      longitude: 77.598
    });
    expect(postDeliverLoc.status).toBe(400);
    expect(postDeliverLoc.body.error.code).toBe('DELIVERY_ALREADY_COMPLETED');

    // Rider history & profile protection
    const hist = await rider1Agent.get('/api/rider/history');
    expect(hist.status).toBe(200);
    expect(hist.body.data.orders).toHaveLength(1);

    const roleTamper = await rider1Agent.patch('/api/rider/profile').send({ role: 'ADMIN' });
    expect(roleTamper.status).toBe(400);
  });

  it('authorizes order Socket.IO rooms and broadcasts live rider location only to authorized listeners', async () => {
    const customerAgent = await loginAgent('customer@skyppytrack.com');
    const rider1Agent = await loginAgent('rider1@skyppytrack.com');

    const otherCust = request.agent(app);
    const otherReg = await otherCust.post('/api/auth/register').send({
      name: 'Other Customer',
      email: 'other_socket@example.com',
      password: 'Password123',
      phone: '+15557778888'
    });
    const otherCookie = otherReg.headers['set-cookie']?.[0]?.split(';')[0] || '';

    const order = await createPlacedOrder(customerAgent);
    await rider1Agent.post(`/api/rider/assignments/${order._id}/accept`);

    const httpServer = http.createServer(app);
    const io = initSocket(httpServer);
    await new Promise((resolve) => httpServer.listen(0, resolve));
    const { port } = httpServer.address();

    const ownerSocket = createSocketClient(`http://localhost:${port}`, {
      transports: ['websocket'],
      extraHeaders: { cookie: customerAgent._authCookie }
    });
    const otherSocket = createSocketClient(`http://localhost:${port}`, {
      transports: ['websocket'],
      extraHeaders: { cookie: otherCookie }
    });

    try {
      await Promise.all([
        new Promise((r) => ownerSocket.on('connect', r)),
        new Promise((r) => otherSocket.on('connect', r))
      ]);

      const ownerJoinAck = await new Promise((r) => ownerSocket.emit('join:order', order._id, r));
      const otherJoinAck = await new Promise((r) => otherSocket.emit('join:order', order._id, r));
      const otherAdminAck = await new Promise((r) => otherSocket.emit('join:admin', r));

      expect(ownerJoinAck.ok).toBe(true);
      expect(otherJoinAck.ok).toBe(false);
      expect(otherAdminAck.ok).toBe(false);

      let otherReceived = false;
      otherSocket.on('rider:locationUpdated', () => {
        otherReceived = true;
      });

      const locPromise = new Promise((resolve) => {
        ownerSocket.once('rider:locationUpdated', resolve);
      });

      const locRes = await rider1Agent.post('/api/rider/location').send({
        orderId: order._id,
        latitude: 12.974,
        longitude: 77.601,
        source: 'SIMULATED'
      });
      expect(locRes.status).toBe(200);

      const locEvent = await locPromise;
      expect(locEvent).toMatchObject({
        orderId: order._id,
        latitude: 12.974,
        longitude: 77.601,
        source: 'SIMULATED'
      });
      expect(otherReceived).toBe(false);
    } finally {
      ownerSocket.disconnect();
      otherSocket.disconnect();
      await new Promise((resolve) => io.close(resolve));
    }
  });
});
