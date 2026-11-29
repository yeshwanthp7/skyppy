import mongoose from 'mongoose';

const riderSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User reference is required'],
      unique: true
    },
    availability: {
      type: Boolean,
      default: true
    },
    currentLocation: {
      lat: { type: Number, min: -90, max: 90, default: null },
      lng: { type: Number, min: -180, max: 180, default: null }
    },
    assignedOrders: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Order'
      }
    ],
    lastLocationUpdate: {
      type: Date,
      default: null
    },
    locationTelemetry: {
      accuracy: { type: Number, min: 0, default: null },
      heading: { type: Number, min: 0, max: 360, default: null },
      speed: { type: Number, min: 0, default: null },
      source: { type: String, enum: ['GPS', 'SIMULATED'], default: 'GPS' }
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

riderSchema.index({ availability: 1 });

export const Rider = mongoose.model('Rider', riderSchema);
