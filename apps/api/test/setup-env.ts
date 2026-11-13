process.env.NODE_ENV = 'test';
process.env.DATABASE_URL ??= 'postgresql://spendwise:spendwise@localhost:5432/spendwise_test?schema=public';
process.env.JWT_ACCESS_SECRET ??= 'test-secret-that-is-at-least-32-characters-long';
process.env.WEB_ORIGIN ??= 'http://localhost:3000';

// The e2e suite truncates every table. Refuse to run against anything that isn't a test database.
if (!/_test(\?|$)/.test(new URL(process.env.DATABASE_URL!).pathname + '?')) {
  throw new Error(`Refusing to run e2e tests: DATABASE_URL must point at a *_test database, got ${new URL(process.env.DATABASE_URL!).pathname}`);
}
