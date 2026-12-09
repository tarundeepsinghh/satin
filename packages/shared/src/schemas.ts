// Request schemas shared by the API (validation) and the admin app (forms).
// Money is always an integer in minor units (paise / cents); dates are YYYY-MM-DD strings.
import { z } from 'zod';
import {
  COST_CATEGORIES, CURRENCIES, GATEWAYS, MEASUREMENT_UNITS, ORDER_STATUSES, PAYMENT_METHODS, SIZES, USER_ROLES,
  WAGE_TYPES, WORKER_SKILLS,
} from './enums.js';
import { MEASUREMENT_FIELDS } from './measurements.js';

const text = (max: number) => z.string().trim().max(max);
const optionalText = (max: number) => z.preprocess((v) => (v === '' ? undefined : v), text(max).optional().nullable());
const minor = z.number().int().min(0).max(1_000_000_000);
const positiveMinor = z.number().int().min(1).max(1_000_000_000);
export const isoDate = z.iso.date();
const optionalDate = z.preprocess((v) => (v === '' ? undefined : v), isoDate.optional().nullable());
const id = z.uuid();

// ── Auth & users ──────────────────────────────────────────────────────────
export const loginSchema = z.object({ email: z.email().trim().toLowerCase(), password: z.string().min(1).max(200) });
export const userCreateSchema = z.object({
  name: text(100).min(1),
  email: z.email().trim().toLowerCase(),
  password: z.string().min(10, 'Use at least 10 characters').max(200),
  role: z.enum(USER_ROLES).default('STAFF'),
});
export const userUpdateSchema = z.object({ name: text(100).min(1).optional(), role: z.enum(USER_ROLES).optional(), active: z.boolean().optional() });
export const passwordChangeSchema = z.object({ currentPassword: z.string().min(1), newPassword: z.string().min(10).max(200) });

// ── Customers ────────────────────────────────────────────────────────────
export const customerSchema = z.object({
  name: text(120).min(1),
  phone: optionalText(30),
  email: z.preprocess((v) => (v === '' ? undefined : v), z.email().optional().nullable()),
  country: optionalText(60),
  city: optionalText(80),
  address: optionalText(500),
  notes: optionalText(2000),
});

// ── Orders ───────────────────────────────────────────────────────────────
export const orderItemSchema = z.object({
  name: text(160).min(1),
  designSlug: optionalText(160),
  size: z.enum(SIZES).default('M'),
  quantity: z.number().int().min(1).max(100).default(1),
  unitPriceMinor: minor,
  notes: optionalText(1000),
});
export const orderCreateSchema = z.object({
  customerId: id,
  title: text(160).min(1),
  status: z.enum(ORDER_STATUSES).default('CONFIRMED'),
  currency: z.enum(CURRENCIES).default('INR'),
  orderDate: isoDate,
  deliveryDate: optionalDate,
  eventDate: optionalDate,
  isCustomSize: z.boolean().default(false),
  shippingMinor: minor.default(0),
  discountMinor: minor.default(0),
  notes: optionalText(4000),
  items: z.array(orderItemSchema).min(1).max(50),
});
export const orderUpdateSchema = orderCreateSchema.partial();
export const orderStatusSchema = z.object({ status: z.enum(ORDER_STATUSES) });

export const listQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  status: z.enum(ORDER_STATUSES).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});
export const rangeQuerySchema = z.object({ from: isoDate, to: isoDate });

// ── Payments ─────────────────────────────────────────────────────────────
export const paymentLinkCreateSchema = z.object({
  orderId: id.optional().nullable(),
  customerId: id.optional().nullable(),
  amountMinor: positiveMinor,
  currency: z.enum(CURRENCIES).default('INR'),
  purpose: text(200).min(1),
  /** Online gateways offered on the checkout page. Empty = requested on WhatsApp (UPI shared in the chat) and recorded by hand when paid. */
  gateways: z.array(z.enum(GATEWAYS)).max(GATEWAYS.length).default([]),
  expiresOn: optionalDate,
});
export const manualPaymentSchema = z.object({
  orderId: id,
  /** Marks this payment request as paid. */
  paymentLinkId: id.optional().nullable(),
  amountMinor: positiveMinor,
  currency: z.enum(CURRENCIES).default('INR'),
  method: z.enum(PAYMENT_METHODS),
  paidOn: isoDate,
  reference: optionalText(120),
  notes: optionalText(1000),
});

