// Website catalogue + site content: products, collections, photo uploads, homepage/SEO content and
// the Publish button that rebuilds the storefront.
import {
  BadRequestException, Body, ConflictException, Controller, Delete, Get, HttpCode, Injectable, Logger, Param, ParseUUIDPipe,
  Patch, Post, Put, Query, UploadedFile, UseInterceptors,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDrizzle } from '@nestjs/drizzle';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  collectionSchema, mergeSiteContent, productBulkSchema, productSchema, siteContentSchema,
  type CollectionInput, type ProductBulkInput, type ProductInput, type SiteContent,
} from '@satin/shared';
import { asc, count, desc, eq, ilike, inArray, or } from 'drizzle-orm';
import { spawn } from 'node:child_process';
import { Public, Roles } from '../common/auth.js';
import { found, type Db } from '../common/util.js';
import type { Env } from '../config/env.js';
import { collections, customers, orders, products, settings } from '../db/schema.js';
import { storeImage } from './images.js';

const partialProduct = productSchema.partial();
const partialCollection = collectionSchema.partial();

type RunState = { state: 'idle' | 'running' | 'ok' | 'failed'; startedAt?: string; finishedAt?: string; log: string };

@Injectable()
export class SiteService {
  private readonly logger = new Logger('Publish');
  private run: RunState = { state: 'idle', log: '' };

  constructor(@InjectDrizzle() private readonly db: Db, private readonly config: ConfigService<Env, true>) {}

  private async get<T>(key: string) {
    const [row] = await this.db.select().from(settings).where(eq(settings.key, key));
    return row?.value as T | undefined;
  }

  private async set(key: string, value: unknown) {
    await this.db.insert(settings).values({ key, value: value as object })
      .onConflictDoUpdate({ target: settings.key, set: { value: value as object } });
  }

  /** Marks the live site as out of date, so the admin shows "unpublished changes". */
  touch = () => this.set('contentChangedAt', new Date().toISOString());

  async content() {
    return mergeSiteContent(await this.get<SiteContent>('siteContent'));
  }

  async saveContent(input: SiteContent) {
    await this.assertPicks(input);
    await this.set('siteContent', input);
    await this.touch();
    return this.content();
  }

  /** Every homepage photo must point at a real product photo, or the storefront build would fail. */
  private async assertPicks(input: SiteContent) {
    const p = input.home.picks;
    const all = [...p.hero, ...p.inline, p.craft, p.custom, p.about, ...p.lookbook];
    const rows = await this.db.select({ slug: products.slug, images: products.images }).from(products)
      .where(inArray(products.slug, [...new Set(all.map(([s]) => s))]));
    const photos = new Map(rows.map((r) => [r.slug, r.images.length]));
    const bad = all.filter(([slug, n]) => (photos.get(slug) ?? 0) < n).map(([s, n]) => `${s} #${n}`);
    if (bad.length) throw new BadRequestException(`These photos no longer exist: ${[...new Set(bad)].join(', ')}`);
  }

  /** Product slugs the homepage uses (they can't be deleted until replaced there). */
  async pickedSlugs() {
    const p = (await this.content()).home.picks;
    return new Set([...p.hero, ...p.inline, p.craft, p.custom, p.about, ...p.lookbook].map(([s]) => s));
  }

  async status() {
    const [changedAt, publishedAt] = await Promise.all([this.get<string>('contentChangedAt'), this.get<string>('publishedAt')]);
    return {
      ...this.run,
      configured: Boolean(this.config.get('SITE_REBUILD_COMMAND', { infer: true })),
      changedAt: changedAt ?? null,
      publishedAt: publishedAt ?? null,
      pending: Boolean(changedAt && (!publishedAt || changedAt > publishedAt)),
    };
  }

