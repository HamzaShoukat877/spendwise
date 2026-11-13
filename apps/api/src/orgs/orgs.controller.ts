import { Body, Controller, Delete, ForbiddenException, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import {
  acceptInviteSchema,
  createOrgSchema,
  inviteSchema,
  permissionsFor,
  updateRoleSchema,
  type CreateOrgInput,
  type InviteInput,
} from '@spendwise/domain';
import { JwtAuthGuard, OrgGuard, RequirePermission } from '../common/guards';
import { CurrentOrg, CurrentUser, type AuthUser, type OrgContext } from '../common/request-context';
import { ZodPipe } from '../common/zod.pipe';
import { OrgsService } from './orgs.service';

const updateOrgSchema = z.object({ name: z.string().trim().min(2).max(80) });

@Controller()
@UseGuards(JwtAuthGuard)
export class OrgsController {
  constructor(private readonly orgs: OrgsService) {}

  @Post('orgs')
  create(@CurrentUser() user: AuthUser, @Body(new ZodPipe(createOrgSchema)) body: CreateOrgInput) {
    return this.orgs.create(user, body);
  }

  @Post('invitations/accept')
  @HttpCode(200)
  accept(@CurrentUser() user: AuthUser, @Body(new ZodPipe(acceptInviteSchema)) body: { token: string }) {
    return this.orgs.acceptInvitation(user, body.token);
  }

  @Get('orgs/:orgSlug')
  @UseGuards(OrgGuard)
  async get(@CurrentOrg() ctx: OrgContext) {
    return { ...(await this.orgs.get(ctx)), role: ctx.role, permissions: permissionsFor(ctx.role) };
  }

  @Patch('orgs/:orgSlug')
  @UseGuards(OrgGuard)
  @RequirePermission('org:update')
  update(@CurrentOrg() ctx: OrgContext, @CurrentUser() user: AuthUser, @Body(new ZodPipe(updateOrgSchema)) body: { name: string }) {
    return this.orgs.update(ctx, user, body);
  }

  @Get('orgs/:orgSlug/members')
  @UseGuards(OrgGuard)
  members(@CurrentOrg() ctx: OrgContext) {
    return this.orgs.members(ctx);
  }

  @Patch('orgs/:orgSlug/members/:userId')
  @UseGuards(OrgGuard)
  @RequirePermission('member:update-role')
  changeRole(
    @CurrentOrg() ctx: OrgContext,
    @CurrentUser() user: AuthUser,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body(new ZodPipe(updateRoleSchema)) body: z.infer<typeof updateRoleSchema>,
  ) {
    return this.orgs.changeRole(ctx, user, userId, body.role);
  }

  /** Admins remove members; anyone may remove themselves (leave). */
  @Delete('orgs/:orgSlug/members/:userId')
  @UseGuards(OrgGuard)
  @HttpCode(204)
  async remove(@CurrentOrg() ctx: OrgContext, @CurrentUser() user: AuthUser, @Param('userId', ParseUUIDPipe) userId: string) {
    if (userId !== user.id && !permissionsFor(ctx.role).includes('member:remove')) {
      throw new ForbiddenException({ error: 'FORBIDDEN', message: 'Your role does not allow this' });
    }
    await this.orgs.remove(ctx, user, userId);
  }

  @Get('orgs/:orgSlug/invitations')
  @UseGuards(OrgGuard)
  @RequirePermission('member:invite')
  invitations(@CurrentOrg() ctx: OrgContext) {
    return this.orgs.pendingInvitations(ctx);
  }

  @Post('orgs/:orgSlug/invitations')
  @UseGuards(OrgGuard)
  @RequirePermission('member:invite')
  invite(@CurrentOrg() ctx: OrgContext, @CurrentUser() user: AuthUser, @Body(new ZodPipe(inviteSchema)) body: InviteInput) {
    return this.orgs.invite(ctx, user, body);
  }
}
