/**
 * Returns `next` only when it is a path on this site, otherwise null.
 * Blocks open redirects such as `//evil.com`, `/\evil.com` and `https://evil.com`,
 * which browsers treat as links to another site.
 */
export function safeNext(next: string | null | undefined): string | null {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return null;
  // Control characters (tabs, newlines) are stripped by browsers and can turn "/\t/evil.com" into "//evil.com".
  if (/[\u0000-\u001f\u007f]/.test(next)) return null;
  try {
    const url = new URL(next, 'https://spendwise.invalid');
    return url.origin === 'https://spendwise.invalid' ? url.pathname + url.search + url.hash : null;
  } catch {
    return null;
  }
}
