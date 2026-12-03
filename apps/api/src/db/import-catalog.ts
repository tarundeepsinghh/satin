// One-time import of the storefront's Markdown catalogue (apps/web/src/content) into the database,
// with every photo converted and stored in UPLOAD_DIR. Safe to re-run: existing slugs are skipped
// unless --force, which overwrites them.
//   pnpm db:import-catalog [--force]
import { readdir, readFile } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { parse } from 'yaml';
import { storeImage } from '../catalog/images.js';
import { collections, products } from './schema.js';

try { process.loadEnvFile('.env'); } catch { /* env from the environment */ }
const force = process.argv.includes('--force');
const db = drizzle(process.env.DATABASE_URL!);
const contentDir = resolve(import.meta.dirname, '../../../web/src/content');

type Img = { src: string; alt?: string };
type Front = Record<string, any>;

async function readEntries(dir: string) {
  const files = (await readdir(join(contentDir, dir))).filter((f) => f.endsWith('.md'));
  return Promise.all(files.map(async (f) => {
    const path = join(contentDir, dir, f);
    const raw = await readFile(path, 'utf8');
    const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(raw);
    if (!m) throw new Error(`No frontmatter in ${path}`);
    return { slug: basename(f, '.md'), path, data: parse(m[1]) as Front, body: m[2].trim() };
  }));
}

const stored = new Map<string, string>();
async function image(img: Img, mdPath: string) {
  if (/^https?:\/\//.test(img.src)) return { src: img.src, alt: img.alt ?? '' };
  const file = resolve(dirname(mdPath), img.src);
  if (!stored.has(file)) stored.set(file, (await storeImage(await readFile(file))).src);
  return { src: stored.get(file)!, alt: img.alt ?? '' };
}

const seo = (d: Front) => ({ title: d.seo?.title ?? null, description: d.seo?.description ?? null });

const collectionIds = new Map<string, string>();
for (const c of await readEntries('collections')) {
  const [existing] = await db.select({ id: collections.id }).from(collections).where(eq(collections.slug, c.slug));
  const values = {
    slug: c.slug, name: c.data.name, summary: c.data.summary, description: c.body, numeral: c.data.numeral ?? null,
    cover: c.data.cover ? await image(c.data.cover, c.path) : null, featured: !!c.data.featured, hidden: !!c.data.draft,
    sortOrder: c.data.order ?? 100, seo: seo(c.data),
  };
  if (existing && !force) { collectionIds.set(c.slug, existing.id); continue; }
  const [row] = existing
    ? await db.update(collections).set(values).where(eq(collections.id, existing.id)).returning()
    : await db.insert(collections).values(values).returning();
  collectionIds.set(c.slug, row.id);
  console.log(`collection ${c.slug}`);
}

let done = 0;
for (const p of await readEntries('designs')) {
  const [existing] = await db.select({ id: products.id }).from(products).where(eq(products.slug, p.slug));
  if (existing && !force) continue;
  const collectionId = collectionIds.get(p.data.collection);
  if (!collectionId) { console.warn(`skip ${p.slug}: unknown collection ${p.data.collection}`); continue; }
  const images = [];
  for (const img of p.data.images ?? []) images.push(await image(img, p.path));
  const values = {
    slug: p.slug, name: p.data.name, collectionId, summary: p.data.summary, description: p.body, images,
    price: p.data.price?.amount ? Math.round(p.data.price.amount) : null, priceFrom: p.data.price?.startingFrom ?? true,
    availability: p.data.availability ?? 'made-to-order', customisable: p.data.customisable ?? true,
    customisationNotes: p.data.customisationNotes ?? null, materials: p.data.materials ?? [], featured: !!p.data.featured,
    hidden: !!p.data.draft, sortOrder: p.data.order ?? 100, seo: seo(p.data),
  };
  if (existing) await db.update(products).set(values).where(eq(products.id, existing.id));
  else await db.insert(products).values(values);
  done++;
  console.log(`product ${p.slug} (${images.length} photos)`);
}
console.log(`✓ ${collectionIds.size} collections, ${done} products imported, ${stored.size} photos stored`);
process.exit(0);
