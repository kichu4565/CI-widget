import * as Sentry from '@sentry/node';
import { AppConfig } from './appConfig';
import logger from './Logger';

class SentryHandler {
  static initialize(): void {
    const sentryConfig = AppConfig.getConfig().sentry;

    if (!sentryConfig?.dsn) {
      logger.debug('[Sentry] DSN not configured, skipping initialization');
      return;
    }

    Sentry.init({
      dsn: sentryConfig.dsn,
      tracesSampleRate: sentryConfig.traceSampleRate,
    });

    logger.info('[Sentry] Initialized');
  }

  static captureException(error: unknown): void {
    Sentry.captureException(error);
  }
}

export { SentryHandler };
