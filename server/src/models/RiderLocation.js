import mongoose from 'mongoose';

const riderLocationSchema = new mongoose.Schema(
  {
    rider: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Rider',
      required: true
    },
    order: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Order',
      required: true
    },
    latitude: {
      type: Number,
      required: true,
      min: -90,
      max: 90
    },
    longitude: {
      type: Number,
      required: true,
      min: -180,
      max: 180
    },
    accuracy: {
      type: Number,
      min: 0,
      default: null
    },
    heading: {
      type: Number,
      min: 0,
      max: 360,
      default: null
    },
    speed: {
      type: Number,
      min: 0,
      default: null
    },
    source: {
      type: String,
      enum: ['GPS', 'SIMULATED'],
      default: 'GPS'
    },
    recordedAt: {
      type: Date,
      default: Date.now
    },
    timestamp: {
      type: Date,
      default: Date.now,
      required: true
    }
  },
  {
    versionKey: false
  }
);

riderLocationSchema.index({ order: 1, timestamp: -1 });
riderLocationSchema.index({ rider: 1, timestamp: -1 });

export const RiderLocation = mongoose.model('RiderLocation', riderLocationSchema);
