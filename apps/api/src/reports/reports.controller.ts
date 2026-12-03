import { Controller, Get, Header, Query } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { COST_CATEGORY_LABELS, ORDER_STATUS_LABELS, rangeQuerySchema, type CostCategory, type OrderStatus } from '@satin/shared';
import { and, between, eq, gte, inArray, lte, ne, sql } from 'drizzle-orm';
import type { z } from 'zod';
import type { Db } from '../common/util.js';
import { costs, customers, orderItems, orders, payments, wagePayments, workLogs } from '../db/schema.js';
import { costSql, labourSql, orderTotalSql, paidSql } from '../orders/orders.service.js';

type Range = z.infer<typeof rangeQuerySchema>;
const n = (v: unknown) => Number(v ?? 0);

/**
 * Business reports for a date range. Money is grouped by currency where it can differ;
 * profit figures use INR (costs and wages are recorded in INR).
 */
@Controller('reports')
export class ReportsController {
  constructor(@InjectDrizzle() private readonly db: Db) {}

  @Get('summary')
  async summary(@Query({ schema: rangeQuerySchema }) { from, to }: Range) {
    const paidRange = and(eq(payments.status, 'CAPTURED'), gte(payments.paidAt, new Date(`${from}T00:00:00+05:30`)), lte(payments.paidAt, new Date(`${to}T23:59:59+05:30`)));
    const month = (col: unknown) => sql<string>`to_char(${col}, 'YYYY-MM')`;

    const [revenueByCurrency, revenueByMethod, revenueByMonth, costsByCategory, costsByMonth, wagesEarned, wagesPaid, wagesByMonth, ordersByStatus, orderRows, topDesigns, receivables] =
      await Promise.all([
        this.db.select({ currency: payments.currency, amount: sql`sum(${payments.amountMinor})`.mapWith(Number), count: sql`count(*)`.mapWith(Number) }).from(payments).where(paidRange).groupBy(payments.currency),
        this.db.select({ method: payments.method, currency: payments.currency, amount: sql`sum(${payments.amountMinor})`.mapWith(Number) }).from(payments).where(paidRange).groupBy(payments.method, payments.currency),
        this.db.select({ month: month(sql`${payments.paidAt} at time zone 'Asia/Kolkata'`), amount: sql`sum(${payments.amountMinor})`.mapWith(Number) }).from(payments).where(and(paidRange, eq(payments.currency, 'INR'))).groupBy(sql`1`).orderBy(sql`1`),
        this.db.select({ category: costs.category, amount: sql`sum(${costs.amountMinor})`.mapWith(Number) }).from(costs).where(between(costs.spentOn, from, to)).groupBy(costs.category),
        this.db.select({ month: month(costs.spentOn), amount: sql`sum(${costs.amountMinor})`.mapWith(Number) }).from(costs).where(between(costs.spentOn, from, to)).groupBy(sql`1`).orderBy(sql`1`),
        this.db.select({ amount: sql`coalesce(sum(${workLogs.amountMinor}), 0)`.mapWith(Number) }).from(workLogs).where(between(workLogs.workedOn, from, to)),
        this.db.select({ amount: sql`coalesce(sum(${wagePayments.amountMinor}), 0)`.mapWith(Number) }).from(wagePayments).where(between(wagePayments.paidOn, from, to)),
        this.db.select({ month: month(workLogs.workedOn), amount: sql`sum(${workLogs.amountMinor})`.mapWith(Number) }).from(workLogs).where(between(workLogs.workedOn, from, to)).groupBy(sql`1`).orderBy(sql`1`),
        this.db.select({ status: orders.status, count: sql`count(*)`.mapWith(Number) }).from(orders).where(between(orders.orderDate, from, to)).groupBy(orders.status),
        this.db
          .select({ currency: orders.currency, total: orderTotalSql, cost: costSql, labour: labourSql })
          .from(orders)
          .where(and(between(orders.orderDate, from, to), ne(orders.status, 'CANCELLED'), ne(orders.status, 'ENQUIRY'))),
        this.db
          .select({ name: orderItems.name, qty: sql`sum(${orderItems.quantity})`.mapWith(Number), revenue: sql`sum(${orderItems.quantity} * ${orderItems.unitPriceMinor})`.mapWith(Number) })
          .from(orderItems)
          .innerJoin(orders, eq(orders.id, orderItems.orderId))
          .where(and(between(orders.orderDate, from, to), ne(orders.status, 'CANCELLED'), eq(orders.currency, 'INR')))
          .groupBy(orderItems.name)
          .orderBy(sql`2 desc`)
          .limit(8),
        this.db
          .select({ currency: orders.currency, due: sql`sum(${orderTotalSql} - ${paidSql})`.mapWith(Number) })
          .from(orders)
          .where(inArray(orders.status, ['CONFIRMED', 'IN_PRODUCTION', 'READY', 'SHIPPED', 'DELIVERED']))
          .groupBy(orders.currency),
      ]);

    const inr = orderRows.filter((o) => o.currency === 'INR');
    const orderValue = inr.reduce((s, o) => s + o.total, 0);
    const directCosts = inr.reduce((s, o) => s + o.cost, 0);
    const labour = inr.reduce((s, o) => s + o.labour, 0);
    const overheads = n(
      (await this.db.select({ a: sql`coalesce(sum(${costs.amountMinor}), 0)` }).from(costs).where(and(between(costs.spentOn, from, to), sql`${costs.orderId} is null`)))[0]?.a,
    );

    // One row per month across revenue / costs / wages, for the chart.
    const months = [...new Set([...revenueByMonth, ...costsByMonth, ...wagesByMonth].map((r) => r.month))].sort();
    const byMonth = months.map((m) => ({
      month: m,
      revenue: revenueByMonth.find((r) => r.month === m)?.amount ?? 0,
      costs: costsByMonth.find((r) => r.month === m)?.amount ?? 0,
      wages: wagesByMonth.find((r) => r.month === m)?.amount ?? 0,
    }));

    return {
      range: { from, to },
      revenue: { byCurrency: revenueByCurrency, byMethod: revenueByMethod },
      orders: {
        byStatus: ordersByStatus.map((s) => ({ ...s, label: ORDER_STATUS_LABELS[s.status as OrderStatus] })),
        count: orderRows.length,
      },
      costs: {
        byCategory: costsByCategory.map((c) => ({ ...c, label: COST_CATEGORY_LABELS[c.category as CostCategory] })),
        total: costsByCategory.reduce((s, c) => s + c.amount, 0),
        overheads,
      },
      wages: { earned: wagesEarned[0]?.amount ?? 0, paid: wagesPaid[0]?.amount ?? 0 },
      profitInr: { orderValue, directCosts, labour, overheads, grossMargin: orderValue - directCosts - labour, net: orderValue - directCosts - labour - overheads },
      byMonth,
      topDesigns,
      receivables,
    };
  }

