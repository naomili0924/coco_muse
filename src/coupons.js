import crypto from 'node:crypto';

export function normalizeCode(code) {
  return String(code || '').trim().toUpperCase().replace(/\s+/g, '');
}

export function hashCode(code, secret) {
  return crypto.createHmac('sha256', secret).update(normalizeCode(code)).digest('hex');
}

export function randomCode(prefix = 'COCO', length = 10) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(length);
  let suffix = '';
  for (let i = 0; i < length; i += 1) suffix += alphabet[bytes[i] % alphabet.length];
  return `${normalizeCode(prefix)}-${suffix}`;
}

export function couponError(coupon, redemptionCount, subtotalCents = null, now = new Date()) {
  if (!coupon) return 'Coupon code was not found.';
  if (!coupon.active) return 'This coupon is inactive.';
  if (coupon.starts_at && new Date(coupon.starts_at) > now) return 'This coupon is not active yet.';
  if (coupon.expires_at && new Date(coupon.expires_at) <= now) return 'This coupon has expired.';
  if (Number(redemptionCount) >= coupon.max_redemptions) return 'This coupon has already been used.';
  if (subtotalCents !== null && subtotalCents < coupon.minimum_order_cents) {
    return `This coupon requires a minimum order of $${(coupon.minimum_order_cents / 100).toFixed(2)}.`;
  }
  return null;
}
