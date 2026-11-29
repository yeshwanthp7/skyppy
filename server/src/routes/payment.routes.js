import crypto from 'crypto';
import { Router } from 'express';
import mongoose from 'mongoose';
import { Order, isOrderPaymentEligibleForDispatch } from '../models/Order.js';
import { OrderActivity } from '../models/OrderActivity.js';
import {
  CARD_DEMO_TYPES,
  PAYMENT_METHODS,
  Payment,
  UPI_DEMO_PROVIDERS
} from '../models/Payment.js';
import { Rider } from '../models/Rider.js';
import { authenticate, authorizeRoles } from '../middleware/auth.js';
import { validateObjectId } from '../middleware/validate.js';
import { broadcastOrderEvent } from '../socket/index.js';
import { AppError, sendSuccess } from '../utils/apiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();

const SENSITIVE_CARD_FIELDS = [
  'cardNumber',
  'number',
  'cvv',
  'cvc',
  'expiry',
  'expiryDate',
  'expMonth',
  'expYear',
  'pin',
  'cardPin',
  'securityCode'
];

function validateDemoPaymentBody(body) {
  const errors = [];

  for (const forbidden of SENSITIVE_CARD_FIELDS) {
    if (body && Object.prototype.hasOwnProperty.call(body, forbidden)) {
      errors.push({
        field: forbidden,
        message: 'Real card details (number, CVV, expiry, PIN) are never accepted in demo mode'
      });
    }
  }

  if (!body?.orderId || !mongoose.Types.ObjectId.isValid(body.orderId)) {
    errors.push({ field: 'orderId', message: 'Valid orderId is required' });
  }

  const method = typeof body?.method === 'string' ? body.method.trim().toUpperCase() : '';
  if (!PAYMENT_METHODS.includes(method)) {
    errors.push({
      field: 'method',
      message: `Payment method must be one of: ${PAYMENT_METHODS.join(', ')}`
    });
  }

  const rawSub = typeof body?.subMethod === 'string' ? body.subMethod.trim().toUpperCase() : '';
  if (method === 'UPI_DEMO' && rawSub && !UPI_DEMO_PROVIDERS.includes(rawSub)) {
    errors.push({
      field: 'subMethod',
      message: `UPI demo provider must be one of: ${UPI_DEMO_PROVIDERS.join(', ')}`
    });
  }
  if (method === 'CARD_DEMO' && rawSub && !CARD_DEMO_TYPES.includes(rawSub)) {
    errors.push({
      field: 'subMethod',
      message: `Card demo option must be one of: ${CARD_DEMO_TYPES.join(', ')}`
    });
  }

  if (body?.outcome !== undefined) {
    const outcome = typeof body.outcome === 'string' ? body.outcome.trim().toUpperCase() : '';
    if (!['SUCCESS', 'FAILED'].includes(outcome)) {
      errors.push({ field: 'outcome', message: 'outcome must be SUCCESS or FAILED' });
    }
    if (method === 'COD' && outcome === 'SUCCESS') {
      errors.push({
        field: 'outcome',
        message: 'Cash on Delivery cannot be marked paid during demo checkout'
      });
    }
  }

  if (body?.idempotencyKey !== undefined && body.idempotencyKey !== null) {
    if (
      typeof body.idempotencyKey !== 'string' ||
      !body.idempotencyKey.trim() ||
      body.idempotencyKey.length > 128
    ) {
      errors.push({
        field: 'idempotencyKey',
        message: 'idempotencyKey must be a non-empty string up to 128 characters'
      });
    }
  }

  return errors;
}

function resolveProviderLabel(method, rawSubMethod) {
  const normalized = typeof rawSubMethod === 'string' ? rawSubMethod.trim().toUpperCase() : '';
  if (method === 'UPI_DEMO') {
    return UPI_DEMO_PROVIDERS.includes(normalized) ? normalized : 'GOOGLE_PAY';
  }
  if (method === 'CARD_DEMO') {
    return CARD_DEMO_TYPES.includes(normalized) ? normalized : 'DEBIT_CARD';
  }
  return 'CASH_ON_DELIVERY';
}

