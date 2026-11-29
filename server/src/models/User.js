import mongoose from 'mongoose';

export const USER_ROLES = ['CUSTOMER', 'ADMIN', 'RIDER'];

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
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
    hashedPassword: {
      type: String,
      required: [true, 'Password hash is required'],
      select: false
    },
    role: {
      type: String,
      enum: {
        values: USER_ROLES,
        message: 'Role must be CUSTOMER, ADMIN, or RIDER'
      },
      default: 'CUSTOMER',
      required: true
    },
    phone: {
      type: String,
      required: [true, 'Phone number is required'],
      trim: true,
      minlength: [7, 'Phone number must be at least 7 characters'],
      maxlength: [20, 'Phone number must not exceed 20 characters']
    },
    savedAddress: {
      street: { type: String, trim: true, default: '' },
      city: { type: String, trim: true, default: '' },
      postalCode: { type: String, trim: true, default: '' },
      instructions: { type: String, trim: true, default: '' },
      formattedAddress: { type: String, trim: true, default: '' },
      locationConfirmed: { type: Boolean, default: false },
      coordinates: {
        lat: { type: Number, min: -90, max: 90, default: null },
        lng: { type: Number, min: -180, max: 180, default: null }
      }
    }
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    toJSON: {
      transform(_doc, ret) {
        delete ret.hashedPassword;
        delete ret.__v;
        return ret;
      }
    },
    toObject: {
      transform(_doc, ret) {
        delete ret.hashedPassword;
        delete ret.__v;
        return ret;
      }
    }
  }
);

userSchema.index({ role: 1 });

export const User = mongoose.model('User', userSchema);
