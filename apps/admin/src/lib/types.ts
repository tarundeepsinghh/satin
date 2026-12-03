// Shapes returned by the Satin API (dates are ISO strings over JSON).
import type {
  CostCategory, Currency, Gateway, MeasurementUnit, OrderStatus, PaymentLinkStatus, PaymentMethod, PaymentStatus, Size,
  UserRole, WageType, WorkerSkill,
} from "@satin/shared";

export interface Me { id: string; name: string; email: string; role: UserRole }

export interface Customer {
  id: string; name: string; phone: string | null; email: string | null; country: string | null; city: string | null;
  address: string | null; notes: string | null; createdAt: string; orderCount?: number;
}
export interface CustomerDetail extends Customer {
  orders: { id: string; number: string; title: string; status: OrderStatus; currency: Currency; orderDate: string; deliveryDate: string | null }[];
}

export interface OrderListItem {
  id: string; number: string; title: string; status: OrderStatus; currency: Currency; orderDate: string; deliveryDate: string | null;
  isCustomSize: boolean; customerId: string; customerName: string; total: number; paid: number;
}

export interface OrderItem { id: string; name: string; designSlug: string | null; size: Size; quantity: number; unitPriceMinor: number; notes: string | null }
export interface Payment {
  id: string; orderId: string | null; paymentLinkId: string | null; method: PaymentMethod; status: PaymentStatus; amountMinor: number; currency: Currency;
  gatewayOrderId: string | null; gatewayPaymentId: string | null; reference: string | null; notes: string | null; paidAt: string | null; createdAt: string;
  orderNumber?: string | null; customerName?: string | null;
}
export interface PaymentLink {
  id: string; token: string; url: string; orderId: string | null; customerId: string | null; amountMinor: number; currency: Currency; purpose: string;
  gateways: Gateway[]; status: PaymentLinkStatus; expiresOn: string | null; paidAt: string | null; createdAt: string;
  customerName?: string | null; orderNumber?: string | null;
}
export interface MeasurementLink {
  id: string; token: string; url?: string; orderId: string | null; customerId: string | null; note: string | null; unit: MeasurementUnit | null;
  values: Record<string, number> | null; customerNotes: string | null; submittedAt: string | null; createdAt: string;
  customerName?: string | null; orderNumber?: string | null;
}
export interface Cost {
  id: string; orderId: string | null; category: CostCategory; description: string; amountMinor: number; currency: Currency; spentOn: string; orderNumber?: string | null;
}
export interface WorkLog { id: string; workerId: string; orderId: string | null; workedOn: string; description: string; quantity: number; rateMinor: number; amountMinor: number; workerName?: string; orderNumber?: string | null }
export interface WagePayment { id: string; workerId: string; amountMinor: number; paidOn: string; method: string; notes: string | null }
export interface Reminder { id: string; orderId: string | null; remindOn: string; title: string; notes: string | null; kind: "AUTO" | "MANUAL"; notifiedAt: string | null; doneAt: string | null; orderNumber?: string | null }

export interface OrderDetail {
  id: string; number: string; title: string; status: OrderStatus; currency: Currency; orderDate: string; deliveryDate: string | null; eventDate: string | null;
  deliveredAt: string | null; isCustomSize: boolean; shippingMinor: number; discountMinor: number; notes: string | null; customerId: string;
  customer: Customer; items: OrderItem[]; payments: Payment[]; paymentLinks: PaymentLink[]; measurements: MeasurementLink[]; costs: Cost[];
  workLogs: WorkLog[]; reminders: Reminder[];
  money: { total: number; paid: number; balance: number; costTotal: number; labourTotal: number; margin: number };
}

export interface Worker {
  id: string; name: string; phone: string | null; skill: WorkerSkill; wageType: WageType; rateMinor: number; active: boolean; notes: string | null;
  earned: number; paid: number; balance: number;
}
export interface WorkerDetail extends Worker { workLogs: WorkLog[]; wagePayments: WagePayment[] }

export interface Notification { id: string; title: string; body: string | null; link: string | null; kind: string; readAt: string | null; createdAt: string }

export interface AdminUser { id: string; name: string; email: string; role: UserRole; active: boolean; lastLoginAt: string | null; createdAt: string }

export interface ReportSummary {
  range: { from: string; to: string };
  revenue: { byCurrency: { currency: Currency; amount: number; count: number }[]; byMethod: { method: PaymentMethod; currency: Currency; amount: number }[] };
  orders: { byStatus: { status: OrderStatus; count: number; label: string }[]; count: number };
  costs: { byCategory: { category: CostCategory; amount: number; label: string }[]; total: number; overheads: number };
  wages: { earned: number; paid: number };
  profitInr: { orderValue: number; directCosts: number; labour: number; overheads: number; grossMargin: number; net: number };
  byMonth: { month: string; revenue: number; costs: number; wages: number }[];
  topDesigns: { name: string; qty: number; revenue: number }[];
  receivables: { currency: Currency; due: number }[];
}

export interface Paged<T> { items: T[]; total: number; page: number; pageSize: number }

export interface CalendarData {
  orders: { id: string; number: string; title: string; status: OrderStatus; deliveryDate: string | null; eventDate: string | null; customerName: string; total: number; paid: number; currency: Currency }[];
  reminders: Reminder[];
}

export interface Settings { businessName: string; measurementVideoUrl: string | null; reminderLeadDays: number[]; notifyEmail: string | null }

// ── Website catalogue ─────────────────────────────────────────────────────
export type { Availability, Pick, SiteContent } from "@satin/shared";
export interface CatalogImage { src: string; alt: string }
export interface Seo { title?: string | null; description?: string | null }
export interface Collection {
  id: string; slug: string; name: string; summary: string; description: string; numeral: string | null; cover: CatalogImage | null;
  featured: boolean; hidden: boolean; sortOrder: number; seo: Seo; productCount?: number;
}
export interface ProductRow {
  id: string; slug: string; name: string; collectionId: string; collectionName: string; images: CatalogImage[]; price: number | null;
  priceFrom: boolean; availability: import("@satin/shared").Availability; featured: boolean; hidden: boolean; sortOrder: number; updatedAt: string;
}
export interface Product extends Omit<ProductRow, "collectionName" | "updatedAt"> {
  summary: string; description: string; customisable: boolean; customisationNotes: string | null; materials: string[]; seo: Seo;
}
export interface PublishStatus {
  state: "idle" | "running" | "ok" | "failed"; startedAt?: string; finishedAt?: string; log: string;
  configured: boolean; changedAt: string | null; publishedAt: string | null; pending: boolean;
}
