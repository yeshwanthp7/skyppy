import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import { Router } from 'express';
import { getPickupHub } from '../config/hub.js';
import {
  DISPATCH_ELIGIBLE_PAYMENT_FILTER,
  Order,
  isOrderPaymentEligibleForDispatch
} from '../models/Order.js';
import { OrderActivity } from '../models/OrderActivity.js';
import { Payment } from '../models/Payment.js';
import { Rider } from '../models/Rider.js';
import { RiderApplication, VEHICLE_TYPES } from '../models/RiderApplication.js';
import { RiderLocation } from '../models/RiderLocation.js';
import { User } from '../models/User.js';
import { authenticate, authorizeRoles } from '../middleware/auth.js';
import { validateBody, validateObjectId } from '../middleware/validate.js';
import { sanitizeUser } from './auth.routes.js';
import { assertValidStatusTransition } from '../services/orderWorkflow.service.js';
import {
  getOrderTrackingSnapshot,
  handleOrderPhaseTransition,
  recordAuthoritativeLocation,
  startRouteSimulation,
  stopRouteSimulation,
  stopTrackingOnDelivery
} from '../services/trackingEngine.service.js';
import { broadcastOrderEvent } from '../socket/index.js';
import { AppError, sendSuccess } from '../utils/apiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
const SALT_ROUNDS = 10;

function validateApplicationBody(body) {
  const errors = [];
  if (!body.name || typeof body.name !== 'string' || body.name.trim().length < 2) {
    errors.push({ field: 'name', message: 'Full name must be at least 2 characters' });
  }
  if (!body.email || typeof body.email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email.trim())) {
    errors.push({ field: 'email', message: 'Valid email address is required' });
  }
  if (!body.phone || typeof body.phone !== 'string' || body.phone.trim().length < 7) {
    errors.push({ field: 'phone', message: 'Valid phone number is required' });
  }
  if (!body.password || typeof body.password !== 'string' || body.password.length < 6) {
    errors.push({ field: 'password', message: 'Password must be at least 6 characters' });
  }
  if (!body.address || typeof body.address !== 'string' || body.address.trim().length < 4) {
    errors.push({ field: 'address', message: 'Residential address is required' });
  }
  if (!body.city || typeof body.city !== 'string' || body.city.trim().length < 2) {
    errors.push({ field: 'city', message: 'City is required' });
  }
  const normalizedVehicle = typeof body.vehicleType === 'string' ? body.vehicleType.trim().toUpperCase() : '';
  if (!VEHICLE_TYPES.includes(normalizedVehicle)) {
    errors.push({ field: 'vehicleType', message: 'Vehicle type must be BICYCLE, BIKE, or SCOOTER' });
  }
  if (
    (normalizedVehicle === 'BIKE' || normalizedVehicle === 'SCOOTER') &&
    (!body.vehicleRegistrationNumber ||
      typeof body.vehicleRegistrationNumber !== 'string' ||
      body.vehicleRegistrationNumber.trim().length < 4)
  ) {
    errors.push({
      field: 'vehicleRegistrationNumber',
      message: 'Vehicle registration number is required for Bike or Scooter'
    });
  }
  return errors;
}

// Public delivery partner application submission (never grants RIDER/ADMIN access directly)
router.post(
  '/apply',
  validateBody(validateApplicationBody),
  asyncHandler(async (req, res) => {
    if (req.body.role !== undefined) {
      throw new AppError(
        'Cannot assign account roles during delivery partner application',
        403,
        'ROLE_ASSIGNMENT_FORBIDDEN'
      );
    }

    const normalizedEmail = req.body.email.trim().toLowerCase();

    const [existingUser, existingApplication] = await Promise.all([
      User.findOne({ email: normalizedEmail }).select('_id'),
      RiderApplication.findOne({ email: normalizedEmail }).select('status')
    ]);

    if (existingUser) {
      throw new AppError('An account with this email already exists', 409, 'DUPLICATE_EMAIL');
    }

    if (existingApplication) {
      throw new AppError(
        `A delivery partner application with this email already exists (${existingApplication.status})`,
        409,
        'DUPLICATE_APPLICATION'
      );
    }

    const vehicleType = req.body.vehicleType.trim().toUpperCase();
    const vehicleRegistrationNumber =
      vehicleType === 'BICYCLE'
        ? ''
        : String(req.body.vehicleRegistrationNumber || '').trim().toUpperCase();

    const hashedPassword = await bcrypt.hash(req.body.password, SALT_ROUNDS);

    const application = await RiderApplication.create({
      name: req.body.name.trim(),
      email: normalizedEmail,
      phone: req.body.phone.trim(),
      hashedPassword,
      address: req.body.address.trim(),
      city: req.body.city.trim(),
      vehicleType,
      vehicleRegistrationNumber,
      status: 'PENDING'
    });

    sendSuccess(
      res,
      { application },
      'Delivery partner application submitted and pending admin approval',
      201
    );
  })
);

