import { createHash, randomBytes } from 'node:crypto';

/** Opaque random token for refresh tokens and invitation links. Only its hash is stored. */
export function newToken(): string {
  return randomBytes(32).toString('base64url');
}

export function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}
