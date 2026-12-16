import { createApp } from './app';
import { env } from './config/env';
import { logger } from './config/logger';
import { prisma } from './config/prisma';
import { startSessionExpirationJob, stopSessionExpirationJob } from './jobs/sessionExpiration.job';

const app = createApp();

const server = app.listen(env.PORT, () => {
  logger.info({ port: env.PORT }, 'VivaX backend server listening');
  startSessionExpirationJob();
});

async function shutdown(signal: string) {
  logger.info({ signal }, 'Received shutdown signal, closing VivaX server gracefully');
  stopSessionExpirationJob();

  server.close(async () => {
    try {
      await prisma.$disconnect();
      logger.info('Database connections closed cleanly');
      process.exit(0);
    } catch (err) {
      logger.error({ err }, 'Error disconnecting database during shutdown');
      process.exit(1);
    }
  });

  // Force exit if graceful shutdown stalls
  setTimeout(() => {
    logger.error('Graceful shutdown timed out, forcing exit');
    process.exit(1);
  }, 10000).unref();
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
