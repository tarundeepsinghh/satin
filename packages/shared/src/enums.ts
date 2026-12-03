// Shared vocabularies used by the API, the admin app and the storefront.

export const ORDER_STATUSES = ['ENQUIRY', 'CONFIRMED', 'IN_PRODUCTION', 'READY', 'SHIPPED', 'DELIVERED', 'CANCELLED'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  ENQUIRY: 'Enquiry',
  CONFIRMED: 'Confirmed',
  IN_PRODUCTION: 'In production',
  READY: 'Ready',
  SHIPPED: 'Shipped',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
};
/** Orders in these states still need delivering (calendar, reminders, workload). */
export const OPEN_ORDER_STATUSES: OrderStatus[] = ['ENQUIRY', 'CONFIRMED', 'IN_PRODUCTION', 'READY', 'SHIPPED'];

export const SIZES = ['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL', '4XL', '5XL', 'FREE', 'CUSTOM'] as const;
export type Size = (typeof SIZES)[number];

export const CURRENCIES = ['INR', 'USD', 'GBP', 'EUR', 'AED', 'CAD', 'AUD', 'SGD'] as const;
export type Currency = (typeof CURRENCIES)[number];

export const GATEWAYS = ['RAZORPAY', 'PAYPAL', 'CASHFREE'] as const;
export type Gateway = (typeof GATEWAYS)[number];
export const GATEWAY_LABELS: Record<Gateway, string> = { RAZORPAY: 'Razorpay', PAYPAL: 'PayPal', CASHFREE: 'Cashfree' };
/** Currencies each online gateway can charge in (as configured for an Indian merchant). */
export const GATEWAY_CURRENCIES: Record<Gateway, readonly Currency[]> = {
  RAZORPAY: CURRENCIES, // non-INR needs International Payments enabled on the Razorpay account
  PAYPAL: ['USD', 'GBP', 'EUR', 'CAD', 'AUD', 'SGD'], // PayPal does not take INR for cross-border payments
  CASHFREE: ['INR'],
};

/** How a payment was received. Online gateways plus manual entries recorded by admins. */
export const PAYMENT_METHODS = [...GATEWAYS, 'UPI', 'BANK_TRANSFER', 'CASH', 'OTHER'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  ...GATEWAY_LABELS,
  UPI: 'UPI (direct)',
  BANK_TRANSFER: 'Bank transfer',
  CASH: 'Cash',
  OTHER: 'Other',
};

export const PAYMENT_STATUSES = ['PENDING', 'CAPTURED', 'FAILED', 'REFUNDED'] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const PAYMENT_LINK_STATUSES = ['OPEN', 'PAID', 'CANCELLED', 'EXPIRED'] as const;
export type PaymentLinkStatus = (typeof PAYMENT_LINK_STATUSES)[number];

export const COST_CATEGORIES = ['FABRIC', 'EMBROIDERY', 'DYEING', 'STITCHING', 'TRIMS', 'PACKAGING', 'SHIPPING', 'OVERHEAD', 'OTHER'] as const;
export type CostCategory = (typeof COST_CATEGORIES)[number];
export const COST_CATEGORY_LABELS: Record<CostCategory, string> = {
  FABRIC: 'Fabric',
  EMBROIDERY: 'Embroidery materials',
  DYEING: 'Dyeing / printing',
  STITCHING: 'Outsourced stitching',
  TRIMS: 'Trims & accessories',
  PACKAGING: 'Packaging',
  SHIPPING: 'Shipping',
  OVERHEAD: 'Overhead (rent, utilities…)',
  OTHER: 'Other',
};

export const WAGE_TYPES = ['PER_PIECE', 'DAILY', 'MONTHLY'] as const;
export type WageType = (typeof WAGE_TYPES)[number];
export const WAGE_TYPE_LABELS: Record<WageType, string> = { PER_PIECE: 'Per piece', DAILY: 'Per day', MONTHLY: 'Monthly salary' };

export const WORKER_SKILLS = ['EMBROIDERY', 'TAILORING', 'CUTTING', 'FINISHING', 'DYEING', 'OTHER'] as const;
export type WorkerSkill = (typeof WORKER_SKILLS)[number];

export const USER_ROLES = ['OWNER', 'STAFF'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const MEASUREMENT_UNITS = ['IN', 'CM'] as const;
export type MeasurementUnit = (typeof MEASUREMENT_UNITS)[number];
