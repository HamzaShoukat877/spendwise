import { HttpException, HttpStatus, Injectable } from '@nestjs/common';

const MAX_FAILURES = 5;
const WINDOW_MS = 15 * 60_000;
const MAX_TRACKED = 50_000;

/**
 * Per-account brute-force protection, on top of the per-IP rate limit: after 5 wrong passwords
 * for one email within 15 minutes, further attempts for that email are refused until the window
 * passes. It applies to unknown emails too, so it does not reveal which accounts exist.
 *
 * State is in memory, so each API instance counts separately. For several instances, move this
 * to Redis or Postgres.
 */
@Injectable()
export class LoginLimiter {
  private readonly failures = new Map<string, { count: number; firstAt: number }>();

  assertAllowed(email: string, now = Date.now()) {
    const entry = this.failures.get(email);
    if (!entry) return;
    if (now - entry.firstAt > WINDOW_MS) {
      this.failures.delete(email);
      return;
    }
    if (entry.count >= MAX_FAILURES) {
      const retryAfterMinutes = Math.ceil((entry.firstAt + WINDOW_MS - now) / 60_000);
      throw new HttpException(
        { error: 'TOO_MANY_ATTEMPTS', message: `Too many failed sign-ins for this email. Try again in ${retryAfterMinutes} minutes.` },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  recordFailure(email: string, now = Date.now()) {
    const entry = this.failures.get(email);
    if (!entry || now - entry.firstAt > WINDOW_MS) {
      if (this.failures.size >= MAX_TRACKED) this.prune(now);
      this.failures.set(email, { count: 1, firstAt: now });
    } else {
      entry.count += 1;
    }
  }

  recordSuccess(email: string) {
    this.failures.delete(email);
  }

  private prune(now: number) {
    for (const [key, entry] of this.failures) if (now - entry.firstAt > WINDOW_MS) this.failures.delete(key);
    // Still full (an attack spread over many emails): drop the oldest entries rather than grow forever.
    if (this.failures.size >= MAX_TRACKED) {
      for (const key of [...this.failures.keys()].slice(0, MAX_TRACKED / 10)) this.failures.delete(key);
    }
  }
}
