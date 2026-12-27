import { HttpException, HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import type { ExpenseStatus, Role } from '@prisma/client';
import { randomBytes, randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { env } from '../env';

/**
 * Stored instead of an argon2 hash. No password verifies against it, so demo accounts can only be
 * entered through the demo endpoint. It also marks them: registration always stores a real hash,
 * so cleanup can never match an account a person created.
 */
const DEMO_PASSWORD_MARKER = 'demo-account-no-password';
const DEMO_TTL_MS = 24 * 60 * 60_000;
const MAX_LIVE_DEMOS = 200;

const PEOPLE: { role: Role; name: string }[] = [
  { role: 'OWNER', name: 'Ayesha Khan' },
  { role: 'ADMIN', name: 'Daniel Weber' },
  { role: 'MANAGER', name: 'Sara Malik' },
  { role: 'MEMBER', name: 'Bilal Ahmed' },
];

type CategoryKey = 'travel' | 'meals' | 'software';
const EXPENSES: { by: Role; category: CategoryKey; amountMinor: number; merchant: string; status: ExpenseStatus; daysAgo: number; receipt?: boolean; elevated?: boolean; reason?: string }[] = [
  { by: 'MEMBER', category: 'travel', amountMinor: 23_450, merchant: 'Lufthansa', status: 'SUBMITTED', daysAgo: 3, receipt: true },
  { by: 'MEMBER', category: 'travel', amountMinor: 64_000, merchant: 'Marriott Berlin', status: 'SUBMITTED', daysAgo: 2, receipt: true, elevated: true },
  { by: 'MEMBER', category: 'meals', amountMinor: 4_200, merchant: 'Café Einstein', status: 'APPROVED', daysAgo: 6 },
  { by: 'MEMBER', category: 'meals', amountMinor: 2_350, merchant: 'Team lunch', status: 'DRAFT', daysAgo: 1 },
  { by: 'MANAGER', category: 'software', amountMinor: 9_900, merchant: 'Figma', status: 'REIMBURSED', daysAgo: 12, receipt: true },
  { by: 'MANAGER', category: 'meals', amountMinor: 12_000, merchant: 'Client dinner', status: 'REJECTED', daysAgo: 9, reason: 'Over the meals limit without a guest list' },
  { by: 'ADMIN', category: 'software', amountMinor: 2_000, merchant: 'GitHub', status: 'APPROVED', daysAgo: 15, receipt: true },
];

/** Gives each visitor a private, pre-filled workspace, so nobody has to register to look around. */
@Injectable()
export class DemoService {
  constructor(private readonly prisma: PrismaService) {}

  /** Creates the workspace and returns its owner. */
  async create(): Promise<{ id: string; email: string; name: string }> {
    if (!env().DEMO_ENABLED) throw new NotFoundException({ error: 'NOT_FOUND', message: 'The demo is switched off' });
    await this.removeExpired();
    if ((await this.prisma.user.count({ where: { passwordHash: DEMO_PASSWORD_MARKER } })) >= MAX_LIVE_DEMOS * PEOPLE.length) {
      throw new HttpException({ error: 'TOO_MANY_REQUESTS', message: 'The demo is busy, try again later' }, HttpStatus.TOO_MANY_REQUESTS);
    }

    const tag = randomBytes(6).toString('hex');
    const orgId = randomUUID();
    const userId = {} as Record<Role, string>;
    const users = PEOPLE.map(({ role, name }) => {
      userId[role] = randomUUID();
      return { id: userId[role], name, email: `${role.toLowerCase()}-${tag}@demo.invalid`, passwordHash: DEMO_PASSWORD_MARKER };
    });
    const categoryId: Record<CategoryKey, string> = { travel: randomUUID(), meals: randomUUID(), software: randomUUID() };

    const now = new Date();
    const daysAgo = (n: number) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - n));
    const expenses = EXPENSES.map((e) => {
      const decided = e.status === 'APPROVED' || e.status === 'REJECTED' || e.status === 'REIMBURSED';
      return {
        id: randomUUID(),
        orgId,
        submitterId: userId[e.by],
        categoryId: categoryId[e.category],
        amountMinor: e.amountMinor,
        currency: 'EUR',
        merchant: e.merchant,
        spentOn: daysAgo(e.daysAgo),
        receiptUrl: e.receipt ? 'https://example.com/receipts/demo.pdf' : null,
        status: e.status,
        needsElevatedApproval: e.elevated ?? false,
        submittedAt: e.status === 'DRAFT' ? null : daysAgo(e.daysAgo - 1),
        decidedAt: decided ? daysAgo(e.daysAgo - 2) : null,
        // Nobody approves their own claim, so the manager's go to the admin.
        decidedById: decided ? (e.by === 'MANAGER' ? userId.ADMIN : userId.MANAGER) : null,
        rejectionReason: e.reason ?? null,
        reimbursedAt: e.status === 'REIMBURSED' ? daysAgo(e.daysAgo - 4) : null,
      };
    });

    await this.prisma.$transaction([
      this.prisma.user.createMany({ data: users }),
      this.prisma.organization.create({ data: { id: orgId, name: 'Acme Studio (demo)', slug: `demo-${tag}`, currency: 'EUR' } }),
      this.prisma.membership.createMany({ data: PEOPLE.map(({ role }) => ({ orgId, userId: userId[role], role })) }),
      this.prisma.category.createMany({
        data: [
          { id: categoryId.travel, orgId, name: 'Travel', maxAmountMinor: 50_000, requiresReceipt: true },
          { id: categoryId.meals, orgId, name: 'Meals', maxAmountMinor: 8_000, requiresReceipt: false },
          { id: categoryId.software, orgId, name: 'Software', maxAmountMinor: null, requiresReceipt: true },
        ],
      }),
      this.prisma.expense.createMany({ data: expenses }),
      this.prisma.auditLog.createMany({
        data: expenses.map((e) => ({ orgId, actorId: e.submitterId, action: 'expense.created', entityType: 'expense', entityId: e.id, metadata: { amountMinor: e.amountMinor, demo: true } })),
      }),
    ]);

    const owner = users[0]!;
    return { id: owner.id, email: owner.email, name: owner.name };
  }

  /** Only touches workspaces where every member is an expired demo account. */
  private async removeExpired() {
    const expired = { passwordHash: DEMO_PASSWORD_MARKER, createdAt: { lt: new Date(Date.now() - DEMO_TTL_MS) } };
    const orgs = await this.prisma.organization.findMany({
      where: { memberships: { some: {}, every: { user: expired } } },
      select: { id: true },
      take: 50,
    });
    const orgId = { in: orgs.map((o) => o.id) };
    await this.prisma.$transaction([
      this.prisma.expense.deleteMany({ where: { orgId } }),
      this.prisma.organization.deleteMany({ where: { id: orgId } }),
      this.prisma.user.deleteMany({ where: { ...expired, memberships: { none: {} }, expenses: { none: {} }, decisions: { none: {} } } }),
    ]);
  }
}
