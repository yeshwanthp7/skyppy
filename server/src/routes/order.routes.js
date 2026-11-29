import crypto from 'crypto';
import mongoose from 'mongoose';
import { Router } from 'express';
import { ORDER_PAYMENT_METHODS, Order, ORDER_STATUSES } from '../models/Order.js';
import { OrderActivity } from '../models/OrderActivity.js';
import { Payment } from '../models/Payment.js';
import { Product } from '../models/Product.js';
import { Rider } from '../models/Rider.js';
import { RiderLocation } from '../models/RiderLocation.js';
import { getPickupHub } from '../config/hub.js';
import { authenticate, authorizeRoles } from '../middleware/auth.js';
import { validateBody, validateObjectId } from '../middleware/validate.js';
import { assertValidStatusTransition } from '../services/orderWorkflow.service.js';
import {
  getOrderTrackingSnapshot,
  handleOrderPhaseTransition,
  stopTrackingOnDelivery
} from '../services/trackingEngine.service.js';
import { broadcastOrderEvent } from '../socket/index.js';
import { AppError, sendSuccess } from '../utils/apiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
const PROTECTED_ADMIN_ORDER_FIELDS = [
  'status',
  'assignedRider',
  'totalAmount',
  'estimatedDeliveryTime',
  'customer',
  'paymentStatus',
  'paymentTransactionId',
  'paidAt',
  'isSimulatedPayment'
];

function validateCreateOrderBody(body) {
  const errors = [];

  if (!Array.isArray(body.items) || body.items.length === 0) {
    errors.push({ field: 'items', message: 'Order must contain at least one item' });
  } else {
    body.items.forEach((item, index) => {
      if (!item?.productId || !mongoose.Types.ObjectId.isValid(item.productId)) {
        errors.push({ field: `items[${index}].productId`, message: 'Valid productId is required' });
      }
      if (!Number.isInteger(item?.quantity) || item.quantity < 1) {
        errors.push({ field: `items[${index}].quantity`, message: 'Quantity must be an integer >= 1' });
      }
    });
  }

  const addr = body.deliveryAddress;
  if (!addr || typeof addr !== 'object') {
    errors.push({ field: 'deliveryAddress', message: 'Delivery address is required' });
  } else {
    if (!addr.street || typeof addr.street !== 'string' || !addr.street.trim()) {
      errors.push({ field: 'deliveryAddress.street', message: 'Street is required' });
    }
    if (!addr.city || typeof addr.city !== 'string' || !addr.city.trim()) {
      errors.push({ field: 'deliveryAddress.city', message: 'City is required' });
    }
    if (!addr.postalCode || typeof addr.postalCode !== 'string' || !addr.postalCode.trim()) {
      errors.push({ field: 'deliveryAddress.postalCode', message: 'Postal code is required' });
    }
    if (addr.coordinates !== undefined && addr.coordinates !== null) {
      const lat = addr.coordinates.lat;
      const lng = addr.coordinates.lng;
      if (
        typeof lat !== 'number' ||
        !Number.isFinite(lat) ||
        lat < -90 ||
        lat > 90 ||
        typeof lng !== 'number' ||
        !Number.isFinite(lng) ||
        lng < -180 ||
        lng > 180
      ) {
        errors.push({
          field: 'deliveryAddress.coordinates',
          message: 'Coordinates must contain valid numeric lat (-90..90) and lng (-180..180)'
        });
      }
    }
  }

  if (body.paymentMethod !== undefined) {
    const normalized = typeof body.paymentMethod === 'string' ? body.paymentMethod.trim().toUpperCase() : '';
    if (!ORDER_PAYMENT_METHODS.includes(normalized)) {
      errors.push({
        field: 'paymentMethod',
        message: `paymentMethod must be one of: ${ORDER_PAYMENT_METHODS.join(', ')}`
      });
    }
  }

  return errors;
}

function validateOrderStatusBody(body) {
  const errors = [];
  if (!body.status || !ORDER_STATUSES.includes(body.status)) {
    errors.push({
      field: 'status',
      message: `Status must be one of: ${ORDER_STATUSES.join(', ')}`
    });
  }
  return errors;
}

