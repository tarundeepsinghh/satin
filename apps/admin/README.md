# Satin admin (`apps/admin`)

The atelier's back office: orders, calendar, payment links, measurements, costing, karigars and reports, plus the website (products, collections, homepage, SEO) and its Publish button. Part of the Satin monorepo; see the [root README](../../README.md).

- Next.js 16 as a **static export** (`out/`), served by nginx. No server code: every page calls the Satin API from the browser with the session cookie.
- shadcn/ui on Base UI (`src/components/ui`), Satin's plum and pink theme in `src/app/globals.css`.
- TanStack Query for data, FullCalendar v7 for the calendar, Recharts for reports.

```bash
pnpm dev     # http://localhost:3001 (the API must be running on :4100)
pnpm build   # → out/
```

`NEXT_PUBLIC_API_URL` (in `.env.production` on the server) is the API's public URL and is baked in at build time.

## Conventions

- Static export means no dynamic route segments: detail pages take the id as a query string (`/orders/view/?id=…`) and read it inside `<Suspense>`.
- Forms validate with the shared Zod schemas from `@satin/shared` before calling the API, which validates again.
- `src/components/kit.tsx` has the page building blocks; `form-dialog.tsx` wraps a form in a dialog; `dialogs.tsx` has the payment link, measurement link, cost and karigar-work dialogs used on several pages.
- Money is integer minor units (paise/cents) everywhere; format it with `money()`. Catalogue prices are the exception: whole rupees, as shown on the website.
- Website pages use `src/lib/catalog.ts` (photo upload, `imgUrl()`, shared queries); photos are uploaded to the API, which converts them to WebP.
- `/print/?id=…&kind=invoice|job` sits outside the app shell so it prints cleanly.
