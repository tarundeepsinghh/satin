import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDrizzle } from '@nestjs/drizzle';
import { OPEN_ORDER_STATUSES, type OrderInput, type OrderStatus } from '@satin/shared';
import { and, asc, between, count, desc, eq, ilike, inArray, isNull, or, sql } from 'drizzle-orm';
import { addDays, type Db, found, today } from '../common/util.js';
import {
  costs, customers, measurementLinks, orderItems, orders, paymentLinks, payments, reminders, workers, workLogs,
} from '../db/schema.js';
import { SettingsService } from '../settings/settings.js';

// Per-order money, computed in SQL so lists and reports agree. The outer row is referenced as "orders"."id"
// explicitly: in a single-table query Drizzle renders ${orders.id} unqualified, which the subquery would resolve to its own id.
export const itemsTotalSql = sql<number>`coalesce((select sum(oi.quantity * oi.unit_price_minor) from order_items oi where oi.order_id = "orders"."id"), 0)`.mapWith(Number);
export const orderTotalSql = sql<number>`(${itemsTotalSql} + ${orders.shippingMinor} - ${orders.discountMinor})`.mapWith(Number);
export const paidSql = sql<number>`coalesce((select sum(p.amount_minor) from payments p where p.order_id = "orders"."id" and p.status = 'CAPTURED'), 0)`.mapWith(Number);
export const costSql = sql<number>`coalesce((select sum(c.amount_minor) from costs c where c.order_id = "orders"."id"), 0)`.mapWith(Number);
export const labourSql = sql<number>`coalesce((select sum(w.amount_minor) from work_logs w where w.order_id = "orders"."id"), 0)`.mapWith(Number);

@Injectable()
export class OrdersService {
  constructor(
    @InjectDrizzle() private readonly db: Db,
    private readonly settings: SettingsService,
    private readonly config: ConfigService,
  ) {}

  async list(q: { q?: string; status?: OrderStatus; page: number; pageSize: number }) {
    const like = q.q ? `%${q.q}%` : undefined;
    const where = and(
      q.status ? eq(orders.status, q.status) : undefined,
      like ? or(ilike(orders.number, like), ilike(orders.title, like), ilike(customers.name, like), ilike(customers.phone, like)) : undefined,
    );
    const rows = await this.db
      .select({
        id: orders.id, number: orders.number, title: orders.title, status: orders.status, currency: orders.currency,
        orderDate: orders.orderDate, deliveryDate: orders.deliveryDate, isCustomSize: orders.isCustomSize,
        customerId: customers.id, customerName: customers.name, total: orderTotalSql, paid: paidSql,
      })
      .from(orders)
      .innerJoin(customers, eq(customers.id, orders.customerId))
      .where(where)
      .orderBy(desc(orders.createdAt))
      .limit(q.pageSize)
      .offset((q.page - 1) * q.pageSize);
    const [{ total }] = await this.db.select({ total: count() }).from(orders).innerJoin(customers, eq(customers.id, orders.customerId)).where(where);
    return { items: rows, total, page: q.page, pageSize: q.pageSize };
  }

  async detail(id: string) {
    const [row] = await this.db
      .select({ order: orders, customer: customers, total: orderTotalSql, paid: paidSql, costTotal: costSql, labourTotal: labourSql })
      .from(orders)
      .innerJoin(customers, eq(customers.id, orders.customerId))
      .where(eq(orders.id, id));
    const { order, customer, ...money } = found(row, 'Order');
    const web = (this.config.get<string>('WEB_ORIGIN') ?? '').split(',')[0].trim(); // first origin = public site
    const [items, orderPayments, links, measurements, orderCosts, labour, orderReminders] = await Promise.all([
      this.db.select().from(orderItems).where(eq(orderItems.orderId, id)).orderBy(asc(orderItems.position)),
      this.db.select().from(payments).where(eq(payments.orderId, id)).orderBy(desc(payments.createdAt)),
      this.db.select().from(paymentLinks).where(eq(paymentLinks.orderId, id)).orderBy(desc(paymentLinks.createdAt)),
      this.db.select().from(measurementLinks).where(eq(measurementLinks.orderId, id)).orderBy(desc(measurementLinks.createdAt)),
      this.db.select().from(costs).where(eq(costs.orderId, id)).orderBy(desc(costs.spentOn)),
      this.db
        .select({ log: workLogs, workerName: workers.name })
        .from(workLogs)
        .innerJoin(workers, eq(workers.id, workLogs.workerId))
        .where(eq(workLogs.orderId, id))
        .orderBy(desc(workLogs.workedOn)),
      this.db.select().from(reminders).where(eq(reminders.orderId, id)).orderBy(asc(reminders.remindOn)),
    ]);
    const margin = money.total - money.costTotal - money.labourTotal;
    return {
      ...order, customer, items, payments: orderPayments,
      paymentLinks: links.map((l) => ({ ...l, url: `${web}/pay?t=${l.token}` })),
      measurements: measurements.map((m) => ({ ...m, url: `${web}/measurements?t=${m.token}` })),
      costs: orderCosts,
      workLogs: labour.map((l) => ({ ...l.log, workerName: l.workerName })), reminders: orderReminders,
      money: { ...money, balance: money.total - money.paid, margin },
    };
  }

