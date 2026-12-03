import { Body, ConflictException, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDrizzle } from '@nestjs/drizzle';
import { Throttle } from '@nestjs/throttler';
import { MEASUREMENT_FIELDS, measurementLinkCreateSchema, measurementSubmitSchema, type MeasurementSubmitInput } from '@satin/shared';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { CurrentUser, Public, type SessionUser } from '../common/auth.js';
import { type Db, found, newToken } from '../common/util.js';
import type { Env } from '../config/env.js';
import { customers, measurementLinks, orders } from '../db/schema.js';
import { NotificationsService } from '../reminders/notifications.js';
import { SettingsService } from '../settings/settings.js';

const token = { schema: z.string().regex(/^[A-Za-z0-9_-]{20,64}$/) };

/** Admin side: create a measurement link for a customer/order and see what came back. */
@Controller('measurements')
export class MeasurementsController {
  private readonly webOrigin: string;

  constructor(@InjectDrizzle() private readonly db: Db, config: ConfigService<Env, true>) {
    this.webOrigin = config.get('WEB_ORIGIN', { infer: true }).split(',')[0].trim();
  }

  private url(t: string) {
    return `${this.webOrigin}/measurements?t=${t}`;
  }

  @Get()
  async list(@Query({ schema: z.object({ orderId: z.uuid().optional(), customerId: z.uuid().optional() }) }) q: { orderId?: string; customerId?: string }) {
    const rows = await this.db
      .select({ m: measurementLinks, customerName: customers.name, orderNumber: orders.number })
      .from(measurementLinks)
      .leftJoin(customers, eq(customers.id, measurementLinks.customerId))
      .leftJoin(orders, eq(orders.id, measurementLinks.orderId))
      .where(and(q.orderId ? eq(measurementLinks.orderId, q.orderId) : undefined, q.customerId ? eq(measurementLinks.customerId, q.customerId) : undefined))
      .orderBy(desc(measurementLinks.createdAt))
      .limit(200);
    return rows.map((r) => ({ ...r.m, customerName: r.customerName, orderNumber: r.orderNumber, url: this.url(r.m.token) }));
  }

  @Post()
  async create(@Body({ schema: measurementLinkCreateSchema }) body: z.infer<typeof measurementLinkCreateSchema>, @CurrentUser() user: SessionUser) {
    let customerId = body.customerId ?? null;
    if (body.orderId && !customerId) {
      const [o] = await this.db.select({ customerId: orders.customerId }).from(orders).where(eq(orders.id, body.orderId));
      customerId = found(o, 'Order').customerId;
    }
    const [row] = await this.db.insert(measurementLinks).values({ ...body, customerId, token: newToken(), createdBy: user.id }).returning();
    return { ...row, url: this.url(row.token) };
  }
}

/** Customer side, used by the storefront's /measurements page (tutorial video + form). */
@Public()
@Throttle({ default: { limit: 20, ttl: 60_000 } })
@Controller('public/measurements/:token')
export class PublicMeasurementsController {
  constructor(
    @InjectDrizzle() private readonly db: Db,
    private readonly settings: SettingsService,
    private readonly notifications: NotificationsService,
  ) {}

  @Get()
  async get(@Param('token', token) t: string) {
    const [row] = await this.db
      .select({ m: measurementLinks, customerName: customers.name, orderTitle: orders.title })
      .from(measurementLinks)
      .leftJoin(customers, eq(customers.id, measurementLinks.customerId))
      .leftJoin(orders, eq(orders.id, measurementLinks.orderId))
      .where(eq(measurementLinks.token, t));
    const { m, customerName, orderTitle } = found(row, 'Measurement link');
    const { measurementVideoUrl, businessName } = await this.settings.all();
    return {
      businessName,
      videoUrl: measurementVideoUrl,
      fields: MEASUREMENT_FIELDS,
      customerFirstName: customerName?.split(' ')[0] ?? null,
      orderTitle,
      note: m.note,
      submitted: Boolean(m.submittedAt),
      unit: m.unit,
      values: m.values,
    };
  }

  @Post()
  @HttpCode(200)
  async submit(@Param('token', token) t: string, @Body({ schema: measurementSubmitSchema }) body: MeasurementSubmitInput) {
    const [link] = await this.db.select().from(measurementLinks).where(eq(measurementLinks.token, t));
    const m = found(link, 'Measurement link');
    if (m.submittedAt && Date.now() - m.submittedAt.getTime() > 7 * 86_400_000) {
      throw new ConflictException('These measurements are locked. Please message us to change them.');
    }
    await this.db
      .update(measurementLinks)
      .set({ unit: body.unit, values: body.values as Record<string, number>, customerNotes: body.notes, submittedAt: new Date() })
      .where(eq(measurementLinks.id, m.id));
    const [c] = m.customerId ? await this.db.select({ name: customers.name }).from(customers).where(eq(customers.id, m.customerId)) : [];
    await this.notifications.notifyAll({
      kind: 'MEASUREMENT',
      title: `Measurements received${c ? ` from ${c.name}` : ''}`,
      link: m.orderId ? `/orders/view?id=${m.orderId}` : '/measurements',
    });
    return { ok: true };
  }
}
