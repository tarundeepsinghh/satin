import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { wagePaymentSchema, workerSchema, workLogSchema, type WagePaymentInput, type WorkerInput, type WorkLogInput } from '@satin/shared';
import { asc, desc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { CurrentUser, type SessionUser } from '../common/auth.js';
import { type Db, found } from '../common/util.js';
import { orders, wagePayments, workers, workLogs } from '../db/schema.js';

const uuid = { schema: z.uuid() };
const earnedSql = sql<number>`coalesce((select sum(w.amount_minor) from work_logs w where w.worker_id = "workers"."id"), 0)`.mapWith(Number);
const paidSql = sql<number>`coalesce((select sum(p.amount_minor) from wage_payments p where p.worker_id = "workers"."id"), 0)`.mapWith(Number);

/** Karigars: wage terms, work done (earned) and wages paid. Balance = earned − paid. */
@Controller('workers')
export class WorkersController {
  constructor(@InjectDrizzle() private readonly db: Db) {}

  @Get()
  async list() {
    const rows = await this.db.select({ worker: workers, earned: earnedSql, paid: paidSql }).from(workers).orderBy(desc(workers.active), asc(workers.name));
    return rows.map((r) => ({ ...r.worker, earned: r.earned, paid: r.paid, balance: r.earned - r.paid }));
  }

  @Get(':id')
  async get(@Param('id', uuid) id: string) {
    const [row] = await this.db.select({ worker: workers, earned: earnedSql, paid: paidSql }).from(workers).where(eq(workers.id, id));
    const { worker, earned, paid } = found(row, 'Karigar');
    const [logs, wages] = await Promise.all([
      this.db
        .select({ log: workLogs, orderNumber: orders.number })
        .from(workLogs)
        .leftJoin(orders, eq(orders.id, workLogs.orderId))
        .where(eq(workLogs.workerId, id))
        .orderBy(desc(workLogs.workedOn)),
      this.db.select().from(wagePayments).where(eq(wagePayments.workerId, id)).orderBy(desc(wagePayments.paidOn)),
    ]);
    return { ...worker, earned, paid, balance: earned - paid, workLogs: logs.map((l) => ({ ...l.log, orderNumber: l.orderNumber })), wagePayments: wages };
  }

  @Post()
  async create(@Body({ schema: workerSchema }) body: WorkerInput) {
    const [row] = await this.db.insert(workers).values(body).returning();
    return row;
  }

  @Patch(':id')
  async update(@Param('id', uuid) id: string, @Body({ schema: workerSchema.partial() }) body: Partial<WorkerInput>) {
    const [row] = await this.db.update(workers).set(body).where(eq(workers.id, id)).returning();
    return found(row, 'Karigar');
  }

  /** Earned wages: e.g. 3 pieces × ₹800, 6 days × ₹700, or 1 month × ₹15,000. */
  @Post('work-logs')
  async addLog(@Body({ schema: workLogSchema }) body: WorkLogInput, @CurrentUser() user: SessionUser) {
    const amountMinor = Math.round(body.quantity * body.rateMinor);
    const [row] = await this.db.insert(workLogs).values({ ...body, amountMinor, createdBy: user.id }).returning();
    return row;
  }

  @Delete('work-logs/:id')
  @HttpCode(204)
  async removeLog(@Param('id', uuid) id: string) {
    await this.db.delete(workLogs).where(eq(workLogs.id, id));
  }

  @Post('wage-payments')
  async pay(@Body({ schema: wagePaymentSchema }) body: WagePaymentInput, @CurrentUser() user: SessionUser) {
    const [row] = await this.db.insert(wagePayments).values({ ...body, createdBy: user.id }).returning();
    return row;
  }

  @Delete('wage-payments/:id')
  @HttpCode(204)
  async removePayment(@Param('id', uuid) id: string) {
    await this.db.delete(wagePayments).where(eq(wagePayments.id, id));
  }
}
