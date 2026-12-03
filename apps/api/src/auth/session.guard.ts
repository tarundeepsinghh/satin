import { type CanActivate, type ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import type { UserRole } from '@satin/shared';
import { type AuthedRequest, IS_PUBLIC, ROLES } from '../common/auth.js';
import type { Env } from '../config/env.js';
import { AuthService } from './auth.service.js';

export const sessionCookieName = (production: boolean) => (production ? '__Host-satin_sid' : 'satin_sid');

/**
 * Global guard: every route needs a signed-in admin unless marked @Public().
 * Writes are only accepted from the admin app's origin (CSRF defence on top of SameSite=Lax).
 */
@Injectable()
export class SessionGuard implements CanActivate {
  private readonly cookie: string;
  private readonly adminOrigins: string[];

  constructor(
    private readonly reflector: Reflector,
    private readonly auth: AuthService,
    config: ConfigService<Env, true>,
  ) {
    this.cookie = sessionCookieName(config.get('NODE_ENV', { infer: true }) === 'production');
    this.adminOrigins = config.get('ADMIN_ORIGIN', { infer: true }).split(',').map((o) => o.trim());
  }

  async canActivate(ctx: ExecutionContext) {
    const targets = [ctx.getHandler(), ctx.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)) return true;

    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    const token = req.cookies?.[this.cookie] as string | undefined;
    const found = token ? await this.auth.userForToken(token) : null;
    if (!found) throw new UnauthorizedException('Please sign in');

    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
      const origin = req.headers.origin;
      if (origin && !this.adminOrigins.includes(origin)) throw new ForbiddenException('Request origin not allowed');
    }

    const roles = this.reflector.getAllAndOverride<UserRole[] | undefined>(ROLES, targets);
    if (roles && !roles.includes(found.user.role)) throw new ForbiddenException('Only the owner can do this');

    req.user = found.user;
    req.sessionId = found.sessionId;
    return true;
  }
}