router.post(
  '/',
  authenticate,
  authorizeRoles('CUSTOMER'),
  asyncHandler(async (req, res) => {
    const forbiddenFields = PROTECTED_ADMIN_ORDER_FIELDS.filter(
      (field) => req.body && Object.prototype.hasOwnProperty.call(req.body, field)
    );
    if (forbiddenFields.length > 0) {
      throw new AppError(
        `Customers cannot set protected order fields: ${forbiddenFields.join(', ')}`,
        403,
        'ADMIN_FIELD_FORBIDDEN'
      );
    }

    const validationErrors = validateCreateOrderBody(req.body || {});
    if (validationErrors.length > 0) {
      throw new AppError('Validation failed', 400, 'VALIDATION_ERROR', validationErrors);
    }

    const aggregatedQuantities = new Map();
    for (const item of req.body.items) {
      const id = String(item.productId);
      aggregatedQuantities.set(id, (aggregatedQuantities.get(id) || 0) + item.quantity);
    }

    const productIds = Array.from(aggregatedQuantities.keys());
    const products = await Product.find({ _id: { $in: productIds } });
    const productMap = new Map(products.map((p) => [String(p._id), p]));

    const orderItems = [];
    let totalAmount = 0;

    for (const [productId, quantity] of aggregatedQuantities.entries()) {
      const product = productMap.get(productId);
      if (!product) {
        throw new AppError(`Product not found: ${productId}`, 404, 'PRODUCT_NOT_FOUND');
      }
      if (!product.availability) {
        throw new AppError(`Product is currently unavailable: ${product.name}`, 400, 'PRODUCT_UNAVAILABLE');
      }

      orderItems.push({
        product: product._id,
        name: product.name,
        price: product.price,
        quantity
      });
      totalAmount += product.price * quantity;
    }

    const { deliveryAddress } = req.body;
    const requestedMethod =
      typeof req.body.paymentMethod === 'string' && req.body.paymentMethod.trim()
        ? req.body.paymentMethod.trim().toUpperCase()
        : 'COD';
    const computedTotal = Number(totalAmount.toFixed(2));
    const initialCodTxId = requestedMethod === 'COD' ? `COD-${crypto.randomUUID()}` : null;
    const pickupLocation = getPickupHub();
    const order = await Order.create({
      customer: req.user._id,
      items: orderItems,
      deliveryAddress: {
        street: deliveryAddress.street.trim(),
        city: deliveryAddress.city.trim(),
        postalCode: deliveryAddress.postalCode.trim(),
        instructions: typeof deliveryAddress.instructions === 'string' ? deliveryAddress.instructions.trim() : '',
        formattedAddress:
          typeof deliveryAddress.formattedAddress === 'string' ? deliveryAddress.formattedAddress.trim() : '',
        locationConfirmed: Boolean(deliveryAddress.locationConfirmed && deliveryAddress.coordinates),
        ...(deliveryAddress.coordinates
          ? {
              coordinates: {
                lat: deliveryAddress.coordinates.lat,
                lng: deliveryAddress.coordinates.lng
              }
            }
          : {})
      },
      pickupLocation,
      totalAmount: computedTotal,
      status: 'PLACED',
      assignedRider: null,
      estimatedDeliveryTime: null,
      paymentMethod: requestedMethod,
      paymentStatus: 'PENDING',
      paymentTransactionId: initialCodTxId,
      paidAt: null,
      isSimulatedPayment: true
    });

    if (requestedMethod === 'COD') {
      await Payment.create({
        order: order._id,
        customer: req.user._id,
        amount: computedTotal,
        method: 'COD',
        providerLabel: 'CASH_ON_DELIVERY',
        status: 'PENDING',
        transactionId: initialCodTxId,
        isSimulated: true,
        processedAt: null
      });
    }

    const activity = await OrderActivity.create({
      order: order._id,
      previousStatus: null,
      newStatus: 'PLACED',
      updatedBy: req.user._id,
      description: 'Order placed by customer'
    });

    broadcastOrderEvent(
      'order:created',
      { orderId: String(order._id), status: order.status, totalAmount: order.totalAmount },
      String(order._id)
    );

    sendSuccess(res, { order, activityHistory: [activity] }, 'Order placed successfully', 201);
  })
);

