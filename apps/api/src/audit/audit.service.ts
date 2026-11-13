import { Controller, Get, Injectable, Query, UseGuards } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { PrismaService, type Tx } from '../prisma/prisma.service';
import { JwtAuthGuard, OrgGuard, RequirePermission } from '../common/guards';
import { CurrentOrg, type OrgContext } from '../common/request-context';
import { ZodPipe } from '../common/zod.pipe';

export interface AuditEntry {
  orgId: string;
  actorId: string | null;
  action: string;
  entityType: 'organization' | 'membership' | 'invitation' | 'category' | 'expense';
  entityId: string;
  metadata?: Prisma.InputJsonObject;
}

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  /** Call inside the same transaction as the change, so the log can never disagree with the data. */
  record(tx: Tx, entry: AuditEntry) {
    return tx.auditLog.create({ data: { ...entry, metadata: entry.metadata ?? {} } });
  }

  list(orgId: string, page: number, pageSize: number, entityId?: string) {
    const where = { orgId, ...(entityId ? { entityId } : {}) };
    return this.prisma.$transaction([
      this.prisma.auditLog.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize }),
      this.prisma.auditLog.count({ where }),
    ]);
  }
}

const auditQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(50),
  entityId: z.string().uuid().optional(),
});

@Controller('orgs/:orgSlug/audit')
@UseGuards(JwtAuthGuard, OrgGuard)
export class AuditController {
  constructor(private readonly audit: AuditService, private readonly prisma: PrismaService) {}

  @Get()
  @RequirePermission('audit:read')
  async list(@CurrentOrg() org: OrgContext, @Query(new ZodPipe(auditQuery)) q: z.infer<typeof auditQuery>) {
    const [items, total] = await this.audit.list(org.orgId, q.page, q.pageSize, q.entityId);
    const actorIds = [...new Set(items.map((i) => i.actorId).filter((id): id is string => !!id))];
    const actors = await this.prisma.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, name: true } });
    const names = new Map(actors.map((a) => [a.id, a.name]));
    return {
      items: items.map((i) => ({ ...i, actorName: i.actorId ? names.get(i.actorId) ?? 'Former member' : 'System' })),
      total,
      page: q.page,
      pageSize: q.pageSize,
    };
  }
}
