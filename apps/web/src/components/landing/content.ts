/**
 * Landing-page copy and facts in one place, so the page, the FAQ structured data and the
 * sitemap never disagree. Everything here describes what the product does today.
 */
export const SITE = {
  name: 'Spendwise',
  url: (process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000').replace(/\/$/, ''),
  repoUrl: 'https://github.com/HamzaShoukat877/spendwise',
  title: 'Expense approval software for small teams | Spendwise',
  description:
    'Spendwise is open-source expense approval software. Your team files expenses, managers approve within category limits, and every decision is kept in an audit log.',
};

/** Demo receipts shown in the hero. They mirror the seeded demo organisation. */
export interface DemoReceipt {
  id: string;
  merchant: string;
  category: string;
  date: string;
  lines: [string, string][];
  total: string;
  status: 'submitted' | 'approved' | 'over-limit' | 'draft';
}

export const DEMO_RECEIPTS: DemoReceipt[] = [
  {
    id: 'lufthansa',
    merchant: 'Lufthansa',
    category: 'Travel',
    date: '10 Nov 2026',
    lines: [['FRA → BER, economy', '214.50'], ['Seat reservation', '20.00']],
    total: '€234.50',
    status: 'approved',
  },
  {
    id: 'marriott',
    merchant: 'Marriott Berlin',
    category: 'Travel',
    date: '11 Nov 2026',
    lines: [['2 nights, double', '598.00'], ['City tax', '42.00']],
    total: '€640.00',
    status: 'over-limit',
  },
  {
    id: 'cafe',
    merchant: 'Café Einstein',
    category: 'Meals',
    date: '7 Nov 2026',
    lines: [['Lunch, 3 people', '38.40'], ['Service', '3.60']],
    total: '€42.00',
    status: 'submitted',
  },
  {
    id: 'figma',
    merchant: 'Figma',
    category: 'Software',
    date: '1 Nov 2026',
    lines: [['Professional, 1 seat', '99.00']],
    total: '€99.00',
    status: 'draft',
  },
];

export const STEPS = [
  {
    title: 'File it in a minute',
    body: 'Pick a category, type the amount, paste the receipt link. It stays a private draft until you submit it.',
  },
  {
    title: 'Policy checks run on submit',
    body: 'Spendwise refuses an expense with a missing receipt, a date in the future or one older than 90 days, and tells the person exactly what to fix.',
  },
  {
    title: 'The right person approves',
    body: 'Managers approve up to the category limit. Anything above it waits for an admin. Nobody can approve their own expense.',
  },
  {
    title: 'Paid, and on the record',
    body: 'An admin marks it reimbursed. The decision, the approver and the time are in the audit log, and the expense shows up in the monthly CSV.',
  },
];

export const FAQ = [
  {
    q: 'Is Spendwise free?',
    a: 'Yes. Spendwise is open source under the MIT licence. You run it on your own server or laptop with Docker and PostgreSQL. There is no hosted plan to pay for today.',
  },
  {
    q: 'Can a manager approve their own expense?',
    a: 'No. Nobody can review their own expense, owners included. Someone else in the organisation has to approve or reject it.',
  },
  {
    q: 'What happens when an expense is over the category limit?',
    a: 'It can still be submitted, but it is flagged as over the limit. A manager cannot approve it; an admin or owner has to.',
  },
  {
    q: 'Where is our data stored?',
    a: 'In your own PostgreSQL database. Spendwise does not send expense data to any third party.',
  },
  {
    q: 'Can I run several companies from one account?',
    a: 'Yes. One person can belong to several organisations with a different role in each, and each organisation only ever sees its own data.',
  },
  {
    q: 'Does it scan receipts?',
    a: 'Not yet. Today you attach a link to the receipt, for example from your cloud drive. File uploads are on the roadmap.',
  },
  {
    q: 'How do approved expenses get into our accounting software?',
    a: 'Export a date range as CSV. The file opens cleanly in Excel or Google Sheets and imports into most accounting tools. Cells that look like formulas are neutralised so the file is safe to open.',
  },
];
