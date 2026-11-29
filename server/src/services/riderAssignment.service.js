import {
  DISPATCH_ELIGIBLE_PAYMENT_FILTER,
  Order,
  isOrderPaymentEligibleForDispatch
} from '../models/Order.js';
import { OrderActivity } from '../models/OrderActivity.js';
import { Rider } from '../models/Rider.js';
import { broadcastOrderEvent } from '../socket/index.js';
import { AppError } from '../utils/apiResponse.js';

export async function assignRiderAtomically({ orderId, riderId, actorUserId }) {
  const rider = await Rider.findById(riderId).populate('user', 'name email phone role');
  if (!rider) {
    throw new AppError('Rider not found', 404, 'RIDER_NOT_FOUND');
  }
  if (!rider.availability) {
    throw new AppError('Cannot assign an unavailable rider', 400, 'RIDER_UNAVAILABLE');
  }

  // Atomic guard ensures two concurrent claims/assignments cannot both succeed for the same order.
  const updatedOrder = await Order.findOneAndUpdate(
    {
      _id: orderId,
      assignedRider: null,
      status: { $in: ['PLACED', 'ACCEPTED'] },
      ...DISPATCH_ELIGIBLE_PAYMENT_FILTER
    },
    {
      $set: { assignedRider: rider._id }
    },
    { new: true }
  );

  if (!updatedOrder) {
    const existing = await Order.findById(orderId).select('status assignedRider paymentMethod paymentStatus');
    if (!existing) {
      throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');
    }
    if (!isOrderPaymentEligibleForDispatch(existing)) {
      throw new AppError(
        'Online demo payment must succeed before a rider can be assigned',
        400,
        'PAYMENT_REQUIRED'
      );
    }
    if (existing.assignedRider) {
      throw new AppError(
        'This order already has an assigned rider',
        409,
        'RIDER_ALREADY_ASSIGNED'
      );
    }
    throw new AppError(
      `Cannot assign rider when order is in ${existing.status} status`,
      400,
      'ORDER_NOT_ELIGIBLE'
    );
  }

  await Rider.findByIdAndUpdate(rider._id, {
    $addToSet: { assignedOrders: updatedOrder._id }
  });

  const riderName = rider.user?.name || 'Delivery Partner';
  const activity = await OrderActivity.create({
    order: updatedOrder._id,
    previousStatus: updatedOrder.status,
    newStatus: updatedOrder.status,
    updatedBy: actorUserId,
    description: `Rider assigned: ${riderName}`
  });

  const populatedOrder = await Order.findById(updatedOrder._id)
    .populate('customer', 'name email phone')
    .populate({
      path: 'assignedRider',
      populate: { path: 'user', select: 'name email phone' }
    });

  broadcastOrderEvent(
    'order:riderAssigned',
    {
      orderId: String(updatedOrder._id),
      assignedRider: populatedOrder.assignedRider,
      activity
    },
    String(updatedOrder._id)
  );

  return { order: populatedOrder, activity };
}
