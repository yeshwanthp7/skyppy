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

describe('Phase 4: Admin Dashboard APIs, Atomic Rider Assignment & Socket.IO', () => {
  let mongoServer;
  const app = createApp();

  beforeAll(async () => {
    process.env.JWT_SECRET = 'phase4-test-jwt-secret';
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri(), { dbName: 'skyppy_track_admin_test' });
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
    const cookieHeader = res.headers['set-cookie']?.[0]?.split(';')[0] || '';
    agent._authCookie = cookieHeader;
    return agent;
  }

  it('rejects unauthenticated and non-admin users from all admin endpoints', async () => {
    const customerAgent = await loginAgent('customer@skyppytrack.com');
    const riderAgent = await loginAgent('rider1@skyppytrack.com');

    const endpoints = [
      ['get', '/api/admin/dashboard'],
      ['get', '/api/admin/orders'],
      ['get', '/api/admin/riders'],
      ['get', '/api/admin/activities'],
      ['get', '/api/admin/tracking']
    ];

    for (const [method, url] of endpoints) {
      const unauth = await request(app)[method](url);
      expect(unauth.status).toBe(401);

      const cust = await customerAgent[method](url);
      expect(cust.status).toBe(403);

      const rid = await riderAgent[method](url);
      expect(rid.status).toBe(403);
    }
  });

  it('returns real aggregated dashboard metrics, supports order search/filter/pagination, and logs activities', async () => {
    const customerAgent = await loginAgent('customer@skyppytrack.com');
    const adminAgent = await loginAgent('admin@skyppytrack.com');

    const products = await Product.find({ availability: true }).limit(2);
    const o1 = await customerAgent.post('/api/orders').send({
      items: [{ productId: String(products[0]._id), quantity: 2 }],
      deliveryAddress: { street: '10 First Ave', city: 'Bengaluru', postalCode: '560001' }
    });
    const o2 = await customerAgent.post('/api/orders').send({
      items: [{ productId: String(products[1]._id), quantity: 1 }],
      deliveryAddress: { street: '20 Second Ave', city: 'Bengaluru', postalCode: '560002' }
    });
    expect(o1.status).toBe(201);
    expect(o2.status).toBe(201);

    const o1Id = o1.body.data.order._id;
    await adminAgent.patch(`/api/orders/${o1Id}/status`).send({ status: 'ACCEPTED' });
    await adminAgent.patch(`/api/orders/${o1Id}/status`).send({ status: 'PICKED_UP' });
    await adminAgent.patch(`/api/orders/${o1Id}/status`).send({ status: 'DELIVERED' });

    const dash = await adminAgent.get('/api/admin/dashboard');
    expect(dash.status).toBe(200);
    expect(dash.body.data.stats.totalOrders).toBe(2);
    expect(dash.body.data.stats.pendingOrders).toBe(1);
    expect(dash.body.data.stats.deliveredOrders).toBe(1);
    expect(dash.body.data.stats.totalCustomers).toBe(1);
    expect(dash.body.data.stats.availableRiders).toBe(2);
    const expectedSales = Number((products[0].price * 2 + products[1].price).toFixed(2));
    expect(dash.body.data.stats.totalSales).toBe(expectedSales);

    const searchByCustomer = await adminAgent.get('/api/admin/orders?search=Yeshwanth&limit=1&page=1');
    expect(searchByCustomer.status).toBe(200);
    expect(searchByCustomer.body.data.orders).toHaveLength(1);
    expect(searchByCustomer.body.data.pagination.total).toBe(2);
    expect(searchByCustomer.body.data.pagination.totalPages).toBe(2);

    const filterStatus = await adminAgent.get('/api/admin/orders?status=DELIVERED');
    expect(filterStatus.body.data.orders).toHaveLength(1);
    expect(filterStatus.body.data.orders[0]._id).toBe(o1Id);

    const detail = await adminAgent.get(`/api/admin/orders/${o1Id}`);
    expect(detail.status).toBe(200);
    expect(detail.body.data.activityHistory).toHaveLength(4);

    const activities = await adminAgent.get('/api/admin/activities?page=1&limit=10');
    expect(activities.status).toBe(200);
    expect(activities.body.data.activities.length).toBeGreaterThanOrEqual(5);
  });

  it('enforces atomic rider assignment, blocks unavailable riders, and prevents concurrent duplicate claims', async () => {
    const customerAgent = await loginAgent('customer@skyppytrack.com');
    const adminAgent = await loginAgent('admin@skyppytrack.com');

    const product = await Product.findOne({ availability: true });
    const orderRes = await customerAgent.post('/api/orders').send({
      items: [{ productId: String(product._id), quantity: 1 }],
      deliveryAddress: { street: '99 Indiranagar', city: 'Bengaluru', postalCode: '560038' }
    });
    const orderId = orderRes.body.data.order._id;

    const ridersList = await adminAgent.get('/api/admin/riders?availability=true');
    expect(ridersList.status).toBe(200);
    expect(ridersList.body.data.riders).toHaveLength(2);
    const [riderA, riderB] = ridersList.body.data.riders;

    // Concurrent assignment race: only ONE may succeed; the other MUST fail with 409
    const [resA, resB] = await Promise.all([
      adminAgent.post(`/api/admin/orders/${orderId}/assign-rider`).send({ riderId: riderA._id }),
      adminAgent.post(`/api/admin/orders/${orderId}/assign-rider`).send({ riderId: riderB._id })
    ]);
    const statuses = [resA.status, resB.status].sort();
    expect(statuses).toEqual([200, 409]);

    // Subsequent duplicate attempt also fails with 409
    const dup = await adminAgent
      .post(`/api/admin/orders/${orderId}/assign-rider`)
      .send({ riderId: riderA._id });
    expect(dup.status).toBe(409);

    // Unavailable rider cannot be assigned
    await Rider.findByIdAndUpdate(riderB._id, { availability: false });
    const order2Res = await customerAgent.post('/api/orders').send({
      items: [{ productId: String(product._id), quantity: 1 }],
      deliveryAddress: { street: '100 Koramangala', city: 'Bengaluru', postalCode: '560034' }
    });
    const unavailRes = await adminAgent
      .post(`/api/admin/orders/${order2Res.body.data.order._id}/assign-rider`)
      .send({ riderId: riderB._id });
    expect(unavailRes.status).toBe(400);
    expect(unavailRes.body.error.code).toBe('RIDER_UNAVAILABLE');

    // Rider detail retrieval
    const riderDetail = await adminAgent.get(`/api/admin/riders/${riderA._id}`);
    expect(riderDetail.status).toBe(200);
    expect(riderDetail.body.data.rider._id).toBe(riderA._id);
  });

  it('broadcasts order:statusUpdated events via Socket.IO when status changes', async () => {
    const customerAgent = await loginAgent('customer@skyppytrack.com');
    const adminAgent = await loginAgent('admin@skyppytrack.com');

    const product = await Product.findOne({ availability: true });
    const orderRes = await customerAgent.post('/api/orders').send({
      items: [{ productId: String(product._id), quantity: 1 }],
      deliveryAddress: { street: '5 Brigade Rd', city: 'Bengaluru', postalCode: '560001' }
    });
    const orderId = orderRes.body.data.order._id;

    const httpServer = http.createServer(app);
    const io = initSocket(httpServer);
    await new Promise((resolve) => httpServer.listen(0, resolve));
    const { port } = httpServer.address();

    const socketClient = createSocketClient(`http://localhost:${port}`, {
      transports: ['websocket'],
      extraHeaders: { cookie: adminAgent._authCookie }
    });

    try {
      await new Promise((resolve) => socketClient.on('connect', resolve));
      socketClient.emit('join:admin');
      socketClient.emit('join:order', orderId);

      // Small tick to ensure room join completes on server
      await new Promise((r) => setTimeout(r, 50));

      const eventPromise = new Promise((resolve) => {
        socketClient.once('order:statusUpdated', resolve);
      });

      const patchRes = await adminAgent
        .patch(`/api/orders/${orderId}/status`)
        .send({ status: 'ACCEPTED' });
      expect(patchRes.status).toBe(200);

      const received = await eventPromise;
      expect(received).toMatchObject({
        orderId,
        previousStatus: 'PLACED',
        newStatus: 'ACCEPTED'
      });
    } finally {
      socketClient.disconnect();
      await new Promise((resolve) => io.close(resolve));
    }
  });
});
