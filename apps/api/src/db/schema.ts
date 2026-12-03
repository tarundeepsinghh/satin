// Database schema (Drizzle ORM). Column names are snake_case in Postgres (see pgTable below).
// Money columns are integers in minor units (paise / cents). Enums are text columns typed from @satin/shared,
// so adding a status later needs no enum migration.
import type {
  CostCategory, Currency, Gateway, MeasurementUnit, OrderStatus, PaymentLinkStatus, PaymentMethod, PaymentStatus,
  Availability, Size, UserRole, WageType, WorkerSkill,
} from '@satin/shared';
import { sql } from 'drizzle-orm';
import {
  boolean, date, index, integer, jsonb, numeric, pgSequence, pgTableCreator, text, timestamp, uuid,
} from 'drizzle-orm/pg-core';

/** All tables use snake_case column names in Postgres (Drizzle 1.0 sets casing per table creator). */
const pgTable = pgTableCreator((name) => name, 'snake_case');

const id = () => uuid().primaryKey().defaultRandom();
const createdAt = () => timestamp({ withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp({ withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date());

// ── Admin users & sessions ────────────────────────────────────────────────
export const adminUsers = pgTable('admin_users', {
  id: id(),
  name: text().notNull(),
  email: text().notNull().unique(),
  passwordHash: text().notNull(),
  role: text().$type<UserRole>().notNull().default('STAFF'),
  active: boolean().notNull().default(true),
  lastLoginAt: timestamp({ withTimezone: true }),
  createdAt: createdAt(),
});

export const sessions = pgTable('sessions', {
  /** SHA-256 of the cookie token; the token itself is never stored. */
  id: text().primaryKey(),
  userId: uuid().notNull().references(() => adminUsers.id, { onDelete: 'cascade' }),
  expiresAt: timestamp({ withTimezone: true }).notNull(),
  lastSeenAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  userAgent: text(),
  createdAt: createdAt(),
}, (t) => [index().on(t.userId)]);

// ── Customers & orders ────────────────────────────────────────────────────
export const customers = pgTable('customers', {
  id: id(),
  name: text().notNull(),
  phone: text(),
  email: text(),
  country: text(),
  city: text(),
  address: text(),
  notes: text(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [index().on(t.name), index().on(t.phone)]);

export const orderNumberSeq = pgSequence('order_number_seq', { startWith: 1001 });

export const orders = pgTable('orders', {
  id: id(),
  /** Human-friendly number, e.g. SB-1001. */
  number: text().notNull().unique().default(sql`'SB-' || nextval('order_number_seq')`),
  customerId: uuid().notNull().references(() => customers.id, { onDelete: 'restrict' }),
  title: text().notNull(),
  status: text().$type<OrderStatus>().notNull().default('CONFIRMED'),
  currency: text().$type<Currency>().notNull().default('INR'),
  orderDate: date().notNull(),
  deliveryDate: date(),
  eventDate: date(),
  deliveredAt: timestamp({ withTimezone: true }),
  isCustomSize: boolean().notNull().default(false),
  shippingMinor: integer().notNull().default(0),
  discountMinor: integer().notNull().default(0),
  notes: text(),
  createdBy: uuid().references(() => adminUsers.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [index().on(t.deliveryDate), index().on(t.status), index().on(t.customerId), index().on(t.orderDate)]);

export const orderItems = pgTable('order_items', {
  id: id(),
  orderId: uuid().notNull().references(() => orders.id, { onDelete: 'cascade' }),
  position: integer().notNull().default(0),
  name: text().notNull(),
  designSlug: text(),
  size: text().$type<Size>().notNull().default('M'),
  quantity: integer().notNull().default(1),
  unitPriceMinor: integer().notNull(),
  notes: text(),
}, (t) => [index().on(t.orderId)]);

// ── Payments ──────────────────────────────────────────────────────────────
export const paymentLinks = pgTable('payment_links', {
  id: id(),
  /** Unguessable token in the public checkout URL. */
  token: text().notNull().unique(),
  orderId: uuid().references(() => orders.id, { onDelete: 'set null' }),
  customerId: uuid().references(() => customers.id, { onDelete: 'set null' }),
  amountMinor: integer().notNull(),
  currency: text().$type<Currency>().notNull().default('INR'),
  purpose: text().notNull(),
  gateways: text().$type<Gateway>().array().notNull(),
  status: text().$type<PaymentLinkStatus>().notNull().default('OPEN'),
  expiresOn: date(),
  paidAt: timestamp({ withTimezone: true }),
  createdBy: uuid().references(() => adminUsers.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
}, (t) => [index().on(t.orderId)]);

export const payments = pgTable('payments', {
  id: id(),
  orderId: uuid().references(() => orders.id, { onDelete: 'set null' }),
  paymentLinkId: uuid().references(() => paymentLinks.id, { onDelete: 'set null' }),
  method: text().$type<PaymentMethod>().notNull(),
  status: text().$type<PaymentStatus>().notNull().default('PENDING'),
  amountMinor: integer().notNull(),
  currency: text().$type<Currency>().notNull().default('INR'),
  /** Gateway-side ids: Razorpay order/payment, PayPal order/capture, Cashfree order/payment. */
  gatewayOrderId: text(),
  gatewayPaymentId: text(),
  reference: text(),
  notes: text(),
  paidAt: timestamp({ withTimezone: true }),
  raw: jsonb(),
  createdBy: uuid().references(() => adminUsers.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
}, (t) => [index().on(t.orderId), index().on(t.paymentLinkId), index().on(t.gatewayOrderId), index().on(t.paidAt)]);

// ── Measurements ──────────────────────────────────────────────────────────
export const measurementLinks = pgTable('measurement_links', {
  id: id(),
  token: text().notNull().unique(),
  orderId: uuid().references(() => orders.id, { onDelete: 'set null' }),
  customerId: uuid().references(() => customers.id, { onDelete: 'set null' }),
  note: text(),
  unit: text().$type<MeasurementUnit>(),
  values: jsonb().$type<Record<string, number>>(),
  customerNotes: text(),
  submittedAt: timestamp({ withTimezone: true }),
  createdBy: uuid().references(() => adminUsers.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
}, (t) => [index().on(t.orderId)]);

// ── Costing ───────────────────────────────────────────────────────────────
export const costs = pgTable('costs', {
  id: id(),
  /** Null = general overhead not tied to an order. */
  orderId: uuid().references(() => orders.id, { onDelete: 'cascade' }),
  category: text().$type<CostCategory>().notNull(),
  description: text().notNull(),
  amountMinor: integer().notNull(),
  currency: text().$type<Currency>().notNull().default('INR'),
  spentOn: date().notNull(),
  createdBy: uuid().references(() => adminUsers.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
}, (t) => [index().on(t.orderId), index().on(t.spentOn)]);

// ── Karigars ──────────────────────────────────────────────────────────────
export const workers = pgTable('workers', {
  id: id(),
  name: text().notNull(),
  phone: text(),
  skill: text().$type<WorkerSkill>().notNull().default('EMBROIDERY'),
  wageType: text().$type<WageType>().notNull(),
  rateMinor: integer().notNull(),
  active: boolean().notNull().default(true),
  notes: text(),
  createdAt: createdAt(),
});

/** Wages earned: a piece finished, days worked, or a month of salary. */
export const workLogs = pgTable('work_logs', {
  id: id(),
  workerId: uuid().notNull().references(() => workers.id, { onDelete: 'cascade' }),
  orderId: uuid().references(() => orders.id, { onDelete: 'set null' }),
  workedOn: date().notNull(),
  description: text().notNull(),
  quantity: numeric({ precision: 10, scale: 2, mode: 'number' }).notNull(),
  rateMinor: integer().notNull(),
  amountMinor: integer().notNull(),
  createdBy: uuid().references(() => adminUsers.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
}, (t) => [index().on(t.workerId), index().on(t.orderId), index().on(t.workedOn)]);

/** Wages paid out. Balance = earned (work logs) − paid. */
export const wagePayments = pgTable('wage_payments', {
  id: id(),
  workerId: uuid().notNull().references(() => workers.id, { onDelete: 'cascade' }),
  amountMinor: integer().notNull(),
  paidOn: date().notNull(),
  method: text().notNull(),
  notes: text(),
  createdBy: uuid().references(() => adminUsers.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
}, (t) => [index().on(t.workerId), index().on(t.paidOn)]);

// ── Reminders & notifications ─────────────────────────────────────────────
export const reminders = pgTable('reminders', {
  id: id(),
  orderId: uuid().references(() => orders.id, { onDelete: 'cascade' }),
  remindOn: date().notNull(),
  title: text().notNull(),
  notes: text(),
  /** AUTO = generated from the order's delivery date; MANUAL = added by an admin. */
  kind: text().$type<'AUTO' | 'MANUAL'>().notNull().default('MANUAL'),
  notifiedAt: timestamp({ withTimezone: true }),
  doneAt: timestamp({ withTimezone: true }),
  createdAt: createdAt(),
}, (t) => [index().on(t.remindOn), index().on(t.orderId)]);

export const notifications = pgTable('notifications', {
  id: id(),
  userId: uuid().notNull().references(() => adminUsers.id, { onDelete: 'cascade' }),
  title: text().notNull(),
  body: text(),
  /** Admin-app path to open, e.g. /orders/view?id=… */
  link: text(),
  kind: text().$type<'REMINDER' | 'PAYMENT' | 'MEASUREMENT' | 'ENQUIRY'>().notNull(),
  readAt: timestamp({ withTimezone: true }),
  createdAt: createdAt(),
}, (t) => [index().on(t.userId, t.readAt)]);

// ── Settings (key/value) ──────────────────────────────────────────────────
export const settings = pgTable('settings', {
  key: text().primaryKey(),
  value: jsonb().notNull(),
  updatedAt: updatedAt(),
});

// ── Website catalogue ─────────────────────────────────────────────────────
type Img = { src: string; alt: string };
type Seo = { title?: string | null; description?: string | null };

export const collections = pgTable('collections', {
  id: id(),
  slug: text().notNull().unique(),
  name: text().notNull(),
  summary: text().notNull(),
  description: text().notNull().default(''),
  numeral: text(),
  cover: jsonb().$type<Img | null>(),
  featured: boolean().notNull().default(false),
  hidden: boolean().notNull().default(false),
  sortOrder: integer().notNull().default(100),
  seo: jsonb().$type<Seo>().notNull().default({}),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const products = pgTable('products', {
  id: id(),
  slug: text().notNull().unique(),
  name: text().notNull(),
  collectionId: uuid().notNull().references(() => collections.id, { onDelete: 'restrict' }),
  summary: text().notNull(),
  description: text().notNull().default(''),
  images: jsonb().$type<Img[]>().notNull().default([]),
  /** Whole rupees; null = price not shown. */
  price: integer(),
  priceFrom: boolean().notNull().default(true),
  availability: text().$type<Availability>().notNull().default('made-to-order'),
  customisable: boolean().notNull().default(true),
  customisationNotes: text(),
  materials: jsonb().$type<string[]>().notNull().default([]),
  featured: boolean().notNull().default(false),
  hidden: boolean().notNull().default(false),
  sortOrder: integer().notNull().default(100),
  seo: jsonb().$type<Seo>().notNull().default({}),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [index().on(t.collectionId)]);
