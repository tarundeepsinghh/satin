import { Body, Controller, Get, Injectable, Put } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { settingsSchema, type SettingsInput } from '@satin/shared';
import { Public, Roles } from '../common/auth.js';
import type { Db } from '../common/util.js';
import { settings } from '../db/schema.js';

export const DEFAULT_SETTINGS: SettingsInput = {
  businessName: 'Satin by Sukhmani',
  measurementVideoUrl: null,
  reminderLeadDays: [7, 2, 0],
  notifyEmail: null,
};

@Injectable()
export class SettingsService {
  constructor(@InjectDrizzle() private readonly db: Db) {}

  async all(): Promise<SettingsInput> {
    const rows = await this.db.select().from(settings);
    const stored = Object.fromEntries(rows.filter((r) => r.key in DEFAULT_SETTINGS).map((r) => [r.key, r.value]));
    return { ...DEFAULT_SETTINGS, ...stored } as SettingsInput;
  }

  async save(input: SettingsInput) {
    for (const [key, value] of Object.entries(input)) {
      await this.db.insert(settings).values({ key, value: value as object }).onConflictDoUpdate({ target: settings.key, set: { value: value as object } });
    }
    return this.all();
  }
}

@Controller('settings')
export class SettingsController {
  constructor(private readonly settings: SettingsService) {}

  @Get()
  get() {
    return this.settings.all();
  }

  @Roles('OWNER')
  @Put()
  put(@Body({ schema: settingsSchema }) body: SettingsInput) {
    return this.settings.save(body);
  }
}

/** What the storefront may know: brand name and the measurement tutorial video. */
@Public()
@Controller('public/settings')
export class PublicSettingsController {
  constructor(private readonly settings: SettingsService) {}

  @Get()
  async get() {
    const s = await this.settings.all();
    return { businessName: s.businessName, measurementVideoUrl: s.measurementVideoUrl };
  }
}
