import { BadRequestException, GoneException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDrizzle } from '@nestjs/drizzle';
import {
  formatMoney, GATEWAY_CURRENCIES, type Gateway, type ManualPaymentInput, type PaymentLinkInput, type PaymentMethod,
} from '@satin/shared';
import { and, desc, eq } from 'drizzle-orm';
import { type Db, found, newToken, today } from '../common/util.js';
import type { Env } from '../config/env.js';
import { customers, orders, paymentLinks, payments } from '../db/schema.js';
import { NotificationsService } from '../reminders/notifications.js';
import { SettingsService } from '../settings/settings.js';
import { type Buyer, Gateways } from './gateways.js';

type Link = typeof paymentLinks.$inferSelect;

@Injectable()
export class PaymentsService {
  private readonly log = new Logger(PaymentsService.name);
  private readonly webOrigin: string;

  constructor(
    @InjectDrizzle() private readonly db: Db,
    private readonly gateways: Gateways,
    private readonly notifications: NotificationsService,
    private readonly settings: SettingsService,
    config: ConfigService<Env, true>,
  ) {
    this.webOrigin = config.get('WEB_ORIGIN', { infer: true }).split(',')[0].trim();
  }

  linkUrl(token: string) {
    return `${this.webOrigin}/pay?t=${token}`;
  }

  // ── Admin: payment links ────────────────────────────────────────────────
  async createLink(input: PaymentLinkInput, userId: string) {
    const unsupported = input.gateways.filter((g) => !GATEWAY_CURRENCIES[g].includes(input.currency));
    if (unsupported.length) throw new BadRequestException(`${unsupported.join(', ')} cannot charge in ${input.currency}`);
    let customerId = input.customerId ?? null;
    if (input.orderId && !customerId) {
      const [o] = await this.db.select({ customerId: orders.customerId }).from(orders).where(eq(orders.id, input.orderId));
      customerId = found(o, 'Order').customerId;
    }
    const [link] = await this.db
      .insert(paymentLinks)
      .values({ ...input, customerId, token: newToken(), createdBy: userId })
      .returning();
    return { ...link, url: this.linkUrl(link.token) };
  }

  async listLinks() {
    const rows = await this.db
      .select({ link: paymentLinks, customerName: customers.name, orderNumber: orders.number })
      .from(paymentLinks)
      .leftJoin(customers, eq(customers.id, paymentLinks.customerId))
      .leftJoin(orders, eq(orders.id, paymentLinks.orderId))
      .orderBy(desc(paymentLinks.createdAt))
      .limit(200);
    return rows.map((r) => ({ ...r.link, customerName: r.customerName, orderNumber: r.orderNumber, url: this.linkUrl(r.link.token) }));
  }

  async cancelLink(id: string) {
    const [link] = await this.db.update(paymentLinks).set({ status: 'CANCELLED' }).where(and(eq(paymentLinks.id, id), eq(paymentLinks.status, 'OPEN'))).returning();
    return found(link, 'Open payment link');
  }

  async recordManual(input: ManualPaymentInput, userId: string) {
    const [p] = await this.db
      .insert(payments)
      .values({
        orderId: input.orderId, paymentLinkId: input.paymentLinkId ?? null, method: input.method as PaymentMethod, status: 'CAPTURED', amountMinor: input.amountMinor,
        currency: input.currency, reference: input.reference, notes: input.notes, paidAt: new Date(`${input.paidOn}T12:00:00Z`), createdBy: userId,
      })
      .returning();
    if (input.paymentLinkId) {
      await this.db.update(paymentLinks).set({ status: 'PAID' }).where(and(eq(paymentLinks.id, input.paymentLinkId), eq(paymentLinks.status, 'OPEN')));
    }
    return p;
  }

  async listPayments() {
    return this.db
      .select({ payment: payments, orderNumber: orders.number, customerName: customers.name })
      .from(payments)
      .leftJoin(orders, eq(orders.id, payments.orderId))
      .leftJoin(customers, eq(customers.id, orders.customerId))
      .orderBy(desc(payments.createdAt))
      .limit(300)
      .then((rows) => rows.map((r) => ({ ...r.payment, orderNumber: r.orderNumber, customerName: r.customerName })));
  }

