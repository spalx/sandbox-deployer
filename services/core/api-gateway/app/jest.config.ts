import type { Config } from 'jest';

// Compiles each file on its own, without type-checking (pnpm typecheck does that). jose is published as an ES module
// only, which Jest cannot require, so it is compiled too.
const transform: Config['transform'] = {
  '^.+\\.[jt]s$': ['ts-jest', { tsconfig: '<rootDir>/tsconfig.jest.json' }],
};
const transformIgnorePatterns = ['/node_modules/(?!(\\.pnpm/)?jose(@|/))'];

const moduleNameMapper = {
  '^@spalx/common-loggers-pkg$': '<rootDir>/test/mocks/common-loggers.ts',
  '^@/(.*)$': '<rootDir>/src/$1',
};

const config: Config = {
  collectCoverageFrom: ['src/**/*.ts', '!src/index.ts', '!src/**/*.d.ts', '!src/interfaces/**'],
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
      transform,
      transformIgnorePatterns,
      moduleNameMapper,
      setupFiles: ['<rootDir>/test/setup/env.ts'],
      clearMocks: true,
      restoreMocks: true,
    },
    {
      displayName: 'integration',
      roots: ['<rootDir>/test/integration'],
      testMatch: ['**/*.int.test.ts'],
      testEnvironment: 'node',
      transform,
      transformIgnorePatterns,
      moduleNameMapper,
      globalSetup: '<rootDir>/test/setup/integration-global-setup.ts',
      globalTeardown: '<rootDir>/test/setup/integration-global-teardown.ts',
      setupFiles: ['<rootDir>/test/setup/env.ts'],
      setupFilesAfterEnv: ['<rootDir>/test/setup/integration.ts'],
      clearMocks: true,
      restoreMocks: true,
    },
  ],
};

export default config;
