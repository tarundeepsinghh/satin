import { createParamDecorator, type ExecutionContext, SetMetadata } from '@nestjs/common';
import type { UserRole } from '@satin/shared';
import type { Request } from 'express';

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
}

export type AuthedRequest = Request & { user?: SessionUser; sessionId?: string };

export const IS_PUBLIC = 'isPublic';
/** Route or controller reachable without signing in (storefront, webhooks, health). */
export const Public = () => SetMetadata(IS_PUBLIC, true);

export const ROLES = 'roles';
/** Restrict to these roles (default: any signed-in admin). */
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES, roles);

export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext) => {
  return ctx.switchToHttp().getRequest<AuthedRequest>().user!;
});