router.get(
  '/',
  authenticate,
  asyncHandler(async (req, res) => {
    const filter = {};

    if (req.user.role === 'CUSTOMER') {
      filter.customer = req.user._id;
    } else if (req.user.role === 'RIDER') {
      const rider = await Rider.findOne({ user: req.user._id });
      if (!rider) {
        return sendSuccess(res, { orders: [] }, 'Orders retrieved successfully');
      }
      filter.assignedRider = rider._id;
    } else if (req.user.role === 'ADMIN' && req.query.status) {
      if (!ORDER_STATUSES.includes(req.query.status)) {
        throw new AppError('Invalid order status filter', 400, 'INVALID_FILTER');
      }
      filter.status = req.query.status;
    }

    const orders = await Order.find(filter)
      .populate('customer', 'name email phone')
      .populate({
        path: 'assignedRider',
        populate: { path: 'user', select: 'name email phone' }
      })
      .sort({ createdAt: -1 });

    sendSuccess(res, { orders }, 'Orders retrieved successfully');
  })
);

router.get(
  '/:id',
  authenticate,
  validateObjectId('id'),
  asyncHandler(async (req, res) => {
    const order = await Order.findById(req.params.id)
      .populate('customer', 'name email phone')
      .populate('items.product', 'name category image')
      .populate({
        path: 'assignedRider',
        populate: { path: 'user', select: 'name email phone' }
      });

    if (!order) {
      throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');
    }

    if (req.user.role === 'CUSTOMER' && String(order.customer._id) !== String(req.user._id)) {
      throw new AppError('You do not have access to this order', 403, 'FORBIDDEN');
    }

    if (req.user.role === 'RIDER') {
      const assignedUserId = order.assignedRider?.user?._id;
      if (!assignedUserId || String(assignedUserId) !== String(req.user._id)) {
        throw new AppError('You do not have access to this order', 403, 'FORBIDDEN');
      }
    }

    const [activityHistory, latestLocation, payments] = await Promise.all([
      OrderActivity.find({ order: order._id })
        .populate('updatedBy', 'name email role')
        .sort({ timestamp: 1 }),
      RiderLocation.findOne({ order: order._id }).sort({ timestamp: -1 }),
      Payment.find({ order: order._id }).sort({ createdAt: -1 })
    ]);

    const orderJson = order.toJSON();
    if (!orderJson.pickupLocation?.lat) {
      orderJson.pickupLocation = getPickupHub();
    }
    const tracking = await getOrderTrackingSnapshot(orderJson);

    sendSuccess(
      res,
      { order: orderJson, activityHistory, latestLocation: latestLocation || null, tracking, payments },
      'Order retrieved successfully'
    );
  })
);

router.patch(
  '/:id/status',
  authenticate,
  authorizeRoles('ADMIN', 'RIDER'),
  validateObjectId('id'),
  validateBody(validateOrderStatusBody),
  asyncHandler(async (req, res) => {
    const order = await Order.findById(req.params.id).populate('assignedRider');
    if (!order) {
      throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');
    }

    if (req.user.role === 'RIDER') {
      if (!order.assignedRider || String(order.assignedRider.user) !== String(req.user._id)) {
        throw new AppError('You can only update orders assigned to you', 403, 'FORBIDDEN');
      }
    }

    const previousStatus = order.status;
    const nextStatus = req.body.status;
    assertValidStatusTransition(previousStatus, nextStatus);

    order.status = nextStatus;
    if (nextStatus === 'DELIVERED') {
      order.trackingCompletedAt = new Date();
    }
    await order.save();

    if (nextStatus === 'DELIVERED') {
      stopTrackingOnDelivery({
        orderId: order._id,
        riderId: order.assignedRider?._id || order.assignedRider
      });
    } else if (nextStatus === 'ACCEPTED' || nextStatus === 'PICKED_UP') {
      await handleOrderPhaseTransition(order);
    }

    const activity = await OrderActivity.create({
      order: order._id,
      previousStatus,
      newStatus: nextStatus,
      updatedBy: req.user._id,
      description:
        typeof req.body.description === 'string' && req.body.description.trim()
          ? req.body.description.trim()
          : `Order status changed from ${previousStatus} to ${nextStatus}`
    });

    broadcastOrderEvent(
      'order:statusUpdated',
      {
        orderId: String(order._id),
        previousStatus,
        newStatus: nextStatus,
        updatedAt: order.updatedAt,
        activity
      },
      String(order._id)
    );

    sendSuccess(res, { order, activity }, 'Order status updated successfully');
  })
);

export default router;
