import mongoose from 'mongoose';
import { env } from './env.js';

let mongoConnected = false;
let connectPromise = null;

export async function connectDatabase() {
  if (isMongoConnected()) {
    return true;
  }

  if (!env.mongoUri) {
    console.log('[DB] No MONGO_URI configured — using secure persistent local JSON store (src/data/db.json).');
    mongoConnected = false;
    return false;
  }

  if (connectPromise) {
    return connectPromise;
  }

  connectPromise = (async () => {
    try {
      mongoose.set('strictQuery', true);
      await mongoose.connect(env.mongoUri, {
        serverSelectionTimeoutMS: 10000,
      });
      mongoConnected = true;
      console.log('[DB] Connected to MongoDB successfully.');
      return true;
    } catch (err) {
      console.warn(`[DB] MongoDB unavailable (${err.message}). Falling back to local JSON store.`);
      mongoConnected = false;
      return false;
    } finally {
      connectPromise = null;
    }
  })();

  return connectPromise;
}

export function isMongoConnected() {
  return mongoConnected && mongoose.connection.readyState === 1;
}

export async function disconnectDatabase() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
    mongoConnected = false;
  }
}
