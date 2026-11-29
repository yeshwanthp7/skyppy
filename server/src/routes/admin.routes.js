import mongoose from 'mongoose';
import { Router } from 'express';
import { getPickupHub } from '../config/hub.js';
import { Order, ORDER_STATUSES } from '../models/Order.js';
import { OrderActivity } from '../models/OrderActivity.js';
import { Payment } from '../models/Payment.js';
import { Rider } from '../models/Rider.js';
import { APPLICATION_STATUSES, RiderApplication } from '../models/RiderApplication.js';
import { RiderLocation } from '../models/RiderLocation.js';
import { User } from '../models/User.js';
import { authenticate, authorizeRoles } from '../middleware/auth.js';
import { validateBody, validateObjectId } from '../middleware/validate.js';
import { assignRiderAtomically } from '../services/riderAssignment.service.js';
import { getOrderTrackingSnapshot } from '../services/trackingEngine.service.js';
import { AppError, sendSuccess } from '../utils/apiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();

router.use(authenticate, authorizeRoles('ADMIN'));

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function parsePagination(query) {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(query.limit, 10) || 10));
  return { page, limit, skip: (page - 1) * limit };
}

function validateAssignRiderBody(body) {
  const errors = [];
  if (!body.riderId || !mongoose.Types.ObjectId.isValid(body.riderId)) {
    errors.push({ field: 'riderId', message: 'Valid riderId is required' });
  }
  return errors;
}

router.get(
  '/dashboard',
  asyncHandler(async (_req, res) => {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const [
      statusAgg,
      paymentOrderAgg,
      failedPaymentAgg,
      ordersPlacedToday,
      totalCustomers,
      totalRiders,
      availableRiders,
      recentOrders,
      recentActivities
    ] = await Promise.all([
      Order.aggregate([
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
            sales: { $sum: '$totalAmount' }
          }
        }
      ]),
      Order.aggregate([
        {
          $group: {
            _id: {
              method: { $ifNull: ['$paymentMethod', 'COD'] },
              status: { $ifNull: ['$paymentStatus', 'PENDING'] }
            },
            count: { $sum: 1 },
            amount: { $sum: '$totalAmount' }
          }
        }
      ]),
      Payment.aggregate([
        { $match: { status: 'FAILED' } },
        {
          $group: {
            _id: null,
            count: { $sum: 1 },
            amount: { $sum: '$amount' }
          }
        }
      ]),
      Order.countDocuments({ createdAt: { $gte: startOfToday } }),
      User.countDocuments({ role: 'CUSTOMER' }),
      Rider.countDocuments(),
      Rider.countDocuments({ availability: true }),
      Order.find({})
        .populate('customer', 'name email phone')
        .populate({
          path: 'assignedRider',
          populate: { path: 'user', select: 'name email phone' }
        })
        .sort({ createdAt: -1 })
        .limit(5),
      OrderActivity.find({})
        .populate('updatedBy', 'name email role')
        .populate('order', '_id status totalAmount')
        .sort({ timestamp: -1 })
        .limit(8)
    ]);

    const countByStatus = new Map(ORDER_STATUSES.map((s) => [s, 0]));
    let totalOrders = 0;
    let totalSales = 0;

    for (const row of statusAgg) {
      if (countByStatus.has(row._id)) {
        countByStatus.set(row._id, row.count);
      }
      totalOrders += row.count;
      totalSales += row.sales;
    }

    const pendingOrders = countByStatus.get('PLACED') || 0;
    const acceptedOrders = countByStatus.get('ACCEPTED') || 0;
    const pickedUpOrders = countByStatus.get('PICKED_UP') || 0;
    const deliveredOrders = countByStatus.get('DELIVERED') || 0;
    const activeDeliveries = acceptedOrders + pickedUpOrders;

    const statusDistribution = ORDER_STATUSES.map((status) => ({
      status,
      count: countByStatus.get(status) || 0
    }));

    let successfulDemoPaymentsCount = 0;
    let successfulDemoPaymentsTotal = 0;
    let pendingCodPaymentsCount = 0;
    let pendingCodPaymentsTotal = 0;
    let collectedCodPaymentsCount = 0;
    let collectedCodPaymentsTotal = 0;

    for (const row of paymentOrderAgg) {
      const method = row._id?.method || 'COD';
      const status = row._id?.status || 'PENDING';
      if ((method === 'UPI_DEMO' || method === 'CARD_DEMO') && status === 'PAID') {
        successfulDemoPaymentsCount += row.count;
        successfulDemoPaymentsTotal += row.amount;
      } else if (method === 'COD' && status === 'PENDING') {
        pendingCodPaymentsCount += row.count;
        pendingCodPaymentsTotal += row.amount;
      } else if (method === 'COD' && status === 'PAID') {
        collectedCodPaymentsCount += row.count;
        collectedCodPaymentsTotal += row.amount;
      }
    }

    const failedDemoPaymentsCount = failedPaymentAgg[0]?.count || 0;
    const failedDemoPaymentsTotal = Number((failedPaymentAgg[0]?.amount || 0).toFixed(2));

    const completionRate =
      totalOrders > 0 ? Number(((deliveredOrders / totalOrders) * 100).toFixed(1)) : 0;

    sendSuccess(
      res,
      {
        stats: {
          totalOrders,
          ordersPlacedToday,
          pendingOrders,
          acceptedOrders,
          pickedUpOrders,
          deliveredOrders,
          activeDeliveries,
          totalCustomers,
          availableRiders,
          totalRiders,
          totalSales: Number(totalSales.toFixed(2)),
          completionRate,
          successfulDemoPaymentsCount,
          successfulDemoPaymentsTotal: Number(successfulDemoPaymentsTotal.toFixed(2)),
          pendingCodPaymentsCount,
          pendingCodPaymentsTotal: Number(pendingCodPaymentsTotal.toFixed(2)),
          collectedCodPaymentsCount,
          collectedCodPaymentsTotal: Number(collectedCodPaymentsTotal.toFixed(2)),
          failedDemoPaymentsCount,
          failedDemoPaymentsTotal
        },
        statusDistribution,
        recentOrders,
        recentActivities
      },
      'Admin dashboard metrics retrieved'
    );
  })
);

