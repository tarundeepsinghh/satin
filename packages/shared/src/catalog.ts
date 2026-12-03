// Website catalogue (products, collections) and editable site content (homepage, contact, SEO).
// The admin edits these, the API stores them, and the storefront pulls them at build time.
import { z } from 'zod';

export const AVAILABILITY = ['made-to-order', 'available', 'sold-out', 'archived'] as const;
export type Availability = (typeof AVAILABILITY)[number];

const nullable = (schema: z.ZodType) => z.preprocess((v) => (v === '' || v === undefined ? null : v), schema.nullable());
const optText = (max: number) => nullable(z.string().trim().max(max)) as z.ZodType<string | null>;
const text = (max: number) => z.string().trim().max(max);

export const slugSchema = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Lowercase letters, numbers and dashes only');

/** Turns a name into a URL slug: "Gul Kurta Set" → "gul-kurta-set". */
export const slugify = (s: string) =>
  s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);

/** `src` is an uploaded image path (/uploads/….webp) or a full URL. */
export const imageSchema = z.object({ src: z.string().trim().min(1).max(500), alt: text(200).default('') });
export const seoSchema = z.object({ title: optText(100).optional(), description: optText(170).optional() });

export const collectionSchema = z.object({
  slug: slugSchema,
  name: text(80).min(1),
  summary: text(400).min(1, 'Add a one-line summary'),
  description: text(20_000).default(''),
  numeral: optText(10).optional(),
  cover: imageSchema.nullable().default(null),
  featured: z.boolean().default(false),
  hidden: z.boolean().default(false),
  sortOrder: z.number().int().min(0).max(10_000).default(100),
  seo: seoSchema.default({}),
});

export const productSchema = z.object({
  slug: slugSchema,
  name: text(120).min(1),
  collectionId: z.uuid('Choose a collection'),
  summary: text(400).min(1, 'Add a one-line summary'),
  /** Long description, Markdown. */
  description: text(20_000).default(''),
  images: z.array(imageSchema).max(30).default([]),
  /** Catalogue price in whole rupees; null hides the price. */
  price: z.number().int().positive().max(100_000_000).nullable().default(null),
  priceFrom: z.boolean().default(true),
  availability: z.enum(AVAILABILITY).default('made-to-order'),
  customisable: z.boolean().default(true),
  customisationNotes: optText(500).optional(),
  materials: z.array(text(60).min(1)).max(20).default([]),
  featured: z.boolean().default(false),
  hidden: z.boolean().default(false),
  sortOrder: z.number().int().min(0).max(10_000).default(100),
  seo: seoSchema.default({}),
});

export const BULK_ACTIONS = ['delete', 'hide', 'show', 'feature', 'unfeature', 'move'] as const;
export const productBulkSchema = z.object({
  ids: z.array(z.uuid()).min(1).max(500),
  action: z.enum(BULK_ACTIONS),
  /** For `move`. */
  collectionId: z.uuid().optional(),
});

export type CollectionInput = z.infer<typeof collectionSchema>;
export type ProductInput = z.infer<typeof productSchema>;
export type ProductBulkInput = z.infer<typeof productBulkSchema>;

// ── Site content ───────────────────────────────────────────────────────────
/** [product slug, photo number (1-based)] — which photo goes where on the site. */
const pick = z.tuple([slugSchema, z.number().int().min(1).max(30)]);
export type Pick = z.infer<typeof pick>;

/** Every editable sentence on the homepage, grouped for the admin form. */
export const HOME_TEXT_FIELDS = [
  { key: 'heroCtaPrimary', section: 'Hero', label: 'First button', default: 'Explore collections' },
  { key: 'heroCtaSecondary', section: 'Hero', label: 'Second button', default: 'Custom-made outfits' },
  { key: 'atelierLabel', section: 'Atelier', label: 'Small label', default: 'The Atelier' },
  { key: 'atelierLine1', section: 'Atelier', label: 'Headline, before photo 1', default: 'Indian wear' },
  { key: 'atelierLine2', section: 'Atelier', label: 'Headline, before photo 2', default: 'by Sukhmani Kaur, embroidered by hand' },
  { key: 'atelierLine3', section: 'Atelier', label: 'Headline, before photo 3', default: 'and made only for you' },
  { key: 'atelierLine4', section: 'Atelier', label: 'Headline, end', default: '— in silk, organza and chanderi.' },
  { key: 'atelierText1', section: 'Atelier', label: 'Paragraph 1', multiline: true, default: 'From bridal anarkalis and lehengas to sharara sets, co-ords and embroidered bags — worked in zari, dabka, resham and katdana.' },
  { key: 'atelierText2', section: 'Atelier', label: 'Paragraph 2', multiline: true, default: 'Every design is made to order, so sizes and colours can be adapted to the person wearing it.' },
  { key: 'atelierLink', section: 'Atelier', label: 'Link text', default: 'Meet the designer' },
  { key: 'collectionsLabel', section: 'Collections', label: 'Small label', default: 'The Collections' },
  { key: 'collectionsTitle', section: 'Collections', label: 'Title', default: 'Five chapters' },
  { key: 'lookbookLabel', section: 'Lookbook', label: 'Small label', default: 'Signature Pieces' },
  { key: 'lookbookTitle', section: 'Lookbook', label: 'Title', default: 'The lookbook' },
  { key: 'instagramLine', section: 'Lookbook', label: 'Instagram line', default: 'From the atelier, as it happens.' },
  { key: 'craftLabel', section: 'Craft', label: 'Small label', default: 'The Craft' },
  { key: 'craftTitle', section: 'Craft', label: 'Title', default: 'Made slowly, by hand.' },
  { key: 'craftText', section: 'Craft', label: 'Paragraph', multiline: true, default: 'Embroidery is worked stitch by stitch — which is why every piece is made to order, and why no two are ever quite the same.' },
] as const;
export type HomeTextKey = (typeof HOME_TEXT_FIELDS)[number]['key'];

