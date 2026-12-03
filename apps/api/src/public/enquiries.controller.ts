import { Body, Controller, Headers, HttpCode, Post, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDrizzle } from '@nestjs/drizzle';
import { Throttle } from '@nestjs/throttler';
import { eq, or } from 'drizzle-orm';
import { z } from 'zod';
import { Public } from '../common/auth.js';
import { type Db, today } from '../common/util.js';
import type { Env } from '../config/env.js';
import { customers, orderItems, orders } from '../db/schema.js';
import { NotificationsService } from '../reminders/notifications.js';

const enquirySchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.email().trim().toLowerCase(),
  phone: z.string().trim().max(30),
  location: z.string().trim().max(100).optional(),
  category: z.string().trim().max(80),
  occasion: z.string().trim().max(120),
  description: z.string().trim().max(3000),
  design: z.string().trim().max(150).optional(),
  eventDate: z.iso.date().optional(),
  budget: z.string().trim().max(60).optional(),
  reference: z.string().trim().max(40),
  details: z.string().trim().max(6000).optional(),
});

/**
 * Custom-outfit enquiries from the website. Called server-to-server by the storefront's
 * enquiry endpoint, so each enquiry shows up in the admin as an ENQUIRY order.
 */
@Public()
@Throttle({ default: { limit: 10, ttl: 60_000 } })
@Controller('public/enquiries')
export class EnquiriesController {
  constructor(
    @InjectDrizzle() private readonly db: Db,
    private readonly notifications: NotificationsService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  @Post()
  @HttpCode(201)
  async create(@Headers('x-enquiry-key') key: string | undefined, @Body({ schema: enquirySchema }) e: z.infer<typeof enquirySchema>) {
    const expected = this.config.get('ENQUIRY_API_KEY', { infer: true });
    if (!expected || key !== expected) throw new UnauthorizedException();
    const orderId = await this.db.transaction(async (tx) => {
      let [customer] = await tx.select().from(customers).where(or(eq(customers.email, e.email), eq(customers.phone, e.phone)));
      if (!customer) {
        [customer] = await tx.insert(customers).values({ name: e.name, email: e.email, phone: e.phone, city: e.location }).returning();
      }
      const [order] = await tx
        .insert(orders)
        .values({
          customerId: customer.id,
          title: `${e.category}${e.occasion ? ` for ${e.occasion}` : ''}`.slice(0, 160),
          status: 'ENQUIRY',
          orderDate: today(),
          eventDate: e.eventDate,
          isCustomSize: true,
          notes: [`Website enquiry ${e.reference}`, e.description, e.details].filter(Boolean).join('\n\n'),
        })
        .returning({ id: orders.id });
      await tx.insert(orderItems).values({ orderId: order.id, name: e.design ? `Custom version of ${e.design}` : e.category, size: 'CUSTOM', quantity: 1, unitPriceMinor: 0 });
      return order.id;
    });
    await this.notifications.notifyAll({ kind: 'ENQUIRY', title: `New enquiry from ${e.name}`, body: `${e.category} · ${e.occasion}`, link: `/orders/view?id=${orderId}` });
    return { ok: true };
  }
}
