import { Body, Controller, Get, Headers, HttpCode, Logger, Param, Patch, Post, type RawBodyRequest, Req, UnauthorizedException } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { manualPaymentSchema, paymentLinkCreateSchema, type ManualPaymentInput, type PaymentLinkInput } from '@satin/shared';
import type { Request } from 'express';
import { z } from 'zod';
import { CurrentUser, Public, type SessionUser } from '../common/auth.js';
import { Gateways } from './gateways.js';
import { PaymentsService } from './payments.service.js';

const token = { schema: z.string().regex(/^[A-Za-z0-9_-]{20,64}$/) };
const buyerSchema = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.preprocess((v) => (v === '' ? null : v), z.email().nullable().optional()),
  phone: z.preprocess((v) => (v === '' ? null : v), z.string().trim().regex(/^\+?[0-9\s\-()]{7,20}$/, 'Enter a valid phone number').nullable().optional()),
});

@Controller()
export class PaymentsController {
  constructor(private readonly payments: PaymentsService, private readonly gateways: Gateways) {}

  /** Online gateways with keys on this server (none = payments are arranged on WhatsApp). */
  @Get('payments/gateways')
  configuredGateways() {
    return this.gateways.configured();
  }

  @Get('payment-links')
  listLinks() {
    return this.payments.listLinks();
  }

  @Post('payment-links')
  createLink(@Body({ schema: paymentLinkCreateSchema }) body: PaymentLinkInput, @CurrentUser() user: SessionUser) {
    return this.payments.createLink(body, user.id);
  }

  @Patch('payment-links/:id/cancel')
  cancelLink(@Param('id', { schema: z.uuid() }) id: string) {
    return this.payments.cancelLink(id);
  }

  @Get('payments')
  list() {
    return this.payments.listPayments();
  }

  /** Cash, UPI-to-phone, bank transfer etc. received outside the gateways. */
  @Post('payments/manual')
  manual(@Body({ schema: manualPaymentSchema }) body: ManualPaymentInput, @CurrentUser() user: SessionUser) {
    return this.payments.recordManual(body, user.id);
  }
}

/** Customer-facing checkout endpoints used by the storefront's /pay page. */
@Public()
@Throttle({ default: { limit: 30, ttl: 60_000 } })
@Controller('public/pay/:token')
export class PublicPayController {
  constructor(private readonly payments: PaymentsService) {}

  @Get()
  get(@Param('token', token) t: string) {
    return this.payments.publicLink(t);
  }

  @Post('razorpay')
  razorpay(@Param('token', token) t: string, @Body({ schema: buyerSchema }) buyer: z.infer<typeof buyerSchema>) {
    return this.payments.startRazorpay(t, buyer);
  }

  @Post('razorpay/verify')
  @HttpCode(200)
  razorpayVerify(
    @Param('token', token) t: string,
    @Body({ schema: z.object({ razorpay_order_id: z.string().max(100), razorpay_payment_id: z.string().max(100), razorpay_signature: z.string().max(200) }) })
    body: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string },
  ) {
    return this.payments.verifyRazorpay(t, body);
  }

  @Post('paypal')
  paypal(@Param('token', token) t: string, @Body({ schema: buyerSchema.partial() }) buyer: Partial<z.infer<typeof buyerSchema>>) {
    return this.payments.startPaypal(t, buyer.name ? (buyer as z.infer<typeof buyerSchema>) : undefined);
  }

  @Post('paypal/capture')
  @HttpCode(200)
  paypalCapture(@Param('token', token) t: string, @Body({ schema: z.object({ orderId: z.string().max(100) }) }) body: { orderId: string }) {
    return this.payments.capturePaypal(t, body.orderId);
  }

  @Post('cashfree')
  cashfree(@Param('token', token) t: string, @Body({ schema: buyerSchema }) buyer: z.infer<typeof buyerSchema>) {
    return this.payments.startCashfree(t, buyer);
  }

  @Post('cashfree/confirm')
  @HttpCode(200)
  cashfreeConfirm(@Param('token', token) t: string, @Body({ schema: z.object({ orderId: z.string().max(60) }) }) body: { orderId: string }) {
    return this.payments.confirmCashfree(t, body.orderId);
  }
}

/** Gateway webhooks: signature-checked against the raw request body. */
@Public()
@Controller('webhooks')
export class WebhooksController {
  private readonly log = new Logger(WebhooksController.name);

  constructor(private readonly payments: PaymentsService, private readonly gateways: Gateways) {}

  @Post('razorpay')
  @HttpCode(200)
  async razorpay(@Req() req: RawBodyRequest<Request>, @Headers('x-razorpay-signature') signature?: string) {
    if (!req.rawBody || !this.gateways.razorpayVerifyWebhook(req.rawBody, signature)) throw new UnauthorizedException();
    const event = req.body as { event: string; payload?: { payment?: { entity?: { id: string; order_id: string; status: string } } } };
    const payment = event.payload?.payment?.entity;
    if ((event.event === 'payment.captured' || event.event === 'order.paid') && payment?.order_id) {
      await this.payments.captureByGatewayOrder(payment.order_id, payment.id, event);
    }
    return { ok: true };
  }

  @Post('cashfree')
  @HttpCode(200)
  async cashfree(@Req() req: RawBodyRequest<Request>, @Headers('x-webhook-timestamp') ts?: string, @Headers('x-webhook-signature') signature?: string) {
    if (!req.rawBody || !this.gateways.cashfreeVerifyWebhook(req.rawBody, ts, signature)) throw new UnauthorizedException();
    const event = req.body as { type?: string; data?: { order?: { order_id: string }; payment?: { cf_payment_id: number | string; payment_status: string } } };
    if (event.type === 'PAYMENT_SUCCESS_WEBHOOK' && event.data?.order?.order_id && event.data.payment?.payment_status === 'SUCCESS') {
      await this.payments.captureByGatewayOrder(event.data.order.order_id, String(event.data.payment.cf_payment_id), event);
    } else {
      this.log.log(`Cashfree webhook ignored: ${event.type}`);
    }
    return { ok: true };
  }
}