router.post(
  '/demo',
  authenticate,
  authorizeRoles('CUSTOMER'),
  asyncHandler(async (req, res) => {
    const errors = validateDemoPaymentBody(req.body || {});
    if (errors.length > 0) {
      throw new AppError('Payment validation failed', 400, 'PAYMENT_VALIDATION_ERROR', errors);
    }

    const { orderId } = req.body;
    const method = req.body.method.trim().toUpperCase();
    const providerLabel = resolveProviderLabel(method, req.body.subMethod);
    const outcome =
      method === 'COD'
        ? 'PENDING'
        : (typeof req.body.outcome === 'string' ? req.body.outcome.trim().toUpperCase() : 'SUCCESS');
    const idempotencyKey = req.body.idempotencyKey ? req.body.idempotencyKey.trim() : null;

    const order = await Order.findById(orderId);
    if (!order) {
      throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');
    }

    if (String(order.customer) !== String(req.user._id)) {
      throw new AppError('You do not have permission to pay for this order', 403, 'FORBIDDEN');
    }

    // Server computes and verifies payment amount strictly from persisted Order.totalAmount.
    const authoritativeAmount = Number(Number(order.totalAmount || 0).toFixed(2));
    if (req.body.amount !== undefined && req.body.amount !== null) {
      const submittedAmount = Number(req.body.amount);
      if (!Number.isFinite(submittedAmount) || Math.abs(submittedAmount - authoritativeAmount) > 0.01) {
        throw new AppError(
          'Submitted payment amount does not match server-calculated order total',
          400,
          'AMOUNT_MISMATCH'
        );
      }
    }

    if (idempotencyKey) {
      const existingReplay = await Payment.findOne({ order: order._id, idempotencyKey });
      if (existingReplay) {
        return sendSuccess(
          res,
          { payment: existingReplay, order, idempotentReplay: true },
          'Idempotent demo payment returned',
          200
        );
      }
    }

    if (order.paymentStatus === 'PAID') {
      throw new AppError(
        'Payment has already been completed for this order',
        409,
        'PAYMENT_ALREADY_COMPLETED'
      );
    }

    if (method === 'COD') {
      const transactionId = `COD-${crypto.randomUUID()}`;
      order.paymentMethod = 'COD';
      order.paymentStatus = 'PENDING';
      order.paymentTransactionId = transactionId;
      order.paidAt = null;
      order.isSimulatedPayment = true;
      await order.save();

      const payment = await Payment.create({
        order: order._id,
        customer: req.user._id,
        amount: authoritativeAmount,
        method: 'COD',
        providerLabel: 'CASH_ON_DELIVERY',
        status: 'PENDING',
        transactionId,
        idempotencyKey,
        isSimulated: true,
        processedAt: null
      });

      const activity = await OrderActivity.create({
        order: order._id,
        previousStatus: order.status,
        newStatus: order.status,
        updatedBy: req.user._id,
        description: `Cash on Delivery selected (Pending payment collection) [${transactionId}]`
      });

      broadcastOrderEvent(
        'payment:updated',
        {
          orderId: String(order._id),
          paymentMethod: order.paymentMethod,
          paymentStatus: order.paymentStatus,
          paymentTransactionId: transactionId,
          payment,
          activity
        },
        String(order._id)
      );

      return sendSuccess(res, { payment, order, activity }, 'Cash on Delivery confirmed (Pending collection)', 201);
    }

    if (outcome === 'FAILED') {
      const transactionId = `DEMO-FAIL-${crypto.randomUUID()}`;
      const failureReason =
        typeof req.body.failureReason === 'string' && req.body.failureReason.trim()
          ? req.body.failureReason.trim().slice(0, 200)
          : 'Simulated demo payment declined';
      const processedAt = new Date();

      order.paymentMethod = method;
      order.paymentStatus = 'FAILED';
      order.paymentTransactionId = transactionId;
      order.paidAt = null;
      order.isSimulatedPayment = true;
      await order.save();

      const payment = await Payment.create({
        order: order._id,
        customer: req.user._id,
        amount: authoritativeAmount,
        method,
        providerLabel,
        status: 'FAILED',
        transactionId,
        idempotencyKey,
        isSimulated: true,
        failureReason,
        processedAt
      });

      const activity = await OrderActivity.create({
        order: order._id,
        previousStatus: order.status,
        newStatus: order.status,
        updatedBy: req.user._id,
        description: `Simulated ${method} (${providerLabel}) payment failed [${transactionId}]`
      });

      broadcastOrderEvent(
        'payment:updated',
        {
          orderId: String(order._id),
          paymentMethod: order.paymentMethod,
          paymentStatus: order.paymentStatus,
          paymentTransactionId: transactionId,
          payment,
          activity
        },
        String(order._id)
      );

      return sendSuccess(res, { payment, order, activity }, 'Simulated demo payment failed', 201);
    }

    const transactionId = `DEMO-${crypto.randomUUID()}`;
    const paidAt = new Date();

    // Atomic transition guarantees concurrent requests cannot double-pay the same order.
    const updatedOrder = await Order.findOneAndUpdate(
      {
        _id: order._id,
        customer: req.user._id,
        paymentStatus: { $ne: 'PAID' }
      },
      {
        $set: {
          paymentMethod: method,
          paymentStatus: 'PAID',
          paymentTransactionId: transactionId,
          paidAt,
          isSimulatedPayment: true
        }
      },
      { new: true }
    );

    if (!updatedOrder) {
      throw new AppError(
        'Payment has already been completed for this order',
        409,
        'PAYMENT_ALREADY_COMPLETED'
      );
    }

    const payment = await Payment.create({
      order: updatedOrder._id,
      customer: req.user._id,
      amount: authoritativeAmount,
      method,
      providerLabel,
      status: 'SUCCESS',
      transactionId,
      idempotencyKey,
      isSimulated: true,
      processedAt: paidAt
    });

    const activity = await OrderActivity.create({
      order: updatedOrder._id,
      previousStatus: updatedOrder.status,
      newStatus: updatedOrder.status,
      updatedBy: req.user._id,
      description: `Demo ${method} (${providerLabel}) payment succeeded [${transactionId}] — Simulated`
    });

    broadcastOrderEvent(
      'payment:updated',
      {
        orderId: String(updatedOrder._id),
        paymentMethod: updatedOrder.paymentMethod,
        paymentStatus: updatedOrder.paymentStatus,
        paymentTransactionId: transactionId,
        paidAt,
        payment,
        activity
      },
      String(updatedOrder._id)
    );

    // Notify rider listeners that a prepaid online order is now eligible for dispatch.
    broadcastOrderEvent(
      'order:created',
      {
        orderId: String(updatedOrder._id),
        status: updatedOrder.status,
        totalAmount: updatedOrder.totalAmount,
        paymentMethod: updatedOrder.paymentMethod,
        paymentStatus: updatedOrder.paymentStatus
      },
      String(updatedOrder._id)
    );

    return sendSuccess(
      res,
      { payment, order: updatedOrder, activity },
      'Demo payment completed successfully',
      201
    );
  })
);

