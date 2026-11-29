import { Server } from 'socket.io';
import { env } from '../config/env.js';
import { Order } from '../models/Order.js';
import { Rider } from '../models/Rider.js';
import { User } from '../models/User.js';
import { verifyAuthToken } from '../utils/jwt.js';

let ioInstance = null;

function parseCookies(cookieHeader = '') {
  const cookies = {};
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const name = part.slice(0, idx).trim();
      const val = part.slice(idx + 1).trim();
      cookies[name] = decodeURIComponent(val);
    }
  }
  return cookies;
}

export function initSocket(httpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin: env.clientUrls.length > 1 ? env.clientUrls : env.clientUrl,
      methods: ['GET', 'POST'],
      credentials: true
    }
  });

  io.use(async (socket, next) => {
    try {
      const cookies = parseCookies(socket.handshake.headers?.cookie || '');
      const token = cookies.skyppy_token || socket.handshake.auth?.token || '';
      if (!token) {
        return next(new Error('Authentication required for real-time socket'));
      }
      const payload = verifyAuthToken(token);
      const user = await User.findById(payload.sub).select('role name');
      if (!user) {
        return next(new Error('Invalid socket session'));
      }
      socket.user = { id: String(user._id), role: user.role, name: user.name };
      return next();
    } catch {
      return next(new Error('Invalid or expired socket token'));
    }
  });

  io.on('connection', (socket) => {
    socket.on('join:admin', (ack) => {
      if (socket.user?.role !== 'ADMIN') {
        ack?.({ ok: false, error: 'Admin role required' });
        return;
      }
      socket.join('admin');
      ack?.({ ok: true });
    });

    socket.on('leave:admin', () => {
      socket.leave('admin');
    });

    socket.on('join:order', async (orderId, ack) => {
      try {
        if (typeof orderId !== 'string' || !orderId.trim()) {
          ack?.({ ok: false, error: 'Invalid orderId' });
          return;
        }
        const cleanId = orderId.trim();

        if (socket.user.role === 'ADMIN') {
          socket.join(`order:${cleanId}`);
          ack?.({ ok: true });
          return;
        }

        const order = await Order.findById(cleanId).select('customer assignedRider');
        if (!order) {
          ack?.({ ok: false, error: 'Order not found' });
          return;
        }

        if (socket.user.role === 'CUSTOMER' && String(order.customer) === socket.user.id) {
          socket.join(`order:${cleanId}`);
          ack?.({ ok: true });
          return;
        }

        if (socket.user.role === 'RIDER') {
          const rider = await Rider.findOne({ user: socket.user.id }).select('_id');
          if (rider && order.assignedRider && String(order.assignedRider) === String(rider._id)) {
            socket.join(`order:${cleanId}`);
            ack?.({ ok: true });
            return;
          }
        }

        ack?.({ ok: false, error: 'Forbidden for this order room' });
      } catch {
        ack?.({ ok: false, error: 'Failed to join order room' });
      }
    });

    socket.on('leave:order', (orderId) => {
      if (typeof orderId === 'string' && orderId.trim()) {
        socket.leave(`order:${orderId.trim()}`);
      }
    });

    socket.on('disconnect', () => {
      // Socket.IO removes disconnected sockets from rooms automatically
    });
  });

  ioInstance = io;
  return io;
}

export function getIo() {
  return ioInstance;
}

export function broadcastOrderEvent(event, payload, orderId = null) {
  if (!ioInstance) return;
  ioInstance.to('admin').emit(event, payload);
  if (orderId) {
    ioInstance.to(`order:${orderId}`).emit(event, payload);
  }
}
