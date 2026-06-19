import assert from 'node:assert/strict';
import test from 'node:test';
import { couponError, hashCode, normalizeCode } from '../src/coupons.js';

test('normalizes and hashes coupon codes consistently', () => {
  assert.equal(normalizeCode(' coco- ab12 '), 'COCO-AB12');
  assert.equal(hashCode('coco-ab12', 'secret'), hashCode(' COCO-AB12 ', 'secret'));
});

test('rejects used and expired coupons', () => {
  const base = { active:true, max_redemptions:1, minimum_order_cents:0 };
  assert.match(couponError(base, 1), /already been used/);
  assert.match(couponError({ ...base, expires_at:'2020-01-01' }, 0), /expired/);
});

test('enforces minimum order', () => {
  const coupon = { active:true, max_redemptions:1, minimum_order_cents:2500 };
  assert.match(couponError(coupon, 0, 2000), /\$25\.00/);
  assert.equal(couponError(coupon, 0, 2500), null);
});
