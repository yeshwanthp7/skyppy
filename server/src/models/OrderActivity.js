import mongoose from 'mongoose';
import { ORDER_STATUSES } from './Order.js';

const orderActivitySchema = new mongoose.Schema(
  {
    order: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Order',
      required: true
    },
    previousStatus: {
      type: String,
      enum: [null, ...ORDER_STATUSES],
      default: null
    },
    newStatus: {
      type: String,
      enum: ORDER_STATUSES,
      required: true
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    timestamp: {
      type: Date,
      default: Date.now,
      required: true
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 300
    }
  },
  {
    versionKey: false
  }
);

orderActivitySchema.index({ order: 1, timestamp: 1 });
orderActivitySchema.index({ timestamp: -1 });

export const OrderActivity = mongoose.model('OrderActivity', orderActivitySchema);
