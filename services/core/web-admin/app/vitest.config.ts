import { defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config';

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      environment: 'jsdom',
      include: ['src/**/*.test.ts'],
      setupFiles: ['./vitest.setup.ts'],
      coverage: {
        provider: 'v8',
        reportsDirectory: 'coverage',
        // Cypress covers the components and the pages.
        include: ['src/{common,composables,plugins,router,services,stores}/**/*.ts'],
        exclude: ['src/**/*.test.ts', 'src/plugins/primevue.ts'],
        thresholds: {
          branches: 90,
          functions: 90,
          lines: 90,
          statements: 90,
        },
      },
    },
  })
);
