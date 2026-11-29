import { Router } from 'express';
import { Product, PRODUCT_CATEGORIES } from '../models/Product.js';
import { authenticate, authorizeRoles } from '../middleware/auth.js';
import { validateBody, validateObjectId } from '../middleware/validate.js';
import { AppError, sendSuccess } from '../utils/apiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();

function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function validateCreateProduct(body) {
  const errors = [];
  if (!body.name || typeof body.name !== 'string' || body.name.trim().length < 2) {
    errors.push({ field: 'name', message: 'Product name must be at least 2 characters' });
  }
  if (!body.description || typeof body.description !== 'string' || !body.description.trim()) {
    errors.push({ field: 'description', message: 'Product description is required' });
  }
  if (!PRODUCT_CATEGORIES.includes(body.category)) {
    errors.push({ field: 'category', message: 'Category must be FOOD or MEDICINE' });
  }
  if (typeof body.price !== 'number' || Number.isNaN(body.price) || body.price <= 0) {
    errors.push({ field: 'price', message: 'Price must be a positive number' });
  }
  if (body.availability !== undefined && typeof body.availability !== 'boolean') {
    errors.push({ field: 'availability', message: 'Availability must be a boolean' });
  }
  return errors;
}

function validateUpdateProduct(body) {
  const errors = [];
  const allowedFields = ['name', 'description', 'category', 'price', 'image', 'availability'];
  const keys = Object.keys(body || {});

  if (keys.length === 0) {
    errors.push({ field: 'body', message: 'At least one field must be provided to update' });
    return errors;
  }

  for (const key of keys) {
    if (!allowedFields.includes(key)) {
      errors.push({ field: key, message: `Field "${key}" is not allowed` });
    }
  }

  if (body.name !== undefined && (typeof body.name !== 'string' || body.name.trim().length < 2)) {
    errors.push({ field: 'name', message: 'Product name must be at least 2 characters' });
  }
  if (body.description !== undefined && (typeof body.description !== 'string' || !body.description.trim())) {
    errors.push({ field: 'description', message: 'Product description cannot be empty' });
  }
  if (body.category !== undefined && !PRODUCT_CATEGORIES.includes(body.category)) {
    errors.push({ field: 'category', message: 'Category must be FOOD or MEDICINE' });
  }
  if (body.price !== undefined && (typeof body.price !== 'number' || Number.isNaN(body.price) || body.price <= 0)) {
    errors.push({ field: 'price', message: 'Price must be a positive number' });
  }
  if (body.availability !== undefined && typeof body.availability !== 'boolean') {
    errors.push({ field: 'availability', message: 'Availability must be a boolean' });
  }

  return errors;
}

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { category, availability, search } = req.query;
    const filter = {};

    if (category) {
      if (!PRODUCT_CATEGORIES.includes(category)) {
        throw new AppError('Category filter must be FOOD or MEDICINE', 400, 'INVALID_FILTER');
      }
      filter.category = category;
    }

    if (availability !== undefined) {
      if (availability !== 'true' && availability !== 'false') {
        throw new AppError('Availability filter must be true or false', 400, 'INVALID_FILTER');
      }
      filter.availability = availability === 'true';
    }

    if (search && typeof search === 'string' && search.trim()) {
      const regex = new RegExp(escapeRegex(search.trim()), 'i');
      filter.$or = [{ name: regex }, { description: regex }];
    }

    const products = await Product.find(filter).sort({ createdAt: -1 });
    sendSuccess(res, { products }, 'Products retrieved successfully');
  })
);

router.get(
  '/:id',
  validateObjectId('id'),
  asyncHandler(async (req, res) => {
    const product = await Product.findById(req.params.id);
    if (!product) {
      throw new AppError('Product not found', 404, 'PRODUCT_NOT_FOUND');
    }
    sendSuccess(res, { product }, 'Product retrieved successfully');
  })
);

router.post(
  '/',
  authenticate,
  authorizeRoles('ADMIN'),
  validateBody(validateCreateProduct),
  asyncHandler(async (req, res) => {
    const product = await Product.create({
      name: req.body.name.trim(),
      description: req.body.description.trim(),
      category: req.body.category,
      price: req.body.price,
      image: typeof req.body.image === 'string' ? req.body.image.trim() : '',
      availability: req.body.availability ?? true
    });

    sendSuccess(res, { product }, 'Product created successfully', 201);
  })
);

router.patch(
  '/:id',
  authenticate,
  authorizeRoles('ADMIN'),
  validateObjectId('id'),
  validateBody(validateUpdateProduct),
  asyncHandler(async (req, res) => {
    const updates = {};
    for (const field of ['name', 'description', 'category', 'price', 'image', 'availability']) {
      if (req.body[field] !== undefined) {
        updates[field] = typeof req.body[field] === 'string' ? req.body[field].trim() : req.body[field];
      }
    }

    const product = await Product.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true
    });
    if (!product) {
      throw new AppError('Product not found', 404, 'PRODUCT_NOT_FOUND');
    }

    sendSuccess(res, { product }, 'Product updated successfully');
  })
);

router.delete(
  '/:id',
  authenticate,
  authorizeRoles('ADMIN'),
  validateObjectId('id'),
  asyncHandler(async (req, res) => {
    const product = await Product.findByIdAndDelete(req.params.id);
    if (!product) {
      throw new AppError('Product not found', 404, 'PRODUCT_NOT_FOUND');
    }

    sendSuccess(res, { deletedId: req.params.id }, 'Product deleted successfully');
  })
);

export default router;
