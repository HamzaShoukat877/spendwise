import type { MetadataRoute } from 'next';
import { SITE } from '@/components/landing/content';

export default function robots(): MetadataRoute.Robots {
  return {
    // The signed-in app lives under /<org-slug>; only the public pages are worth indexing.
    rules: [{ userAgent: '*', allow: ['/$', '/login', '/register'], disallow: ['/api/', '/app', '/onboarding', '/invite'] }],
    sitemap: `${SITE.url}/sitemap.xml`,
    host: SITE.url,
  };
}
