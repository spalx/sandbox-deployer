import { fileURLToPath } from 'node:url';
import { defineConfig } from 'cypress';
import { loadEnv } from 'vite';

// The same placeholder settings the tested build has (`vite build --mode test`).
const env = loadEnv('test', fileURLToPath(new URL('.', import.meta.url)), 'VITE_');

export default defineConfig({
  e2e: {
    baseUrl: 'http://localhost:5185',
    specPattern: 'cypress/e2e/**/*.cy.ts',
    supportFile: 'cypress/support/e2e.ts',
    video: false,
    expose: {
      apiBaseUrl: env.VITE_API_BASE_URL,
    },
    setupNodeEvents(on, config) {
      if (!config.isInteractive) config.numTestsKeptInMemory = 0;
      return config;
    },
  },
});
