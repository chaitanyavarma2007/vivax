import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import { env } from './config/env';
import { swaggerSpec } from './config/swagger';
import { correlationIdMiddleware } from './middleware/correlationId.middleware';
import {
  errorHandlerMiddleware,
  notFoundMiddleware,
} from './middleware/errorHandler.middleware';
import { apiRateLimiter } from './middleware/rateLimiter.middleware';
import { requestLoggerMiddleware } from './middleware/requestLogger.middleware';
import {
  academicRelationsRouter,
  departmentsRouter,
  subjectsRouter,
} from './modules/academic/academic.routes';
import auditRouter from './modules/audit/audit.routes';
import authRouter from './modules/auth/auth.routes';
import evaluationsRouter from './modules/evaluations/evaluations.routes';
import examsRouter from './modules/exams/exams.routes';
import healthRouter from './modules/health/health.routes';
import questionsRouter from './modules/questions/questions.routes';
import reportsRouter from './modules/reports/reports.routes';
import sessionsRouter from './modules/sessions/sessions.routes';
import usersRouter from './modules/users/users.routes';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);

  app.use(correlationIdMiddleware);
  app.use(requestLoggerMiddleware);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  const allowedOrigins = env.FRONTEND_URL.split(',').map((o) => o.trim());
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(new Error('Origin not allowed by CORS'));
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));
  app.use(cookieParser());
  app.use('/api/v1', apiRateLimiter);

  // Swagger/OpenAPI Documentation
  app.use('/api/v1/docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));
  app.get('/api/v1/docs.json', (_req, res) => res.json(swaggerSpec));

  // Versioned API routes
  app.use('/api/v1/health', healthRouter);
  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/users', usersRouter);
  app.use('/api/v1/departments', departmentsRouter);
  app.use('/api/v1/subjects', subjectsRouter);
  app.use('/api/v1', academicRelationsRouter);
  app.use('/api/v1/questions', questionsRouter);
  app.use('/api/v1/exams', examsRouter);
  app.use('/api/v1/sessions', sessionsRouter);
  app.use('/api/v1/evaluations', evaluationsRouter);
  app.use('/api/v1/reports', reportsRouter);
  app.use('/api/v1/audit-logs', auditRouter);

  app.use(notFoundMiddleware);
  app.use(errorHandlerMiddleware);

  return app;
}