export const PICK_SLOTS = [
  { key: 'hero', label: 'Hero (left, centre, right)', count: 3, hint: 'The centre photo is the mobile hero.' },
  { key: 'inline', label: 'Tiny photos in the atelier headline', count: 3 },
  { key: 'craft', label: 'Craft section background', count: 1 },
  { key: 'custom', label: 'Custom-made banner', count: 1 },
  { key: 'about', label: 'Designer page portrait', count: 1 },
  { key: 'lookbook', label: 'Photo wall', count: 12 },
] as const;

export const siteContentSchema = z.object({
  site: z.object({
    tagline: text(160).min(1),
    description: text(400).min(1),
    email: nullable(z.email()) as z.ZodType<string | null>,
    whatsappNumber: z.string().trim().regex(/^\d{8,15}$/, 'Digits only, with country code (e.g. 919876543210)'),
    instagramUrl: nullable(z.url()) as z.ZodType<string | null>,
    instagramHandle: optText(60),
    showPrices: z.boolean(),
    defaultCustomisationNote: text(400),
    craft: z.array(text(40).min(1)).max(20),
    seo: z.object({
      titleTemplate: text(100).includes('%s', { message: 'Must contain %s (the page title)' }),
      defaultTitle: text(100).min(1),
      defaultDescription: text(200).min(1),
    }),
  }),
  home: z.object({
    picks: z.object({
      hero: z.array(pick).length(3),
      inline: z.array(pick).length(3),
      craft: pick,
      custom: pick,
      about: pick,
      lookbook: z.array(pick).max(24),
    }),
    text: z.object(Object.fromEntries(HOME_TEXT_FIELDS.map((f) => [f.key, text(400)])) as Record<HomeTextKey, z.ZodString>),
  }),
});
export type SiteContent = z.infer<typeof siteContentSchema>;

export const SITE_CONTENT_DEFAULTS: SiteContent = {
  site: {
    tagline: 'Hand-embroidered Indian couture, made to order.',
    description:
      'Satin by Sukhmani is the made-to-order label of designer Sukhmani Kaur — bridal lehengas, anarkalis, sharara sets, co-ords and sarees, finished with hand embroidery.',
    email: null,
    whatsappNumber: '919266019201',
    instagramUrl: 'https://www.instagram.com/satinbysukhmani/',
    instagramHandle: '@satinbysukhmani',
    showPrices: true,
    defaultCustomisationNote: 'Sizes and colours can be customised on request — share your requirements when you enquire.',
    craft: ['Zari', 'Dabka', 'Resham', 'Katdana', 'Gotta Patti', 'Mirror Work', 'Hand Painting', 'Shibori', 'Sequins', 'Pearl Work'],
    seo: {
      titleTemplate: '%s | Satin by Sukhmani',
      defaultTitle: 'Satin by Sukhmani — Hand-Embroidered Designer Indian Wear',
      defaultDescription:
        'Designer bridal lehengas, anarkalis, sharara sets and co-ords by Sukhmani Kaur. Hand-embroidered and made to order — enquire on WhatsApp or request a custom outfit.',
    },
  },
  home: {
    picks: {
      hero: [['riwaayat', 3], ['gulnoor', 1], ['neelam', 3]],
      inline: [['mehek', 2], ['riwaayat', 2], ['neelam', 1]],
      craft: ['heera-lilac', 1],
      custom: ['mehek', 2],
      about: ['riwaayat', 4],
      lookbook: [
        ['mehek', 3], ['rehmat', 1], ['riwaayat', 5], ['neelam', 2], ['gul-kurta', 1], ['heera', 1],
        ['husna', 3], ['rangini', 1], ['surangana', 2], ['chand', 7], ['rani', 1], ['teekhii', 2],
      ],
    },
    text: Object.fromEntries(HOME_TEXT_FIELDS.map((f) => [f.key, f.default])) as Record<HomeTextKey, string>,
  },
};

/** Stored content over the defaults, so fields added later always have a value. */
export function mergeSiteContent(stored?: Partial<SiteContent> | null): SiteContent {
  const d = SITE_CONTENT_DEFAULTS;
  return {
    site: { ...d.site, ...stored?.site, seo: { ...d.site.seo, ...stored?.site?.seo } },
    home: {
      picks: { ...d.home.picks, ...stored?.home?.picks },
      text: { ...d.home.text, ...stored?.home?.text },
    },
  };
}
