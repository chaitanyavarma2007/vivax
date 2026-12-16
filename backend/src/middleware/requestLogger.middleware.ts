import { Request } from 'express';
import pinoHttp from 'pino-http';
import { logger } from '../config/logger';

export const requestLoggerMiddleware = pinoHttp({
  logger,
  genReqId: (req) => (req as Request).correlationId || 'unknown',
  customProps: (req) => ({
    correlationId: (req as Request).correlationId,
    userId: (req as Request).user?.id,
  }),
  autoLogging: {
    ignore: (req) => req.url === '/api/v1/health',
  },
});
