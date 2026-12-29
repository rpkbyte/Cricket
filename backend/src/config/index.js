const path = require('path');

require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

const parsedCorsOrigins = process.env.CORS_ORIGINS
  ? process.env.CORS_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean)
  : '*';

const corsOrigins =
  Array.isArray(parsedCorsOrigins) &&
  (parsedCorsOrigins.length === 0 || (parsedCorsOrigins.length === 1 && parsedCorsOrigins[0] === '*'))
    ? '*'
    : parsedCorsOrigins;

const env = process.env.NODE_ENV || 'development';
const DEFAULT_DEV_JWT_SECRET = 'your-super-secret-jwt-key-change-in-production';
const rawJwtSecret = process.env.JWT_SECRET ? process.env.JWT_SECRET.trim() : '';

if (env === 'production' && (!rawJwtSecret || rawJwtSecret === DEFAULT_DEV_JWT_SECRET)) {
  throw new Error('FATAL: JWT_SECRET must be set to a secure secret when NODE_ENV is production');
}

module.exports = {
  env,
  port: parseInt(process.env.PORT, 10) || 5000,
  mongoUri: process.env.MONGO_URI || 'mongodb://localhost:27017/cricket',
  corsOrigins,
  rateLimit: {
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS, 10) || 900000, // 15 minutes by default
    max: parseInt(process.env.RATE_LIMIT_MAX, 10) || 500, // Limit each IP to 500 requests per `window`
  },
  jwt: {
    secret: rawJwtSecret || DEFAULT_DEV_JWT_SECRET,
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  },
  google: {
    clientId: process.env.GOOGLE_CLIENT_ID || '',
  },
};
