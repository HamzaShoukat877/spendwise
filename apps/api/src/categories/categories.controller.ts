import { Body, Controller, Get, Injectable, NotFoundException, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import { categorySchema, toMinorUnits, type CategoryInput } from '@spendwise/domain';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { JwtAuthGuard, OrgGuard, RequirePermission } from '../common/guards';
import { CurrentOrg, CurrentUser, type AuthUser, type OrgContext } from '../common/request-context';
import { ZodPipe } from '../common/zod.pipe';

const updateCategorySchema = categorySchema.partial().extend({ archived: z.boolean().optional() });
type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;

@Injectable()
export class CategoriesService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  list(orgId: string) {
    return this.prisma.category.findMany({ where: { orgId, archivedAt: null }, orderBy: { name: 'asc' } });
  }

  create(ctx: OrgContext, actor: AuthUser, input: CategoryInput) {
    return this.prisma.$transaction(async (tx) => {
      const cat = await tx.category.create({
        data: {
          orgId: ctx.orgId,
          name: input.name,
          requiresReceipt: input.requiresReceipt,
          maxAmountMinor: input.maxAmount === null ? null : toMinorUnits(input.maxAmount),
        },
      });
      await this.audit.record(tx, { orgId: ctx.orgId, actorId: actor.id, action: 'category.created', entityType: 'category', entityId: cat.id, metadata: { name: cat.name } });
      return cat;
    });
  }

  async update(ctx: OrgContext, actor: AuthUser, id: string, input: UpdateCategoryInput) {
    const existing = await this.prisma.category.findFirst({ where: { id, orgId: ctx.orgId } });
    if (!existing) throw new NotFoundException({ error: 'NOT_FOUND', message: 'Category not found' });
    return this.prisma.$transaction(async (tx) => {
      const cat = await tx.category.update({
        where: { id },
        data: {
          name: input.name,
          requiresReceipt: input.requiresReceipt,
          maxAmountMinor: input.maxAmount === undefined ? undefined : input.maxAmount === null ? null : toMinorUnits(input.maxAmount),
          archivedAt: input.archived === undefined ? undefined : input.archived ? new Date() : null,
        },
      });
      await this.audit.record(tx, { orgId: ctx.orgId, actorId: actor.id, action: 'category.updated', entityType: 'category', entityId: id, metadata: { ...input } });
      return cat;
    });
  }
}

@Controller('orgs/:orgSlug/categories')
@UseGuards(JwtAuthGuard, OrgGuard)
export class CategoriesController {
  constructor(private readonly categories: CategoriesService) {}

  @Get()
  list(@CurrentOrg() ctx: OrgContext) {
    return this.categories.list(ctx.orgId);
  }

  @Post()
  @RequirePermission('category:manage')
  create(@CurrentOrg() ctx: OrgContext, @CurrentUser() user: AuthUser, @Body(new ZodPipe(categorySchema)) body: CategoryInput) {
    return this.categories.create(ctx, user, body);
  }

  @Patch(':id')
  @RequirePermission('category:manage')
  update(
    @CurrentOrg() ctx: OrgContext,
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(updateCategorySchema)) body: UpdateCategoryInput,
  ) {
    return this.categories.update(ctx, user, id, body);
  }
}
