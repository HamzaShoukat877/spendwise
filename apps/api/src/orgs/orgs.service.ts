import { ConflictException, ForbiddenException, GoneException, Injectable, NotFoundException } from '@nestjs/common';
import { canAssignRole, outranks, type CreateOrgInput, type InviteInput, type Role } from '@spendwise/domain';
import { PrismaService, type Tx } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { newToken, sha256 } from '../common/crypto';
import type { AuthUser, OrgContext } from '../common/request-context';

const INVITE_TTL_MS = 7 * 86_400_000;

@Injectable()
export class OrgsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  create(user: AuthUser, input: CreateOrgInput) {
    return this.prisma.$transaction(async (tx) => {
      const org = await tx.organization.create({ data: input });
      await tx.membership.create({ data: { orgId: org.id, userId: user.id, role: 'OWNER' } });
      await this.audit.record(tx, { orgId: org.id, actorId: user.id, action: 'org.created', entityType: 'organization', entityId: org.id });
      return org;
    });
  }

  get(ctx: OrgContext) {
    return this.prisma.organization.findUniqueOrThrow({
      where: { id: ctx.orgId },
      select: { id: true, name: true, slug: true, currency: true, createdAt: true, _count: { select: { memberships: true } } },
    });
  }

  update(ctx: OrgContext, actor: AuthUser, data: { name?: string }) {
    return this.prisma.$transaction(async (tx) => {
      const org = await tx.organization.update({ where: { id: ctx.orgId }, data });
      await this.audit.record(tx, { orgId: ctx.orgId, actorId: actor.id, action: 'org.updated', entityType: 'organization', entityId: ctx.orgId, metadata: data });
      return org;
    });
  }

  members(ctx: OrgContext) {
    return this.prisma.membership.findMany({
      where: { orgId: ctx.orgId },
      orderBy: { createdAt: 'asc' },
      select: { role: true, createdAt: true, user: { select: { id: true, name: true, email: true } } },
    });
  }

  async changeRole(ctx: OrgContext, actor: AuthUser, targetUserId: string, role: Role) {
    if (targetUserId === actor.id) throw new ForbiddenException({ error: 'FORBIDDEN', message: 'You cannot change your own role' });
    const target = await this.membershipOrThrow(ctx.orgId, targetUserId);
    if (!canAssignRole(ctx.role, target.role, role)) {
      throw new ForbiddenException({ error: 'FORBIDDEN', message: `You cannot change a ${target.role} to ${role}` });
    }
    return this.prisma.$transaction(async (tx) => {
      if (target.role === 'OWNER' && role !== 'OWNER') await this.assertAnotherOwner(tx, ctx.orgId, targetUserId);
      const updated = await tx.membership.update({ where: { id: target.id }, data: { role } });
      await this.audit.record(tx, {
        orgId: ctx.orgId, actorId: actor.id, action: 'member.role_changed', entityType: 'membership', entityId: target.id,
        metadata: { userId: targetUserId, from: target.role, to: role },
      });
      return updated;
    });
  }

  async remove(ctx: OrgContext, actor: AuthUser, targetUserId: string) {
    const target = await this.membershipOrThrow(ctx.orgId, targetUserId);
    if (targetUserId !== actor.id && !outranks(ctx.role, target.role) && ctx.role !== 'OWNER') {
      throw new ForbiddenException({ error: 'FORBIDDEN', message: 'You cannot remove someone at or above your role' });
    }
    await this.prisma.$transaction(async (tx) => {
      if (target.role === 'OWNER') await this.assertAnotherOwner(tx, ctx.orgId, targetUserId);
      await tx.membership.delete({ where: { id: target.id } });
      await this.audit.record(tx, {
        orgId: ctx.orgId, actorId: actor.id, action: 'member.removed', entityType: 'membership', entityId: target.id,
        metadata: { userId: targetUserId, role: target.role },
      });
    });
  }

  /** Returns the raw token once; only its hash is stored. Email delivery is a planned addition. */
  async invite(ctx: OrgContext, actor: AuthUser, input: InviteInput) {
    if (!canAssignRole(ctx.role, 'MEMBER', input.role) && input.role !== 'MEMBER') {
      throw new ForbiddenException({ error: 'FORBIDDEN', message: `You cannot invite someone as ${input.role}` });
    }
    const already = await this.prisma.membership.findFirst({ where: { orgId: ctx.orgId, user: { email: input.email } } });
    if (already) throw new ConflictException({ error: 'ALREADY_MEMBER', message: 'This person is already a member' });

    const token = newToken();
    const invitation = await this.prisma.$transaction(async (tx) => {
      const inv = await tx.invitation.create({
        data: { orgId: ctx.orgId, email: input.email, role: input.role, tokenHash: sha256(token), invitedById: actor.id, expiresAt: new Date(Date.now() + INVITE_TTL_MS) },
        select: { id: true, email: true, role: true, expiresAt: true },
      });
      await this.audit.record(tx, { orgId: ctx.orgId, actorId: actor.id, action: 'member.invited', entityType: 'invitation', entityId: inv.id, metadata: { email: inv.email, role: inv.role } });
      return inv;
    });
    return { ...invitation, token };
  }

  pendingInvitations(ctx: OrgContext) {
    return this.prisma.invitation.findMany({
      where: { orgId: ctx.orgId, acceptedAt: null, expiresAt: { gt: new Date() } },
      select: { id: true, email: true, role: true, expiresAt: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async acceptInvitation(user: AuthUser, token: string) {
    const inv = await this.prisma.invitation.findUnique({ where: { tokenHash: sha256(token) }, include: { org: true } });
    if (!inv || inv.email !== user.email.toLowerCase()) throw new NotFoundException({ error: 'NOT_FOUND', message: 'Invitation not found for this account' });
    if (inv.acceptedAt || inv.expiresAt < new Date()) throw new GoneException({ error: 'INVITE_EXPIRED', message: 'This invitation has expired or was used' });

    return this.prisma.$transaction(async (tx) => {
      const claimed = await tx.invitation.updateMany({ where: { id: inv.id, acceptedAt: null }, data: { acceptedAt: new Date() } });
      if (claimed.count === 0) throw new GoneException({ error: 'INVITE_EXPIRED', message: 'This invitation was already used' });
      const membership = await tx.membership.upsert({
        where: { orgId_userId: { orgId: inv.orgId, userId: user.id } },
        update: {},
        create: { orgId: inv.orgId, userId: user.id, role: inv.role },
      });
      await this.audit.record(tx, { orgId: inv.orgId, actorId: user.id, action: 'member.joined', entityType: 'membership', entityId: membership.id, metadata: { role: membership.role } });
      return { org: { id: inv.org.id, name: inv.org.name, slug: inv.org.slug }, role: membership.role };
    });
  }

  private async membershipOrThrow(orgId: string, userId: string) {
    const m = await this.prisma.membership.findUnique({ where: { orgId_userId: { orgId, userId } } });
    if (!m) throw new NotFoundException({ error: 'NOT_FOUND', message: 'Member not found' });
    return m;
  }

  private async assertAnotherOwner(tx: Tx, orgId: string, leavingUserId: string) {
    const owners = await tx.membership.count({ where: { orgId, role: 'OWNER', userId: { not: leavingUserId } } });
    if (owners === 0) throw new ConflictException({ error: 'LAST_OWNER', message: 'An organisation needs at least one owner' });
  }
}
