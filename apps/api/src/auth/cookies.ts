import type { CookieOptions, Response } from 'express';
import { env } from '../env';

export const ACCESS_COOKIE = 'sw_access';
export const REFRESH_COOKIE = 'sw_refresh';
const REFRESH_PATH = '/api/auth';

function base(): CookieOptions {
  return { httpOnly: true, sameSite: 'lax', secure: env().COOKIE_SECURE, path: '/' };
}

export function setAuthCookies(res: Response, tokens: { accessToken: string; refreshToken: string }) {
  res.cookie(ACCESS_COOKIE, tokens.accessToken, { ...base(), maxAge: env().ACCESS_TOKEN_TTL_SECONDS * 1000 });
  res.cookie(REFRESH_COOKIE, tokens.refreshToken, {
    ...base(),
    path: REFRESH_PATH,
    maxAge: env().REFRESH_TOKEN_TTL_DAYS * 24 * 3600 * 1000,
  });
}

export function clearAuthCookies(res: Response) {
  res.clearCookie(ACCESS_COOKIE, base());
  res.clearCookie(REFRESH_COOKIE, { ...base(), path: REFRESH_PATH });
}
