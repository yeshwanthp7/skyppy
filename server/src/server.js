import http from 'node:http';
import mongoose from 'mongoose';
import { createApp } from './app.js';
import { connectDatabase } from './config/db.js';
import { env } from './config/env.js';
import { clearAllTrackingSessions } from './services/trackingEngine.service.js';
import { initSocket } from './socket/index.js';

async function startServer() {
  const app = createApp();
  const server = http.createServer(app);
  const io = initSocket(server);
  app.set('io', io);

  // Bind HTTP & Socket.IO immediately so Vite/Nginx proxy never sees ECONNREFUSED while Atlas connects
  server.listen(env.port, () => {
    console.log(`Skyppy Track API listening on http://localhost:${env.port}`);
    console.log('Socket.IO server initialized');
  });

  if (env.mongoUri) {
    try {
      await connectDatabase(env.mongoUri);
      console.log(`Connected to MongoDB database "${env.dbName}"`);
    } catch (error) {
      console.error(`MongoDB connection failed: ${error.message}`);
    }
  } else {
    console.warn('MONGODB_URI is not set in server/.env; starting API without an active DB connection');
  }

  let shuttingDown = false;
  async function shutdown(signal) {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[Shutdown] Received ${signal}, closing HTTP, Socket.IO, tracking engine, and DB...`);

    const forceTimer = setTimeout(() => {
      console.error('[Shutdown] Timed out waiting for connections to close, forcing exit.');
      process.exit(1);
    }, 10000);
    forceTimer.unref();

    clearAllTrackingSessions();

    try {
      await new Promise((resolve) => io.close(resolve));
      await new Promise((resolve) => server.close(resolve));
      if (mongoose.connection.readyState !== 0) {
        await mongoose.disconnect();
      }
      clearTimeout(forceTimer);
      console.log('[Shutdown] Clean shutdown complete.');
      process.exit(0);
    } catch (err) {
      console.error('[Shutdown] Error during shutdown:', err.message);
      process.exit(1);
    }
  }

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

startServer();
