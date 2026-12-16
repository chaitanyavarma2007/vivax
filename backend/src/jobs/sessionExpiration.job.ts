import { env } from '../config/env';
import { logger } from '../config/logger';
import { sessionsService } from '../modules/sessions/sessions.service';

let timer: NodeJS.Timeout | null = null;
let isRunning = false;

export function startSessionExpirationJob() {
  if (timer || env.NODE_ENV === 'test') {
    return;
  }

  timer = setInterval(async () => {
    if (isRunning) return;
    isRunning = true;
    try {
      const count = await sessionsService.expireDueSessions(new Date());
      if (count > 0) {
        logger.info({ expiredSessionsCount: count }, 'Expired overdue examination sessions');
      }
    } catch (err) {
      logger.error({ err }, 'Session expiration job failed');
    } finally {
      isRunning = false;
    }
  }, env.SESSION_EXPIRATION_INTERVAL_MS);

  timer.unref();
  logger.info(
    { intervalMs: env.SESSION_EXPIRATION_INTERVAL_MS },
    'Session expiration background task started'
  );
}

export function stopSessionExpirationJob() {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}