router.use(authenticate, authorizeRoles('RIDER'));

async function resolveRiderProfile(userId) {
  const rider = await Rider.findOne({ user: userId }).populate('user', 'name email phone role createdAt');
  if (!rider) {
    throw new AppError('Rider profile not found for this account', 404, 'RIDER_PROFILE_NOT_FOUND');
  }
  return rider;
}

function validateAvailabilityBody(body) {
  const errors = [];
  if (typeof body.availability !== 'boolean') {
    errors.push({ field: 'availability', message: 'availability must be a boolean' });
  }
  return errors;
}

function validateLocationBody(body) {
  const errors = [];
  if (!body.orderId || !mongoose.Types.ObjectId.isValid(body.orderId)) {
    errors.push({ field: 'orderId', message: 'Valid orderId is required' });
  }
  if (
    typeof body.latitude !== 'number' ||
    Number.isNaN(body.latitude) ||
    body.latitude < -90 ||
    body.latitude > 90
  ) {
    errors.push({ field: 'latitude', message: 'Latitude must be a number between -90 and 90' });
  }
  if (
    typeof body.longitude !== 'number' ||
    Number.isNaN(body.longitude) ||
    body.longitude < -180 ||
    body.longitude > 180
  ) {
    errors.push({ field: 'longitude', message: 'Longitude must be a number between -180 and 180' });
  }
  if (body.source !== undefined && !['GPS', 'SIMULATED'].includes(body.source)) {
    errors.push({ field: 'source', message: 'source must be GPS or SIMULATED' });
  }
  if (
    body.accuracy !== undefined &&
    body.accuracy !== null &&
    (typeof body.accuracy !== 'number' || !Number.isFinite(body.accuracy) || body.accuracy < 0)
  ) {
    errors.push({ field: 'accuracy', message: 'accuracy must be a non-negative number' });
  }
  if (
    body.heading !== undefined &&
    body.heading !== null &&
    (typeof body.heading !== 'number' || !Number.isFinite(body.heading) || body.heading < 0 || body.heading > 360)
  ) {
    errors.push({ field: 'heading', message: 'heading must be between 0 and 360 degrees' });
  }
  if (
    body.speed !== undefined &&
    body.speed !== null &&
    (typeof body.speed !== 'number' || !Number.isFinite(body.speed) || body.speed < 0)
  ) {
    errors.push({ field: 'speed', message: 'speed must be a non-negative number' });
  }
  if (body.recordedAt !== undefined && body.recordedAt !== null) {
    const parsedTime = new Date(body.recordedAt);
    if (Number.isNaN(parsedTime.getTime())) {
      errors.push({ field: 'recordedAt', message: 'recordedAt must be a valid date/timestamp' });
    } else if (parsedTime.getTime() > Date.now() + 120000) {
      errors.push({ field: 'recordedAt', message: 'recordedAt cannot be far in the future' });
    }
  }
  if (
    body.etaSeconds !== undefined &&
    body.etaSeconds !== null &&
    (typeof body.etaSeconds !== 'number' || !Number.isFinite(body.etaSeconds) || body.etaSeconds < 0)
  ) {
    errors.push({ field: 'etaSeconds', message: 'etaSeconds must be a non-negative number' });
  }
  if (
    body.remainingDistanceMeters !== undefined &&
    body.remainingDistanceMeters !== null &&
    (typeof body.remainingDistanceMeters !== 'number' ||
      !Number.isFinite(body.remainingDistanceMeters) ||
      body.remainingDistanceMeters < 0)
  ) {
    errors.push({
      field: 'remainingDistanceMeters',
      message: 'remainingDistanceMeters must be a non-negative number'
    });
  }
  return errors;
}