router.post(
  '/:orderId/collect-cod',
  authenticate,
  authorizeRoles('RIDER', 'ADMIN'),
  validateObjectId('orderId'),
  asyncHandler(async (req, res) => {
    const order = await Order.findById(req.params.orderId).populate('assignedRider');
    if (!order) {
      throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');
    }

    if (req.user.role === 'RIDER') {
      if (!order.assignedRider || String(order.assignedRider.user) !== String(req.user._id)) {
        throw new AppError('You can only collect COD for orders assigned to you', 403, 'FORBIDDEN');
      }
    }

    if (order.paymentMethod !== 'COD') {
      throw new AppError('Only Cash on Delivery orders can be marked COD collected', 400, 'NOT_COD_ORDER');
    }

    if (order.paymentStatus === 'PAID') {
      throw new AppError('COD payment has already been collected for this order', 409, 'PAYMENT_ALREADY_COMPLETED');
    }

    const paidAt = new Date();
    const transactionId = order.paymentTransactionId || `COD-${crypto.randomUUID()}`;
    const updatedOrder = await Order.findOneAndUpdate(
      { _id: order._id, paymentMethod: 'COD', paymentStatus: { $ne: 'PAID' } },
      {
        $set: {
          paymentStatus: 'PAID',
          paymentTransactionId: transactionId,
          paidAt,
          isSimulatedPayment: true
        }
      },
      { new: true }
    );

    if (!updatedOrder) {
      throw new AppError('COD payment has already been collected for this order', 409, 'PAYMENT_ALREADY_COMPLETED');
    }

    let payment = await Payment.findOne({ order: updatedOrder._id, method: 'COD', status: 'PENDING' }).sort({
      createdAt: -1
    });
    if (payment) {
      payment.status = 'SUCCESS';
      payment.transactionId = transactionId;
      payment.collectedBy = req.user._id;
      payment.processedAt = paidAt;
      await payment.save();
    } else {
      payment = await Payment.create({
        order: updatedOrder._id,
        customer: updatedOrder.customer,
        amount: Number(Number(updatedOrder.totalAmount || 0).toFixed(2)),
        method: 'COD',
        providerLabel: 'CASH_ON_DELIVERY',
        status: 'SUCCESS',
        transactionId,
        isSimulated: true,
        collectedBy: req.user._id,
        processedAt: paidAt
      });
    }

    const activity = await OrderActivity.create({
      order: updatedOrder._id,
      previousStatus: updatedOrder.status,
      newStatus: updatedOrder.status,
      updatedBy: req.user._id,
      description: `Cash on Delivery collected [${transactionId}]`
    });

    broadcastOrderEvent(
      'payment:updated',
      {
        orderId: String(updatedOrder._id),
        paymentMethod: updatedOrder.paymentMethod,
        paymentStatus: updatedOrder.paymentStatus,
        paymentTransactionId: transactionId,
        paidAt,
        payment,
        activity
      },
      String(updatedOrder._id)
    );

    sendSuccess(res, { payment, order: updatedOrder, activity }, 'Cash on Delivery marked as collected');
  })
);

