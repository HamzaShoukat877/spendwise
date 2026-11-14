/** @type {import('next').NextConfig} */
const apiUrl = process.env.API_URL ?? 'http://localhost:4000';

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
  poweredByHeader: false,
};

export default nextConfig;
