import mongoose from 'mongoose';

export const APPLICATION_STATUSES = ['PENDING', 'APPROVED', 'REJECTED'];
export const VEHICLE_TYPES = ['BICYCLE', 'BIKE', 'SCOOTER'];

const riderApplicationSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Full name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters'],
      maxlength: [100, 'Name must not exceed 100 characters']
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Please provide a valid email address']
    },
    phone: {
      type: String,
      required: [true, 'Phone number is required'],
      trim: true,
      minlength: [7, 'Phone number must be at least 7 characters'],
      maxlength: [20, 'Phone number must not exceed 20 characters']
    },
    hashedPassword: {
      type: String,
      required: [true, 'Password hash is required'],
      select: false
    },
    address: {
      type: String,
      required: [true, 'Residential address is required'],
      trim: true,
      maxlength: [300, 'Address must not exceed 300 characters']
    },
    city: {
      type: String,
      required: [true, 'City is required'],
      trim: true,
      maxlength: [100, 'City must not exceed 100 characters']
    },
    vehicleType: {
      type: String,
      enum: {
        values: VEHICLE_TYPES,
        message: 'Vehicle type must be BICYCLE, BIKE, or SCOOTER'
      },
      required: [true, 'Vehicle type is required']
    },
    vehicleRegistrationNumber: {
      type: String,
      trim: true,
      uppercase: true,
      default: ''
    },
    status: {
      type: String,
      enum: APPLICATION_STATUSES,
      default: 'PENDING',
      required: true
    },
    rejectionReason: {
      type: String,
      trim: true,
      default: ''
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    reviewedAt: {
      type: Date,
      default: null
    },
    approvedUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    approvedRider: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Rider',
      default: null
    }
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.hashedPassword;
        delete ret.__v;
        return ret;
      }
    }
  }
);

riderApplicationSchema.index({ status: 1, createdAt: -1 });

export const RiderApplication = mongoose.model('RiderApplication', riderApplicationSchema);
