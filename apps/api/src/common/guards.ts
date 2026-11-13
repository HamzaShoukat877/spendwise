import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  NotFoundException,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { can, type Permission } from '@spendwise/domain';
import { PrismaService } from '../prisma/prisma.service';
import { ACCESS_COOKIE } from '../auth/cookies';
import type { AppRequest } from './request-context';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly jwt: JwtService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<AppRequest>();
    const header = req.headers.authorization;
    const token = (req.cookies as Record<string, string> | undefined)?.[ACCESS_COOKIE] ??
      (header?.startsWith('Bearer ') ? header.slice(7) : undefined);
    if (!token) throw new UnauthorizedException({ error: 'UNAUTHENTICATED', message: 'Sign in to continue' });
    try {
      const payload = await this.jwt.verifyAsync<{ sub: string; email: string }>(token);
      req.user = { id: payload.sub, email: payload.email };
      return true;
    } catch {
      throw new UnauthorizedException({ error: 'TOKEN_EXPIRED', message: 'Your session expired' });
    }
  }
}

const PERMISSION_KEY = 'permission';
/** Declares the permission a route needs inside the organisation named by :orgSlug. */
export const RequirePermission = (permission: Permission) => SetMetadata(PERMISSION_KEY, permission);

/**
 * Resolves :orgSlug to the caller's membership. Non-members get 404, not 403,
 * so the API never confirms that another tenant's organisation exists.
 */
@Injectable()
export class OrgGuard implements CanActivate {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<AppRequest>();
    const slug = req.params.orgSlug;
    if (!req.user || typeof slug !== 'string') throw new NotFoundException();

    const membership = await this.prisma.membership.findFirst({
      where: { userId: req.user.id, org: { slug } },
      include: { org: { select: { id: true, slug: true, currency: true } } },
    });
    if (!membership) throw new NotFoundException({ error: 'NOT_FOUND', message: 'Organisation not found' });

    req.org = { orgId: membership.org.id, slug: membership.org.slug, currency: membership.org.currency, role: membership.role };

    const needed = this.reflector.getAllAndOverride<Permission | undefined>(PERMISSION_KEY, [ctx.getHandler(), ctx.getClass()]);
    if (needed && !can(membership.role, needed)) {
      throw new ForbiddenException({ error: 'FORBIDDEN', message: 'Your role does not allow this' });
    }
    return true;
  }
}
