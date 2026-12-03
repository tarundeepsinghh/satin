// Art direction: which photo goes where. Each pick is [design slug, photo number (1-based)].
import { getCollection, getEntry } from 'astro:content';

type Pick = readonly [slug: string, photo: number];

// Edited in the admin (Website → Homepage); defaults live in @satin/shared (SITE_CONTENT_DEFAULTS).
const picked = __SATIN_CONTENT__.home.picks;
export const editorial = picked;

export async function pick([slug, photo]: Pick) {
  const design = await getEntry('designs', slug);
  const image = design?.data.images[photo - 1];
  if (!design || !image) {
    // A hidden or renamed product: fall back to the first photo of the first design rather than failing the build.
    console.warn(`editorial pick not found: ${slug} #${photo}`);
    const [first] = (await getCollection('designs')).filter((d) => d.data.images.length);
    return { ...first.data.images[0], href: `/designs/${first.id}`, name: first.data.name };
  }
  return { ...image, href: `/designs/${slug}`, name: design.data.name };
}

export const picks = (list: readonly Pick[]) => Promise.all(list.map(pick));
