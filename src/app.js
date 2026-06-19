import crypto from 'node:crypto';
import express from 'express';
import helmet from 'helmet';
import { normalizeCode } from './coupons.js';

function positiveInt(value, name, max = Number.MAX_SAFE_INTEGER) {
  if (!Number.isInteger(value) || value < 1 || value > max) {
    throw Object.assign(new Error(`${name} must be an integer from 1 to ${max}.`), { status: 400 });
  }
  return value;
}

export function createApp({ config, store, square }) {
  const app = express();
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", 'https://web.squarecdn.com', 'https://sandbox.web.squarecdn.com'],
        frameSrc: ["'self'", 'https://*.squareupsandbox.com', 'https://*.square.com'],
        connectSrc: ["'self'", 'https://*.squareupsandbox.com', 'https://*.square.com', 'https://*.squarecdn.com'],
        styleSrc: ["'self'", "'unsafe-inline'"]
      }
    }
  }));
  app.use(express.json({ limit: '64kb' }));
  app.use(express.static('public'));

  app.get('/api/config', (_req, res) => res.json({
    applicationId: config.square.applicationId,
    locationId: config.square.locationId,
    environment: config.square.environment
  }));
  app.get('/api/catalog', async (_req, res, next) => {
    try { res.json({ items: await square.catalog() }); } catch (e) { next(e); }
  });
  app.post('/api/coupons/validate', async (req, res, next) => {
    try {
      const code = normalizeCode(req.body?.code);
      if (!code) return res.status(400).json({ valid: false, message: 'Enter a coupon code.' });
      res.json(await store.validate(code));
    } catch (e) { next(e); }
  });
  app.post('/api/checkout', async (req, res, next) => {
    let reservationKey;
    let paymentSucceeded = false;
    try {
      const sourceId = String(req.body?.sourceId || '');
      if (!sourceId || sourceId.length > 256) throw Object.assign(new Error('A valid payment token is required.'), { status: 400 });
      const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
      if (!rawItems.length || rawItems.length > 50) throw Object.assign(new Error('The cart must contain 1–50 items.'), { status: 400 });
      const items = rawItems.map((item) => ({
        catalogObjectId: String(item.catalogObjectId || '').slice(0, 192),
        quantity: positiveInt(Number(item.quantity), 'quantity', 99)
      }));
      if (items.some((i) => !i.catalogObjectId)) throw Object.assign(new Error('Invalid catalog item.'), { status: 400 });

      let coupon = null;
      const code = normalizeCode(req.body?.couponCode);
      if (code) {
        const reservation = await store.reserve(code);
        coupon = reservation.coupon;
        reservationKey = reservation.reservationKey;
      }
      const orderResult = await square.createOrder({ items, coupon, idempotencyKey: crypto.randomUUID() });
      const order = orderResult.order;
      if (!order?.id || !order.total_money) throw new Error('Square did not return a complete order.');
      if (order.total_money.amount < 1) throw Object.assign(new Error('Order total must be at least $0.01.'), { status: 400 });
      if (coupon && order.total_money.amount + coupon.amount_cents < coupon.minimum_order_cents) {
        throw Object.assign(new Error('This order does not meet the coupon minimum.'), { status: 409 });
      }
      const paymentResult = await square.pay({
        sourceId,
        orderId: order.id,
        amount: order.total_money.amount,
        currency: order.total_money.currency,
        idempotencyKey: crypto.randomUUID(),
        buyer: { email: String(req.body?.email || '').slice(0, 254) || undefined }
      });
      paymentSucceeded = true;
      if (reservationKey) await store.redeem(reservationKey, order.id, paymentResult.payment.id);
      res.status(201).json({ orderId: order.id, paymentId: paymentResult.payment.id, total: order.total_money });
    } catch (e) {
      // A successful charge must never make the code reusable. If finalization fails,
      // leave the reservation in place for webhook/manual reconciliation.
      if (!paymentSucceeded) await store.release(reservationKey).catch(() => {});
      next(e);
    }
  });
  app.post('/api/admin/coupons/generate', async (req, res, next) => {
    try {
      if (req.get('authorization') !== `Bearer ${config.adminApiKey}`) return res.sendStatus(401);
      const input = {
        count: positiveInt(Number(req.body?.count), 'count', 10000),
        prefix: String(req.body?.prefix || 'COCO').slice(0, 16),
        codeLength: positiveInt(Number(req.body?.codeLength || 10), 'codeLength', 24),
        name: String(req.body?.name || 'Coco Muse coupon').slice(0, 120),
        amountCents: positiveInt(Number(req.body?.amountCents), 'amountCents', 1000000),
        currency: String(req.body?.currency || 'USD').toUpperCase(),
        minimumOrderCents: Math.max(0, Number(req.body?.minimumOrderCents || 0)),
        maxRedemptions: positiveInt(Number(req.body?.maxRedemptions || 1), 'maxRedemptions', 1000000),
        startsAt: req.body?.startsAt || null,
        expiresAt: req.body?.expiresAt || null
      };
      if (!/^[A-Z]{3}$/.test(input.currency)) throw Object.assign(new Error('currency must be a three-letter code.'), { status: 400 });
      const codes = await store.generate(input);
      res.status(201).json({ codes, warning: 'Save these codes now; only hashes are stored.' });
    } catch (e) { next(e); }
  });
  app.use((error, _req, res, _next) => {
    console.error(error);
    res.status(error.status >= 400 && error.status < 600 ? error.status : 500).json({
      error: error.status && error.status < 500 ? error.message : 'Checkout could not be completed.'
    });
  });
  return app;
}
