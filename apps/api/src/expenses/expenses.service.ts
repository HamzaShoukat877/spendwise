import { BadRequestException, ConflictException, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  availableActions,
  can,
  DomainError,
  evaluatePolicy,
  isEditable,
  toMinorUnits,
  transition,
  type ExpenseAction,
  type CreateExpenseInput,
  type ListExpensesQuery,
  type UpdateExpenseInput,
} from '@spendwise/domain';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { AuthUser, OrgContext } from '../common/request-context';

const include = {
  category: { select: { id: true, name: true } },
  submitter: { select: { id: true, name: true } },
  decidedBy: { select: { id: true, name: true } },
} satisfies Prisma.ExpenseInclude;

type ExpenseWithRelations = Prisma.ExpenseGetPayload<{ include: typeof include }>;

@Injectable()
export class ExpensesService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  async list(ctx: OrgContext, user: AuthUser, q: ListExpensesQuery) {
    const seesAll = can(ctx.role, 'expense:read-all');
    const where: Prisma.ExpenseWhereInput = {
      orgId: ctx.orgId,
      ...(q.status ? { status: q.status } : {}),
      ...(!seesAll || q.mine ? { submitterId: user.id } : {}),
      ...(q.from || q.to ? { spentOn: { ...(q.from ? { gte: new Date(q.from) } : {}), ...(q.to ? { lte: new Date(q.to) } : {}) } } : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.expense.findMany({ where, include, orderBy: [{ spentOn: 'desc' }, { createdAt: 'desc' }], skip: (q.page - 1) * q.pageSize, take: q.pageSize }),
      this.prisma.expense.count({ where }),
    ]);
    return { items: items.map((e) => this.present(e, ctx, user)), total, page: q.page, pageSize: q.pageSize };
  }

  async get(ctx: OrgContext, user: AuthUser, id: string) {
    return this.present(await this.findVisible(ctx, user, id), ctx, user);
  }

  async create(ctx: OrgContext, user: AuthUser, input: CreateExpenseInput) {
    await this.categoryOrThrow(ctx.orgId, input.categoryId);
    const expense = await this.prisma.$transaction(async (tx) => {
      const e = await tx.expense.create({
        data: {
          orgId: ctx.orgId,
          submitterId: user.id,
          categoryId: input.categoryId,
          amountMinor: toMinorUnits(input.amount),
          currency: ctx.currency,
          merchant: input.merchant,
          description: input.description,
          spentOn: new Date(input.spentOn),
          receiptUrl: input.receiptUrl,
        },
        include,
      });
      await this.audit.record(tx, { orgId: ctx.orgId, actorId: user.id, action: 'expense.created', entityType: 'expense', entityId: e.id, metadata: { amountMinor: e.amountMinor } });
      return e;
    });
    return this.present(expense, ctx, user);
  }

  async update(ctx: OrgContext, user: AuthUser, id: string, input: UpdateExpenseInput) {
    const current = await this.findVisible(ctx, user, id);
    if (!isEditable(current, { userId: user.id, role: ctx.role })) {
      throw new DomainError('NOT_EDITABLE', 'Only the submitter can edit a draft or rejected expense');
    }
    if (input.categoryId) await this.categoryOrThrow(ctx.orgId, input.categoryId);

    const updated = await this.prisma.$transaction(async (tx) => {
      const res = await tx.expense.updateMany({
        where: { id, orgId: ctx.orgId, status: current.status, updatedAt: current.updatedAt },
        data: {
          categoryId: input.categoryId,
          amountMinor: input.amount ? toMinorUnits(input.amount) : undefined,
          merchant: input.merchant,
          description: input.description,
          spentOn: input.spentOn ? new Date(input.spentOn) : undefined,
          receiptUrl: input.receiptUrl,
        },
      });
      if (res.count === 0) throw this.stale();
      await this.audit.record(tx, { orgId: ctx.orgId, actorId: user.id, action: 'expense.updated', entityType: 'expense', entityId: id, metadata: { fields: Object.keys(input) } });
      return tx.expense.findUniqueOrThrow({ where: { id }, include });
    });
    return this.present(updated, ctx, user);
  }

  /**
   * Every status change goes through the domain state machine, then a conditional update on
   * (id, orgId, status). Two managers approving at once: one wins, the other gets 409.
   */
  async act(ctx: OrgContext, user: AuthUser, id: string, action: ExpenseAction, reason?: string) {
    const current = await this.findVisible(ctx, user, id);
    const actor = { userId: user.id, role: ctx.role };

    let needsElevatedApproval = current.needsElevatedApproval;
    if (action === 'submit') {
      const category = await this.categoryOrThrow(ctx.orgId, current.categoryId);
      const result = evaluatePolicy({ amountMinor: current.amountMinor, hasReceipt: !!current.receiptUrl, spentOn: current.spentOn }, category);
      if (result.violations.length) {
        throw new UnprocessableEntityException({ error: 'POLICY_VIOLATION', message: 'This expense breaks the category policy', violations: result.violations });
      }
      needsElevatedApproval = result.needsElevatedApproval;
    }

    const next = transition({ ...current, needsElevatedApproval }, action, actor, { reason });
    const now = new Date();
    const data: Prisma.ExpenseUpdateManyMutationInput = { status: next };
    if (action === 'submit') Object.assign(data, { submittedAt: now, needsElevatedApproval, rejectionReason: null, decidedAt: null, decidedById: null });
    if (action === 'approve' || action === 'reject') Object.assign(data, { decidedAt: now, decidedById: user.id, rejectionReason: action === 'reject' ? reason : null });
    if (action === 'reimburse') Object.assign(data, { reimbursedAt: now });

    const updated = await this.prisma.$transaction(async (tx) => {
      const res = await tx.expense.updateMany({ where: { id, orgId: ctx.orgId, status: current.status }, data });
      if (res.count === 0) throw this.stale();
      await this.audit.record(tx, {
        orgId: ctx.orgId, actorId: user.id, action: `expense.${action === 'submit' ? 'submitted' : action === 'approve' ? 'approved' : action === 'reject' ? 'rejected' : 'reimbursed'}`,
        entityType: 'expense', entityId: id, metadata: { from: current.status, to: next, ...(reason ? { reason } : {}) },
      });
      return tx.expense.findUniqueOrThrow({ where: { id }, include });
    });
    return this.present(updated, ctx, user);
  }

  /** Members only see their own expenses; anything else is a 404, never a 403. */
  private async findVisible(ctx: OrgContext, user: AuthUser, id: string): Promise<ExpenseWithRelations> {
    const e = await this.prisma.expense.findFirst({ where: { id, orgId: ctx.orgId }, include });
    if (!e || (!can(ctx.role, 'expense:read-all') && e.submitterId !== user.id)) {
      throw new NotFoundException({ error: 'NOT_FOUND', message: 'Expense not found' });
    }
    return e;
  }

  private async categoryOrThrow(orgId: string, categoryId: string) {
    const c = await this.prisma.category.findFirst({ where: { id: categoryId, orgId, archivedAt: null } });
    if (!c) throw new BadRequestException({ error: 'VALIDATION_FAILED', message: 'Unknown category', fields: [{ path: 'categoryId', message: 'Unknown category' }] });
    return c;
  }

  private stale() {
    return new ConflictException({ error: 'STALE', message: 'Someone else changed this expense. Reload and try again.' });
  }

  private present(ex: ExpenseWithRelations, ctx: OrgContext, user: AuthUser) {
    const actor = { userId: user.id, role: ctx.role };
    return {
      ...ex,
      spentOn: ex.spentOn.toISOString().slice(0, 10),
      actions: availableActions(ex, actor),
      editable: isEditable(ex, actor),
    };
  }
}