  // ── Public checkout ─────────────────────────────────────────────────────
  private async openLink(token: string): Promise<Link> {
    const [link] = await this.db.select().from(paymentLinks).where(eq(paymentLinks.token, token));
    const l = found(link, 'Payment link');
    if (l.status === 'OPEN' && l.expiresOn && l.expiresOn < today()) {
      await this.db.update(paymentLinks).set({ status: 'EXPIRED' }).where(eq(paymentLinks.id, l.id));
      l.status = 'EXPIRED';
    }
    return l;
  }

  private usableGateways(link: Link): Gateway[] {
    const configured = this.gateways.configured();
    return link.gateways.filter((g) => configured.includes(g) && GATEWAY_CURRENCIES[g].includes(link.currency));
  }

  private requireOpen(link: Link, gateway: Gateway) {
    if (link.status === 'PAID') throw new GoneException('This payment has already been made');
    if (link.status !== 'OPEN') throw new GoneException('This payment link is no longer active');
    if (!this.usableGateways(link).includes(gateway)) throw new BadRequestException('This payment method is not available for this link');
  }

  /** What the checkout page shows. Never exposes internal ids or other customers' data. */
  async publicLink(token: string) {
    const link = await this.openLink(token);
    const [customer] = link.customerId ? await this.db.select().from(customers).where(eq(customers.id, link.customerId)) : [];
    const [order] = link.orderId ? await this.db.select({ number: orders.number, title: orders.title }).from(orders).where(eq(orders.id, link.orderId)) : [];
    const { businessName } = await this.settings.all();
    return {
      businessName,
      purpose: link.purpose,
      amountMinor: link.amountMinor,
      currency: link.currency,
      amountLabel: formatMoney(link.amountMinor, link.currency),
      status: link.status,
      order: order ?? null,
      gateways: this.usableGateways(link),
      prefill: customer ? { name: customer.name, email: customer.email, phone: customer.phone } : null,
      ...this.gateways.publicKeys(),
    };
  }

  private async pendingPayment(link: Link, method: Gateway, buyer?: Buyer) {
    const [p] = await this.db
      .insert(payments)
      .values({ orderId: link.orderId, paymentLinkId: link.id, method, status: 'PENDING', amountMinor: link.amountMinor, currency: link.currency, raw: buyer ? { buyer } : null })
      .returning();
    return p;
  }

  async startRazorpay(token: string, buyer: Buyer) {
    const link = await this.openLink(token);
    this.requireOpen(link, 'RAZORPAY');
    const p = await this.pendingPayment(link, 'RAZORPAY', buyer);
    const orderId = await this.gateways.razorpayCreateOrder(link.amountMinor, link.currency, p.id, { paymentId: p.id, purpose: link.purpose.slice(0, 200) });
    await this.db.update(payments).set({ gatewayOrderId: orderId }).where(eq(payments.id, p.id));
    return { orderId, amountMinor: link.amountMinor, currency: link.currency };
  }

  async verifyRazorpay(token: string, body: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) {
    if (!this.gateways.razorpayVerifyPayment(body.razorpay_order_id, body.razorpay_payment_id, body.razorpay_signature)) {
      throw new BadRequestException('Payment could not be verified');
    }
    const link = await this.openLink(token);
    const [p] = await this.db.select().from(payments).where(and(eq(payments.gatewayOrderId, body.razorpay_order_id), eq(payments.paymentLinkId, link.id)));
    await this.markCaptured(found(p, 'Payment').id, body.razorpay_payment_id, body);
    return { status: 'PAID' };
  }

  async startPaypal(token: string, buyer?: Buyer) {
    const link = await this.openLink(token);
    this.requireOpen(link, 'PAYPAL');
    const p = await this.pendingPayment(link, 'PAYPAL', buyer);
    const orderId = await this.gateways.paypalCreateOrder(link.amountMinor, link.currency, link.purpose, p.id);
    await this.db.update(payments).set({ gatewayOrderId: orderId }).where(eq(payments.id, p.id));
    return { orderId };
  }

