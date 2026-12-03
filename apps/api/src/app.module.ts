import { Controller, Get, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { DrizzleModule, InjectDrizzle } from '@nestjs/drizzle';
import { createObserveModule } from '@nestjs/observe';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { AuthController } from './auth/auth.controller.js';
import { AuthService } from './auth/auth.service.js';
import {
  CollectionsController, ProductsController, PublicCatalogController, SearchController, SiteController, SiteService, UploadsController,
} from './catalog/catalog.js';
import { SessionGuard } from './auth/session.guard.js';
import { Public } from './common/auth.js';
import type { Db } from './common/util.js';
import { envSchema, type Env } from './config/env.js';
import { CostsController } from './costs/costs.controller.js';
import { CustomersController } from './customers/customers.controller.js';
import { MeasurementsController, PublicMeasurementsController } from './measurements/measurements.controller.js';
import { OrdersController } from './orders/orders.controller.js';
import { OrdersService } from './orders/orders.service.js';
import { Gateways } from './payments/gateways.js';
import { PaymentsController, PublicPayController, WebhooksController } from './payments/payments.controller.js';
import { PaymentsService } from './payments/payments.service.js';
import { EnquiriesController } from './public/enquiries.controller.js';
import { NotificationsController, NotificationsService } from './reminders/notifications.js';
import { ReminderJob, RemindersController } from './reminders/reminders.js';
import { ReportsController } from './reports/reports.controller.js';
import { PublicSettingsController, SettingsController, SettingsService } from './settings/settings.js';
import { UsersController } from './users/users.controller.js';
import { WorkersController } from './workers/workers.controller.js';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Public()
@Controller('health')
class HealthController {
  constructor(@InjectDrizzle() private readonly db: Db) {}

  @Get()
  async health() {
    await this.db.execute(sql`select 1`);
    return { ok: true };
  }
}

@Module({
  imports: [
    // Errors, traces and logs to NestJS Observe once OBSERVE_APP_KEY / OBSERVE_APP_SECRET are set
    // (`npx @nestjs/observe link`). Without them nothing is sent.
    ObserveModule.forRoot({
      appKey: process.env.OBSERVE_APP_KEY ?? 'YOUR_APP_KEY',
      appSecret: process.env.OBSERVE_APP_SECRET ?? 'YOUR_APP_SECRET',
      serviceId: 'satin-api',
    }),
    ConfigModule.forRoot({ isGlobal: true, cache: true, validationSchema: envSchema }),
    DrizzleModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        drizzle,
        connection: config.get('DATABASE_URL', { infer: true }),
      }),
    }),
    ScheduleModule.forRoot(),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 300 }]),
  ],
  controllers: [
    HealthController, AuthController, UsersController, SettingsController, PublicSettingsController, NotificationsController,
    CustomersController, OrdersController, PaymentsController, PublicPayController, WebhooksController,
    MeasurementsController, PublicMeasurementsController, CostsController, WorkersController, RemindersController,
    ReportsController, EnquiriesController,
    ProductsController, CollectionsController, UploadsController, SiteController, SearchController, PublicCatalogController,
  ],
  providers: [
    AuthService, SettingsService, NotificationsService, OrdersService, Gateways, PaymentsService, ReminderJob, SiteService,
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: SessionGuard },
  ],
})
export class AppModule {}
