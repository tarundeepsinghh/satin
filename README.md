# Satin by Sukhmani

The website and atelier back office for **Satin by Sukhmani**, the made-to-order label of designer Sukhmani Kaur.

One repository, three apps and a shared package (pnpm workspace):

| App | What it is | Stack | Local URL |
| --- | --- | --- | --- |
| [`apps/web`](apps/web/README.md) | Public storefront: collections, designs, custom-made enquiries, plus the customer pages for payments (`/pay`) and measurements (`/measurements`) | Astro 7, Tailwind 4, Node adapter | http://localhost:4321 |
| `apps/admin` | Atelier admin: orders, calendar, payments, measurements, costing, karigars, reports, and the website's products and content | Next.js 16 (static export), shadcn/ui, TanStack Query, FullCalendar, Recharts | http://localhost:3001 |
| `apps/api` | Backend for both: data, auth, payment gateways, reminders | NestJS 12, Drizzle ORM, PostgreSQL 17 | http://localhost:4100 |
| `packages/shared` | Enums, money helpers, measurement fields and Zod schemas used by all three | TypeScript, Zod 4 | |

## What the admin does

- **Orders**: customers, pieces, sizes, prices in any currency, delivery and event dates, status from enquiry to delivered. Website enquiries arrive as enquiry orders.
- **Payments**: request any amount (an advance, the balance, a custom piece) on WhatsApp, share UPI in the chat, then **Mark paid** when it arrives; the order's balance updates. Cash and bank transfers are recorded the same way. Online checkout (**Razorpay**, **PayPal**, **Cashfree**) is built in but off until their keys are added: then each request also gets a checkout link.
- **Calendar**: a full-size calendar of every delivery (coloured by status), customers' event dates and reminders. Reminders are created automatically before each delivery (7, 2 and 0 days by default) and arrive as in-app notifications, with optional browser alerts. WhatsApp Business reminders are planned.
- **Measurements**: send a made-to-measure customer a link to the how-to-measure video and a measurement form; their answers show on the order.
- **Costing**: fabric, embroidery, dyeing, trims… per order, plus monthly overheads, so each order shows its real margin.
- **Karigars**: artisans, their wage type (per piece, daily, monthly), work logged against orders, wages paid and the balance owed.
- **Reports**: money in vs out by month, costs by category, profit, collections still due, best-selling designs, and an orders CSV.
- **Website**: products (photos, prices, availability, SEO) with multi-select hide/show/feature/move/delete, collections, every homepage photo and sentence, contact details and SEO defaults. **Publish** rebuilds the storefront with the changes.
- **Everyday tools**: Ctrl+K search across orders, customers, products and pages; printable invoices and workshop job cards for each order.

## Getting started

Requires Node 22.12+, pnpm 11 and Docker (for the local database).

```bash
pnpm install
pnpm db:up                       # Postgres 17 in Docker on localhost:5433
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env
pnpm --filter @satin/shared build
pnpm db:migrate
(cd apps/api && pnpm db:seed --email owner@satin.local --password satin-local-1234 --demo)   # local login + demo data
(cd apps/api && pnpm db:import-catalog)   # products + photos from apps/web/src/content into the database

pnpm dev:api                     # http://localhost:4100
pnpm dev:admin                   # http://localhost:3001  (sign in with the seed login)
pnpm dev:web                     # http://localhost:4321
```

Set the same random `ENQUIRY_API_KEY` in `apps/api/.env` and `apps/web/.env` to see website enquiries arrive in the admin. Payment gateways stay hidden on checkout pages until their keys are in `apps/api/.env`.

Useful commands:

| Command | What it does |
| --- | --- |
| `pnpm build` | Builds every package and app |
| `pnpm --filter @satin/api test` | API unit tests (Vitest) |
| `pnpm --filter @satin/api db:generate` | New migration after changing `apps/api/src/db/schema.ts` |
| `pnpm --filter @satin/web sync` | Pull the catalogue and site content from the API into `apps/web/.catalog/` (the storefront builds from it; without it, from `src/content`) |

## Deploying

**Right now (phase 1): storefront only.** `apps/web` is deployed as a fully static site on Vercel from `main` (settings in `apps/web/vercel.json`, root directory `apps/web`). The custom-made form opens WhatsApp with the customer's details, and payments are arranged on WhatsApp. The catalogue builds from the Markdown in `apps/web/src/content`. Every push to `main` redeploys.

**Later (phase 2): admin + API.** AWS Lightsail: one instance running the API and storefront under pm2, nginx in front, the admin as static files, and a managed Postgres database. Step-by-step: **[docs/DEPLOY.md](docs/DEPLOY.md)**. After the first setup, every deploy is `bash deploy/deploy.sh` on the server.

## Security notes

- Admin sessions are HttpOnly, `SameSite=Lax` cookies (`__Host-` prefixed in production); only a hash of the session token is stored. Writes must come from the admin origin.
- Owners manage settings, team members and deleting orders; staff handle everything else.
- Card and UPI details never touch Satin's servers: each gateway's own checkout takes the payment, and the API verifies signatures (and webhooks) before marking anything paid.
- Real keys live only in each app's `.env` on the server; `.env` files are git-ignored.
