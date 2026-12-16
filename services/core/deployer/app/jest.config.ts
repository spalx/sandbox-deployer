import type { Config } from 'jest';

// Repositories and migrations are queries, so the integration tests hold them to a real database instead.
const COVERED_MODULES = [
  'src/**/*.ts',
  '!src/**/*.test.ts',
  '!src/index.ts',
  '!src/{dto,interfaces,migrations,repositories}/**',
];

// Compiles each file on its own, as tsc would emit it, without type-checking (pnpm typecheck does that).
// Not SWC: its CommonJS exports break the decorator metadata of entities that import each other.
const tsTransform: Config['transform'] = {
  '^.+\\.ts$': ['ts-jest', { tsconfig: '<rootDir>/tsconfig.jest.json' }],
};

const SRC_ALIAS = { '^@/(.*)$': '<rootDir>/src/$1' };

const LOGGERS_MOCK = { '^@spalx/common-loggers-pkg$': '<rootDir>/test/mocks/common-loggers.ts' };
const BULLMQ_MOCK = { '^bullmq$': '<rootDir>/test/mocks/bullmq.ts' };
const TEST_DATABASE = { '^@/config/db\\.config$': '<rootDir>/test/setup/integration-db.config.ts' };

const withDatabase: Config = {
  testEnvironment: 'node',
  transform: tsTransform,
  globalSetup: '<rootDir>/test/setup/integration-global-setup.ts',
  globalTeardown: '<rootDir>/test/setup/integration-global-teardown.ts',
  setupFiles: ['<rootDir>/test/setup/env.ts', '<rootDir>/test/setup/no-network.ts'],
  setupFilesAfterEnv: ['<rootDir>/test/setup/integration.ts'],
  clearMocks: true,
};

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
      moduleNameMapper: { ...BULLMQ_MOCK, ...LOGGERS_MOCK, ...SRC_ALIAS },
      setupFiles: ['<rootDir>/test/setup/env.ts', '<rootDir>/test/setup/no-network.ts'],
      clearMocks: true,
    },
    {
      ...withDatabase,
      displayName: 'integration',
      roots: ['<rootDir>/test/integration'],
      testMatch: ['**/*.int.test.ts'],
      moduleNameMapper: { ...BULLMQ_MOCK, ...LOGGERS_MOCK, ...TEST_DATABASE, ...SRC_ALIAS },
    },
    {
      ...withDatabase,
      displayName: 'e2e',
      roots: ['<rootDir>/test/e2e'],
      testMatch: ['**/*.e2e.test.ts'],
      moduleNameMapper: {
        ...BULLMQ_MOCK,
        ...LOGGERS_MOCK,
        ...TEST_DATABASE,
        '^@/constants/container-path\\.constants$': '<rootDir>/test/e2e/container-path.ts',
        ...SRC_ALIAS,
      },
      // Before env.ts, whose values never replace one that is already set.
      setupFiles: ['<rootDir>/test/e2e/env.ts', '<rootDir>/test/setup/env.ts', '<rootDir>/test/setup/no-network.ts'],
    },
  ],
};

export default config;