function validateProfilePatchBody(body) {
  const errors = [];
  const forbidden = ['role', 'email', 'hashedPassword', 'password', '_id'];
  for (const field of forbidden) {
    if (Object.prototype.hasOwnProperty.call(body, field)) {
      errors.push({ field, message: `Field "${field}" cannot be modified` });
    }
  }
  if (body.name !== undefined && (typeof body.name !== 'string' || body.name.trim().length < 2)) {
    errors.push({ field: 'name', message: 'Name must be at least 2 characters' });
  }
  if (body.phone !== undefined && (typeof body.phone !== 'string' || body.phone.trim().length < 7)) {
    errors.push({ field: 'phone', message: 'Phone must be at least 7 characters' });
  }
  if (body.name === undefined && body.phone === undefined && errors.length === 0) {
    errors.push({ field: 'body', message: 'Provide name or phone to update' });
  }
  return errors;
}

router.get(
  '/dashboard',
  asyncHandler(async (req, res) => {
    const rider = await resolveRiderProfile(req.user._id);

    const [activeOrders, completedCount, openRequestsCount, recentHistory] = await Promise.all([
      Order.find({
        assignedRider: rider._id,
        status: { $in: ['PLACED', 'ACCEPTED', 'PICKED_UP'] }
      })
        .populate('customer', 'name phone')
        .sort({ updatedAt: -1 }),
      Order.countDocuments({ assignedRider: rider._id, status: 'DELIVERED' }),
      Order.countDocuments({
        assignedRider: null,
        status: 'PLACED',
        ...DISPATCH_ELIGIBLE_PAYMENT_FILTER
      }),
      Order.find({ assignedRider: rider._id, status: 'DELIVERED' })
        .populate('customer', 'name')
        .sort({ updatedAt: -1 })
        .limit(5)
    ]);

    sendSuccess(
      res,
      {
        rider,
        stats: {
          availability: rider.availability,
          assignedCount: activeOrders.length,
          completedCount,
          openRequestsCount
        },
        activeDelivery: activeOrders[0] || null,
        assignedOrders: activeOrders,
        recentHistory
      },
      'Rider dashboard retrieved'
    );
  })
);

router.get(
  '/assignments',
  asyncHandler(async (req, res) => {
    const rider = await resolveRiderProfile(req.user._id);

    const [assignedOrders, openRequests] = await Promise.all([
      Order.find({
        assignedRider: rider._id,
        status: { $in: ['PLACED', 'ACCEPTED', 'PICKED_UP'] }
      })
        .populate('customer', 'name phone')
        .sort({ createdAt: -1 }),
      rider.availability
        ? Order.find({
            assignedRider: null,
            status: 'PLACED',
            ...DISPATCH_ELIGIBLE_PAYMENT_FILTER
          })
            .populate('customer', 'name phone')
            .sort({ createdAt: -1 })
        : Promise.resolve([])
    ]);

    sendSuccess(
      res,
      {
        availability: rider.availability,
        assignedOrders,
        openRequests
      },
      'Rider assignments retrieved'
    );
  })
);

