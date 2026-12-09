import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import authRoutes from './routes/auth.js';
import listingRoutes from './routes/listings.js';
import bookingRoutes from './routes/bookings.js';
import uploadRoutes from './routes/uploads.js';
import adminRoutes from './routes/admin.js';
import notificationRoutes from './routes/notifications.js';
import supportRoutes from './routes/support.js';
import { env } from './config/env.js';
import { errorHandler, notFound } from './middleware/errors.js';

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(helmet());
const localDevelopmentOrigins = new Set(['http://localhost:5173', 'http://127.0.0.1:5173']);
app.use(cors({
  origin(origin, callback) {
    const isAllowed = !origin
      || origin === env.CLIENT_URL
      || (env.NODE_ENV === 'development' && localDevelopmentOrigins.has(origin));
    callback(null, isAllowed);
  },
  credentials: true
}));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false, limit: '1mb' }));
app.get('/', (_req, res) => res.json({ status: 'ok', service: 'rental-marketplace-api' }));
app.get('/api/health', (_req, res) => res.json({ status: 'ok', service: 'rental-marketplace-api' }));
app.use('/api/auth', rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false }), authRoutes);
app.use('/api/listings', listingRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/uploads', uploadRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/support', supportRoutes);
app.use(notFound);
app.use(errorHandler);

export default app;
