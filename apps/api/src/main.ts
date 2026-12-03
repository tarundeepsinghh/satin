import { StandardSchemaValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import { AppModule, ObserveInstrument } from './app.module.js';
import { uploadDir } from './catalog/images.js';
import type { Env } from './config/env.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    instrument: ObserveInstrument,
    rawBody: true, // gateway webhooks verify signatures against the raw body
  });
  const config = app.get(ConfigService<Env, true>);
  const origins = [config.get('ADMIN_ORIGIN', { infer: true }), config.get('WEB_ORIGIN', { infer: true })]
    .flatMap((o) => o.split(','))
    .map((o) => o.trim());

  app.set('trust proxy', 1); // behind nginx: real client IPs for rate limiting
  app.use(cookieParser());
  app.enableCors({ origin: origins, credentials: true });
  app.useGlobalPipes(new StandardSchemaValidationPipe());
  app.enableShutdownHooks();
  // Product photos: content-hash names, so they can be cached forever.
  app.useStaticAssets(uploadDir(), { prefix: '/uploads/', maxAge: '365d', immutable: true, index: false });

  await app.listen(config.get('PORT', { infer: true }));
}
await bootstrap();
