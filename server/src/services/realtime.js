import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';

let io = null;
const localDevelopmentOrigins = new Set(['http://localhost:5173', 'http://127.0.0.1:5173']);

export function initRealtime(httpServer) {
  io = new Server(httpServer, {
    cors: {
      origin(origin, callback) {
        const isAllowed = !origin
          || origin === env.CLIENT_URL
          || (env.NODE_ENV === 'development' && localDevelopmentOrigins.has(origin));
        callback(null, isAllowed);
      },
      credentials: true
    }
  });

  io.use(async (socket, next) => {
    try {
      const authHeader = socket.handshake.headers?.authorization || '';
      const rawToken = socket.handshake.auth?.token || (authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '');
      if (!rawToken) return next(new Error('Authentication required.'));
      const payload = jwt.verify(rawToken, env.JWT_SECRET, { algorithms: ['HS256'] });
      const user = await User.findById(payload.sub).select('_id roles disabledAt');
      if (!user || user.disabledAt) return next(new Error('Unauthorized.'));
      socket.userId = String(user._id);
      socket.userRoles = user.roles || [];
      return next();
    } catch {
      return next(new Error('Invalid session.'));
    }
  });

  io.on('connection', (socket) => {
    socket.join(`user:${socket.userId}`);
    if (socket.userRoles.includes('admin')) {
      socket.join('admins');
    }
  });

  return io;
}

/**
 * Broadcast confirmed backend booking changes to both participants (and admins).
 */
export function emitBookingUpdate(booking, event = 'booking:updated', extra = {}) {
  if (!io || !booking) return;
  const bookingId = String(booking._id || booking.id);
  const renterId = String(booking.renter?._id || booking.renter || '');
  const ownerId = String(booking.owner?._id || booking.owner || '');
  const payload = {
    bookingId,
    status: booking.status,
    event,
    ...extra
  };
  if (renterId) io.to(`user:${renterId}`).emit('booking:updated', payload);
  if (ownerId && ownerId !== renterId) io.to(`user:${ownerId}`).emit('booking:updated', payload);
  io.to('admins').emit('booking:updated', payload);
}
