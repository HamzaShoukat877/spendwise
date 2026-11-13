import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import {
  createExpenseSchema,
  listExpensesQuery,
  rejectSchema,
  updateExpenseSchema,
  type CreateExpenseInput,
  type ListExpensesQuery,
  type UpdateExpenseInput,
} from '@spendwise/domain';
import { JwtAuthGuard, OrgGuard, RequirePermission } from '../common/guards';
import { CurrentOrg, CurrentUser, type AuthUser, type OrgContext } from '../common/request-context';
import { ZodPipe } from '../common/zod.pipe';
import { ExpensesService } from './expenses.service';

@Controller('orgs/:orgSlug/expenses')
@UseGuards(JwtAuthGuard, OrgGuard)
export class ExpensesController {
  constructor(private readonly expenses: ExpensesService) {}

  @Get()
  list(@CurrentOrg() ctx: OrgContext, @CurrentUser() user: AuthUser, @Query(new ZodPipe(listExpensesQuery)) q: ListExpensesQuery) {
    return this.expenses.list(ctx, user, q);
  }

  @Get(':id')
  get(@CurrentOrg() ctx: OrgContext, @CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.expenses.get(ctx, user, id);
  }

  @Post()
  @RequirePermission('expense:create')
  create(@CurrentOrg() ctx: OrgContext, @CurrentUser() user: AuthUser, @Body(new ZodPipe(createExpenseSchema)) body: CreateExpenseInput) {
    return this.expenses.create(ctx, user, body);
  }

  @Patch(':id')
  update(
    @CurrentOrg() ctx: OrgContext,
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(updateExpenseSchema)) body: UpdateExpenseInput,
  ) {
    return this.expenses.update(ctx, user, id, body);
  }

  @Post(':id/submit')
  @HttpCode(200)
  submit(@CurrentOrg() ctx: OrgContext, @CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.expenses.act(ctx, user, id, 'submit');
  }

  @Post(':id/approve')
  @HttpCode(200)
  @RequirePermission('expense:approve')
  approve(@CurrentOrg() ctx: OrgContext, @CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.expenses.act(ctx, user, id, 'approve');
  }

  @Post(':id/reject')
  @HttpCode(200)
  @RequirePermission('expense:approve')
  reject(
    @CurrentOrg() ctx: OrgContext,
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(rejectSchema)) body: { reason: string },
  ) {
    return this.expenses.act(ctx, user, id, 'reject', body.reason);
  }

  @Post(':id/reimburse')
  @HttpCode(200)
  @RequirePermission('expense:reimburse')
  reimburse(@CurrentOrg() ctx: OrgContext, @CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.expenses.act(ctx, user, id, 'reimburse');
  }
}
