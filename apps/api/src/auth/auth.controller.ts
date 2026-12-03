import { Body, Controller, Get, HttpCode, Post, Req, Res, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDrizzle } from '@nestjs/drizzle';
import { Throttle } from '@nestjs/throttler';
import { loginSchema, passwordChangeSchema, type LoginInput } from '@satin/shared';
import { eq } from 'drizzle-orm';
import type { Response } from 'express';
import type { z } from 'zod';
import { type AuthedRequest, CurrentUser, Public, type SessionUser } from '../common/auth.js';
import type { Db } from '../common/util.js';
import type { Env } from '../config/env.js';
import { adminUsers } from '../db/schema.js';
import { AuthService } from './auth.service.js';
import { hashPassword, verifyPassword } from './password.js';
import { sessionCookieName } from './session.guard.js';

@Controller('auth')
export class AuthController {
  private readonly production: boolean;

  constructor(
    private readonly auth: AuthService,
    @InjectDrizzle() private readonly db: Db,
    config: ConfigService<Env, true>,
  ) {
    this.production = config.get('NODE_ENV', { infer: true }) === 'production';
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 15 * 60_000 } })
  @Post('login')
  @HttpCode(200)
  async login(@Body({ schema: loginSchema }) body: LoginInput, @Req() req: AuthedRequest, @Res({ passthrough: true }) res: Response) {
    const user = await this.auth.verifyCredentials(body.email, body.password);
    if (!user) throw new UnauthorizedException('Wrong email or password');
    const { token, maxAgeMs } = await this.auth.createSession(user.id, req.headers['user-agent']);
    res.cookie(sessionCookieName(this.production), token, {
      httpOnly: true,
      secure: this.production,
      sameSite: 'lax',
      path: '/',
      maxAge: maxAgeMs,
    });
    return { id: user.id, name: user.name, email: user.email, role: user.role };
  }

  @Post('logout')
  @HttpCode(204)
  async logout(@Req() req: AuthedRequest, @Res({ passthrough: true }) res: Response) {
    if (req.sessionId) await this.auth.endSession(req.sessionId);
    res.clearCookie(sessionCookieName(this.production), { path: '/' });
  }

  @Get('me')
  me(@CurrentUser() user: SessionUser) {
    return user;
  }

  /** Change own password; signs out every other session. */
  @Post('password')
  @HttpCode(204)
  async changePassword(@CurrentUser() user: SessionUser, @Body({ schema: passwordChangeSchema }) body: z.infer<typeof passwordChangeSchema>, @Req() req: AuthedRequest) {
    const [row] = await this.db.select().from(adminUsers).where(eq(adminUsers.id, user.id));
    if (!(await verifyPassword(body.currentPassword, row?.passwordHash))) throw new UnauthorizedException('Current password is wrong');
    await this.db.update(adminUsers).set({ passwordHash: await hashPassword(body.newPassword) }).where(eq(adminUsers.id, user.id));
    await this.auth.endAllSessions(user.id);
    const { token, maxAgeMs } = await this.auth.createSession(user.id, req.headers['user-agent']);
    req.res?.cookie(sessionCookieName(this.production), token, { httpOnly: true, secure: this.production, sameSite: 'lax', path: '/', maxAge: maxAgeMs });
  }
}