  publish() {
    const command = this.config.get('SITE_REBUILD_COMMAND', { infer: true });
    if (!command) throw new BadRequestException('Publishing is not set up on this server (SITE_REBUILD_COMMAND).');
    if (this.run.state === 'running') throw new ConflictException('A publish is already running.');
    const startedAt = new Date().toISOString();
    this.run = { state: 'running', startedAt, log: '' };
    const child = spawn(command, { shell: true, env: process.env });
    const append = (chunk: Buffer) => { this.run.log = (this.run.log + chunk.toString()).slice(-6000); };
    child.stdout.on('data', append);
    child.stderr.on('data', append);
    child.on('close', async (code) => {
      this.run = { ...this.run, state: code === 0 ? 'ok' : 'failed', finishedAt: new Date().toISOString() };
      if (code === 0) await this.set('publishedAt', startedAt);
      else this.logger.error(`Publish failed (${code}):\n${this.run.log.slice(-1500)}`);
    });
    child.on('error', (e) => { this.run = { ...this.run, state: 'failed', log: `${this.run.log}\n${e.message}` }; });
    return this.run;
  }
}

@Controller('uploads')
export class UploadsController {
  @Post()
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 25 * 1024 * 1024 } }))
  async upload(@UploadedFile() file?: { buffer: Buffer; mimetype: string }) {
    if (!file || !file.mimetype.startsWith('image/')) throw new BadRequestException('Choose a photo (JPG, PNG, WebP or HEIC).');
    try {
      return await storeImage(file.buffer);
    } catch {
      throw new BadRequestException('That file could not be read as a photo.');
    }
  }
}

@Controller('products')
export class ProductsController {
  constructor(@InjectDrizzle() private readonly db: Db, private readonly site: SiteService) {}

  @Get()
  list(@Query('q') q?: string) {
    const like = q?.trim() ? `%${q.trim()}%` : undefined;
    return this.db
      .select({
        id: products.id, slug: products.slug, name: products.name, collectionId: products.collectionId,
        collectionName: collections.name, images: products.images, price: products.price, priceFrom: products.priceFrom,
        availability: products.availability, featured: products.featured, hidden: products.hidden,
        sortOrder: products.sortOrder, updatedAt: products.updatedAt,
      })
      .from(products)
      .innerJoin(collections, eq(collections.id, products.collectionId))
      .where(like ? or(ilike(products.name, like), ilike(products.slug, like)) : undefined)
      .orderBy(asc(collections.sortOrder), asc(products.sortOrder), asc(products.name));
  }

  @Get(':id')
  async get(@Param('id', ParseUUIDPipe) id: string) {
    return found((await this.db.select().from(products).where(eq(products.id, id)))[0], 'Product');
  }

  @Post()
  async create(@Body({ schema: productSchema }) body: ProductInput) {
    await this.assertSlugFree(body.slug);
    const [row] = await this.db.insert(products).values(body).returning();
    await this.site.touch();
    return row;
  }

  @Patch(':id')
  async update(@Param('id', ParseUUIDPipe) id: string, @Body({ schema: partialProduct }) body: Partial<ProductInput>) {
    if (body.slug) await this.assertSlugFree(body.slug, id);
    const [row] = await this.db.update(products).set(body).where(eq(products.id, id)).returning();
    await this.site.touch();
    return found(row, 'Product');
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    await this.bulk({ ids: [id], action: 'delete' });
  }

  /** Multi-select actions from the products list. */
  @Post('bulk')
  async bulk(@Body({ schema: productBulkSchema }) { ids, action, collectionId }: ProductBulkInput) {
    const where = inArray(products.id, ids);
    if (action === 'delete') {
      const picked = await this.site.pickedSlugs();
      const used = (await this.db.select({ name: products.name, slug: products.slug }).from(products).where(where))
        .filter((p) => picked.has(p.slug));
      if (used.length) {
        throw new ConflictException(`Used on the homepage — replace them there first: ${used.map((p) => p.name).join(', ')}`);
      }
      await this.db.delete(products).where(where);
    } else if (action === 'move') {
      if (!collectionId) throw new BadRequestException('Choose a collection');
      await this.db.update(products).set({ collectionId }).where(where);
    } else {
      const set = { hide: { hidden: true }, show: { hidden: false }, feature: { featured: true }, unfeature: { featured: false } }[action];
      await this.db.update(products).set(set).where(where);
    }
    await this.site.touch();
    return { ok: true, count: ids.length };
  }

  private async assertSlugFree(slug: string, exceptId?: string) {
    const [row] = await this.db.select({ id: products.id }).from(products).where(eq(products.slug, slug));
    if (row && row.id !== exceptId) throw new ConflictException(`Another product already uses the address /designs/${slug}`);
  }
}

