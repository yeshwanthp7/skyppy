import http from 'node:http';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { io as createSocketClient } from 'socket.io-client';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { Order } from '../src/models/Order.js';
import { OrderActivity } from '../src/models/OrderActivity.js';
import { Product } from '../src/models/Product.js';
import { Rider } from '../src/models/Rider.js';
import { RiderLocation } from '../src/models/RiderLocation.js';
import { User } from '../src/models/User.js';
import { seedDatabase } from '../src/seed/seedData.js';
import { clearNavigationCaches } from '../src/services/navigation.service.js';
import { clearAllTrackingSessions } from '../src/services/trackingEngine.service.js';
import { initSocket } from '../src/socket/index.js';

describe('Advanced Real-Time Navigation, Geocoding, OSRM Routing & Tracking Isolation', () => {
  let mongoServer;
  const app = createApp();
  const realFetch = globalThis.fetch;

  beforeAll(async () => {
    process.env.JWT_SECRET = 'tracking-phase-test-secret';
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri(), { dbName: 'skyppy_track_nav_test' });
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
    clearNavigationCaches();
    clearAllTrackingSessions();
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

  afterEach(() => {
    globalThis.fetch = realFetch;
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await mongoose.disconnect();
    if (mongoServer) await mongoServer.stop();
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

  it('stores customer destination coordinates, updates saved user address, and fixes pickupLocation immutably', async () => {
    const customerAgent = await loginAgent('customer@skyppytrack.com');
    const product = await Product.findOne({ availability: true });

    const addrRes = await customerAgent.patch('/api/auth/me/address').send({
      street: '18 Church Street',
      city: 'Bengaluru',
      postalCode: '560001',
      locationConfirmed: true,
      coordinates: { lat: 12.9752, lng: 77.6046 }
    });
    expect(addrRes.status).toBe(200);
    expect(addrRes.body.data.savedAddress.coordinates).toEqual({ lat: 12.9752, lng: 77.6046 });

    const orderRes = await customerAgent.post('/api/orders').send({
      items: [{ productId: String(product._id), quantity: 1 }],
      deliveryAddress: {
        street: '18 Church Street',
        city: 'Bengaluru',
        postalCode: '560001',
        locationConfirmed: true,
        coordinates: { lat: 12.9752, lng: 77.6046 }
      }
    });
    expect(orderRes.status).toBe(201);
    const order = orderRes.body.data.order;
    expect(order.deliveryAddress.coordinates).toEqual({ lat: 12.9752, lng: 77.6046 });
    expect(order.deliveryAddress.locationConfirmed).toBe(true);
    expect(typeof order.pickupLocation.lat).toBe('number');
    expect(typeof order.pickupLocation.lng).toBe('number');
    expect(order.estimatedDeliveryTime).toBeNull();
  });

  it('persists full GPS telemetry, rejects out-of-order timestamps, throttles duplicates, and updates OSRM ETA', async () => {
    const customerAgent = await loginAgent('customer@skyppytrack.com');
    const riderAgent = await loginAgent('rider1@skyppytrack.com');
    const product = await Product.findOne({ availability: true });

    const orderRes = await customerAgent.post('/api/orders').send({
      items: [{ productId: String(product._id), quantity: 1 }],
      deliveryAddress: {
        street: '18 Church Street',
        city: 'Bengaluru',
        postalCode: '560001',
        locationConfirmed: true,
        coordinates: { lat: 12.9752, lng: 77.6046 }
      }
    });
    const orderId = orderRes.body.data.order._id;
    await riderAgent.post(`/api/rider/assignments/${orderId}/accept`);

    const t2 = new Date(Date.now() - 2000).toISOString();
    const t1Older = new Date(Date.now() - 25000).toISOString();

    const first = await riderAgent.post('/api/rider/location').send({
      orderId,
      latitude: 12.9761,
      longitude: 77.6212,
      accuracy: 12,
      heading: 92,
      speed: 7.4,
      source: 'GPS',
      recordedAt: t2,
      etaSeconds: 420,
      remainingDistanceMeters: 1850
    });
    expect(first.status).toBe(200);
    expect(first.body.data.currentLocation).toEqual({ lat: 12.9761, lng: 77.6212 });
    expect(first.body.data.telemetry).toMatchObject({
      accuracy: 12,
      heading: 92,
      speed: 7.4,
      source: 'GPS'
    });
    expect(first.body.data.estimatedDeliveryTime).toBeTruthy();

    // Out-of-order timestamp must be ignored without overwriting currentLocation
    const stale = await riderAgent.post('/api/rider/location').send({
      orderId,
      latitude: 12.96,
      longitude: 77.58,
      source: 'GPS',
      recordedAt: t1Older
    });
    expect(stale.status).toBe(200);
    expect(stale.body.data.ignored).toBe(true);
    expect(stale.body.data.reason).toBe('OUT_OF_ORDER_TIMESTAMP');

    // Duplicate immediate identical coordinate throttled
    const duplicate = await riderAgent.post('/api/rider/location').send({
      orderId,
      latitude: 12.9761,
      longitude: 77.6212,
      source: 'GPS'
    });
    expect(duplicate.status).toBe(200);
    expect(duplicate.body.data.throttled).toBe(true);

    // Latest location exposed on order details
    const orderDetail = await customerAgent.get(`/api/orders/${orderId}`);
    expect(orderDetail.status).toBe(200);
    expect(orderDetail.body.data.latestLocation.accuracy).toBe(12);
    expect(orderDetail.body.data.latestLocation.heading).toBe(92);
  });

  it('handles Nominatim geocoding, unresolved addresses without fake coords, OSRM routing, and OSRM failures', async () => {
    const customerAgent = await loginAgent('customer@skyppytrack.com');

    globalThis.fetch = vi.fn(async (url) => {
      if (String(url).includes('/search?')) {
        if (String(url).includes('NowhereUnknownStreet')) {
          return new Response(JSON.stringify([]), { status: 200 });
        }
        return new Response(
          JSON.stringify([{ lat: '12.9752', lon: '77.6046', display_name: 'Church St, Bengaluru' }]),
          { status: 200 }
        );
      }
      if (String(url).includes('/route/v1/driving/')) {
        if (String(url).includes('77.9999')) {
          return new Response('Upstream error', { status: 503 });
        }
        return new Response(
          JSON.stringify({
            code: 'Ok',
            routes: [
              {
                distance: 2400,
                duration: 420,
                geometry: {
                  type: 'LineString',
                  coordinates: [
                    [77.6408, 12.9784],
                    [77.62, 12.977],
                    [77.6046, 12.9752]
                  ]
                },
                legs: [
                  {
                    steps: [
                      {
                        distance: 1200,
                        duration: 210,
                        name: '100 Feet Rd',
                        maneuver: { type: 'turn', modifier: 'left', location: [77.62, 12.977] }
                      }
                    ]
                  }
                ]
              }
            ]
          }),
          { status: 200 }
        );
      }
      return new Response('{}', { status: 404 });
    });

    const resolved = await customerAgent.post('/api/navigation/geocode').send({
      street: '18 Church Street',
      city: 'Bengaluru',
      postalCode: '560001'
    });
    expect(resolved.status).toBe(200);
    expect(resolved.body.data.found).toBe(true);
    expect(resolved.body.data.location).toMatchObject({ lat: 12.9752, lng: 77.6046 });

    const unresolved = await customerAgent.post('/api/navigation/geocode').send({
      street: 'NowhereUnknownStreet',
      city: 'NowhereCity',
      postalCode: '000000'
    });
    expect(unresolved.status).toBe(200);
    expect(unresolved.body.data.found).toBe(false);
    expect(unresolved.body.data.location).toBeNull();

    const okRoute = await customerAgent.post('/api/navigation/route').send({
      origin: { lat: 12.9784, lng: 77.6408 },
      destination: { lat: 12.9752, lng: 77.6046 }
    });
    expect(okRoute.status).toBe(200);
    expect(okRoute.body.data.route.available).toBe(true);
    expect(okRoute.body.data.route.geometry[0]).toEqual([12.9784, 77.6408]);
    expect(okRoute.body.data.route.steps[0].instruction).toContain('Turn left onto 100 Feet Rd');

    const failedRoute = await customerAgent.post('/api/navigation/route').send({
      origin: { lat: 12.9784, lng: 77.9999 },
      destination: { lat: 12.9752, lng: 77.6046 }
    });
    expect(failedRoute.status).toBe(503);
    expect(failedRoute.body.error.code).toBe('ROUTING_UNAVAILABLE');
  });

  it('isolates two concurrent customer tracking rooms and streams live telemetry to authorized admin room', async () => {
    const cust1 = await loginAgent('customer@skyppytrack.com');
    const rider1 = await loginAgent('rider1@skyppytrack.com');
    const rider2 = await loginAgent('rider2@skyppytrack.com');
    const admin = await loginAgent('admin@skyppytrack.com');

    const cust2 = request.agent(app);
    const cust2Reg = await cust2.post('/api/auth/register').send({
      name: 'Second Customer',
      email: 'cust2_isolation@example.com',
      password: 'Password123',
      phone: '+15551112233'
    });
    const cust2Cookie = cust2Reg.headers['set-cookie']?.[0]?.split(';')[0] || '';

    const product = await Product.findOne({ availability: true });
    const o1Res = await cust1.post('/api/orders').send({
      items: [{ productId: String(product._id), quantity: 1 }],
      deliveryAddress: { street: 'Order 1 St', city: 'Bengaluru', postalCode: '560001' }
    });
    const o2Res = await cust2.post('/api/orders').send({
      items: [{ productId: String(product._id), quantity: 1 }],
      deliveryAddress: { street: 'Order 2 St', city: 'Bengaluru', postalCode: '560002' }
    });
    const order1Id = o1Res.body.data.order._id;
    const order2Id = o2Res.body.data.order._id;

    await rider1.post(`/api/rider/assignments/${order1Id}/accept`);
    await rider2.post(`/api/rider/assignments/${order2Id}/accept`);

    const httpServer = http.createServer(app);
    const io = initSocket(httpServer);
    await new Promise((r) => httpServer.listen(0, r));
    const { port } = httpServer.address();

    const s1 = createSocketClient(`http://localhost:${port}`, {
      transports: ['websocket'],
      extraHeaders: { cookie: cust1._authCookie }
    });
    const s2 = createSocketClient(`http://localhost:${port}`, {
      transports: ['websocket'],
      extraHeaders: { cookie: cust2Cookie }
    });
    const sAdmin = createSocketClient(`http://localhost:${port}`, {
      transports: ['websocket'],
      extraHeaders: { cookie: admin._authCookie }
    });

    try {
      await Promise.all([
        new Promise((r) => s1.on('connect', r)),
        new Promise((r) => s2.on('connect', r)),
        new Promise((r) => sAdmin.on('connect', r))
      ]);

      expect((await new Promise((r) => s1.emit('join:order', order1Id, r))).ok).toBe(true);
      expect((await new Promise((r) => s2.emit('join:order', order2Id, r))).ok).toBe(true);
      expect((await new Promise((r) => s1.emit('join:order', order2Id, r))).ok).toBe(false);
      expect((await new Promise((r) => sAdmin.emit('join:admin', r))).ok).toBe(true);
      expect((await new Promise((r) => s1.emit('join:admin', r))).ok).toBe(false);

      const s1Events = [];
      const s2Events = [];
      const adminEvents = [];
      s1.on('rider:locationUpdated', (e) => s1Events.push(e));
      s2.on('rider:locationUpdated', (e) => s2Events.push(e));
      sAdmin.on('rider:locationUpdated', (e) => adminEvents.push(e));

      await rider1.post('/api/rider/location').send({
        orderId: order1Id,
        latitude: 12.9711,
        longitude: 77.6111,
        source: 'GPS'
      });
      await rider2.post('/api/rider/location').send({
        orderId: order2Id,
        latitude: 12.9822,
        longitude: 77.6222,
        source: 'GPS'
      });

      await new Promise((r) => setTimeout(r, 150));

      expect(s1Events).toHaveLength(1);
      expect(s1Events[0].orderId).toBe(order1Id);
      expect(s2Events).toHaveLength(1);
      expect(s2Events[0].orderId).toBe(order2Id);
      expect(adminEvents.length).toBeGreaterThanOrEqual(2);

      // Admin tracking endpoint exposes enriched orders + riders + hub
      const adminTracking = await admin.get('/api/admin/tracking');
      expect(adminTracking.status).toBe(200);
      expect(adminTracking.body.data.activeOrders.length).toBe(2);
      expect(adminTracking.body.data.riders.length).toBeGreaterThanOrEqual(2);
      expect(adminTracking.body.data.hub.lat).toBeTypeOf('number');
    } finally {
      s1.disconnect();
      s2.disconnect();
      sAdmin.disconnect();
      await new Promise((r) => io.close(r));
    }
  });

  it('runs a single authoritative continuous OSRM route simulation across Rider, Customer, and Admin rooms and stops on delivery', async () => {
    const cust = await loginAgent('customer@skyppytrack.com');
    const rider = await loginAgent('rider1@skyppytrack.com');
    const admin = await loginAgent('admin@skyppytrack.com');
    const product = await Product.findOne({ availability: true });

    globalThis.fetch = vi.fn(async (url) => {
      if (String(url).includes('/route/v1/driving/')) {
        return new Response(
          JSON.stringify({
            code: 'Ok',
            routes: [
              {
                distance: 1200,
                duration: 240,
                geometry: {
                  type: 'LineString',
                  coordinates: [
                    [77.6288, 12.9704],
                    [77.634, 12.974],
                    [77.6408, 12.9784]
                  ]
                },
                legs: [
                  {
                    steps: [
                      {
                        distance: 600,
                        duration: 120,
                        name: '100 Feet Rd',
                        maneuver: { type: 'turn', modifier: 'left', location: [77.634, 12.974] }
                      }
                    ]
                  }
                ]
              }
            ]
          }),
          { status: 200 }
        );
      }
      return new Response('{}', { status: 404 });
    });

    const oRes = await cust.post('/api/orders').send({
      items: [{ productId: String(product._id), quantity: 1 }],
      deliveryAddress: {
        street: '18 Church Street',
        city: 'Bengaluru',
        postalCode: '560001',
        locationConfirmed: true,
        coordinates: { lat: 12.9752, lng: 77.6046 }
      }
    });
    const orderId = oRes.body.data.order._id;
    await rider.post(`/api/rider/assignments/${orderId}/accept`);

    const httpServer = http.createServer(app);
    const io = initSocket(httpServer);
    await new Promise((r) => httpServer.listen(0, r));
    const { port } = httpServer.address();

    const sRider = createSocketClient(`http://localhost:${port}`, {
      transports: ['websocket'],
      extraHeaders: { cookie: rider._authCookie }
    });
    const sCust = createSocketClient(`http://localhost:${port}`, {
      transports: ['websocket'],
      extraHeaders: { cookie: cust._authCookie }
    });
    const sAdmin = createSocketClient(`http://localhost:${port}`, {
      transports: ['websocket'],
      extraHeaders: { cookie: admin._authCookie }
    });

    try {
      await Promise.all([
        new Promise((r) => sRider.on('connect', r)),
        new Promise((r) => sCust.on('connect', r)),
        new Promise((r) => sAdmin.on('connect', r))
      ]);
      await new Promise((r) => sRider.emit('join:order', orderId, r));
      await new Promise((r) => sCust.emit('join:order', orderId, r));
      await new Promise((r) => sAdmin.emit('join:admin', r));

      const riderFrames = [];
      const custFrames = [];
      const adminFrames = [];
      sRider.on('tracking:updated', (p) => riderFrames.push(p));
      sCust.on('tracking:updated', (p) => custFrames.push(p));
      sAdmin.on('tracking:updated', (p) => adminFrames.push(p));

      // Start once (and call a second time to verify idempotency / zero duplicate runs)
      const simStart1 = await rider.post(`/api/rider/assignments/${orderId}/simulation/start`);
      const simStart2 = await rider.post(`/api/rider/assignments/${orderId}/simulation/start`);
      expect(simStart1.status).toBe(200);
      expect(simStart2.status).toBe(200);
      expect(simStart1.body.data.tracking.trackingMode).toBe('SIMULATED');

      // Wait ~2.3s so automatic 2s ticker advances at least one step without repeated clicks
      await new Promise((r) => setTimeout(r, 2300));

      expect(riderFrames.length).toBeGreaterThanOrEqual(2);
      expect(custFrames.length).toBeGreaterThanOrEqual(2);
      expect(adminFrames.length).toBeGreaterThanOrEqual(2);
      expect(custFrames[1].latitude).toBe(adminFrames[1].latitude);
      expect(custFrames[1].routeGeometry).toEqual(riderFrames[1].routeGeometry);

      // Pickup automatically shifts route leg to customer coordinates; deliver stops sharing
      await rider.post(`/api/rider/assignments/${orderId}/pickup`);
      const afterPickup = await cust.get(`/api/orders/${orderId}`);
      expect(afterPickup.body.data.tracking.destinationType).toBe('CUSTOMER');

      const stoppedPromise = new Promise((r) => sCust.once('rider:trackingStopped', r));
      await rider.post(`/api/rider/assignments/${orderId}/deliver`);
      const stoppedEvent = await stoppedPromise;
      expect(stoppedEvent.orderId).toBe(orderId);
    } finally {
      clearAllTrackingSessions();
      sRider.disconnect();
      sCust.disconnect();
      sAdmin.disconnect();
      await new Promise((r) => io.close(r));
    }
  });
});
