import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, eq, gt, lt } from 'drizzle-orm';
import { adminUsers, sessions } from '../db/schema.js';
import type { SessionUser } from '../common/auth.js';
import { type Db, newToken, sha256 } from '../common/util.js';
import { verifyPassword } from './password.js';

const SESSION_DAYS = 14;
const TOUCH_AFTER_MS = 60 * 60 * 1000; // refresh last-seen / expiry at most hourly

@Injectable()
export class AuthService {
  constructor(@InjectDrizzle() private readonly db: Db) {}

  /** Returns the signed-in user, or null for a wrong email/password or a disabled account. */
  async verifyCredentials(email: string, password: string) {
    const [user] = await this.db.select().from(adminUsers).where(eq(adminUsers.email, email));
    const ok = await verifyPassword(password, user?.passwordHash);
    if (!ok || !user || !user.active) return null;
    await this.db.update(adminUsers).set({ lastLoginAt: new Date() }).where(eq(adminUsers.id, user.id));
    return user;
  }

  /** Creates a session and returns the raw cookie token (only its hash is stored). */
  async createSession(userId: string, userAgent?: string) {
    const token = newToken();
    await this.db.insert(sessions).values({
      id: sha256(token),
      userId,
      userAgent: userAgent?.slice(0, 300),
      expiresAt: new Date(Date.now() + SESSION_DAYS * 86_400_000),
    });
    // Housekeeping: drop expired sessions.
    await this.db.delete(sessions).where(lt(sessions.expiresAt, new Date()));
    return { token, maxAgeMs: SESSION_DAYS * 86_400_000 };
  }

  async userForToken(token: string): Promise<{ user: SessionUser; sessionId: string } | null> {
    const sessionId = sha256(token);
    const [row] = await this.db
      .select({ s: sessions, u: adminUsers })
      .from(sessions)
      .innerJoin(adminUsers, eq(adminUsers.id, sessions.userId))
      .where(and(eq(sessions.id, sessionId), gt(sessions.expiresAt, new Date()), eq(adminUsers.active, true)));
    if (!row) return null;
    if (Date.now() - row.s.lastSeenAt.getTime() > TOUCH_AFTER_MS) {
      await this.db
        .update(sessions)
        .set({ lastSeenAt: new Date(), expiresAt: new Date(Date.now() + SESSION_DAYS * 86_400_000) })
        .where(eq(sessions.id, sessionId));
    }
    const { id, name, email, role } = row.u;
    return { user: { id, name, email, role }, sessionId };
  }

  async endSession(sessionId: string) {
    await this.db.delete(sessions).where(eq(sessions.id, sessionId));
  }

  async endAllSessions(userId: string) {
    await this.db.delete(sessions).where(eq(sessions.userId, userId));
  }
}
