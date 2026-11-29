import mongoose from 'mongoose';
import { connectDatabase } from '../config/db.js';
import { env } from '../config/env.js';
import { seedDatabase } from './seedData.js';

async function runSeed() {
  try {
    await connectDatabase(env.mongoUri);
    const summary = await seedDatabase();
    console.log('Seed completed:', summary);
  } catch (error) {
    console.error('Seed failed:', error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

runSeed();
