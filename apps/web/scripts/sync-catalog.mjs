// Pulls the catalogue and site content the admin manages from the Satin API into .catalog/
// (git-ignored), which the content collections and astro.config.mjs read at build time.
//   pnpm sync          (runs before every production build; see deploy/publish-site.sh)
// If the API can't be reached, the last synced copy (or the Markdown in src/content) is kept.
import { copyFile, cp, mkdir, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { basename, join } from 'node:path';

try { process.loadEnvFile('.env'); } catch { /* env from the environment */ }
const api = (process.env.SATIN_API_URL || process.env.PUBLIC_API_URL || 'http://localhost:4100').replace(/\/$/, '');
const root = join(import.meta.dirname, '..');
const out = join(root, '.catalog');
const next = join(root, '.catalog-next');

let data;
try {
  const res = await fetch(`${api}/public/catalog`, { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  data = await res.json();
  if (!data.products?.length) throw new Error('the catalogue is empty — run `pnpm db:import-catalog` in apps/api once');
} catch (e) {
  console.warn(`⚠ Catalogue sync skipped (${api}: ${e.message}). Building from the ${existsSync(out) ? 'last synced copy' : 'Markdown in src/content'}.`);
  process.exit(0);
}

await rm(next, { recursive: true, force: true });
await Promise.all(['designs', 'collections', 'images'].map((d) => mkdir(join(next, d), { recursive: true })));

/** Drops null/undefined/empty-string keys (the content schema uses optional, not nullable). */
const clean = (o) =>
  Array.isArray(o) ? o.map(clean)
  : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).filter(([, v]) => v != null && v !== '').map(([k, v]) => [k, clean(v)]))
  : o;

let fetched = 0;
async function image(img) {
  if (!img.src.startsWith('/uploads/')) return img; // full URL
  const name = basename(img.src);
  const cached = join(out, 'images', name);
  if (existsSync(join(next, 'images', name))) { /* already copied */ }
  else if (existsSync(cached)) await copyFile(cached, join(next, 'images', name));
  else {
    const res = await fetch(`${api}${img.src}`);
    if (!res.ok) throw new Error(`Photo ${img.src}: HTTP ${res.status}`);
    await writeFile(join(next, 'images', name), Buffer.from(await res.arrayBuffer()));
    fetched++;
  }
  return { src: `../images/${name}`, alt: img.alt ?? '' };
}

// Frontmatter is JSON, which is valid YAML.
const md = (front, body) => `---\n${JSON.stringify(clean(front), null, 2)}\n---\n\n${body ?? ''}\n`;

const visible = new Set();
for (const c of data.collections.filter((c) => !c.hidden)) {
  visible.add(c.slug);
  const front = {
    name: c.name, summary: c.summary, numeral: c.numeral, cover: c.cover && (await image(c.cover)), featured: c.featured,
    order: c.sortOrder, updated: c.updatedAt, seo: c.seo,
  };
  await writeFile(join(next, 'collections', `${c.slug}.md`), md(front, c.description));
}

let count = 0;
for (const p of data.products.filter((p) => !p.hidden && visible.has(p.collection))) {
  const images = [];
  for (const img of p.images) images.push(await image(img));
  const front = {
    name: p.name, collection: p.collection, summary: p.summary, images,
    price: p.price ? { amount: p.price, startingFrom: p.priceFrom } : null,
    availability: p.availability, customisable: p.customisable, customisationNotes: p.customisationNotes,
    materials: p.materials, featured: p.featured, order: p.sortOrder, updated: p.updatedAt, seo: p.seo,
  };
  await writeFile(join(next, 'designs', `${p.slug}.md`), md(front, p.description));
  count++;
}

await writeFile(join(next, 'content.json'), JSON.stringify(data.content, null, 2));
await rm(out, { recursive: true, force: true });
// rename is atomic; Windows refuses it while a watcher holds the folder, so copy instead there.
await rename(next, out).catch(async () => {
  await cp(next, out, { recursive: true });
  await rm(next, { recursive: true, force: true });
});
const photos = (await readdir(join(out, 'images'))).length;
console.log(`✓ Synced ${visible.size} collections, ${count} designs, ${photos} photos (${fetched} downloaded) from ${api}`);
