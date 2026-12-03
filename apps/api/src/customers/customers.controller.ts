import { Body, ConflictException, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { customerSchema, type CustomerInput } from '@satin/shared';
import { count, desc, eq, ilike, or } from 'drizzle-orm';
import { z } from 'zod';
import { type Db, found } from '../common/util.js';
import { customers, orders } from '../db/schema.js';

const listQuery = z.object({ q: z.string().trim().max(100).optional() });

@Controller('customers')
export class CustomersController {
  constructor(@InjectDrizzle() private readonly db: Db) {}

  @Get()
  list(@Query({ schema: listQuery }) { q }: z.infer<typeof listQuery>) {
    const like = q ? `%${q}%` : undefined;
    return this.db
      .select({ customer: customers, orderCount: count(orders.id) })
      .from(customers)
      .leftJoin(orders, eq(orders.customerId, customers.id))
      .where(like ? or(ilike(customers.name, like), ilike(customers.phone, like), ilike(customers.email, like)) : undefined)
      .groupBy(customers.id)
      .orderBy(desc(customers.createdAt))
      .limit(200)
      .then((rows) => rows.map((r) => ({ ...r.customer, orderCount: r.orderCount })));
  }

  @Get(':id')
  async get(@Param('id', { schema: z.uuid() }) id: string) {
    const [customer] = await this.db.select().from(customers).where(eq(customers.id, id));
    const customerOrders = await this.db.select().from(orders).where(eq(orders.customerId, id)).orderBy(desc(orders.orderDate));
    return { ...found(customer, 'Customer'), orders: customerOrders };
  }

  @Post()
  async create(@Body({ schema: customerSchema }) body: CustomerInput) {
    const [row] = await this.db.insert(customers).values(body).returning();
    return row;
  }

  @Patch(':id')
  async update(@Param('id', { schema: z.uuid() }) id: string, @Body({ schema: customerSchema.partial() }) body: Partial<CustomerInput>) {
    const [row] = await this.db.update(customers).set(body).where(eq(customers.id, id)).returning();
    return found(row, 'Customer');
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@Param('id', { schema: z.uuid() }) id: string) {
    const [{ n }] = await this.db.select({ n: count() }).from(orders).where(eq(orders.customerId, id));
    if (n > 0) throw new ConflictException('This customer has orders and cannot be deleted');
    await this.db.delete(customers).where(eq(customers.id, id));
  }
}
