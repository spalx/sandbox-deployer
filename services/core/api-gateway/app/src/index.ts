import '@spalx/telemetry-pkg/register';
import { logger } from '@spalx/common-loggers-pkg';
import { appService } from '@spalx/app-life-cycle-pkg';

import { startHealthServer } from '@/common/health/health-server';
import { redactSensitiveLogFields } from '@/common/log-redaction';
import app from './app';

redactSensitiveLogFields();

async function startServer(): Promise<void> {
  try {
    await appService.run(app);
    await startHealthServer();
    logger.info('api-gateway is running');
  } catch (error) {
    logger.error('Failed to start api-gateway', error);
    process.exit(1);
  }
}

void startServer();
