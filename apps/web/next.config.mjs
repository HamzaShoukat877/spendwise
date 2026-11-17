/** @type {import('next').NextConfig} */
const isDev = process.env.NODE_ENV !== 'production';
// HSTS and upgrade-insecure-requests only where the site is really served over HTTPS (Vercel, or opt in).
const httpsOnly = process.env.VERCEL === '1' || process.env.FORCE_HTTPS === 'true';
const apiUrl = (process.env.API_URL ?? (process.env.VERCEL ? '' : 'http://localhost:4000')).replace(/\/$/, '');

if (!apiUrl) {
  // Rewrites are fixed at build time, so a deploy without API_URL would proxy to nowhere.
  throw new Error('API_URL is not set. In Vercel, add it under Settings → Environment Variables (for example https://spendwise-api.vercel.app) and redeploy.');
}

// Next.js and the landing page use inline scripts and styles, so scripts allow 'unsafe-inline'.
// Everything else is locked to this origin: no third-party scripts, no framing, no form posts elsewhere.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data: blob:",
  `connect-src 'self'${isDev ? ' ws: wss:' : ''}`,
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  ...(httpsOnly ? ['upgrade-insecure-requests'] : []),
].join('; ');

const securityHeaders = [
  { key: 'Content-Security-Policy', value: csp },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
  ...(httpsOnly ? [{ key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' }] : []),
];

const nextConfig = {
  // The browser only ever talks to this origin; /api/* is proxied to the NestJS API,
  // so auth cookies stay first-party and SameSite=Lax works without CORS gymnastics.
  async rewrites() {
    return {
      // The landing page is a static file built with the taste-skill kit (public/index.html and
      // public/assets). Serve it at the root before Next looks for a page.
      beforeFiles: [{ source: '/', destination: '/index.html' }],
      afterFiles: [{ source: '/api/:path*', destination: `${apiUrl}/api/:path*` }],
      fallback: [],
    };
  },
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
  poweredByHeader: false,
  webpack(config, { dev }) {
    if (dev && process.platform === 'win32') {
      // On Windows the dev watcher can end up scanning the drive root and failing on locked
      // system files (pagefile.sys, hiberfil.sys…), which floods the log with "Watchpack Error
      // EINVAL". They are never part of the app, so the watcher skips them.
      config.watchOptions = {
        ...config.watchOptions,
        ignored: /[\\/](node_modules|\.git|\.next)[\\/]|^[A-Za-z]:[\\/](DumpStack\.log\.tmp|hiberfil\.sys|pagefile\.sys|swapfile\.sys|System Volume Information|\$Recycle\.Bin)/,
      };
    }
    return config;
  },
};

export default nextConfig;