router.get(
  '/assignments/:id',
  validateObjectId('id'),
  asyncHandler(async (req, res) => {
    const rider = await resolveRiderProfile(req.user._id);
    const order = await Order.findById(req.params.id)
      .populate('customer', 'name phone')
      .populate('items.product', 'name category')
      .populate({
        path: 'assignedRider',
        populate: { path: 'user', select: 'name phone' }
      });

    if (!order) {
      throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');
    }

    const isAssignedToMe =
      order.assignedRider && String(order.assignedRider._id) === String(rider._id);
    const isOpenEligible =
      !order.assignedRider && order.status === 'PLACED' && isOrderPaymentEligibleForDispatch(order);

    if (!isAssignedToMe && !isOpenEligible) {
      throw new AppError('You do not have access to this assignment', 403, 'FORBIDDEN');
    }

    const [activityHistory, riderLocations, latestPayment] = await Promise.all([
      OrderActivity.find({ order: order._id })
        .populate('updatedBy', 'name role')
        .sort({ timestamp: 1 }),
      RiderLocation.find({ order: order._id, rider: rider._id }).sort({ timestamp: -1 }).limit(15),
      Payment.findOne({ order: order._id }).sort({ createdAt: -1 })
    ]);

    const orderJson = order.toJSON();
    if (!orderJson.pickupLocation?.lat) {
      orderJson.pickupLocation = getPickupHub();
    }
    const tracking = await getOrderTrackingSnapshot(orderJson);

    sendSuccess(
      res,
      {
        order: orderJson,
        activityHistory,
        riderLocations,
        tracking,
        paymentSummary: latestPayment
          ? {
              method: latestPayment.method,
              providerLabel: latestPayment.providerLabel,
              status: latestPayment.status,
              amount: latestPayment.amount,
              transactionId: latestPayment.transactionId,
              isSimulated: latestPayment.isSimulated,
              processedAt: latestPayment.processedAt
            }
          : null
      },
      'Assignment details retrieved'
    );
  })
);

router.patch(
  '/availability',
  validateBody(validateAvailabilityBody),
  asyncHandler(async (req, res) => {
    const rider = await resolveRiderProfile(req.user._id);
    rider.availability = req.body.availability;
    await rider.save();

    sendSuccess(
      res,
      { rider },
      `Rider is now ${rider.availability ? 'online and available' : 'offline'}`
    );
  })
);

router.post(
  '/assignments/:id/accept',
  validateObjectId('id'),
  asyncHandler(async (req, res) => {
    const rider = await resolveRiderProfile(req.user._id);
    if (!rider.availability) {
      throw new AppError(
        'You must be online/available to accept a delivery assignment',
        400,
        'RIDER_UNAVAILABLE'
      );
    }

    const updatedOrder = await Order.findOneAndUpdate(
      {
        _id: req.params.id,
        status: 'PLACED',
        $and: [
          { $or: [{ assignedRider: null }, { assignedRider: rider._id }] },
          DISPATCH_ELIGIBLE_PAYMENT_FILTER
        ]
      },
      {
        $set: {
          assignedRider: rider._id,
          status: 'ACCEPTED'
        }
      },
      { new: true }
    )
      .populate('customer', 'name phone')
      .populate({
        path: 'assignedRider',
        populate: { path: 'user', select: 'name phone' }
      });

    if (!updatedOrder) {
      const existing = await Order.findById(req.params.id).select(
        'status assignedRider paymentMethod paymentStatus'
      );
      if (!existing) {
        throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');
      }
      if (!isOrderPaymentEligibleForDispatch(existing)) {
        throw new AppError(
          'Online payment must be completed before accepting this delivery',
          400,
          'PAYMENT_REQUIRED'
        );
      }
      if (existing.assignedRider && String(existing.assignedRider) !== String(rider._id)) {
        throw new AppError(
          'This order has already been claimed by another rider',
          409,
          'ASSIGNMENT_CONFLICT'
        );
      }
      if (existing.status === 'ACCEPTED') {
        throw new AppError('This assignment has already been accepted', 409, 'ALREADY_ACCEPTED');
      }
      assertValidStatusTransition(existing.status, 'ACCEPTED');
    }

    await Rider.findByIdAndUpdate(rider._id, {
      $addToSet: { assignedOrders: updatedOrder._id }
    });

    const activity = await OrderActivity.create({
      order: updatedOrder._id,
      previousStatus: 'PLACED',
      newStatus: 'ACCEPTED',
      updatedBy: req.user._id,
      description: `Delivery accepted by rider ${rider.user?.name || 'Partner'}`
    });

    broadcastOrderEvent(
      'order:statusUpdated',
      {
        orderId: String(updatedOrder._id),
        previousStatus: 'PLACED',
        newStatus: 'ACCEPTED',
        assignedRider: updatedOrder.assignedRider,
        updatedAt: updatedOrder.updatedAt,
        activity
      },
      String(updatedOrder._id)
    );

    sendSuccess(res, { order: updatedOrder, activity }, 'Delivery assignment accepted');
  })
);

