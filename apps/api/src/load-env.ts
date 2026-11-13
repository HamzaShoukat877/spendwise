/** Loads apps/api/.env when present (Node 20.12+). Must be the first import in main.ts. */
try {
  process.loadEnvFile('.env');
} catch {
  // No .env file: rely on the real environment (CI, containers, hosting platform).
}