router.get(
  '/orders',
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = parsePagination(req.query);
    const { status, search, date, sort = 'newest' } = req.query;
    const filter = {};

    if (status && status !== 'ALL') {
      if (!ORDER_STATUSES.includes(status)) {
        throw new AppError('Invalid order status filter', 400, 'INVALID_FILTER');
      }
      filter.status = status;
    }

    if (date) {
      const parsed = new Date(`${date}T00:00:00`);
      if (Number.isNaN(parsed.getTime())) {
        throw new AppError('Invalid date filter (expected YYYY-MM-DD)', 400, 'INVALID_FILTER');
      }
      const nextDay = new Date(parsed);
      nextDay.setDate(nextDay.getDate() + 1);
      filter.createdAt = { $gte: parsed, $lt: nextDay };
    }

    if (search && typeof search === 'string' && search.trim()) {
      const term = search.trim();
      const escaped = escapeRegex(term);
      const regex = new RegExp(escaped, 'i');
      const matchingUsers = await User.find({
        role: 'CUSTOMER',
        $or: [{ name: regex }, { email: regex }]
      }).select('_id');
      const customerIds = matchingUsers.map((u) => u._id);

      const orConditions = [
        { $expr: { $regexMatch: { input: { $toString: '$_id' }, regex: escaped, options: 'i' } } }
      ];
      if (mongoose.Types.ObjectId.isValid(term)) {
        orConditions.push({ _id: new mongoose.Types.ObjectId(term) });
      }
      if (customerIds.length > 0) {
        orConditions.push({ customer: { $in: customerIds } });
      }
      filter.$or = orConditions;
    }

    const sortDir = sort === 'oldest' ? 1 : -1;

    const [orders, total] = await Promise.all([
      Order.find(filter)
        .populate('customer', 'name email phone')
        .populate({
          path: 'assignedRider',
          populate: { path: 'user', select: 'name email phone' }
        })
        .sort({ createdAt: sortDir })
        .skip(skip)
        .limit(limit),
      Order.countDocuments(filter)
    ]);

    sendSuccess(
      res,
      {
        orders,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.max(1, Math.ceil(total / limit))
        }
      },
      'Admin orders retrieved'
    );
  })
);

router.get(
  '/orders/:id',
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

    const [activityHistory, riderLocations, payments] = await Promise.all([
      OrderActivity.find({ order: order._id })
        .populate('updatedBy', 'name email role')
        .sort({ timestamp: 1 }),
      RiderLocation.find({ order: order._id }).sort({ timestamp: -1 }).limit(20),
      Payment.find({ order: order._id }).sort({ createdAt: -1 })
    ]);

    const orderJson = order.toJSON();
    if (!orderJson.pickupLocation?.lat) {
      orderJson.pickupLocation = getPickupHub();
    }
    const tracking = await getOrderTrackingSnapshot(orderJson);

    sendSuccess(
      res,
      { order: orderJson, activityHistory, riderLocations, tracking, payments },
      'Admin order details retrieved'
    );
  })
);

