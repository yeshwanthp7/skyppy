import mongoose from 'mongoose';
import { env } from './env.js';

const READY_STATE_LABELS = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting'
};

export async function connectDatabase(uri = env.mongoUri) {
  if (!uri) {
    throw new Error('MONGODB_URI is not configured in server/.env');
  }

  await mongoose.connect(uri, {
    dbName: env.dbName,
    serverSelectionTimeoutMS: 5000
  });

  return mongoose.connection;
}

export function getDbStatus() {
  const readyState = mongoose.connection.readyState;
  return {
    connected: readyState === 1,
    readyState,
    state: READY_STATE_LABELS[readyState] || 'unknown',
    dbName: env.dbName
  };
}
