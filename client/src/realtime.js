import { io } from 'socket.io-client';

function getSocketOrigin() {
  const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:4000/api';
  try {
    return new URL(apiUrl).origin;
  } catch {
    return window.location.origin;
  }
}

/**
 * Create an authenticated Socket.IO client with automatic reconnection.
 */
export function createRealtimeSocket(token) {
  return io(getSocketOrigin(), {
    auth: { token },
    autoConnect: true,
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 8000,
    transports: ['websocket', 'polling']
  });
}