  /** Order-level profit and loss as CSV (opens in Excel / Google Sheets). */
  @Get('orders.csv')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="satin-orders.csv"')
  async ordersCsv(@Query({ schema: rangeQuerySchema }) { from, to }: Range) {
    const rows = await this.db
      .select({
        number: orders.number, orderDate: orders.orderDate, deliveryDate: orders.deliveryDate, status: orders.status, customer: customers.name,
        title: orders.title, currency: orders.currency, total: orderTotalSql, paid: paidSql, cost: costSql, labour: labourSql,
      })
      .from(orders)
      .innerJoin(customers, eq(customers.id, orders.customerId))
      .where(between(orders.orderDate, from, to))
      .orderBy(orders.orderDate);
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const money = (m: number) => (m / 100).toFixed(2);
    const header = ['Order', 'Order date', 'Delivery date', 'Status', 'Customer', 'Title', 'Currency', 'Order value', 'Paid', 'Balance', 'Material costs', 'Labour', 'Margin'];
    const lines = rows.map((r) =>
      [r.number, r.orderDate, r.deliveryDate, r.status, r.customer, r.title, r.currency, money(r.total), money(r.paid), money(r.total - r.paid), money(r.cost), money(r.labour), money(r.total - r.cost - r.labour)]
        .map(esc)
        .join(','),
    );
    return '﻿' + [header.map(esc).join(','), ...lines].join('\r\n');
  }
}