  async capturePaypal(token: string, paypalOrderId: string) {
    const link = await this.openLink(token);
    const [p] = await this.db.select().from(payments).where(and(eq(payments.gatewayOrderId, paypalOrderId), eq(payments.paymentLinkId, link.id)));
    const payment = found(p, 'Payment');
    const result = await this.gateways.paypalCapture(paypalOrderId);
    if (!result.completed) {
      await this.db.update(payments).set({ status: 'FAILED', raw: result.raw }).where(eq(payments.id, payment.id));
      throw new BadRequestException('PayPal did not complete the payment');
    }
    await this.markCaptured(payment.id, result.captureId ?? paypalOrderId, result.raw);
    return { status: 'PAID' };
  }

  async startCashfree(token: string, buyer: Buyer) {
    const link = await this.openLink(token);
    this.requireOpen(link, 'CASHFREE');
    const p = await this.pendingPayment(link, 'CASHFREE', buyer);
    const cfOrderId = `sb_${p.id}`;
    const sessionId = await this.gateways.cashfreeCreateOrder(cfOrderId, link.amountMinor, link.currency, buyer, `${this.linkUrl(token)}&cf_order_id={order_id}`);
    await this.db.update(payments).set({ gatewayOrderId: cfOrderId }).where(eq(payments.id, p.id));
    return { paymentSessionId: sessionId, mode: this.gateways.publicKeys().cashfreeMode };
  }

  /** Called when the customer returns from Cashfree: asks Cashfree whether the order is paid. */
  async confirmCashfree(token: string, cfOrderId: string) {
    const link = await this.openLink(token);
    const [p] = await this.db.select().from(payments).where(and(eq(payments.gatewayOrderId, cfOrderId), eq(payments.paymentLinkId, link.id)));
    const payment = found(p, 'Payment');
    const { paid, raw } = await this.gateways.cashfreeOrderStatus(cfOrderId);
    if (paid) await this.markCaptured(payment.id, cfOrderId, raw);
    return { status: paid ? 'PAID' : 'PENDING' };
  }

  /** Webhook path: find the pending payment by the gateway's order id. */
  async captureByGatewayOrder(gatewayOrderId: string, gatewayPaymentId: string, raw: unknown) {
    const [p] = await this.db.select().from(payments).where(eq(payments.gatewayOrderId, gatewayOrderId));
    if (!p) {
      this.log.warn(`Webhook for unknown gateway order ${gatewayOrderId}`);
      return;
    }
    await this.markCaptured(p.id, gatewayPaymentId, raw);
  }

  /** PENDING → CAPTURED exactly once (browser callback and webhook may both arrive). */
  private async markCaptured(paymentId: string, gatewayPaymentId: string, raw: unknown) {
    const captured = await this.db.transaction(async (tx) => {
      const [p] = await tx
        .update(payments)
        .set({ status: 'CAPTURED', gatewayPaymentId, paidAt: new Date(), raw: raw as object })
        .where(and(eq(payments.id, paymentId), eq(payments.status, 'PENDING')))
        .returning();
      if (!p) return null;
      if (p.paymentLinkId) await tx.update(paymentLinks).set({ status: 'PAID', paidAt: new Date() }).where(eq(paymentLinks.id, p.paymentLinkId));
      return p;
    });
    if (!captured) return;
    const [link] = captured.paymentLinkId ? await this.db.select().from(paymentLinks).where(eq(paymentLinks.id, captured.paymentLinkId)) : [];
    await this.notifications.notifyAll({
      kind: 'PAYMENT',
      title: `Payment received: ${formatMoney(captured.amountMinor, captured.currency)}`,
      body: `${captured.method}${link ? ` · ${link.purpose}` : ''}`,
      link: captured.orderId ? `/orders/view?id=${captured.orderId}` : '/payments',
    });
  }
}