router.post(
  '/assignments/:id/reject',
  validateObjectId('id'),
  asyncHandler(async (req, res) => {
    const rider = await resolveRiderProfile(req.user._id);

    const updatedOrder = await Order.findOneAndUpdate(
      {
        _id: req.params.id,
        assignedRider: rider._id,
        status: 'PLACED'
      },
      {
        $set: { assignedRider: null }
      },
      { new: true }
    );

    if (!updatedOrder) {
      const existing = await Order.findById(req.params.id).select('status assignedRider');
      if (!existing) {
        throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');
      }
      if (!existing.assignedRider || String(existing.assignedRider) !== String(rider._id)) {
        throw new AppError('You can only reject assignments assigned to you', 403, 'FORBIDDEN');
      }
      throw new AppError(
        `Cannot reject an order in ${existing.status} status`,
        400,
        'INVALID_STATUS_TRANSITION'
      );
    }

    await Rider.findByIdAndUpdate(rider._id, {
      $pull: { assignedOrders: updatedOrder._id }
    });

    const activity = await OrderActivity.create({
      order: updatedOrder._id,
      previousStatus: 'PLACED',
      newStatus: 'PLACED',
      updatedBy: req.user._id,
      description: `Assignment declined by rider ${rider.user?.name || 'Partner'}`
    });

    broadcastOrderEvent(
      'order:riderAssigned',
      {
        orderId: String(updatedOrder._id),
        assignedRider: null,
        activity
      },
      String(updatedOrder._id)
    );

    sendSuccess(res, { order: updatedOrder, activity }, 'Assignment rejected');
  })
);

router.post(
  '/assignments/:id/pickup',
  validateObjectId('id'),
  asyncHandler(async (req, res) => {
    const rider = await resolveRiderProfile(req.user._id);

    const updatedOrder = await Order.findOneAndUpdate(
      {
        _id: req.params.id,
        assignedRider: rider._id,
        status: 'ACCEPTED'
      },
      {
        $set: { status: 'PICKED_UP' }
      },
      { new: true }
    )
      .populate('customer', 'name phone')
      .populate({
        path: 'assignedRider',
        populate: { path: 'user', select: 'name phone' }
      });

    if (!updatedOrder) {
      const existing = await Order.findById(req.params.id).select('status assignedRider');
      if (!existing) {
        throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');
      }
      if (!existing.assignedRider || String(existing.assignedRider) !== String(rider._id)) {
        throw new AppError('You can only pick up orders assigned to you', 403, 'FORBIDDEN');
      }
      assertValidStatusTransition(existing.status, 'PICKED_UP');
    }

    const activity = await OrderActivity.create({
      order: updatedOrder._id,
      previousStatus: 'ACCEPTED',
      newStatus: 'PICKED_UP',
      updatedBy: req.user._id,
      description: `Order picked up by rider ${rider.user?.name || 'Partner'}`
    });

    const tracking = await handleOrderPhaseTransition(updatedOrder);

    broadcastOrderEvent(
      'order:statusUpdated',
      {
        orderId: String(updatedOrder._id),
        previousStatus: 'ACCEPTED',
        newStatus: 'PICKED_UP',
        updatedAt: updatedOrder.updatedAt,
        activity
      },
      String(updatedOrder._id)
    );

    sendSuccess(res, { order: updatedOrder, activity, tracking }, 'Order marked as picked up');
  })
);

