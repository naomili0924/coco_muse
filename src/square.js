export class SquareError extends Error {
  constructor(status, errors) {
    super(errors?.map((e) => e.detail || e.code).join('; ') || `Square request failed (${status})`);
    this.status = status;
    this.errors = errors;
  }
}

export function createSquareClient(config) {
  const baseUrl = config.environment === 'production'
    ? 'https://connect.squareup.com'
    : 'https://connect.squareupsandbox.com';

  async function request(path, options = {}) {
    const response = await fetch(`${baseUrl}${path}`, {
      ...options,
      headers: {
        Authorization: `Bearer ${config.accessToken}`,
        'Square-Version': config.version,
        'Content-Type': 'application/json',
        ...options.headers
      }
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new SquareError(response.status, body.errors);
    return body;
  }

  return {
    async catalog() {
      const objects = [];
      let cursor;
      do {
        const query = new URLSearchParams({ types: 'ITEM' });
        if (cursor) query.set('cursor', cursor);
        const data = await request(`/v2/catalog/list?${query}`);
        objects.push(...(data.objects || []));
        cursor = data.cursor;
      } while (cursor);
      return objects.flatMap((item) =>
        (item.item_data?.variations || [])
          .filter((v) => v.is_deleted !== true && v.item_variation_data?.price_money)
          .map((v) => ({
            id: v.id,
            itemName: item.item_data.name,
            variationName: v.item_variation_data.name,
            price: v.item_variation_data.price_money
          }))
      );
    },
    createOrder({ items, coupon, idempotencyKey }) {
      const discounts = coupon ? [{
        uid: 'COCO_COUPON',
        name: coupon.name,
        scope: 'ORDER',
        amount_money: { amount: coupon.amount_cents, currency: coupon.currency }
      }] : undefined;
      return request('/v2/orders', {
        method: 'POST',
        body: JSON.stringify({
          idempotency_key: idempotencyKey,
          order: {
            location_id: config.locationId,
            line_items: items.map(({ catalogObjectId, quantity }) => ({
              catalog_object_id: catalogObjectId,
              quantity: String(quantity)
            })),
            discounts,
            pricing_options: { auto_apply_taxes: true }
          }
        })
      });
    },
    pay({ sourceId, orderId, amount, currency, idempotencyKey, buyer }) {
      return request('/v2/payments', {
        method: 'POST',
        body: JSON.stringify({
          source_id: sourceId,
          idempotency_key: idempotencyKey,
          amount_money: { amount, currency },
          order_id: orderId,
          location_id: config.locationId,
          buyer_email_address: buyer?.email
        })
      });
    }
  };
}
