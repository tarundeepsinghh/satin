import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { listQuerySchema, orderCreateSchema, orderStatusSchema, orderUpdateSchema, rangeQuerySchema, type OrderInput } from '@satin/shared';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { CurrentUser, Roles, type SessionUser } from '../common/auth.js';
import type { Db } from '../common/util.js';
import { orders } from '../db/schema.js';
import { OrdersService } from './orders.service.js';

const uuid = { schema: z.uuid() };

@Controller('orders')
export class OrdersController {
  constructor(private readonly orders: OrdersService, @InjectDrizzle() private readonly db: Db) {}

  @Get()
  list(@Query({ schema: listQuerySchema }) q: z.infer<typeof listQuerySchema>) {
    return this.orders.list(q);
  }

  @Get('calendar')
  calendar(@Query({ schema: rangeQuerySchema }) q: z.infer<typeof rangeQuerySchema>) {
    return this.orders.calendar(q.from, q.to);
  }

  @Get(':id')
  get(@Param('id', uuid) id: string) {
    return this.orders.detail(id);
  }

  @Post()
  create(@Body({ schema: orderCreateSchema }) body: OrderInput, @CurrentUser() user: SessionUser) {
    return this.orders.create(body, user.id);
  }

  @Patch(':id')
  update(@Param('id', uuid) id: string, @Body({ schema: orderUpdateSchema }) body: Partial<OrderInput>) {
    return this.orders.update(id, body);
  }

  @Patch(':id/status')
  status(@Param('id', uuid) id: string, @Body({ schema: orderStatusSchema }) body: z.infer<typeof orderStatusSchema>) {
    return this.orders.setStatus(id, body.status);
  }

  /** Owner only. Payments and wage logs keep their history (their order link is cleared). */
  @Roles('OWNER')
  @Delete(':id')
  @HttpCode(204)
  async remove(@Param('id', uuid) id: string) {
    await this.db.delete(orders).where(eq(orders.id, id));
  }
}
