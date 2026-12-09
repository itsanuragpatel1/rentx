import app from '../src/app.js';
import { env } from '../src/config/env.js';
import { connectDatabase } from '../src/config/database.js';

if (env.NODE_ENV === 'production' && env.JWT_SECRET === 'local-development-secret-change-before-deploy') {
  throw new Error('Set a unique JWT_SECRET before starting in production.');
}

/**
 * Vercel serverless entrypoint: ensures MongoDB is connected before delegating to Express.
 */
export default async function handler(req, res) {
  try {
    await connectDatabase();
  } catch (error) {
    console.error('Database connection failed:', error);
    return res.status(500).json({ error: 'Database connection failed.' });
  }
  return app(req, res);
}