router.post(
  '/orders/:id/assign-rider',
  validateObjectId('id'),
  validateBody(validateAssignRiderBody),
  asyncHandler(async (req, res) => {
    const result = await assignRiderAtomically({
      orderId: req.params.id,
      riderId: req.body.riderId,
      actorUserId: req.user._id
    });

    sendSuccess(res, result, 'Rider assigned successfully');
  })
);

router.get(
  '/riders',
  asyncHandler(async (req, res) => {
    const { search, availability } = req.query;
    const riderFilter = {};

    if (availability !== undefined && availability !== 'ALL') {
      if (availability !== 'true' && availability !== 'false') {
        throw new AppError('Availability filter must be true or false', 400, 'INVALID_FILTER');
      }
      riderFilter.availability = availability === 'true';
    }

    if (search && typeof search === 'string' && search.trim()) {
      const regex = new RegExp(escapeRegex(search.trim()), 'i');
      const matchedUsers = await User.find({
        role: 'RIDER',
        $or: [{ name: regex }, { email: regex }, { phone: regex }]
      }).select('_id');
      riderFilter.user = { $in: matchedUsers.map((u) => u._id) };
    }

    const [riders, activeOrders] = await Promise.all([
      Rider.find(riderFilter).populate('user', 'name email phone role').sort({ createdAt: -1 }),
      Order.find({
        assignedRider: { $ne: null },
        status: { $in: ['PLACED', 'ACCEPTED', 'PICKED_UP'] }
      })
        .select('_id status assignedRider deliveryAddress totalAmount createdAt')
        .sort({ createdAt: -1 })
    ]);

    const activeByRider = new Map();
    for (const order of activeOrders) {
      const key = String(order.assignedRider);
      if (!activeByRider.has(key)) activeByRider.set(key, []);
      activeByRider.get(key).push(order);
    }

    const enrichedRiders = riders.map((rider) => {
      const currentAssignments = activeByRider.get(String(rider._id)) || [];
      return {
        ...rider.toJSON(),
        activeDeliveriesCount: currentAssignments.length,
        currentAssignment: currentAssignments[0] || null,
        currentAssignments
      };
    });

    sendSuccess(res, { riders: enrichedRiders }, 'Riders retrieved successfully');
  })
);

router.get(
  '/riders/:id',
  validateObjectId('id'),
  asyncHandler(async (req, res) => {
    const rider = await Rider.findById(req.params.id).populate('user', 'name email phone role');
    if (!rider) {
      throw new AppError('Rider not found', 404, 'RIDER_NOT_FOUND');
    }

    const [assignedOrders, recentLocations] = await Promise.all([
      Order.find({ assignedRider: rider._id })
        .populate('customer', 'name email phone')
        .sort({ createdAt: -1 })
        .limit(20),
      RiderLocation.find({ rider: rider._id }).sort({ timestamp: -1 }).limit(20)
    ]);

    sendSuccess(res, { rider, assignedOrders, recentLocations }, 'Rider details retrieved');
  })
);

router.get(
  '/activities',
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = parsePagination(req.query);
    const { status, orderId } = req.query;
    const filter = {};

    if (status && status !== 'ALL') {
      if (!ORDER_STATUSES.includes(status)) {
        throw new AppError('Invalid status filter', 400, 'INVALID_FILTER');
      }
      filter.newStatus = status;
    }

    if (orderId && typeof orderId === 'string' && orderId.trim()) {
      const trimmed = orderId.trim();
      if (mongoose.Types.ObjectId.isValid(trimmed)) {
        filter.order = trimmed;
      } else {
        throw new AppError('Invalid orderId filter', 400, 'INVALID_FILTER');
      }
    }

    const [activities, total] = await Promise.all([
      OrderActivity.find(filter)
        .populate('updatedBy', 'name email role')
        .populate('order', '_id status totalAmount')
        .sort({ timestamp: -1 })
        .skip(skip)
        .limit(limit),
      OrderActivity.countDocuments(filter)
    ]);

    sendSuccess(
      res,
      {
        activities,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.max(1, Math.ceil(total / limit))
        }
      },
      'Admin activities retrieved'
    );
  })
);