// ── Measurements ─────────────────────────────────────────────────────────
export const measurementLinkCreateSchema = z.object({ orderId: id.optional().nullable(), customerId: id.optional().nullable(), note: optionalText(500) });
const measurementKeys = MEASUREMENT_FIELDS.map((f) => f.key) as [string, ...string[]];
export const measurementSubmitSchema = z.object({
  unit: z.enum(MEASUREMENT_UNITS),
  values: z.partialRecord(z.enum(measurementKeys), z.number().positive().max(300)),
  notes: optionalText(1000),
}).refine((m) => MEASUREMENT_FIELDS.filter((f) => f.required).every((f) => m.values[f.key] !== undefined), {
  message: 'Please fill in all required measurements',
  path: ['values'],
});

// ── Costing ──────────────────────────────────────────────────────────────
export const costSchema = z.object({
  orderId: id.optional().nullable(),
  category: z.enum(COST_CATEGORIES),
  description: text(200).min(1),
  amountMinor: positiveMinor,
  currency: z.enum(CURRENCIES).default('INR'),
  spentOn: isoDate,
});

// ── Karigars (workers) ───────────────────────────────────────────────────
export const workerSchema = z.object({
  name: text(120).min(1),
  phone: optionalText(30),
  skill: z.enum(WORKER_SKILLS).default('EMBROIDERY'),
  wageType: z.enum(WAGE_TYPES),
  rateMinor: minor,
  active: z.boolean().default(true),
  notes: optionalText(1000),
});
export const workLogSchema = z.object({
  workerId: id,
  orderId: id.optional().nullable(),
  workedOn: isoDate,
  description: text(200).min(1),
  quantity: z.number().positive().max(10_000),
  rateMinor: minor,
});
export const wagePaymentSchema = z.object({
  workerId: id,
  amountMinor: positiveMinor,
  paidOn: isoDate,
  method: z.enum(['CASH', 'UPI', 'BANK_TRANSFER', 'OTHER']),
  notes: optionalText(500),
});

// ── Reminders & settings ─────────────────────────────────────────────────
export const reminderSchema = z.object({ orderId: id.optional().nullable(), remindOn: isoDate, title: text(160).min(1), notes: optionalText(1000) });
export const settingsSchema = z.object({
  businessName: text(120).min(1),
  measurementVideoUrl: z.preprocess((v) => (v === '' ? null : v), z.url().nullable()),
  reminderLeadDays: z.array(z.number().int().min(0).max(60)).max(5),
  notifyEmail: z.preprocess((v) => (v === '' ? null : v), z.email().nullable()),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type CustomerInput = z.infer<typeof customerSchema>;
export type OrderInput = z.infer<typeof orderCreateSchema>;
export type OrderItemInput = z.infer<typeof orderItemSchema>;
export type PaymentLinkInput = z.infer<typeof paymentLinkCreateSchema>;
export type ManualPaymentInput = z.infer<typeof manualPaymentSchema>;
export type MeasurementSubmitInput = z.infer<typeof measurementSubmitSchema>;
export type CostInput = z.infer<typeof costSchema>;
export type WorkerInput = z.infer<typeof workerSchema>;
export type WorkLogInput = z.infer<typeof workLogSchema>;
export type WagePaymentInput = z.infer<typeof wagePaymentSchema>;
export type ReminderInput = z.infer<typeof reminderSchema>;
export type SettingsInput = z.infer<typeof settingsSchema>;
