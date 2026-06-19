import crypto from 'node:crypto';
import pg from 'pg';
import { couponError, hashCode, normalizeCode, randomCode } from './coupons.js';

export function createStore(databaseUrl, secret) {
  const pool = new pg.Pool({ connectionString: databaseUrl });

  async function getCoupon(client, code, lock = false) {
    const hash = hashCode(code, secret);
    const result = await client.query(
      `SELECT c.*, (
         SELECT count(*)::int FROM coupon_redemptions r
         WHERE r.coupon_id = c.id AND r.status IN ('reserved', 'redeemed')
       ) AS redemption_count
       FROM coupons c
       WHERE c.code_hash = $1
       ${lock ? 'FOR UPDATE OF c' : ''}`,
      [hash]
    );
    return result.rows[0] || null;
  }

  return {
    pool,
    async validate(code, subtotalCents = null) {
      const coupon = await getCoupon(pool, code);
      const error = couponError(coupon, coupon?.redemption_count || 0, subtotalCents);
      if (error) return { valid: false, message: error };
      return {
        valid: true,
        name: coupon.name,
        amountCents: coupon.amount_cents,
        currency: coupon.currency
      };
    },
    async reserve(code) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const coupon = await getCoupon(client, code, true);
        const error = couponError(coupon, coupon?.redemption_count || 0);
        if (error) throw Object.assign(new Error(error), { status: 409 });
        const reservationKey = crypto.randomUUID();
        await client.query(
          `INSERT INTO coupon_redemptions (id, coupon_id, reservation_key, status)
           VALUES ($1, $2, $3, 'reserved')`,
          [crypto.randomUUID(), coupon.id, reservationKey]
        );
        await client.query('COMMIT');
        return { coupon, reservationKey };
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
    },
    async redeem(reservationKey, orderId, paymentId) {
      await pool.query(
        `UPDATE coupon_redemptions SET status = 'redeemed', square_order_id = $2,
         square_payment_id = $3, redeemed_at = now()
         WHERE reservation_key = $1 AND status = 'reserved'`,
        [reservationKey, orderId, paymentId]
      );
    },
    async release(reservationKey) {
      if (reservationKey) {
        await pool.query(
          `DELETE FROM coupon_redemptions WHERE reservation_key = $1 AND status = 'reserved'`,
          [reservationKey]
        );
      }
    },
    async generate(input) {
      const created = [];
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        for (let i = 0; i < input.count; i += 1) {
          let code;
          let inserted = false;
          for (let attempt = 0; attempt < 5 && !inserted; attempt += 1) {
            code = randomCode(input.prefix, input.codeLength);
            const normalized = normalizeCode(code);
            const result = await client.query(
              `INSERT INTO coupons (id, code_hash, code_last4, name, amount_cents, currency,
               minimum_order_cents, max_redemptions, starts_at, expires_at)
               VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
               ON CONFLICT (code_hash) DO NOTHING RETURNING id`,
              [crypto.randomUUID(), hashCode(normalized, secret), normalized.slice(-4),
                input.name, input.amountCents, input.currency, input.minimumOrderCents,
                input.maxRedemptions, input.startsAt, input.expiresAt]
            );
            inserted = result.rowCount === 1;
          }
          if (!inserted) throw new Error('Could not generate a unique coupon code');
          created.push(code);
        }
        await client.query('COMMIT');
        return created;
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
    }
  };
}
