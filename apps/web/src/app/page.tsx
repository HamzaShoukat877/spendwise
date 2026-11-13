import type { Metadata } from 'next';
import { Landing } from '@/components/landing/Landing';
import { SITE } from '@/components/landing/content';

export const metadata: Metadata = {
  title: { absolute: SITE.title },
  description: SITE.description,
  alternates: { canonical: '/' },
  keywords: [
    'expense approval software',
    'expense approval workflow',
    'expense management software for small business',
    'employee expense reimbursement',
    'open source expense management',
    'self-hosted expense management',
  ],
  openGraph: {
    type: 'website',
    url: '/',
    siteName: SITE.name,
    title: SITE.title,
    description: SITE.description,
    images: [{ url: '/og.png', width: 1200, height: 630, alt: 'Spendwise: receipts floating in 3D, one stamped approved' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: SITE.title,
    description: SITE.description,
    images: ['/og.png'],
  },
};

export default function HomePage() {
  return <Landing />;
}
