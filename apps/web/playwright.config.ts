import { defineConfig } from '@playwright/test';

/** Expects the stack running (`npm run dev` at the repo root) with seed data loaded (`npm run db:seed`). */
export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  use: { baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:3000', trace: 'retain-on-failure' },
});