router.post(
  '/assignments/:id/deliver',
  validateObjectId('id'),
  asyncHandler(async (req, res) => {
    const rider = await resolveRiderProfile(req.user._id);

    const updatedOrder = await Order.findOneAndUpdate(
      {
        _id: req.params.id,
        assignedRider: rider._id,
        status: 'PICKED_UP'
      },
      {
        $set: { status: 'DELIVERED', trackingCompletedAt: new Date() }
      },
      { new: true }
    )
      .populate('customer', 'name phone')
      .populate({
        path: 'assignedRider',
        populate: { path: 'user', select: 'name phone' }
      });

    if (!updatedOrder) {
      const existing = await Order.findById(req.params.id).select('status assignedRider');
      if (!existing) {
        throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');
      }
      if (!existing.assignedRider || String(existing.assignedRider) !== String(rider._id)) {
        throw new AppError('You can only complete deliveries assigned to you', 403, 'FORBIDDEN');
      }
      assertValidStatusTransition(existing.status, 'DELIVERED');
    }

    const activity = await OrderActivity.create({
      order: updatedOrder._id,
      previousStatus: 'PICKED_UP',
      newStatus: 'DELIVERED',
      updatedBy: req.user._id,
      description: `Order delivered by rider ${rider.user?.name || 'Partner'}`
    });

    broadcastOrderEvent(
      'order:statusUpdated',
      {
        orderId: String(updatedOrder._id),
        previousStatus: 'PICKED_UP',
        newStatus: 'DELIVERED',
        updatedAt: updatedOrder.updatedAt,
        trackingCompletedAt: updatedOrder.trackingCompletedAt,
        activity
      },
      String(updatedOrder._id)
    );
    stopTrackingOnDelivery({ orderId: updatedOrder._id, riderId: rider._id });

    sendSuccess(res, { order: updatedOrder, activity }, 'Order marked as delivered');
  })
);

router.post(
  '/assignments/:id/simulation/start',
  validateObjectId('id'),
  asyncHandler(async (req, res) => {
    const rider = await resolveRiderProfile(req.user._id);
    const order = await Order.findById(req.params.id).select(
      'status assignedRider pickupLocation deliveryAddress estimatedDeliveryTime'
    );
    if (!order) {
      throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');
    }
    if (!order.assignedRider || String(order.assignedRider) !== String(rider._id)) {
      throw new AppError('You can only start route simulation for your assigned orders', 403, 'FORBIDDEN');
    }
    if (!['ACCEPTED', 'PICKED_UP'].includes(order.status)) {
      throw new AppError(
        'Route simulation is only available while an order is ACCEPTED or PICKED_UP',
        400,
        'ORDER_NOT_ACTIVE'
      );
    }

    const result = await startRouteSimulation({
      order,
      rider,
      riderName: rider.user?.name || 'Delivery Partner'
    });
    if (result?.unavailable) {
      throw new AppError(result.reason || 'Road routing service unavailable', 503, 'ROUTING_UNAVAILABLE');
    }

    sendSuccess(res, { tracking: result }, 'Continuous OSRM route simulation active');
  })
);

router.post(
  '/assignments/:id/simulation/stop',
  validateObjectId('id'),
  asyncHandler(async (req, res) => {
    const rider = await resolveRiderProfile(req.user._id);
    const order = await Order.findById(req.params.id).select('assignedRider');
    if (!order) {
      throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');
    }
    if (!order.assignedRider || String(order.assignedRider) !== String(rider._id)) {
      throw new AppError('You can only stop simulation for your assigned orders', 403, 'FORBIDDEN');
    }

    const tracking = await stopRouteSimulation(order._id);
    sendSuccess(res, { tracking }, 'Route simulation stopped');
  })
);

