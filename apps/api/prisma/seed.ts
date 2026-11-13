/**
 * Demo data: one organisation, four users (one per role), three categories and a month of expenses
 * in every state. All demo users share the password printed at the end.
 */
import { PrismaClient, type ExpenseStatus, type Role } from '@prisma/client';
import * as argon2 from 'argon2';

const prisma = new PrismaClient();
const DEMO_PASSWORD = 'spendwise-demo-2026';

async function main() {
  await prisma.organization.deleteMany({ where: { slug: 'acme' } });
  await prisma.user.deleteMany({ where: { email: { endsWith: '@acme.test' } } });

  const passwordHash = await argon2.hash(DEMO_PASSWORD);
  const people: [string, string, Role][] = [
    ['Ayesha Khan', 'owner@acme.test', 'OWNER'],
    ['Daniel Weber', 'admin@acme.test', 'ADMIN'],
    ['Sara Malik', 'manager@acme.test', 'MANAGER'],
    ['Bilal Ahmed', 'member@acme.test', 'MEMBER'],
  ];

  const org = await prisma.organization.create({ data: { name: 'Acme Studio', slug: 'acme', currency: 'EUR' } });
  const users: Record<Role, string> = {} as Record<Role, string>;
  for (const [name, email, role] of people) {
    const u = await prisma.user.create({ data: { name, email, passwordHash } });
    await prisma.membership.create({ data: { orgId: org.id, userId: u.id, role } });
    users[role] = u.id;
  }

  const [travel, meals, software] = await Promise.all([
    prisma.category.create({ data: { orgId: org.id, name: 'Travel', maxAmountMinor: 50_000, requiresReceipt: true } }),
    prisma.category.create({ data: { orgId: org.id, name: 'Meals', maxAmountMinor: 8_000, requiresReceipt: false } }),
    prisma.category.create({ data: { orgId: org.id, name: 'Software', maxAmountMinor: null, requiresReceipt: true } }),
  ]);

  const today = new Date();
  const daysAgo = (n: number) => new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - n));
  const rows: { by: Role; cat: string; amt: number; merchant: string; status: ExpenseStatus; ago: number; receipt?: boolean; reason?: string }[] = [
    { by: 'MEMBER', cat: travel.id, amt: 23_450, merchant: 'Lufthansa', status: 'SUBMITTED', ago: 3, receipt: true },
    { by: 'MEMBER', cat: meals.id, amt: 4_200, merchant: 'Café Einstein', status: 'APPROVED', ago: 6 },
    { by: 'MEMBER', cat: travel.id, amt: 64_000, merchant: 'Marriott Berlin', status: 'SUBMITTED', ago: 2, receipt: true },
    { by: 'MEMBER', cat: meals.id, amt: 2_350, merchant: 'Team lunch', status: 'DRAFT', ago: 1 },
    { by: 'MANAGER', cat: software.id, amt: 9_900, merchant: 'Figma', status: 'REIMBURSED', ago: 12, receipt: true },
    { by: 'MANAGER', cat: meals.id, amt: 12_000, merchant: 'Client dinner', status: 'REJECTED', ago: 9, reason: 'Over the meals limit without a guest list' },
    { by: 'ADMIN', cat: software.id, amt: 2_000, merchant: 'GitHub', status: 'APPROVED', ago: 15, receipt: true },
  ];

  for (const r of rows) {
    const decided = r.status === 'APPROVED' || r.status === 'REJECTED' || r.status === 'REIMBURSED';
    const e = await prisma.expense.create({
      data: {
        orgId: org.id,
        submitterId: users[r.by],
        categoryId: r.cat,
        amountMinor: r.amt,
        currency: org.currency,
        merchant: r.merchant,
        spentOn: daysAgo(r.ago),
        receiptUrl: r.receipt ? 'https://example.com/receipts/demo.pdf' : null,
        status: r.status,
        needsElevatedApproval: r.cat === travel.id && r.amt > 50_000,
        submittedAt: r.status === 'DRAFT' ? null : daysAgo(r.ago - 1),
        decidedAt: decided ? daysAgo(Math.max(r.ago - 2, 0)) : null,
        decidedById: decided ? (r.by === 'MANAGER' ? users.ADMIN : users.MANAGER) : null,
        rejectionReason: r.reason ?? null,
        reimbursedAt: r.status === 'REIMBURSED' ? daysAgo(Math.max(r.ago - 4, 0)) : null,
      },
    });
    await prisma.auditLog.create({
      data: { orgId: org.id, actorId: users[r.by], action: 'expense.created', entityType: 'expense', entityId: e.id, metadata: { seeded: true } },
    });
  }

  console.log(`Seeded "${org.name}" (/${org.slug}). Sign in as owner|admin|manager|member@acme.test with password: ${DEMO_PASSWORD}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
