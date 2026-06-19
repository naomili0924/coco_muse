CREATE TABLE IF NOT EXISTS coupons (
  id uuid PRIMARY KEY,
  code_hash char(64) NOT NULL UNIQUE,
  code_last4 varchar(4) NOT NULL,
  name varchar(120) NOT NULL,
  amount_cents integer NOT NULL CHECK (amount_cents > 0),
  currency char(3) NOT NULL DEFAULT 'USD',
  minimum_order_cents integer NOT NULL DEFAULT 0 CHECK (minimum_order_cents >= 0),
  max_redemptions integer NOT NULL DEFAULT 1 CHECK (max_redemptions > 0),
  starts_at timestamptz,
  expires_at timestamptz,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (expires_at IS NULL OR starts_at IS NULL OR expires_at > starts_at)
);

CREATE TABLE IF NOT EXISTS coupon_redemptions (
  id uuid PRIMARY KEY,
  coupon_id uuid NOT NULL REFERENCES coupons(id) ON DELETE RESTRICT,
  reservation_key uuid NOT NULL UNIQUE,
  status varchar(16) NOT NULL CHECK (status IN ('reserved', 'redeemed')),
  square_order_id varchar(192),
  square_payment_id varchar(192),
  reserved_at timestamptz NOT NULL DEFAULT now(),
  redeemed_at timestamptz
);

CREATE INDEX IF NOT EXISTS coupon_redemptions_coupon_status_idx
  ON coupon_redemptions(coupon_id, status);
