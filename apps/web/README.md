# Satin storefront (`apps/web`)

The website for **Satin by Sukhmani**, the made-to-order label of designer Sukhmani Kaur: hand-embroidered bridal lehengas, anarkalis, sharara sets, co-ords, sarees and bags.

It is a designer portfolio and enquiry site. Visitors browse the collections and then either enquire about a design on WhatsApp or send a custom-outfit enquiry, which lands in the admin as an enquiry order (and, optionally, as an email). It also hosts the customer pages the admin sends out: `/pay` (checkout for a payment link) and `/measurements` (how-to-measure video and form).

Part of the Satin monorepo — see the [root README](../../README.md) for the API and admin.

## Stack

- [Astro 7](https://astro.build): static pages, plus one server route for the enquiry form
- Tailwind CSS v4: brand tokens in `src/styles/global.css`
- Content collections: one Markdown file per design and per collection
- Satin API: receives enquiries; serves the `/pay` and `/measurements` pages' data
- Resend (optional): emails a copy of each enquiry
- `@astrojs/node` (standalone): runs behind nginx on AWS Lightsail
- Zod: form validation

No React or other client framework is used. Catalogue pages ship about 7 KB of JavaScript; `/pay` loads the gateway's own checkout script only when the customer picks it.

## Getting started

Requires Node 22.12 or newer and pnpm.

```bash
pnpm install
pnpm dev          # http://localhost:4321
pnpm build        # production build → dist/ (start with: node dist/server/entry.mjs)
pnpm astro check  # type-check
```

Copy `.env.example` to `.env` to test the enquiry form locally:

| Variable | Purpose |
| --- | --- |
| `PUBLIC_SITE_URL` | Production domain (no trailing slash). Used for canonical URLs, the sitemap and robots.txt. |
| `RESEND_API_KEY` | Resend API key (server only). |
| `ENQUIRY_TO_EMAIL` | Inbox that receives enquiries. |
| `ENQUIRY_FROM_EMAIL` | Sender address on a domain verified in Resend, e.g. `Satin by Sukhmani <enquiries@your-domain.com>`. |
| `PUBLIC_API_URL` | Public URL of the Satin API, used by `/pay` and `/measurements` in the browser (baked in at build). |
| `SATIN_API_URL` | Optional. Address the server uses to reach the API (e.g. `http://127.0.0.1:4100`); defaults to `PUBLIC_API_URL`. |
| `ENQUIRY_API_KEY` | Shared secret for forwarding enquiries to the API. Must match the API's `ENQUIRY_API_KEY`. |
| `NOINDEX` | Optional. Set to `true` to stop search engines indexing a build. |

An enquiry is saved to the admin when the API variables are set, and emailed when the Resend variables are set; either is enough. With neither, the form answers "temporarily unavailable" instead of pretending to send.

## Pages

| Route | What it is |
| --- | --- |
| `/` | Home: cover, atelier statement, collection chapters, lookbook, photo wall, craft, custom-made block |
| `/collections` | All collections |
| `/collections/[slug]` | One collection and its designs |
| `/designs/[slug]` | One design: gallery, price, WhatsApp enquiry, related designs |
| `/custom-made` | Custom-outfit enquiry form |
| `/about` | The designer |
| `/contact` | WhatsApp, Instagram, email |
| `/privacy-policy`, `/404` | |
| `/pay?t=…` | Checkout for a payment link from the admin: Razorpay, PayPal, Cashfree (noindex) |
| `/measurements?t=…` | Made-to-measure: how-to-measure video and measurement form (noindex) |
| `POST /api/custom-enquiries` | The only server route: validates the form, saves it to the admin via the API and/or emails it |
| `/sitemap.xml`, `/robots.txt`, `/llms.txt` | Generated at build time |

Old Shopify URLs (`/products/…`, `/pages/…`) redirect to the new pages. Redirects for renamed products are listed in `src/data/shopify-redirects.json`.

## Project structure

```text
src/
  config/site.ts          brand name, contact details, nav, form options, price display
  config/editorial.ts     which photo appears where (hero, lookbook, photo wall…)
  content/collections/    one .md per collection (name, numeral, cover, description)
  content/designs/        one .md per design (name, collection, photos, price, description)
  assets/designs/<slug>/  product photos (01.jpg, 02.jpg…), optimised at build time
  components/             brand (logo, blossom), layout, ui, form, seo
  layouts/BaseLayout.astro
  lib/                    content helpers, SEO/JSON-LD, validation, email, WhatsApp links
  pages/                  routes (see above)
  styles/global.css       Tailwind v4 theme and brand utilities
public/brand/             logo kit as SVG (every lockup from the brand handoff)
scripts/
  import-shopify.mjs      Shopify CSV → design .md files + photo downloads + redirects
  build-brand.mjs         regenerates the logo kit, favicons and app icons
docs/                     content brief (Word) for the owner to fill in
```

## Editing content

**Add or edit a design.** In the admin: **Website → Products**, then **Publish**. The storefront build pulls products, collections, homepage picks and copy, contact details and SEO defaults from the API (`pnpm sync` → `.catalog/`, git-ignored); `astro.config.mjs` compiles the site content in as `__SATIN_CONTENT__`. Without a synced `.catalog/` (no API), the build falls back to the Markdown in `src/content/` and the defaults in `@satin/shared`, which is also what `pnpm db:import-catalog` loads into the database the first time.

**Choose which photos appear where.** Edit the `[design, photo number]` picks in `src/config/editorial.ts`.

**Change business details and site text.** Most shared text and settings live in `src/config/site.ts`, including the WhatsApp number, email, Instagram link, tagline, form categories, budget ranges and the `showPrices` switch.

**Re-import from Shopify.** Running `node scripts/import-shopify.mjs path/to/products_export.csv` regenerates every design file. It overwrites manual edits, so after launch edit the Markdown files directly instead.

**Brand kit.** `node scripts/build-brand.mjs` rebuilds `public/brand/*.svg`, the favicons and the app icons from the logo geometry.

## SEO

- Canonical URLs, Open Graph and Twitter tags on every page
- JSON-LD structured data: Organization, WebSite, BreadcrumbList, CollectionPage and Product (with offers only when a price exists)
- Image sitemap covering every product photo
- `robots.txt` and `llms.txt`
- Builds with `NOINDEX=true` (e.g. a staging server) are `noindex` and blocked in robots.txt

## Deploying

See [docs/DEPLOY.md](../../docs/DEPLOY.md). The storefront runs as `satin-web` under pm2, behind nginx.

## Before launch

- [ ] Real WhatsApp number, email, Instagram link and domain in `src/config/site.ts`
- [ ] Final copy from the content brief (`docs/Satin Website Content Brief.docx`)
- [ ] Designer portrait and story for `/about`
- [ ] Confirm collection grouping, prices and budget ranges
- [ ] Review the privacy policy

## Windows notes

- The Console Ninja VS Code extension has been seen overwriting `node_modules/astro/dist/cli/dev/index.js`, which makes `astro dev` fail with "dev is not a function". Fix it with `rm -rf node_modules && pnpm install`.
