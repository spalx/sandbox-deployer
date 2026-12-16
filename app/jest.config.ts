import type { Config } from 'jest';

// Modules held to the coverage threshold. A module is added in the same change that adds its tests.
const COVERED_MODULES = [
  'src/common/health/health-server.ts',
  'src/common/crypto/column-keys.ts',
  'src/common/crypto/column-encryption.ts',
  'src/common/token-hash.ts',
  'src/datasources/datasource.ts',
  'src/app.ts',
  'src/config/app.config.ts',
  'src/config/bull.config.ts',
  'src/config/db.config.ts',
  'src/common/log-redaction.ts',
  'src/common/db/app-data-source.ts',
  'src/controllers/audit-log.controller.ts',
  'src/commands/log/create-log.command.ts',
  'src/commands/log/get-logs.command.ts',
  'src/queues/queues/base.queue.ts',
  'src/queues/queues/audit-log.queue.ts',
  'src/queues/workers/base.worker.ts',
  'src/queues/workers/audit-log.worker.ts',
  'src/services/audit-log/audit-log.service.ts',
  'src/entities/audit-log/audit-log.entity.ts',
  'src/common/db/migration-runner.ts',
  'src/migrate.ts',
];

// Compiles each file on its own, as tsc would emit it, without type-checking (pnpm typecheck does that).
// Not SWC: its CommonJS exports break the decorator metadata of entities that import each other.
const tsTransform: Config['transform'] = {
  '^.+\\.ts$': ['ts-jest', { tsconfig: '<rootDir>/tsconfig.jest.json' }],
};

const SRC_ALIAS = { '^@/(.*)$': '<rootDir>/src/$1' };

const config: Config = {
  collectCoverageFrom: COVERED_MODULES,
  coverageDirectory: '<rootDir>/coverage',
  coverageThreshold: {
    global: { branches: 90, functions: 90, lines: 90, statements: 90 },
  },
  projects: [
    {
      displayName: 'unit',
      roots: ['<rootDir>/src'],
      testMatch: ['**/*.test.ts'],
      testEnvironment: 'node',
      transform: tsTransform,
      moduleNameMapper: {
        '^bullmq$': '<rootDir>/test/mocks/bullmq.ts',
        '^@spalx/common-loggers-pkg$': '<rootDir>/test/mocks/common-loggers.ts',
        ...SRC_ALIAS,
      },
      setupFiles: ['<rootDir>/test/setup/env.ts', '<rootDir>/test/setup/no-network.ts'],
      clearMocks: true,
    },
    {
      displayName: 'integration',
      roots: ['<rootDir>/test/integration'],
      testMatch: ['**/*.int.test.ts'],
      testEnvironment: 'node',
      transform: tsTransform,
      moduleNameMapper: {
        '^@spalx/common-loggers-pkg$': '<rootDir>/test/mocks/common-loggers.ts',
        '^@/config/db\\.config$': '<rootDir>/test/setup/integration-db.config.ts',
        ...SRC_ALIAS,
      },
      globalSetup: '<rootDir>/test/setup/integration-global-setup.ts',
      globalTeardown: '<rootDir>/test/setup/integration-global-teardown.ts',
      setupFiles: ['<rootDir>/test/setup/env.ts', '<rootDir>/test/setup/no-network.ts'],
      setupFilesAfterEnv: ['<rootDir>/test/setup/integration.ts'],
      clearMocks: true,
    },
  ],
};

export default config;