router.get(
  '/:orderId',
  authenticate,
  validateObjectId('orderId'),
  asyncHandler(async (req, res) => {
    const order = await Order.findById(req.params.orderId);
    if (!order) {
      throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');
    }

    if (req.user.role === 'CUSTOMER' && String(order.customer) !== String(req.user._id)) {
      throw new AppError('You do not have access to payments for this order', 403, 'FORBIDDEN');
    }

    if (req.user.role === 'RIDER') {
      const rider = await Rider.findOne({ user: req.user._id });
      const isAssigned = rider && order.assignedRider && String(order.assignedRider) === String(rider._id);
      const isOpenEligible =
        rider && !order.assignedRider && order.status === 'PLACED' && isOrderPaymentEligibleForDispatch(order);
      if (!isAssigned && !isOpenEligible) {
        throw new AppError('You do not have access to payments for this order', 403, 'FORBIDDEN');
      }
    }

    const payments = await Payment.find({ order: order._id }).sort({ createdAt: -1 });
    sendSuccess(
      res,
      {
        orderId: String(order._id),
        paymentMethod: order.paymentMethod || 'COD',
        paymentStatus: order.paymentStatus || 'PENDING',
        paymentTransactionId: order.paymentTransactionId || null,
        paidAt: order.paidAt || null,
        totalAmount: order.totalAmount,
        isSimulated: order.isSimulatedPayment ?? true,
        latestPayment: payments[0] || null,
        payments
      },
      'Order payment details retrieved'
    );
  })
);

export default router;