router.get(
  '/tracking',
  asyncHandler(async (_req, res) => {
    const hub = getPickupHub();
    const [rawOrders, riders] = await Promise.all([
      Order.find({
        status: { $in: ['PLACED', 'ACCEPTED', 'PICKED_UP'] }
      })
        .populate('customer', 'name phone')
        .populate({
          path: 'assignedRider',
          populate: { path: 'user', select: 'name phone' }
        })
        .sort({ updatedAt: -1 }),
      Rider.find({})
        .populate('user', 'name phone email')
        .sort({ lastLocationUpdate: -1 })
    ]);

    const activeOrders = await Promise.all(
      rawOrders.map(async (order) => {
        const json = order.toJSON();
        if (!json.pickupLocation?.lat) {
          json.pickupLocation = hub;
        }
        const tracking = await getOrderTrackingSnapshot(json);
        return { ...json, tracking };
      })
    );

    sendSuccess(res, { activeOrders, riders, hub }, 'Active delivery tracking retrieved');
  })
);

router.get(
  '/rider-applications',
  asyncHandler(async (req, res) => {
    const { status } = req.query;
    const filter = {};

    if (status && status !== 'ALL') {
      if (!APPLICATION_STATUSES.includes(status)) {
        throw new AppError('Invalid application status filter', 400, 'INVALID_FILTER');
      }
      filter.status = status;
    }

    const applications = await RiderApplication.find(filter)
      .populate('reviewedBy', 'name email role')
      .sort({ createdAt: -1 });

    sendSuccess(res, { applications }, 'Rider applications retrieved');
  })
);

router.get(
  '/rider-applications/:id',
  validateObjectId('id'),
  asyncHandler(async (req, res) => {
    const application = await RiderApplication.findById(req.params.id).populate(
      'reviewedBy',
      'name email role'
    );
    if (!application) {
      throw new AppError('Rider application not found', 404, 'APPLICATION_NOT_FOUND');
    }
    sendSuccess(res, { application }, 'Rider application retrieved');
  })
);

router.patch(
  '/rider-applications/:id/approve',
  validateObjectId('id'),
  asyncHandler(async (req, res) => {
    // Atomic PENDING -> APPROVED transition guarantees an application cannot be approved twice.
    const application = await RiderApplication.findOneAndUpdate(
      { _id: req.params.id, status: 'PENDING' },
      {
        $set: {
          status: 'APPROVED',
          reviewedBy: req.user._id,
          reviewedAt: new Date()
        }
      },
      { new: true }
    ).select('+hashedPassword');

    if (!application) {
      const existing = await RiderApplication.findById(req.params.id).select('status');
      if (!existing) {
        throw new AppError('Rider application not found', 404, 'APPLICATION_NOT_FOUND');
      }
      throw new AppError(
        `Application has already been ${existing.status.toLowerCase()}`,
        409,
        'APPLICATION_ALREADY_REVIEWED'
      );
    }

    const existingUser = await User.findOne({ email: application.email }).select('_id');
    if (existingUser) {
      await RiderApplication.findByIdAndUpdate(application._id, {
        $set: { status: 'PENDING', reviewedBy: null, reviewedAt: null }
      });
      throw new AppError('A user account with this email already exists', 409, 'DUPLICATE_EMAIL');
    }

    const user = await User.create({
      name: application.name,
      email: application.email,
      hashedPassword: application.hashedPassword,
      role: 'RIDER',
      phone: application.phone
    });

    const rider = await Rider.create({
      user: user._id,
      availability: true,
      assignedOrders: []
    });

    application.approvedUser = user._id;
    application.approvedRider = rider._id;
    await application.save();

    const safeApplication = await RiderApplication.findById(application._id).populate(
      'reviewedBy',
      'name email role'
    );

    sendSuccess(
      res,
      { application: safeApplication, rider },
      'Delivery partner application approved'
    );
  })
);

router.patch(
  '/rider-applications/:id/reject',
  validateObjectId('id'),
  asyncHandler(async (req, res) => {
    const rejectionReason =
      typeof req.body?.rejectionReason === 'string' ? req.body.rejectionReason.trim() : '';

    const application = await RiderApplication.findOneAndUpdate(
      { _id: req.params.id, status: 'PENDING' },
      {
        $set: {
          status: 'REJECTED',
          rejectionReason,
          reviewedBy: req.user._id,
          reviewedAt: new Date()
        }
      },
      { new: true }
    ).populate('reviewedBy', 'name email role');

    if (!application) {
      const existing = await RiderApplication.findById(req.params.id).select('status');
      if (!existing) {
        throw new AppError('Rider application not found', 404, 'APPLICATION_NOT_FOUND');
      }
      throw new AppError(
        `Application has already been ${existing.status.toLowerCase()}`,
        409,
        'APPLICATION_ALREADY_REVIEWED'
      );
    }

    sendSuccess(res, { application }, 'Delivery partner application rejected');
  })
);

export default router;
