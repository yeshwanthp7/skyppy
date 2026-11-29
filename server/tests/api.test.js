import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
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

describe('Phase 2: Database Models, Auth (HttpOnly Cookies), Products & Orders API', () => {
  let mongoServer;
  const app = createApp();

  beforeAll(async () => {
    process.env.JWT_SECRET = 'phase2-test-jwt-secret';
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri(), { dbName: 'skyppy_track_test' });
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
  });

  afterAll(async () => {
    await mongoose.disconnect();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  async function loginAgentAs(email, password = process.env.SEED_DEFAULT_PASSWORD || 'SkyppyDemo@123') {
    const agent = request.agent(app);
    const res = await agent.post('/api/auth/login').send({ email, password });
    expect(res.status).toBe(200);
    expect(res.body.data.token).toBeUndefined();
    expect(res.headers['set-cookie']?.some((c) => c.startsWith('skyppy_token=') && c.includes('HttpOnly'))).toBe(true);
    return { agent, user: res.body.data.user };
  }

  it('seeds demo users, riders, and food/medicine products idempotently', async () => {
    const first = await seedDatabase();
    const second = await seedDatabase();

    expect(first.usersCount).toBe(4);
    expect(first.productsInserted).toBe(8);
    expect(second.productsInserted).toBe(0);
    expect(await User.countDocuments()).toBe(4);
    expect(await Rider.countDocuments()).toBe(2);
    expect(await Product.countDocuments({ category: 'FOOD' })).toBe(4);
    expect(await Product.countDocuments({ category: 'MEDICINE' })).toBe(4);
  });

  it('handles customer registration with HttpOnly cookies, blocks non-customer roles, and never exposes passwords or tokens', async () => {
    const forbiddenAdmin = await request(app).post('/api/auth/register').send({
      name: 'Fake Admin',
      email: 'fakeadmin@example.com',
      password: 'Password123',
      phone: '+15551112222',
      role: 'ADMIN'
    });
    expect(forbiddenAdmin.status).toBe(403);
    expect(forbiddenAdmin.body.error.code).toBe('ROLE_REGISTRATION_FORBIDDEN');

    const agent = request.agent(app);
    const reg = await agent.post('/api/auth/register').send({
      name: 'Test Customer',
      email: 'newcustomer@example.com',
      password: 'Password123',
      phone: '+15551113333'
    });
    expect(reg.status).toBe(201);
    expect(reg.body.data.user.role).toBe('CUSTOMER');
    expect(reg.body.data.user.hashedPassword).toBeUndefined();
    expect(reg.body.data.token).toBeUndefined();
    expect(reg.headers['set-cookie']?.some((c) => c.startsWith('skyppy_token=') && c.includes('HttpOnly'))).toBe(true);

    const duplicate = await request(app).post('/api/auth/register').send({
      name: 'Duplicate',
      email: 'newcustomer@example.com',
      password: 'Password123',
      phone: '+15551114444'
    });
    expect(duplicate.status).toBe(409);

    const me = await agent.get('/api/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.data.user.email).toBe('newcustomer@example.com');
    expect(me.body.data.user.hashedPassword).toBeUndefined();
    expect(me.body.data.token).toBeUndefined();

    const logoutRes = await agent.post('/api/auth/logout');
    expect(logoutRes.status).toBe(200);

    const meAfterLogout = await agent.get('/api/auth/me');
    expect(meAfterLogout.status).toBe(401);

    const unauth = await request(app).get('/api/auth/me');
    expect(unauth.status).toBe(401);
  });

  it('returns rider profile on /api/auth/me and rejects invalid login credentials', async () => {
    await seedDatabase();

    const badLogin = await request(app).post('/api/auth/login').send({
      email: 'rider1@skyppytrack.com',
      password: 'WrongPassword'
    });
    expect(badLogin.status).toBe(401);

    const { agent } = await loginAgentAs('rider1@skyppytrack.com');
    const me = await agent.get('/api/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.data.user.role).toBe('RIDER');
    expect(me.body.data.rider).toBeDefined();
    expect(me.body.data.rider.availability).toBe(true);
  });

  it('supports public product filtering and restricts product mutations to ADMIN', async () => {
    await seedDatabase();
    const { agent: customerAgent } = await loginAgentAs('customer@skyppytrack.com');
    const { agent: adminAgent } = await loginAgentAs('admin@skyppytrack.com');

    const medRes = await request(app).get('/api/products?category=MEDICINE&availability=true');
    expect(medRes.status).toBe(200);
    expect(medRes.body.data.products.length).toBe(4);
    expect(medRes.body.data.products.every((p) => p.category === 'MEDICINE')).toBe(true);

    const searchRes = await request(app).get('/api/products?search=Paracetamol');
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.data.products.length).toBe(1);

    const customerCreate = await customerAgent.post('/api/products').send({
      name: 'Unauthorized Item',
      description: 'Should fail',
      category: 'FOOD',
      price: 5
    });
    expect(customerCreate.status).toBe(403);

    const created = await adminAgent.post('/api/products').send({
      name: 'Ginger Herbal Tea',
      description: 'Soothing organic ginger tea.',
      category: 'FOOD',
      price: 5.5
    });
    expect(created.status).toBe(201);
    const productId = created.body.data.product._id;

    const fetched = await request(app).get(`/api/products/${productId}`);
    expect(fetched.status).toBe(200);
    expect(fetched.body.data.product.name).toBe('Ginger Herbal Tea');

    const updated = await adminAgent
      .patch(`/api/products/${productId}`)
      .send({ price: 6.25, availability: false });
    expect(updated.status).toBe(200);
    expect(updated.body.data.product.price).toBe(6.25);
    expect(updated.body.data.product.availability).toBe(false);

    const deleted = await adminAgent.delete(`/api/products/${productId}`);
    expect(deleted.status).toBe(200);

    const afterDelete = await request(app).get(`/api/products/${productId}`);
    expect(afterDelete.status).toBe(404);
  });

  it('creates orders securely, blocks customer admin-field tampering, and enforces status workflow', async () => {
    await seedDatabase();
    const { agent: customerAgent } = await loginAgentAs('customer@skyppytrack.com');
    const { agent: adminAgent } = await loginAgentAs('admin@skyppytrack.com');

    const otherAgent = request.agent(app);
    await otherAgent.post('/api/auth/register').send({
      name: 'Other Customer',
      email: 'other@example.com',
      password: 'Password123',
      phone: '+15559990000'
    });

    const products = await Product.find({ availability: true }).limit(2);
    const [p1, p2] = products;

    const tamperAttempt = await customerAgent.post('/api/orders').send({
      items: [{ productId: String(p1._id), quantity: 1 }],
      deliveryAddress: { street: '12 Oak St', city: 'Bengaluru', postalCode: '560001' },
      status: 'DELIVERED',
      totalAmount: 0.01
    });
    expect(tamperAttempt.status).toBe(403);
    expect(tamperAttempt.body.error.code).toBe('ADMIN_FIELD_FORBIDDEN');

    const orderRes = await customerAgent.post('/api/orders').send({
      items: [
        { productId: String(p1._id), quantity: 2 },
        { productId: String(p2._id), quantity: 1 }
      ],
      deliveryAddress: {
        street: '42 MG Road',
        city: 'Bengaluru',
        postalCode: '560001',
        instructions: 'Leave at reception'
      }
    });

    expect(orderRes.status).toBe(201);
    const orderId = orderRes.body.data.order._id;
    const expectedTotal = Number((p1.price * 2 + p2.price).toFixed(2));
    expect(orderRes.body.data.order.totalAmount).toBe(expectedTotal);
    expect(orderRes.body.data.order.status).toBe('PLACED');

    const otherView = await otherAgent.get(`/api/orders/${orderId}`);
    expect(otherView.status).toBe(403);

    const customerStatusUpdate = await customerAgent
      .patch(`/api/orders/${orderId}/status`)
      .send({ status: 'ACCEPTED' });
    expect(customerStatusUpdate.status).toBe(403);

    const invalidSkip = await adminAgent
      .patch(`/api/orders/${orderId}/status`)
      .send({ status: 'DELIVERED' });
    expect(invalidSkip.status).toBe(400);
    expect(invalidSkip.body.error.code).toBe('INVALID_STATUS_TRANSITION');

    for (const nextStatus of ['ACCEPTED', 'PICKED_UP', 'DELIVERED']) {
      const stepRes = await adminAgent
        .patch(`/api/orders/${orderId}/status`)
        .send({ status: nextStatus });
      expect(stepRes.status).toBe(200);
      expect(stepRes.body.data.order.status).toBe(nextStatus);
    }

    const detail = await customerAgent.get(`/api/orders/${orderId}`);
    expect(detail.status).toBe(200);
    expect(detail.body.data.activityHistory).toHaveLength(4);
    expect(detail.body.data.activityHistory.map((a) => a.newStatus)).toEqual([
      'PLACED',
      'ACCEPTED',
      'PICKED_UP',
      'DELIVERED'
    ]);

    const rider = await Rider.findOne({});
    const loc = await RiderLocation.create({
      rider: rider._id,
      order: orderId,
      latitude: 12.9716,
      longitude: 77.5946
    });
    expect(loc.latitude).toBe(12.9716);
  });
});
