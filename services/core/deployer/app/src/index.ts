import '@spalx/telemetry-pkg/register';
import 'reflect-metadata';
import { logger } from '@spalx/common-loggers-pkg';
import { appService } from '@spalx/app-life-cycle-pkg';

import app from './app';
import { redactSensitiveLogFields } from './common/log-redaction';
import { startHealthServer } from './common/health/health-server';

redactSensitiveLogFields();

async function startServer(): Promise<void> {
  try {
    logger.info('Starting deployer service');

    await appService.run(app);
    await app.start();
    await startHealthServer();

    logger.info('deployer service running');
  } catch (error) {
    logger.error('Failed to start deployer service', error);
    process.exit(1);
  }
}

void startServer();
