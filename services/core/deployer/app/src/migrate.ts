import 'reflect-metadata';
import { DataSource } from 'typeorm';

import config from '@/config/db.config';
import { migrateDatabase } from '@/common/db/migration-runner';
import { loadSandboxSettings } from '@/config/sandbox-settings';
import { SERVICE_NAME } from '@/constants/service.constants';

// Applies pending migrations and exits, without starting the service. A deploy runs it from the new
// image before it replaces the running container.
async function main(): Promise<void> {
  const exitCode = await migrateDatabase({
    service: SERVICE_NAME,
    // The service would not start with invalid settings, so the running one is not replaced either.
    check: (): void => {
      loadSandboxSettings();
    },
    createDataSource: (): DataSource => new DataSource(config),
  });
  process.exit(exitCode);
}

void main();
