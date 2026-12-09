import mongoose from 'mongoose';
import { env } from './env.js';

let cached = globalThis.__mongooseConnection;
if (!cached) {
  cached = globalThis.__mongooseConnection = { conn: null, promise: null };
}

/**
 * Connect to MongoDB once and reuse the active connection across serverless invocations.
 */
export async function connectDatabase() {
  if (cached.conn && mongoose.connection.readyState === 1) {
    return cached.conn;
  }
  if (!cached.promise) {
    mongoose.set('strictQuery', true);
    cached.promise = mongoose.connect(env.MONGODB_URI).then((connection) => {
      console.log(`MongoDB connected (${mongoose.connection.name})`);
      return connection;
    });
  }
  try {
    cached.conn = await cached.promise;
  } catch (error) {
    cached.promise = null;
    throw error;
  }
  return cached.conn;
}
