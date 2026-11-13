import { Controller, Get, Header, Injectable, Query, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { z } from 'zod';
import { monthlyReportQuery, toCsv } from '@spendwise/domain';
import { PrismaService } from '../prisma/prisma.service';
import { JwtAuthGuard, OrgGuard, RequirePermission } from '../common/guards';
import { CurrentOrg, type OrgContext } from '../common/request-context';
import { ZodPipe } from '../common/zod.pipe';

const exportQuery = z.object({
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});
const EXPORT_ROW_LIMIT = 10_000;

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Totals per category and status for one calendar month, computed in Postgres. */
  async monthly(orgId: string, month: string) {
    const [y, m] = month.split('-').map(Number) as [number, number];
    const from = new Date(Date.UTC(y, m - 1, 1));
    const to = new Date(Date.UTC(y, m, 1));
    const where = { orgId, spentOn: { gte: from, lt: to }, status: { not: 'DRAFT' as const } };

    const [byCategory, byStatus, categories] = await Promise.all([
      this.prisma.expense.groupBy({ by: ['categoryId'], where, _sum: { amountMinor: true }, _count: true }),
      this.prisma.expense.groupBy({ by: ['status'], where, _sum: { amountMinor: true }, _count: true }),
      this.prisma.category.findMany({ where: { orgId }, select: { id: true, name: true } }),
    ]);
    const names = new Map(categories.map((c) => [c.id, c.name]));
    return {
      month,
      totalMinor: byStatus.reduce((s, r) => s + (r._sum.amountMinor ?? 0), 0),
      byCategory: byCategory
        .map((r) => ({ categoryId: r.categoryId, name: names.get(r.categoryId) ?? 'Unknown', count: r._count, totalMinor: r._sum.amountMinor ?? 0 }))
        .sort((a, b) => b.totalMinor - a.totalMinor),
      byStatus: byStatus.map((r) => ({ status: r.status, count: r._count, totalMinor: r._sum.amountMinor ?? 0 })),
    };
  }

  async exportCsv(orgId: string, from: string, to: string) {
    const rows = await this.prisma.expense.findMany({
      where: { orgId, spentOn: { gte: new Date(from), lte: new Date(to) }, status: { not: 'DRAFT' } },
      include: { category: { select: { name: true } }, submitter: { select: { name: true, email: true } }, decidedBy: { select: { name: true } } },
      orderBy: { spentOn: 'asc' },
      take: EXPORT_ROW_LIMIT,
    });
    return toCsv(rows, [
      { header: 'Date', value: (r) => r.spentOn.toISOString().slice(0, 10) },
      { header: 'Submitter', value: (r) => r.submitter.name },
      { header: 'Email', value: (r) => r.submitter.email },
      { header: 'Category', value: (r) => r.category.name },
      { header: 'Merchant', value: (r) => r.merchant },
      { header: 'Description', value: (r) => r.description },
      { header: 'Amount', value: (r) => (r.amountMinor / 100).toFixed(2) },
      { header: 'Currency', value: (r) => r.currency },
      { header: 'Status', value: (r) => r.status },
      { header: 'Decided by', value: (r) => r.decidedBy?.name },
      { header: 'Rejection reason', value: (r) => r.rejectionReason },
    ]);
  }
}

@Controller('orgs/:orgSlug')
@UseGuards(JwtAuthGuard, OrgGuard)
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('reports/monthly')
  @RequirePermission('report:read')
  monthly(@CurrentOrg() ctx: OrgContext, @Query(new ZodPipe(monthlyReportQuery)) q: { month: string }) {
    return this.reports.monthly(ctx.orgId, q.month);
  }

  @Get('exports/expenses.csv')
  @RequirePermission('report:read')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Cache-Control', 'no-store')
  async export(@CurrentOrg() ctx: OrgContext, @Query(new ZodPipe(exportQuery)) q: z.infer<typeof exportQuery>, @Res({ passthrough: true }) res: Response) {
    res.setHeader('Content-Disposition', `attachment; filename="${ctx.slug}-expenses-${q.from}-to-${q.to}.csv"`);
    return this.reports.exportCsv(ctx.orgId, q.from, q.to);
  }
}
