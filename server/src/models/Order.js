import mongoose from 'mongoose';

export const ORDER_STATUSES = ['PLACED', 'ACCEPTED', 'PICKED_UP', 'DELIVERED'];
export const ORDER_PAYMENT_METHODS = ['UPI_DEMO', 'CARD_DEMO', 'COD'];
export const ORDER_PAYMENT_STATUSES = ['PENDING', 'PAID', 'FAILED', 'REFUNDED'];

export const DISPATCH_ELIGIBLE_PAYMENT_FILTER = {
  $or: [
    { paymentMethod: 'COD' },
    { paymentMethod: { $exists: false } },
    { paymentStatus: 'PAID' }
  ]
};

export function isOrderPaymentEligibleForDispatch(order) {
  if (!order) return false;
  return !order.paymentMethod || order.paymentMethod === 'COD' || order.paymentStatus === 'PAID';
}

const orderItemSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true
    },
    name: {
      type: String,
      required: true,
      trim: true
    },
    price: {
      type: Number,
      required: true,
      min: 0
    },
    quantity: {
      type: Number,
      required: true,
      min: [1, 'Quantity must be at least 1']
    }
  },
  { _id: false }
);

const deliveryAddressSchema = new mongoose.Schema(
  {
    street: {
      type: String,
      required: [true, 'Delivery street address is required'],
      trim: true
    },
    city: {
      type: String,
      required: [true, 'Delivery city is required'],
      trim: true
    },
    postalCode: {
      type: String,
      required: [true, 'Postal code is required'],
      trim: true
    },
    instructions: {
      type: String,
      trim: true,
      default: ''
    },
    coordinates: {
      lat: { type: Number, min: -90, max: 90 },
      lng: { type: Number, min: -180, max: 180 }
    },
    formattedAddress: {
      type: String,
      trim: true,
      default: ''
    },
    locationConfirmed: {
      type: Boolean,
      default: false
    }
  },
  { _id: false }
);

const pickupLocationSchema = new mongoose.Schema(
  {
    name: { type: String, trim: true, default: '' },
    address: { type: String, trim: true, default: '' },
    lat: { type: Number, min: -90, max: 90 },
    lng: { type: Number, min: -180, max: 180 }
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Customer reference is required']
    },
    items: {
      type: [orderItemSchema],
      validate: {
        validator: (value) => Array.isArray(value) && value.length > 0,
        message: 'Order must contain at least one item'
      }
    },
    deliveryAddress: {
      type: deliveryAddressSchema,
      required: [true, 'Delivery address is required']
    },
    totalAmount: {
      type: Number,
      required: true,
      min: [0, 'Total amount cannot be negative']
    },
    status: {
      type: String,
      enum: {
        values: ORDER_STATUSES,
        message: 'Status must be PLACED, ACCEPTED, PICKED_UP, or DELIVERED'
      },
      default: 'PLACED',
      required: true
    },
    assignedRider: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Rider',
      default: null
    },
    estimatedDeliveryTime: {
      type: Date,
      default: null
    },
    pickupLocation: {
      type: pickupLocationSchema,
      default: undefined
    },
    trackingCompletedAt: {
      type: Date,
      default: null
    },
    routeSummary: {
      distanceMeters: { type: Number, min: 0, default: null },
      durationSeconds: { type: Number, min: 0, default: null },
      provider: { type: String, trim: true, default: '' },
      updatedAt: { type: Date, default: null }
    },
    paymentMethod: {
      type: String,
      enum: {
        values: ORDER_PAYMENT_METHODS,
        message: 'Payment method must be UPI_DEMO, CARD_DEMO, or COD'
      },
      default: 'COD',
      required: true
    },
    paymentStatus: {
      type: String,
      enum: {
        values: ORDER_PAYMENT_STATUSES,
        message: 'Payment status must be PENDING, PAID, FAILED, or REFUNDED'
      },
      default: 'PENDING',
      required: true
    },
    paymentTransactionId: {
      type: String,
      trim: true,
      default: null
    },
    paidAt: {
      type: Date,
      default: null
    },
    isSimulatedPayment: {
      type: Boolean,
      default: true
    }
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      }
    }
  }
);

orderSchema.index({ customer: 1, createdAt: -1 });
orderSchema.index({ status: 1, createdAt: -1 });
orderSchema.index({ assignedRider: 1, status: 1 });

export const Order = mongoose.model('Order', orderSchema);
