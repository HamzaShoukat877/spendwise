import type { INestApplication } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { AllExceptionsFilter } from './common/http-exception.filter';
import { env } from './env';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Defence in depth against CSRF on top of SameSite=Lax cookies: a browser always sends Origin on a
 * cross-origin write, so any write whose Origin is not the web app is refused. Requests without an
 * Origin (curl, server-to-server, tests) carry no ambient browser cookies and are let through.
 */
export function originCheck(allowed: readonly string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (SAFE_METHODS.has(req.method)) return next();
    const origin = req.headers.origin;
    const crossSite = req.headers['sec-fetch-site'] === 'cross-site';
    if ((origin && !allowed.includes(origin)) || (!origin && crossSite)) {
      return res.status(403).json({ error: 'BAD_ORIGIN', message: 'Request blocked: it did not come from the Spendwise web app' });
    }
    return next();
  };
}

/** Shared by main() and the e2e tests, so tests exercise the real middleware stack. */
export function configureApp(app: INestApplication) {
  const config = env();
  const server = app.getHttpAdapter().getInstance() as { set(key: string, value: unknown): void };
  server.set('trust proxy', config.TRUST_PROXY);

  app.setGlobalPrefix('api');
  app.use(helmet());
  app.use(cookieParser());
  app.use(originCheck(config.WEB_ORIGIN));
  app.enableCors({ origin: config.WEB_ORIGIN, credentials: true });
  app.useGlobalFilters(new AllExceptionsFilter());
  app.enableShutdownHooks();
  return app;
}
