import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  // les machines d'intégration continue rendent en WebGL logiciel : bien plus lent
  timeout: process.env.CI ? 180_000 : 60_000,
  use: {
    baseURL: 'http://localhost:4173',
    viewport: { width: 1440, height: 900 },
    trace: 'off',
  },
  webServer: {
    command: 'npx vite build && npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
