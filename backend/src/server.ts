import http from 'http';
import { createApp } from './app';
import { env, isProduction } from './config/env';
import { prisma } from './config/prisma';
import { initSocketServer } from './realtime/socket';
import { logger } from './utils/logger';

async function start() {
  await prisma.$connect();
  if (isProduction && process.env.DEMO_MODE !== 'true') {
    const demoSeed = await prisma.auditLog.findFirst({
      where: { action: 'SYSTEM_SEEDED', entityType: 'System' },
      select: { id: true },
    });
    if (demoSeed) {
      throw new Error('The production API cannot start with a seeded demo database. Use a fresh production database.');
    }
  }
  const app = createApp();
  const server = http.createServer(app);
  initSocketServer(server);

  server.listen(env.PORT, () => {
    logger.info(`CampusConnect API & Socket.IO listening on port ${env.PORT}`);
    logger.info(`Swagger API docs available at http://localhost:${env.PORT}/api/docs`);
  });

  const shutdown = async () => {
    logger.info('Shutting down CampusConnect server...');
    server.close(async () => {
      await prisma.$disconnect();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start().catch((err) => {
  logger.error('Failed to start server', { error: err instanceof Error ? err.message : String(err) });
  process.exit(1);
});
