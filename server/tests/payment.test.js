import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { Order } from '../src/models/Order.js';
import { OrderActivity } from '../src/models/OrderActivity.js';
import { Payment } from '../src/models/Payment.js';
import { Product } from '../src/models/Product.js';
import { Rider } from '../src/models/Rider.js';
import { User } from '../src/models/User.js';
import { seedDatabase } from '../src/seed/seedData.js';

describe('Phase 10: Simulated Demo Payment System', () => {
  let mongoServer;
  const app = createApp();

  beforeAll(async () => {
    process.env.JWT_SECRET = 'phase10-payment-test-secret';
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri(), { dbName: 'skyppy_track_payment_test' });
    await Promise.all([
      User.syncIndexes(),
      Product.syncIndexes(),
      Order.syncIndexes(),
      Rider.syncIndexes(),
      OrderActivity.syncIndexes(),
      Payment.syncIndexes()
    ]);
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      Product.deleteMany({}),
      Order.deleteMany({}),
      Rider.deleteMany({}),
      OrderActivity.deleteMany({}),
      Payment.deleteMany({})
    ]);
    await seedDatabase();
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  const DEFAULT_PASSWORD = process.env.SEED_DEFAULT_PASSWORD || 'SkyppyDemo@123';

  async function loginAs(email, password = DEFAULT_PASSWORD) {
    const agent = request.agent(app);
    const res = await agent.post('/api/auth/login').send({ email, password });
    expect(res.status).toBe(200);
    return agent;
  }

  async function createSecondCustomer() {
    const agent = request.agent(app);
    const res = await agent.post('/api/auth/register').send({
      name: 'Other Customer',
      email: 'other.customer@skyppy.dev',
      phone: '+91 98888 12345',
      password: 'Password123!'
    });
    expect(res.status).toBe(201);
    return agent;
  }

  async function createCustomerOrder(agent, paymentMethod = 'UPI_DEMO') {
    const product = await Product.findOne({ availability: true });
    expect(product).toBeTruthy();

    const res = await agent.post('/api/orders').send({
      items: [{ productId: String(product._id), quantity: 2 }],
      paymentMethod,
      deliveryAddress: {
        street: '100 Residency Road',
        city: 'Bengaluru',
        postalCode: '560025',
        coordinates: { lat: 12.9698, lng: 77.609 },
        locationConfirmed: true
      }
    });
    expect(res.status).toBe(201);
    return { order: res.body.data.order, product };
  }

  it('1. processes UPI DEMO payment successfully and stores transaction receipt', async () => {
    const customer = await loginAs('customer@skyppytrack.com', DEFAULT_PASSWORD);
    const { order, product } = await createCustomerOrder(customer, 'UPI_DEMO');

    expect(order.paymentMethod).toBe('UPI_DEMO');
    expect(order.paymentStatus).toBe('PENDING');

    const payRes = await customer.post('/api/payments/demo').send({
      orderId: order._id,
      method: 'UPI_DEMO',
      subMethod: 'PHONEPE',
      outcome: 'SUCCESS',
      idempotencyKey: 'upi-success-1'
    });

    expect(payRes.status).toBe(201);
    expect(payRes.body.data.payment.status).toBe('SUCCESS');
    expect(payRes.body.data.payment.method).toBe('UPI_DEMO');
    expect(payRes.body.data.payment.providerLabel).toBe('PHONEPE');
    expect(payRes.body.data.payment.isSimulated).toBe(true);
    expect(payRes.body.data.payment.transactionId).toMatch(/^DEMO-/);
    expect(payRes.body.data.payment.amount).toBe(Number((product.price * 2).toFixed(2)));
    expect(payRes.body.data.order.paymentStatus).toBe('PAID');
  });

  it('2. processes CARD DEMO payment without storing real card data and rejects sensitive card fields', async () => {
    const customer = await loginAs('customer@skyppytrack.com', DEFAULT_PASSWORD);
    const { order } = await createCustomerOrder(customer, 'CARD_DEMO');

    const badCardRes = await customer.post('/api/payments/demo').send({
      orderId: order._id,
      method: 'CARD_DEMO',
      subMethod: 'CREDIT_CARD',
      cardNumber: '4111111111111111',
      cvv: '123'
    });
    expect(badCardRes.status).toBe(400);
    expect(badCardRes.body.error.code).toBe('PAYMENT_VALIDATION_ERROR');

    const okCardRes = await customer.post('/api/payments/demo').send({
      orderId: order._id,
      method: 'CARD_DEMO',
      subMethod: 'CREDIT_CARD',
      outcome: 'SUCCESS'
    });
    expect(okCardRes.status).toBe(201);
    expect(okCardRes.body.data.payment.method).toBe('CARD_DEMO');
    expect(okCardRes.body.data.payment.providerLabel).toBe('CREDIT_CARD');
    expect(okCardRes.body.data.payment.status).toBe('SUCCESS');
    expect(okCardRes.body.data.order.paymentStatus).toBe('PAID');
  });

  it('3. records FAILED demo payment status without activating paid state', async () => {
    const customer = await loginAs('customer@skyppytrack.com', DEFAULT_PASSWORD);
    const { order } = await createCustomerOrder(customer, 'UPI_DEMO');

    const failRes = await customer.post('/api/payments/demo').send({
      orderId: order._id,
      method: 'UPI_DEMO',
      subMethod: 'PAYTM',
      outcome: 'FAILED',
      failureReason: 'Simulated bank timeout'
    });

    expect(failRes.status).toBe(201);
    expect(failRes.body.data.payment.status).toBe('FAILED');
    expect(failRes.body.data.payment.transactionId).toMatch(/^DEMO-FAIL-/);
    expect(failRes.body.data.order.paymentStatus).toBe('FAILED');
  });

  it('4. keeps COD unpaid (PENDING) at creation until collected by assigned rider', async () => {
    const customer = await loginAs('customer@skyppytrack.com', DEFAULT_PASSWORD);
    const riderAgent = await loginAs('rider1@skyppytrack.com', DEFAULT_PASSWORD);

    const { order } = await createCustomerOrder(customer, 'COD');
    expect(order.paymentMethod).toBe('COD');
    expect(order.paymentStatus).toBe('PENDING');

    const cannotMarkCodPaid = await customer.post('/api/payments/demo').send({
      orderId: order._id,
      method: 'COD',
      outcome: 'SUCCESS'
    });
    expect(cannotMarkCodPaid.status).toBe(400);

    const acceptRes = await riderAgent.post(`/api/rider/assignments/${order._id}/accept`);
    expect(acceptRes.status).toBe(200);

    const collectRes = await riderAgent.post(`/api/payments/${order._id}/collect-cod`);
    expect(collectRes.status).toBe(200);
    expect(collectRes.body.data.order.paymentStatus).toBe('PAID');
    expect(collectRes.body.data.payment.status).toBe('SUCCESS');
  });

  it('5. blocks another customer from paying for or reading another customer order payments (403)', async () => {
    const customerOne = await loginAs('customer@skyppytrack.com', DEFAULT_PASSWORD);
    const customerTwo = await createSecondCustomer();
    const { order } = await createCustomerOrder(customerOne, 'UPI_DEMO');

    const crossPay = await customerTwo.post('/api/payments/demo').send({
      orderId: order._id,
      method: 'UPI_DEMO',
      outcome: 'SUCCESS'
    });
    expect(crossPay.status).toBe(403);

    const crossRead = await customerTwo.get(`/api/payments/${order._id}`);
    expect(crossRead.status).toBe(403);
  });

  it('6. verifies payment amount strictly from server DB and rejects client amount/status tampering', async () => {
    const customer = await loginAs('customer@skyppytrack.com', DEFAULT_PASSWORD);
    const product = await Product.findOne({ availability: true });

    const fakeOrderStatusRes = await customer.post('/api/orders').send({
      items: [{ productId: String(product._id), quantity: 1 }],
      paymentMethod: 'UPI_DEMO',
      paymentStatus: 'PAID',
      deliveryAddress: { street: '12 Main', city: 'Bengaluru', postalCode: '560001' }
    });
    expect(fakeOrderStatusRes.status).toBe(403);
    expect(fakeOrderStatusRes.body.error.code).toBe('ADMIN_FIELD_FORBIDDEN');

    const { order } = await createCustomerOrder(customer, 'CARD_DEMO');
    const tamperedAmountRes = await customer.post('/api/payments/demo').send({
      orderId: order._id,
      method: 'CARD_DEMO',
      amount: 0.01,
      outcome: 'SUCCESS'
    });
    expect(tamperedAmountRes.status).toBe(400);
    expect(tamperedAmountRes.body.error.code).toBe('AMOUNT_MISMATCH');
  });

  it('7. prevents duplicate payments and handles idempotency & concurrent double-pay safely', async () => {
    const customer = await loginAs('customer@skyppytrack.com', DEFAULT_PASSWORD);
    const { order } = await createCustomerOrder(customer, 'UPI_DEMO');

    const [attemptA, attemptB] = await Promise.all([
      customer.post('/api/payments/demo').send({
        orderId: order._id,
        method: 'UPI_DEMO',
        subMethod: 'GOOGLE_PAY',
        outcome: 'SUCCESS'
      }),
      customer.post('/api/payments/demo').send({
        orderId: order._id,
        method: 'UPI_DEMO',
        subMethod: 'GOOGLE_PAY',
        outcome: 'SUCCESS'
      })
    ]);

    const statuses = [attemptA.status, attemptB.status].sort();
    expect(statuses).toEqual([201, 409]);

    const replayKey = 'idemp-key-123';
    const order2 = (await createCustomerOrder(customer, 'CARD_DEMO')).order;
    const first = await customer.post('/api/payments/demo').send({
      orderId: order2._id,
      method: 'CARD_DEMO',
      outcome: 'SUCCESS',
      idempotencyKey: replayKey
    });
    const replay = await customer.post('/api/payments/demo').send({
      orderId: order2._id,
      method: 'CARD_DEMO',
      outcome: 'SUCCESS',
      idempotencyKey: replayKey
    });
    expect(first.status).toBe(201);
    expect(replay.status).toBe(200);
    expect(replay.body.data.idempotentReplay).toBe(true);
    expect(replay.body.data.payment.transactionId).toBe(first.body.data.payment.transactionId);
  });

  it('8. allows safe payment retry after failed demo attempt and tracks both records', async () => {
    const customer = await loginAs('customer@skyppytrack.com', DEFAULT_PASSWORD);
    const { order } = await createCustomerOrder(customer, 'CARD_DEMO');

    const failAttempt = await customer.post('/api/payments/demo').send({
      orderId: order._id,
      method: 'CARD_DEMO',
      outcome: 'FAILED'
    });
    expect(failAttempt.status).toBe(201);
    expect(failAttempt.body.data.order.paymentStatus).toBe('FAILED');

    const retryAttempt = await customer.post('/api/payments/demo').send({
      orderId: order._id,
      method: 'UPI_DEMO',
      subMethod: 'GOOGLE_PAY',
      outcome: 'SUCCESS'
    });
    expect(retryAttempt.status).toBe(201);
    expect(retryAttempt.body.data.order.paymentStatus).toBe('PAID');

    const historyRes = await customer.get(`/api/payments/${order._id}`);
    expect(historyRes.status).toBe(200);
    expect(historyRes.body.data.payments).toHaveLength(2);
    expect(historyRes.body.data.paymentStatus).toBe('PAID');
  });

  it('9. prevents riders and admins from accepting/assigning unpaid online orders', async () => {
    const customer = await loginAs('customer@skyppytrack.com', DEFAULT_PASSWORD);
    const riderAgent = await loginAs('rider1@skyppytrack.com', DEFAULT_PASSWORD);
    const adminAgent = await loginAs('admin@skyppytrack.com', DEFAULT_PASSWORD);

    const { order } = await createCustomerOrder(customer, 'UPI_DEMO');

    const openList = await riderAgent.get('/api/rider/assignments');
    expect(openList.status).toBe(200);
    expect(openList.body.data.openRequests.some((o) => o._id === order._id)).toBe(false);

    const riderAcceptUnpaid = await riderAgent.post(`/api/rider/assignments/${order._id}/accept`);
    expect(riderAcceptUnpaid.status).toBe(400);
    expect(riderAcceptUnpaid.body.error.code).toBe('PAYMENT_REQUIRED');

    const rider = await Rider.findOne({});
    const adminAssignUnpaid = await adminAgent
      .post(`/api/admin/orders/${order._id}/assign-rider`)
      .send({ riderId: String(rider._id) });
    expect(adminAssignUnpaid.status).toBe(400);
    expect(adminAssignUnpaid.body.error.code).toBe('PAYMENT_REQUIRED');
  });

  it('10. activates delivery workflow after payment success and updates Admin payment stats', async () => {
    const customer = await loginAs('customer@skyppytrack.com', DEFAULT_PASSWORD);
    const riderAgent = await loginAs('rider1@skyppytrack.com', DEFAULT_PASSWORD);
    const adminAgent = await loginAs('admin@skyppytrack.com', DEFAULT_PASSWORD);

    const onlineOrder = (await createCustomerOrder(customer, 'UPI_DEMO')).order;
    await createCustomerOrder(customer, 'COD');
    const failedOrder = (await createCustomerOrder(customer, 'CARD_DEMO')).order;

    await customer.post('/api/payments/demo').send({
      orderId: failedOrder._id,
      method: 'CARD_DEMO',
      outcome: 'FAILED'
    });

    const paidRes = await customer.post('/api/payments/demo').send({
      orderId: onlineOrder._id,
      method: 'UPI_DEMO',
      subMethod: 'GOOGLE_PAY',
      outcome: 'SUCCESS'
    });
    expect(paidRes.status).toBe(201);

    const openList = await riderAgent.get('/api/rider/assignments');
    expect(openList.status).toBe(200);
    expect(openList.body.data.openRequests.some((o) => o._id === onlineOrder._id)).toBe(true);

    const acceptPaid = await riderAgent.post(`/api/rider/assignments/${onlineOrder._id}/accept`);
    expect(acceptPaid.status).toBe(200);
    expect(acceptPaid.body.data.order.status).toBe('ACCEPTED');

    const dashRes = await adminAgent.get('/api/admin/dashboard');
    expect(dashRes.status).toBe(200);
    const { stats } = dashRes.body.data;
    expect(stats.successfulDemoPaymentsCount).toBe(1);
    expect(stats.successfulDemoPaymentsTotal).toBe(onlineOrder.totalAmount);
    expect(stats.pendingCodPaymentsCount).toBeGreaterThanOrEqual(1);
    expect(stats.failedDemoPaymentsCount).toBe(1);
  });
});
