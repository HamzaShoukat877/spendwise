import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import type { Role } from '@spendwise/domain';

export interface AuthUser {
  id: string;
  email: string;
}

export interface OrgContext {
  orgId: string;
  slug: string;
  currency: string;
  role: Role;
}

export type AppRequest = Request & { user?: AuthUser; org?: OrgContext };

/** The signed-in user, set by JwtAuthGuard. */
export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext): AuthUser => {
  const req = ctx.switchToHttp().getRequest<AppRequest>();
  if (!req.user) throw new Error('CurrentUser used on a route without JwtAuthGuard');
  return req.user;
});

/** The organisation and the caller's role in it, set by OrgGuard. */
export const CurrentOrg = createParamDecorator((_: unknown, ctx: ExecutionContext): OrgContext => {
  const req = ctx.switchToHttp().getRequest<AppRequest>();
  if (!req.org) throw new Error('CurrentOrg used on a route without OrgGuard');
  return req.org;
});
