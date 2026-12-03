import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { costSchema, isoDate, type CostInput } from '@satin/shared';
import { and, between, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { CurrentUser, type SessionUser } from '../common/auth.js';
import { type Db, found } from '../common/util.js';
import { costs, orders } from '../db/schema.js';

const listQuery = z.object({ from: isoDate.optional(), to: isoDate.optional(), orderId: z.uuid().optional() });

/** Costs per order (fabric, embroidery…) and general overheads (orderId empty). */
@Controller('costs')
export class CostsController {
  constructor(@InjectDrizzle() private readonly db: Db) {}

  @Get()
  async list(@Query({ schema: listQuery }) q: z.infer<typeof listQuery>) {
    const rows = await this.db
      .select({ cost: costs, orderNumber: orders.number })
      .from(costs)
      .leftJoin(orders, eq(orders.id, costs.orderId))
      .where(and(q.orderId ? eq(costs.orderId, q.orderId) : undefined, q.from && q.to ? between(costs.spentOn, q.from, q.to) : undefined))
      .orderBy(desc(costs.spentOn))
      .limit(500);
    return rows.map((r) => ({ ...r.cost, orderNumber: r.orderNumber }));
  }

  @Post()
  async create(@Body({ schema: costSchema }) body: CostInput, @CurrentUser() user: SessionUser) {
    const [row] = await this.db.insert(costs).values({ ...body, createdBy: user.id }).returning();
    return row;
  }

  @Patch(':id')
  async update(@Param('id', { schema: z.uuid() }) id: string, @Body({ schema: costSchema.partial() }) body: Partial<CostInput>) {
    const [row] = await this.db.update(costs).set(body).where(eq(costs.id, id)).returning();
    return found(row, 'Cost');
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@Param('id', { schema: z.uuid() }) id: string) {
    await this.db.delete(costs).where(eq(costs.id, id));
  }
}
