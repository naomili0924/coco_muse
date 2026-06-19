import 'dotenv/config';

function required(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

export function config() {
  const environment = process.env.SQUARE_ENVIRONMENT || 'sandbox';
  if (!['sandbox', 'production'].includes(environment)) {
    throw new Error('SQUARE_ENVIRONMENT must be sandbox or production');
  }
  return {
    port: Number(process.env.PORT || 3000),
    databaseUrl: required('DATABASE_URL'),
    couponSecret: required('COUPON_HMAC_SECRET'),
    adminApiKey: required('ADMIN_API_KEY'),
    square: {
      environment,
      accessToken: required('SQUARE_ACCESS_TOKEN'),
      applicationId: required('SQUARE_APPLICATION_ID'),
      locationId: required('SQUARE_LOCATION_ID'),
      version: process.env.SQUARE_API_VERSION || '2026-05-20'
    }
  };
}
