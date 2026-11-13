process.env.NODE_ENV = 'test';
process.env.DATABASE_URL ??= 'postgresql://spendwise:spendwise@localhost:5432/spendwise_test?schema=public';
process.env.JWT_ACCESS_SECRET ??= 'test-secret-that-is-at-least-32-characters-long';
process.env.WEB_ORIGIN ??= 'http://localhost:3000';
