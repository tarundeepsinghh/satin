import { BadGatewayException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Currency, Gateway } from '@satin/shared';
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Env } from '../config/env.js';

const major = (minor: number) => (minor / 100).toFixed(2);
const safeEqual = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

export interface Buyer {
  name: string;
  email?: string | null;
  phone?: string | null;
}

/** Thin clients for Razorpay, PayPal and Cashfree REST APIs (no SDKs: fewer moving parts, ESM-friendly). */
@Injectable()
export class Gateways {
  private readonly log = new Logger(Gateways.name);
  private paypalToken?: { value: string; expires: number };

  constructor(private readonly config: ConfigService<Env, true>) {}

  private env<K extends keyof Env>(key: K) {
    return this.config.get(key, { infer: true });
  }

  /** Gateways that have credentials configured on this server. */
  configured(): Gateway[] {
    const list: Gateway[] = [];
    if (this.env('RAZORPAY_KEY_ID') && this.env('RAZORPAY_KEY_SECRET')) list.push('RAZORPAY');
    if (this.env('PAYPAL_CLIENT_ID') && this.env('PAYPAL_CLIENT_SECRET')) list.push('PAYPAL');
    if (this.env('CASHFREE_APP_ID') && this.env('CASHFREE_SECRET_KEY')) list.push('CASHFREE');
    return list;
  }

  publicKeys() {
    return {
      razorpayKeyId: this.env('RAZORPAY_KEY_ID') ?? null,
      paypalClientId: this.env('PAYPAL_CLIENT_ID') ?? null,
      cashfreeMode: this.env('CASHFREE_ENV') === 'production' ? 'production' : 'sandbox',
    };
  }

  private async call(gateway: Gateway, url: string, init: RequestInit) {
    const res = await fetch(url, init);
    const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      this.log.error(`${gateway} ${init.method ?? 'GET'} ${new URL(url).pathname} failed: ${res.status} ${JSON.stringify(body).slice(0, 500)}`);
      throw new BadGatewayException(`${gateway} could not process the request`);
    }
    return body;
  }

  // ── Razorpay ────────────────────────────────────────────────────────────
  async razorpayCreateOrder(amountMinor: number, currency: Currency, receipt: string, notes: Record<string, string>) {
    const auth = Buffer.from(`${this.env('RAZORPAY_KEY_ID')}:${this.env('RAZORPAY_KEY_SECRET')}`).toString('base64');
    const order = await this.call('RAZORPAY', 'https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount: amountMinor, currency, receipt: receipt.slice(0, 40), notes }),
    });
    return order.id as string;
  }

  /** Checkout handler signature: HMAC_SHA256(order_id|payment_id, key_secret). */
  razorpayVerifyPayment(orderId: string, paymentId: string, signature: string) {
    const expected = createHmac('sha256', this.env('RAZORPAY_KEY_SECRET') ?? '').update(`${orderId}|${paymentId}`).digest('hex');
    return safeEqual(expected, signature);
  }

  razorpayVerifyWebhook(rawBody: Buffer, signature: string | undefined) {
    const secret = this.env('RAZORPAY_WEBHOOK_SECRET');
    if (!secret || !signature) return false;
    return safeEqual(createHmac('sha256', secret).update(rawBody).digest('hex'), signature);
  }

  // ── PayPal (Orders v2) ──────────────────────────────────────────────────
  private paypalBase() {
    return this.env('PAYPAL_ENV') === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com';
  }

  private async paypalAuth() {
    if (this.paypalToken && this.paypalToken.expires > Date.now() + 60_000) return this.paypalToken.value;
    const basic = Buffer.from(`${this.env('PAYPAL_CLIENT_ID')}:${this.env('PAYPAL_CLIENT_SECRET')}`).toString('base64');
    const body = await this.call('PAYPAL', `${this.paypalBase()}/v1/oauth2/token`, {
      method: 'POST',
      headers: { Authorization: `Basic ${basic}`, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'grant_type=client_credentials',
    });
    this.paypalToken = { value: body.access_token as string, expires: Date.now() + Number(body.expires_in) * 1000 };
    return this.paypalToken.value;
  }

  async paypalCreateOrder(amountMinor: number, currency: Currency, description: string, customId: string) {
    const order = await this.call('PAYPAL', `${this.paypalBase()}/v2/checkout/orders`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${await this.paypalAuth()}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        intent: 'CAPTURE',
        purchase_units: [{ amount: { currency_code: currency, value: major(amountMinor) }, description: description.slice(0, 127), custom_id: customId }],
      }),
    });
    return order.id as string;
  }

  /** Captures an approved order. Returns the capture id when the money is actually taken. */
  async paypalCapture(orderId: string) {
    const res = await this.call('PAYPAL', `${this.paypalBase()}/v2/checkout/orders/${encodeURIComponent(orderId)}/capture`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${await this.paypalAuth()}`, 'Content-Type': 'application/json' },
    });
    const capture = (res as { purchase_units?: { payments?: { captures?: { id: string; status: string }[] } }[] }).purchase_units?.[0]?.payments?.captures?.[0];
    return { completed: res.status === 'COMPLETED' && capture?.status === 'COMPLETED', captureId: capture?.id, raw: res };
  }

  // ── Cashfree PG ─────────────────────────────────────────────────────────
  private cashfreeBase() {
    return this.env('CASHFREE_ENV') === 'production' ? 'https://api.cashfree.com/pg' : 'https://sandbox.cashfree.com/pg';
  }

  private cashfreeHeaders() {
    return {
      'x-client-id': this.env('CASHFREE_APP_ID') ?? '',
      'x-client-secret': this.env('CASHFREE_SECRET_KEY') ?? '',
      'x-api-version': '2023-08-01',
      'Content-Type': 'application/json',
    };
  }

  async cashfreeCreateOrder(orderId: string, amountMinor: number, currency: Currency, buyer: Buyer, returnUrl: string) {
    if (!buyer.phone) throw new ServiceUnavailableException('A phone number is needed to pay with Cashfree');
    const order = await this.call('CASHFREE', `${this.cashfreeBase()}/orders`, {
      method: 'POST',
      headers: this.cashfreeHeaders(),
      body: JSON.stringify({
        order_id: orderId,
        order_amount: Number(major(amountMinor)),
        order_currency: currency,
        customer_details: {
          customer_id: orderId,
          customer_name: buyer.name,
          customer_phone: buyer.phone.replace(/[^\d+]/g, ''),
          customer_email: buyer.email ?? undefined,
        },
        order_meta: { return_url: returnUrl },
      }),
    });
    return order.payment_session_id as string;
  }

  async cashfreeOrderStatus(orderId: string) {
    const order = await this.call('CASHFREE', `${this.cashfreeBase()}/orders/${encodeURIComponent(orderId)}`, { headers: this.cashfreeHeaders() });
    return { paid: order.order_status === 'PAID', raw: order };
  }

  /** Webhook signature: base64(HMAC_SHA256(timestamp + rawBody, secret key)). */
  cashfreeVerifyWebhook(rawBody: Buffer, timestamp: string | undefined, signature: string | undefined) {
    const secret = this.env('CASHFREE_SECRET_KEY');
    if (!secret || !timestamp || !signature) return false;
    const expected = createHmac('sha256', secret).update(timestamp + rawBody.toString('utf8')).digest('base64');
    return safeEqual(expected, signature);
  }
}
