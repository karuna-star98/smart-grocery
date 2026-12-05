import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './e2e', timeout: 60_000, retries: 1,
  use: { baseURL: process.env.WEB_URL || 'http://localhost:3000', trace: 'on-first-retry', permissions: ['camera'] },
  projects: [{ name: 'desktop', use: { viewport: { width: 1280, height: 800 } } }, { name: 'mobile', use: { viewport: { width: 390, height: 844 }, isMobile: true } }],
});
