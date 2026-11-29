import express from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/env.js';
import adminRoutes from './routes/admin.routes.js';
import authRoutes from './routes/auth.routes.js';
import healthRoutes from './routes/health.routes.js';
import navigationRoutes from './routes/navigation.routes.js';
import orderRoutes from './routes/order.routes.js';
import paymentRoutes from './routes/payment.routes.js';
import productRoutes from './routes/product.routes.js';
import riderRoutes from './routes/rider.routes.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { requireDatabase } from './middleware/requireDb.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(helmet());
  app.use(
    cors({
      origin: env.clientUrls.length > 1 ? env.clientUrls : env.clientUrl,
      credentials: true
    })
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  app.use('/api/health', healthRoutes);
  app.use('/api/auth', requireDatabase, authRoutes);
  app.use('/api/products', requireDatabase, productRoutes);
  app.use('/api/orders', requireDatabase, orderRoutes);
  app.use('/api/payments', requireDatabase, paymentRoutes);
  app.use('/api/admin', requireDatabase, adminRoutes);
  app.use('/api/rider', requireDatabase, riderRoutes);
  app.use('/api/navigation', requireDatabase, navigationRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
