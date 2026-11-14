/** Site-wide facts used by the root layout, robots.txt and the sitemap. */
export const SITE = {
  name: 'Spendwise',
  url: (process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000').replace(/\/$/, ''),
  repoUrl: 'https://github.com/HamzaShoukat877/spendwise',
  title: 'Expense approval software for small teams | Spendwise',
  description:
    'Spendwise is open-source expense approval software. Your team files expenses, managers approve within category limits, and every decision is kept in an audit log.',
};