  async create(input: OrderInput, userId: string) {
    const id = await this.db.transaction(async (tx) => {
      const { items, ...fields } = input;
      const [order] = await tx.insert(orders).values({ ...fields, createdBy: userId }).returning({ id: orders.id });
      await tx.insert(orderItems).values(items.map((it, i) => ({ ...it, orderId: order.id, position: i })));
      return order.id;
    });
    await this.syncAutoReminders(id);
    return this.detail(id);
  }

  async update(id: string, input: Partial<OrderInput>) {
    await this.db.transaction(async (tx) => {
      const { items, ...fields } = input;
      if (Object.keys(fields).length) await tx.update(orders).set(fields).where(eq(orders.id, id));
      if (items) {
        await tx.delete(orderItems).where(eq(orderItems.orderId, id));
        await tx.insert(orderItems).values(items.map((it, i) => ({ ...it, orderId: id, position: i })));
      }
    });
    await this.syncAutoReminders(id);
    return this.detail(id);
  }

  async setStatus(id: string, status: OrderStatus) {
    await this.db
      .update(orders)
      .set({ status, deliveredAt: status === 'DELIVERED' ? new Date() : null })
      .where(eq(orders.id, id));
    await this.syncAutoReminders(id);
    return this.detail(id);
  }

  /** Orders due (by delivery or event date) in a date range, plus reminders, for the calendar. */
  async calendar(from: string, to: string) {
    const due = await this.db
      .select({
        id: orders.id, number: orders.number, title: orders.title, status: orders.status, deliveryDate: orders.deliveryDate,
        eventDate: orders.eventDate, customerName: customers.name, total: orderTotalSql, paid: paidSql, currency: orders.currency,
      })
      .from(orders)
      .innerJoin(customers, eq(customers.id, orders.customerId))
      .where(or(between(orders.deliveryDate, from, to), between(orders.eventDate, from, to)));
    const rem = await this.db
      .select({ reminder: reminders, orderNumber: orders.number })
      .from(reminders)
      .leftJoin(orders, eq(orders.id, reminders.orderId))
      .where(between(reminders.remindOn, from, to));
    return { orders: due, reminders: rem.map((r) => ({ ...r.reminder, orderNumber: r.orderNumber })) };
  }

  /**
   * Keeps AUTO reminders in step with the order: one per configured lead day before delivery
   * (e.g. 7, 2 and 0 days), only for open orders. Manual reminders are never touched.
   */
  async syncAutoReminders(orderId: string) {
    const [order] = await this.db.select().from(orders).where(eq(orders.id, orderId));
    await this.db.delete(reminders).where(and(eq(reminders.orderId, orderId), eq(reminders.kind, 'AUTO'), isNull(reminders.notifiedAt)));
    if (!order?.deliveryDate || !OPEN_ORDER_STATUSES.includes(order.status)) {
      await this.db.update(reminders).set({ doneAt: new Date() }).where(and(eq(reminders.orderId, orderId), eq(reminders.kind, 'AUTO'), isNull(reminders.doneAt)));
      return;
    }
    const { reminderLeadDays } = await this.settings.all();
    const now = today();
    const rows = [...new Set(reminderLeadDays)]
      .map((d) => ({ d, on: addDays(order.deliveryDate!, -d) }))
      .filter(({ on }) => on >= now)
      .map(({ d, on }) => ({
        orderId,
        kind: 'AUTO' as const,
        remindOn: on,
        title: d === 0 ? `${order.number} is due today` : `${order.number} is due in ${d} day${d === 1 ? '' : 's'}`,
        notes: order.title,
      }));
    if (rows.length) await this.db.insert(reminders).values(rows);
  }

  async openOrderIds() {
    const rows = await this.db.select({ id: orders.id }).from(orders).where(inArray(orders.status, OPEN_ORDER_STATUSES));
    return rows.map((r) => r.id);
  }
}
