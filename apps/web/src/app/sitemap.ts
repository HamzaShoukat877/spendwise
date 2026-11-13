import type { MetadataRoute } from 'next';
import { SITE } from '@/components/landing/content';

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  return [
    { url: `${SITE.url}/`, lastModified: now, changeFrequency: 'monthly', priority: 1 },
    { url: `${SITE.url}/register`, lastModified: now, changeFrequency: 'yearly', priority: 0.6 },
    { url: `${SITE.url}/login`, lastModified: now, changeFrequency: 'yearly', priority: 0.3 },
  ];
}
