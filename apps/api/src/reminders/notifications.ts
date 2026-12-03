import { Controller, Get, HttpCode, Injectable, Param, Patch, Post } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, count, desc, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { CurrentUser, type SessionUser } from '../common/auth.js';
import type { Db } from '../common/util.js';
import { adminUsers, notifications } from '../db/schema.js';

type Kind = (typeof notifications.$inferInsert)['kind'];

/** In-app notifications for admins (shown in the admin bell and as browser pop-ups while it is open). */
@Injectable()
export class NotificationsService {
  constructor(@InjectDrizzle() private readonly db: Db) {}

  /** Sends one notification to every active admin. */
  async notifyAll(n: { kind: Kind; title: string; body?: string; link?: string }) {
    const users = await this.db.select({ id: adminUsers.id }).from(adminUsers).where(eq(adminUsers.active, true));
    if (!users.length) return;
    await this.db.insert(notifications).values(users.map((u) => ({ ...n, userId: u.id })));
  }
}

@Controller('notifications')
export class NotificationsController {
  constructor(@InjectDrizzle() private readonly db: Db) {}

  @Get()
  async list(@CurrentUser() user: SessionUser) {
    const items = await this.db.select().from(notifications).where(eq(notifications.userId, user.id)).orderBy(desc(notifications.createdAt)).limit(50);
    const [{ unread }] = await this.db
      .select({ unread: count() })
      .from(notifications)
      .where(and(eq(notifications.userId, user.id), isNull(notifications.readAt)));
    return { items, unread };
  }

  @Patch(':id/read')
  @HttpCode(204)
  async read(@CurrentUser() user: SessionUser, @Param('id', { schema: z.uuid() }) id: string) {
    await this.db.update(notifications).set({ readAt: new Date() }).where(and(eq(notifications.id, id), eq(notifications.userId, user.id)));
  }

  @Post('read-all')
  @HttpCode(204)
  async readAll(@CurrentUser() user: SessionUser) {
    await this.db.update(notifications).set({ readAt: new Date() }).where(and(eq(notifications.userId, user.id), isNull(notifications.readAt)));
  }
}