@Controller('collections')
export class CollectionsController {
  constructor(@InjectDrizzle() private readonly db: Db, private readonly site: SiteService) {}

  @Get()
  list() {
    return this.db
      .select({ collection: collections, productCount: count(products.id) })
      .from(collections)
      .leftJoin(products, eq(products.collectionId, collections.id))
      .groupBy(collections.id)
      .orderBy(asc(collections.sortOrder), asc(collections.name))
      .then((rows) => rows.map((r) => ({ ...r.collection, productCount: r.productCount })));
  }

  @Post()
  async create(@Body({ schema: collectionSchema }) body: CollectionInput) {
    const [row] = await this.db.insert(collections).values(body).returning().catch(() => {
      throw new ConflictException(`Another collection already uses /collections/${body.slug}`);
    });
    await this.site.touch();
    return row;
  }

  @Patch(':id')
  async update(@Param('id', ParseUUIDPipe) id: string, @Body({ schema: partialCollection }) body: Partial<CollectionInput>) {
    const [row] = await this.db.update(collections).set(body).where(eq(collections.id, id)).returning().catch(() => {
      throw new ConflictException(`Another collection already uses /collections/${body.slug}`);
    });
    await this.site.touch();
    return found(row, 'Collection');
  }

  @Roles('OWNER')
  @Delete(':id')
  @HttpCode(204)
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    const [{ n }] = await this.db.select({ n: count() }).from(products).where(eq(products.collectionId, id));
    if (n) throw new ConflictException(`Move or delete its ${n} product${n === 1 ? '' : 's'} first.`);
    await this.db.delete(collections).where(eq(collections.id, id));
    await this.site.touch();
  }
}

@Controller('site')
export class SiteController {
  constructor(private readonly site: SiteService) {}

  @Get('content')
  content() {
    return this.site.content();
  }

  @Put('content')
  save(@Body({ schema: siteContentSchema }) body: SiteContent) {
    return this.site.saveContent(body);
  }

  @Get('publish')
  status() {
    return this.site.status();
  }

  @Post('publish')
  publish() {
    return this.site.publish();
  }
}

/** Ctrl+K search across orders, customers and products. */
@Controller('search')
export class SearchController {
  constructor(@InjectDrizzle() private readonly db: Db) {}

  @Get()
  async search(@Query('q') q = '') {
    const term = q.trim();
    if (term.length < 2) return { orders: [], customers: [], products: [] };
    const like = `%${term}%`;
    const [o, c, p] = await Promise.all([
      this.db.select({ id: orders.id, number: orders.number, title: orders.title, status: orders.status, customerName: customers.name })
        .from(orders).innerJoin(customers, eq(customers.id, orders.customerId))
        .where(or(ilike(orders.title, like), ilike(customers.name, like), ilike(customers.phone, like), ilike(orders.number, like)))
        .orderBy(desc(orders.createdAt)).limit(6),
      this.db.select({ id: customers.id, name: customers.name, phone: customers.phone }).from(customers)
        .where(or(ilike(customers.name, like), ilike(customers.phone, like), ilike(customers.email, like))).limit(6),
      this.db.select({ id: products.id, name: products.name, slug: products.slug, images: products.images }).from(products)
        .where(or(ilike(products.name, like), ilike(products.slug, like))).limit(6),
    ]);
    return { orders: o, customers: c, products: p.map(({ images, ...r }) => ({ ...r, image: images[0]?.src ?? null })) };
  }
}

/** Everything the storefront build needs, in one call (scripts/sync-catalog.mjs). */
@Public()
@Controller('public/catalog')
export class PublicCatalogController {
  constructor(@InjectDrizzle() private readonly db: Db, private readonly site: SiteService) {}

  @Get()
  async catalog() {
    const [cols, prods, content] = await Promise.all([
      this.db.select().from(collections).orderBy(asc(collections.sortOrder)),
      this.db.select({ product: products, collection: collections.slug }).from(products)
        .innerJoin(collections, eq(collections.id, products.collectionId)).orderBy(asc(products.sortOrder)),
      this.site.content(),
    ]);
    return { collections: cols, products: prods.map((r) => ({ ...r.product, collection: r.collection })), content };
  }
}
