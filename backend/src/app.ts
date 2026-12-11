import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env';
import { prisma } from './config/prisma';
import { setupSwagger } from './config/swagger';
import { errorHandler } from './middleware/errorHandler';
import { apiRateLimiter } from './middleware/rateLimit';
import { academicsRouter } from './modules/academics/academics.routes';
import { adminRouter } from './modules/admin/admin.routes';
import { aiRouter } from './modules/ai/ai.routes';
import { analyticsRouter } from './modules/analytics/analytics.routes';
import { announcementsRouter } from './modules/announcements/announcements.routes';
import { authRouter } from './modules/auth/auth.routes';
import { complaintsRouter } from './modules/complaints/complaints.routes';
import { eventsRouter } from './modules/events/events.routes';
import { filesRouter } from './modules/files/files.routes';
import { messagingRouter } from './modules/messaging/messaging.routes';
import { notificationsRouter } from './modules/notifications/notifications.routes';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  app.use(
    cors({
      origin: env.FRONTEND_URL,
      credentials: true,
    })
  );

  app.use(cookieParser());
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));
  app.use('/api', apiRateLimiter);

  setupSwagger(app);

  app.get('/api/v1/health', async (_req, res) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      return res.json({
        success: true,
        data: {
          status: 'healthy',
          database: 'connected',
          aiConfigured: Boolean(env.GEMINI_API_KEY),
          timestamp: new Date().toISOString(),
        },
      });
    } catch {
      return res.status(503).json({
        success: false,
        error: { code: 'DB_UNAVAILABLE', message: 'Database connection check failed' },
      });
    }
  });

  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/admin', adminRouter);
  app.use('/api/v1/academics', academicsRouter);
  app.use('/api/v1/announcements', announcementsRouter);
  app.use('/api/v1/events', eventsRouter);
  app.use('/api/v1/complaints', complaintsRouter);
  app.use('/api/v1/messaging', messagingRouter);
  app.use('/api/v1/notifications', notificationsRouter);
  app.use('/api/v1/ai', aiRouter);
  app.use('/api/v1/analytics', analyticsRouter);
  app.use('/api/v1/files', filesRouter);

  app.use((_req, res) => {
    res.status(404).json({
      success: false,
      error: { code: 'ROUTE_NOT_FOUND', message: 'API endpoint not found' },
    });
  });

  app.use(errorHandler);

  return app;
}
