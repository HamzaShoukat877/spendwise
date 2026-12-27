import { z } from 'zod';

const PLACEHOLDER_SECRET = /replace-with|change-me|changeme|secret-that-is/i;

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().default(4000),
    DATABASE_URL: z.string().url(),
    JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
    ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().positive().max(3600).default(900),
    REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().max(90).default(14),
    /** The web app's origin. Several are allowed, comma-separated (for example production and a custom domain). */
    WEB_ORIGIN: z
      .string()
      .default('http://localhost:3000')
      .transform((v) => v.split(',').map((o) => o.trim().replace(/\/$/, '')).filter(Boolean))
      .pipe(z.array(z.string().url()).min(1)),
    COOKIE_SECURE: z.enum(['true', 'false']).optional(),
    /** "Try the demo" on the sign-in page: a private sample workspace per visitor, removed after 24 hours. */
    DEMO_ENABLED: z.enum(['true', 'false']).default('true').transform((v) => v === 'true'),
    /**
     * How many proxies sit in front of the API (Vercel, a load balancer). Express then reads the
     * client IP from X-Forwarded-For, so rate limits apply per visitor, not per proxy. 0 = none.
     */
    TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(0),
  })
  .transform(({ COOKIE_SECURE, ...rest }) => ({
    ...rest,
    // Secure cookies by default in production; plain HTTP only for local development.
    COOKIE_SECURE: COOKIE_SECURE === undefined ? rest.NODE_ENV === 'production' : COOKIE_SECURE === 'true',
  }))
  .superRefine((e, ctx) => {
    if (e.NODE_ENV !== 'production') return;
    if (!e.COOKIE_SECURE) ctx.addIssue({ code: 'custom', path: ['COOKIE_SECURE'], message: 'must be true in production (cookies need HTTPS)' });
    if (PLACEHOLDER_SECRET.test(e.JWT_ACCESS_SECRET)) {
      ctx.addIssue({ code: 'custom', path: ['JWT_ACCESS_SECRET'], message: 'is still the example value; generate a random secret' });
    }
    if (e.WEB_ORIGIN.some((o) => !o.startsWith('https://'))) {
      ctx.addIssue({ code: 'custom', path: ['WEB_ORIGIN'], message: 'must use https in production' });
    }
  });

export type Env = z.infer<typeof schema>;

let cached: Env | undefined;

/** Parsed once; the process exits with a readable message if configuration is wrong. */
export function env(): Env {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }
  cached = parsed.data;
  return cached;
}
