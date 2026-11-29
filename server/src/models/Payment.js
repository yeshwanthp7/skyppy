import mongoose from 'mongoose';

export const PAYMENT_METHODS = ['UPI_DEMO', 'CARD_DEMO', 'COD'];
export const PAYMENT_STATUSES = ['PENDING', 'SUCCESS', 'FAILED', 'REFUNDED'];
export const UPI_DEMO_PROVIDERS = ['GOOGLE_PAY', 'PHONEPE', 'PAYTM'];
export const CARD_DEMO_TYPES = ['DEBIT_CARD', 'CREDIT_CARD'];

const paymentSchema = new mongoose.Schema(
  {
    order: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Order',
      required: [true, 'Order reference is required']
    },
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Customer reference is required']
    },
    amount: {
      type: Number,
      required: true,
      min: [0, 'Payment amount cannot be negative']
    },
    currency: {
      type: String,
      default: 'USD',
      trim: true
    },
    method: {
      type: String,
      enum: {
        values: PAYMENT_METHODS,
        message: 'Payment method must be UPI_DEMO, CARD_DEMO, or COD'
      },
      required: true
    },
    providerLabel: {
      type: String,
      trim: true,
      default: ''
    },
    status: {
      type: String,
      enum: {
        values: PAYMENT_STATUSES,
        message: 'Payment status must be PENDING, SUCCESS, FAILED, or REFUNDED'
      },
      default: 'PENDING',
      required: true
    },
    transactionId: {
      type: String,
      required: true,
      unique: true,
      trim: true
    },
    idempotencyKey: {
      type: String,
      trim: true,
      default: null
    },
    isSimulated: {
      type: Boolean,
      default: true,
      required: true
    },
    failureReason: {
      type: String,
      trim: true,
      default: ''
    },
    collectedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    processedAt: {
      type: Date,
      default: null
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

paymentSchema.index({ order: 1, createdAt: -1 });
paymentSchema.index({ customer: 1, createdAt: -1 });
paymentSchema.index({ status: 1, method: 1 });
paymentSchema.index(
  { order: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $type: 'string' } }
  }
);

export const Payment = mongoose.model('Payment', paymentSchema);
