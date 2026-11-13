/** @type {import('next').NextConfig} */
const apiUrl = process.env.API_URL ?? 'http://localhost:4000';

const nextConfig = {
  // The browser only ever talks to this origin; /api/* is proxied to the NestJS API,
  // so auth cookies stay first-party and SameSite=Lax works without CORS gymnastics.
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${apiUrl}/api/:path*` }];
  },
  poweredByHeader: false,
};

export default nextConfig;
