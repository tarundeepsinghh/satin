import type { ConfigService } from '@nestjs/config';
import { createHmac } from 'node:crypto';
import type { Env } from '../config/env.js';
import { Gateways } from './gateways.js';

const env: Partial<Env> = {
  RAZORPAY_KEY_ID: 'rzp_test_key',
  RAZORPAY_KEY_SECRET: 'rzp_secret',
  RAZORPAY_WEBHOOK_SECRET: 'rzp_webhook_secret',
  CASHFREE_APP_ID: 'cf_app',
  CASHFREE_SECRET_KEY: 'cf_secret',
  CASHFREE_ENV: 'sandbox',
};
const gateways = new Gateways({ get: (k: keyof Env) => env[k] } as unknown as ConfigService<Env, true>);

describe('Gateways signatures', () => {
  it('accepts a genuine Razorpay checkout signature and rejects a forged one', () => {
    const sig = createHmac('sha256', 'rzp_secret').update('order_1|pay_1').digest('hex');
    expect(gateways.razorpayVerifyPayment('order_1', 'pay_1', sig)).toBe(true);
    expect(gateways.razorpayVerifyPayment('order_1', 'pay_2', sig)).toBe(false);
  });

  it('verifies Razorpay webhooks against the raw body', () => {
    const body = Buffer.from('{"event":"payment.captured"}');
    const sig = createHmac('sha256', 'rzp_webhook_secret').update(body).digest('hex');
    expect(gateways.razorpayVerifyWebhook(body, sig)).toBe(true);
    expect(gateways.razorpayVerifyWebhook(Buffer.from('{"event":"tampered"}'), sig)).toBe(false);
    expect(gateways.razorpayVerifyWebhook(body, undefined)).toBe(false);
  });

  it('verifies Cashfree webhooks (timestamp + body, base64)', () => {
    const body = Buffer.from('{"type":"PAYMENT_SUCCESS_WEBHOOK"}');
    const ts = '1733200000';
    const sig = createHmac('sha256', 'cf_secret').update(ts + body.toString()).digest('base64');
    expect(gateways.cashfreeVerifyWebhook(body, ts, sig)).toBe(true);
    expect(gateways.cashfreeVerifyWebhook(body, '1733200001', sig)).toBe(false);
  });

  it('only offers gateways that have credentials', () => {
    expect(gateways.configured()).toEqual(['RAZORPAY', 'CASHFREE']);
  });
});
