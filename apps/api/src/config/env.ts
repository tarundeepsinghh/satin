import { z } from 'zod';

// Environment variables, validated once at startup. Gateway credentials are optional:
// a gateway without credentials is simply not offered on checkout pages.
const optional = z.preprocess((v) => (v === '' ? undefined : v), z.string().optional());

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().default(4100),
  DATABASE_URL: z.string().min(1),
  /** Origins allowed to call the API with cookies (comma-separated). */
  ADMIN_ORIGIN: z.string().default('http://localhost:3001'),
  /** Public storefront origin: checkout + measurement pages, enquiry form. */
  WEB_ORIGIN: z.string().default('http://localhost:4321'),
  TZ: z.string().default('Asia/Kolkata'),
  /** Shared secret the storefront server sends when forwarding website enquiries. */
  ENQUIRY_API_KEY: optional,
  /** Where uploaded product photos are stored (served at /uploads). */
  UPLOAD_DIR: z.string().default('./uploads'),
  /** Shell command the admin's Publish button runs to rebuild the storefront (see deploy/publish-site.sh). */
  SITE_REBUILD_COMMAND: optional,

  RAZORPAY_KEY_ID: optional,
  RAZORPAY_KEY_SECRET: optional,
  RAZORPAY_WEBHOOK_SECRET: optional,

  PAYPAL_CLIENT_ID: optional,
  PAYPAL_CLIENT_SECRET: optional,
  PAYPAL_ENV: z.enum(['sandbox', 'live']).default('sandbox'),

  CASHFREE_APP_ID: optional,
  CASHFREE_SECRET_KEY: optional,
  CASHFREE_ENV: z.enum(['sandbox', 'production']).default('sandbox'),
});

export type Env = z.infer<typeof envSchema>;
