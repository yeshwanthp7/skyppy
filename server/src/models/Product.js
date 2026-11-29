import mongoose from 'mongoose';

export const PRODUCT_CATEGORIES = ['FOOD', 'MEDICINE'];

const productSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Product name is required'],
      trim: true,
      minlength: [2, 'Product name must be at least 2 characters'],
      maxlength: [120, 'Product name must not exceed 120 characters']
    },
    description: {
      type: String,
      required: [true, 'Product description is required'],
      trim: true,
      maxlength: [1000, 'Product description must not exceed 1000 characters']
    },
    category: {
      type: String,
      enum: {
        values: PRODUCT_CATEGORIES,
        message: 'Category must be FOOD or MEDICINE'
      },
      required: [true, 'Category is required']
    },
    price: {
      type: Number,
      required: [true, 'Price is required'],
      min: [0.01, 'Price must be greater than zero']
    },
    image: {
      type: String,
      trim: true,
      default: ''
    },
    availability: {
      type: Boolean,
      default: true
    }
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      }
    }
  }
);

productSchema.index({ category: 1, availability: 1 });
productSchema.index({ name: 'text', description: 'text' });

export const Product = mongoose.model('Product', productSchema);
