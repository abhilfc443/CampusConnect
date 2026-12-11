import { Server as HttpServer } from 'http';
import { Server as SocketIOServer, Socket } from 'socket.io';
import { AccountStatus } from '@prisma/client';
import { env } from '../config/env';
import { prisma } from '../config/prisma';
import { verifyAccessToken } from '../utils/crypto';
import { logger } from '../utils/logger';
import {
  getOnlineUserIds,
  registerOnlineSocket,
  setSocketIO,
  unregisterOnlineSocket,
} from './io';

function parseCookie(cookieHeader: string | undefined, name: string): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return null;
}

export function initSocketServer(httpServer: HttpServer) {
  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: env.FRONTEND_URL,
      credentials: true,
    },
  });

  setSocketIO(io);

  io.use(async (socket, next) => {
    try {
      const authToken =
        (typeof socket.handshake.auth?.token === 'string' && socket.handshake.auth.token) ||
        parseCookie(socket.handshake.headers.cookie, 'cc_access_token');

      if (!authToken) {
        return next(new Error('Authentication required'));
      }

      const payload = verifyAccessToken(authToken);
      const user = await prisma.user.findUnique({
        where: { id: payload.sub },
        select: { id: true, fullName: true, role: true, status: true },
      });

      if (!user || user.status !== AccountStatus.ACTIVE) {
        return next(new Error('Account inactive or not found'));
      }

      socket.data.user = user;
      return next();
    } catch {
      return next(new Error('Invalid authentication token'));
    }
  });

  io.on('connection', async (socket: Socket) => {
    const user = socket.data.user as { id: string; fullName: string; role: string };
    socket.join(`user:${user.id}`);
    registerOnlineSocket(user.id, socket.id);

    // Join all authorized conversation rooms automatically
    const memberships = await prisma.conversationMember.findMany({
      where: { userId: user.id },
      select: { conversationId: true },
    });
    for (const m of memberships) {
      socket.join(`conv:${m.conversationId}`);
    }

    io.emit('presence:update', { onlineUserIds: getOnlineUserIds() });

    socket.on('conversation:join', async (conversationId: string, cb?: (res: { ok: boolean; error?: string }) => void) => {
      try {
        if (typeof conversationId !== 'string') {
          cb?.({ ok: false, error: 'Invalid conversation ID' });
          return;
        }
        const member = await prisma.conversationMember.findUnique({
          where: { conversationId_userId: { conversationId, userId: user.id } },
        });
        if (!member) {
          cb?.({ ok: false, error: 'Forbidden' });
          return;
        }
        socket.join(`conv:${conversationId}`);
        cb?.({ ok: true });
      } catch {
        cb?.({ ok: false, error: 'Join failed' });
      }
    });

    socket.on('typing:start', async (conversationId: string) => {
      if (typeof conversationId !== 'string') return;
      const member = await prisma.conversationMember.findUnique({
        where: { conversationId_userId: { conversationId, userId: user.id } },
      });
      if (!member) return;
      socket.to(`conv:${conversationId}`).emit('typing:update', {
        conversationId,
        userId: user.id,
        fullName: user.fullName,
        isTyping: true,
      });
    });

    socket.on('typing:stop', async (conversationId: string) => {
      if (typeof conversationId !== 'string') return;
      socket.to(`conv:${conversationId}`).emit('typing:update', {
        conversationId,
        userId: user.id,
        fullName: user.fullName,
        isTyping: false,
      });
    });

    socket.on('disconnect', () => {
      const wentOffline = unregisterOnlineSocket(user.id, socket.id);
      if (wentOffline) {
        io.emit('presence:update', { onlineUserIds: getOnlineUserIds() });
      }
      logger.debug('Socket disconnected', { userId: user.id });
    });
  });

  return io;
}
