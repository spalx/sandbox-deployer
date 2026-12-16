import 'reflect-metadata';
import { DataSource } from 'typeorm';

import config from '@/config/db.config';
import { columnKeys } from '@/common/crypto/column-keys';
import { migrateDatabase } from '@/common/db/migration-runner';

// Applies pending migrations and exits, without starting the service. A deploy runs it from the new
// image before it replaces the running container.
async function main(): Promise<void> {
  const exitCode = await migrateDatabase({
    service: 'audit-log',
    // The same check the service's start makes before it migrates.
    check: (): void => {
      columnKeys();
    },
    createDataSource: (): DataSource => new DataSource(config),
  });
  process.exit(exitCode);
}

void main();
