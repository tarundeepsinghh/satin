import { Body, Controller, Delete, Get, HttpCode, Injectable, Logger, type OnApplicationBootstrap, Param, Patch, Post, Query } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { Cron } from '@nestjs/schedule';
import { isoDate, reminderSchema, type ReminderInput } from '@satin/shared';
import { and, asc, between, eq, isNull, lte } from 'drizzle-orm';
import { z } from 'zod';
import { type Db, found, today } from '../common/util.js';
import { orders, reminders } from '../db/schema.js';
import { NotificationsService } from './notifications.js';

/** Turns due reminders into in-app notifications. Runs hourly and once at startup. */
@Injectable()
export class ReminderJob implements OnApplicationBootstrap {
  private readonly log = new Logger(ReminderJob.name);

  constructor(@InjectDrizzle() private readonly db: Db, private readonly notifications: NotificationsService) {}

  onApplicationBootstrap() {
    void this.run();
  }

  @Cron('0 0 * * * *', { name: 'reminders', timeZone: process.env.TZ ?? 'Asia/Kolkata', waitForCompletion: true })
  async run() {
    const due = await this.db
      .select({ r: reminders, orderNumber: orders.number })
      .from(reminders)
      .leftJoin(orders, eq(orders.id, reminders.orderId))
      .where(and(lte(reminders.remindOn, today()), isNull(reminders.notifiedAt), isNull(reminders.doneAt)));
    for (const { r } of due) {
      await this.notifications.notifyAll({
        kind: 'REMINDER',
        title: r.title,
        body: r.notes ?? undefined,
        link: r.orderId ? `/orders/view?id=${r.orderId}` : '/calendar',
      });
      await this.db.update(reminders).set({ notifiedAt: new Date() }).where(eq(reminders.id, r.id));
    }
    if (due.length) this.log.log(`Sent ${due.length} reminder notification(s)`);
  }
}

@Controller('reminders')
export class RemindersController {
  constructor(@InjectDrizzle() private readonly db: Db) {}

  @Get()
  list(@Query({ schema: z.object({ from: isoDate, to: isoDate }) }) q: { from: string; to: string }) {
    return this.db.select().from(reminders).where(between(reminders.remindOn, q.from, q.to)).orderBy(asc(reminders.remindOn));
  }

  @Post()
  async create(@Body({ schema: reminderSchema }) body: ReminderInput) {
    const [row] = await this.db.insert(reminders).values({ ...body, kind: 'MANUAL' }).returning();
    return row;
  }

  @Patch(':id/done')
  async done(@Param('id', { schema: z.uuid() }) id: string) {
    const [row] = await this.db.update(reminders).set({ doneAt: new Date() }).where(eq(reminders.id, id)).returning();
    return found(row, 'Reminder');
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@Param('id', { schema: z.uuid() }) id: string) {
    await this.db.delete(reminders).where(eq(reminders.id, id));
  }
}
