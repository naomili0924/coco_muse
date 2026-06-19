# Coco Muse Coupons

Coco Muse currently uses Square Marketing coupons through the existing Square checkout. The repository also retains the earlier custom-checkout prototype for reference; it is not required for the live coupon workflow.

## Current workflow: Square-native coupons

1. Sign in to [Square Dashboard](https://app.squareup.com/).
2. Open **Customers → Marketing → Coupons**.
3. Select **Create coupon**.
4. Enter the unique code and discount details.
5. Review the redemption limit, eligible items, and expiration date.
6. Select **Activate**.

Manage existing coupons at [Square Dashboard → Marketing → Coupons](https://app.squareup.com/dashboard/customers/marketing/coupons).

Square currently creates vanity-code coupons individually in the Dashboard. See [Square's coupon documentation](https://squareup.com/help/article/8485-create-vanity-code-coupons) for supported options.

## Archived prototype

The source code in this repository is an earlier custom Square checkout experiment featuring:

- PostgreSQL-backed unique coupon codes
- Bulk coupon generation and CSV export
- Square Catalog, Orders, and Payments API integration
- A custom customer checkout and local coupon manager

It is preserved as reference code and is not connected to the live Coco Muse website.