router.post(
  '/location',
  validateBody(validateLocationBody),
  asyncHandler(async (req, res) => {
    const rider = await resolveRiderProfile(req.user._id);

    if (req.body.riderId && String(req.body.riderId) !== String(rider._id)) {
      throw new AppError('You cannot submit location for another rider', 403, 'FORBIDDEN');
    }

    const order = await Order.findById(req.body.orderId).select(
      'status assignedRider pickupLocation deliveryAddress estimatedDeliveryTime'
    );
    if (!order) {
      throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');
    }
    if (!order.assignedRider || String(order.assignedRider) !== String(rider._id)) {
      throw new AppError('You can only share location for your assigned orders', 403, 'FORBIDDEN');
    }
    if (order.status === 'DELIVERED') {
      throw new AppError(
        'Cannot share location after delivery has been completed',
        400,
        'DELIVERY_ALREADY_COMPLETED'
      );
    }
    if (!['ACCEPTED', 'PICKED_UP'].includes(order.status)) {
      throw new AppError(
        'Location sharing is only active once an assignment is accepted',
        400,
        'ORDER_NOT_ACTIVE'
      );
    }

    const result = await recordAuthoritativeLocation({
      order,
      rider,
      riderName: rider.user?.name || 'Delivery Partner',
      latitude: req.body.latitude,
      longitude: req.body.longitude,
      accuracy: typeof req.body.accuracy === 'number' ? req.body.accuracy : null,
      heading: typeof req.body.heading === 'number' ? req.body.heading : null,
      speed: typeof req.body.speed === 'number' ? req.body.speed : null,
      source: req.body.source || 'GPS',
      recordedAt: req.body.recordedAt || null,
      clientEtaSeconds: typeof req.body.etaSeconds === 'number' ? req.body.etaSeconds : null,
      clientRemainingDistanceMeters:
        typeof req.body.remainingDistanceMeters === 'number'
          ? req.body.remainingDistanceMeters
          : null
    });

    if (result.ignored) {
      return sendSuccess(res, result, 'Out-of-order location update ignored');
    }
    if (result.throttled) {
      return sendSuccess(res, result, 'Duplicate location update throttled');
    }

    sendSuccess(res, result, 'Rider location updated');
  })
);

router.get(
  '/history',
  asyncHandler(async (req, res) => {
    const rider = await resolveRiderProfile(req.user._id);
    const { status, search } = req.query;

    const filter = { assignedRider: rider._id };
    if (status && status !== 'ALL') {
      filter.status = status;
    } else if (!status) {
      filter.status = 'DELIVERED';
    }

    let orders = await Order.find(filter)
      .populate('customer', 'name phone')
      .sort({ updatedAt: -1 })
      .limit(50);

    if (search && typeof search === 'string' && search.trim()) {
      const q = search.trim().toLowerCase();
      orders = orders.filter(
        (ord) =>
          String(ord._id).toLowerCase().includes(q) ||
          (ord.deliveryAddress?.street || '').toLowerCase().includes(q) ||
          (ord.deliveryAddress?.city || '').toLowerCase().includes(q) ||
          (ord.customer?.name || '').toLowerCase().includes(q)
      );
    }

    const history = orders.map((ord) => {
      const createdMs = new Date(ord.createdAt).getTime();
      const updatedMs = new Date(ord.updatedAt).getTime();
      const durationMinutes =
        ord.status === 'DELIVERED' && Number.isFinite(createdMs) && Number.isFinite(updatedMs)
          ? Math.max(1, Math.round((updatedMs - createdMs) / 60000))
          : null;
      return {
        ...ord.toJSON(),
        durationMinutes
      };
    });

    sendSuccess(res, { orders: history }, 'Rider delivery history retrieved');
  })
);

router.get(
  '/profile',
  asyncHandler(async (req, res) => {
    const rider = await resolveRiderProfile(req.user._id);
    const completedCount = await Order.countDocuments({
      assignedRider: rider._id,
      status: 'DELIVERED'
    });

    sendSuccess(
      res,
      {
        user: sanitizeUser(req.user),
        rider,
        completedCount
      },
      'Rider profile retrieved'
    );
  })
);

router.patch(
  '/profile',
  validateBody(validateProfilePatchBody),
  asyncHandler(async (req, res) => {
    const updates = {};
    if (req.body.name !== undefined) updates.name = req.body.name.trim();
    if (req.body.phone !== undefined) updates.phone = req.body.phone.trim();

    const updatedUser = await User.findByIdAndUpdate(req.user._id, updates, {
      new: true,
      runValidators: true
    });

    sendSuccess(
      res,
      { user: sanitizeUser(updatedUser) },
      'Rider profile updated'
    );
  })
);

export default router;
