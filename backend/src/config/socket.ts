import { Server as HttpServer } from 'http';
import { Server as SocketIOServer, Socket } from 'socket.io';
import { verifyAccessToken } from '../utils/jwt';
import { Admin } from '../models/Admin';
import { Retailer } from '../models/Retailer';

let io: SocketIOServer | null = null;

export function initSocketServer(httpServer: HttpServer): SocketIOServer {
  io = new SocketIOServer(httpServer, {
    cors: {
      origin: '*',
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
      credentials: true,
    },
  });

  io.use(async (socket: Socket, next) => {
    try {
      const rawToken =
        (socket.handshake.auth?.token as string | undefined) ||
        socket.handshake.headers.authorization?.replace(/^Bearer\s+/i, '');

      if (!rawToken) {
        return next(new Error('Authentication token required'));
      }

      const payload = verifyAccessToken(rawToken.trim());

      if (payload.role === 'ADMIN') {
        const admin = await Admin.findById(payload.sub);
        if (!admin || !admin.isActive) {
          return next(new Error('Admin account inactive'));
        }
        socket.data.role = 'ADMIN';
        socket.data.userId = admin._id.toString();
        return next();
      }

      if (payload.role === 'RETAILER') {
        const retailer = await Retailer.findById(payload.sub);
        if (!retailer) {
          return next(new Error('Retailer not found'));
        }
        socket.data.role = 'RETAILER';
        socket.data.userId = retailer._id.toString();
        socket.data.retailerStatus = retailer.status;
        return next();
      }

      return next(new Error('Invalid role'));
    } catch {
      return next(new Error('Invalid or expired token'));
    }
  });

  io.on('connection', (socket: Socket) => {
    if (socket.data.role === 'ADMIN') {
      socket.join('admins');
      socket.join('approved-retailers');
    } else if (socket.data.role === 'RETAILER') {
      socket.join(`retailer:${socket.data.userId}`);
      if (socket.data.retailerStatus === 'APPROVED') {
        socket.join('approved-retailers');
      }
    }
  });

  return io;
}

export function getSocketServer(): SocketIOServer | null {
  return io;
}

export function emitProductCreated(product: unknown): void {
  if (!io) return;
  io.to('approved-retailers').to('admins').emit('product:created', { product });
}

export function emitProductUpdated(product: unknown): void {
  if (!io) return;
  io.to('approved-retailers').to('admins').emit('product:updated', { product });
}

export function emitProductDeleted(productId: string): void {
  if (!io) return;
  io.to('approved-retailers').to('admins').emit('product:deleted', { productId });
}

export function emitProductsCleared(): void {
  if (!io) return;
  io.to('approved-retailers').to('admins').emit('products:cleared');
}

export function emitCategoryUpdated(category: unknown): void {
  if (!io) return;
  io.to('approved-retailers').to('admins').emit('category:updated', { category });
}

export function emitSchemeUpdated(scheme: unknown): void {
  if (!io) return;
  io.to('approved-retailers').to('admins').emit('scheme:updated', { scheme });
}
