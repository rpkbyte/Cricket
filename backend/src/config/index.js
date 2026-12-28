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

module.exports = {
  env: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT, 10) || 5000,
  mongoUri: process.env.MONGO_URI || 'mongodb://localhost:27017/cricket',
  corsOrigins,
  rateLimit: {
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS, 10) || 900000, // 15 minutes by default
    max: parseInt(process.env.RATE_LIMIT_MAX, 10) || 500, // Limit each IP to 500 requests per `window`
  },
  jwt: {
    secret: process.env.JWT_SECRET || 'your-super-secret-jwt-key-change-in-production',
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  },
  google: {
    clientId: process.env.GOOGLE_CLIENT_ID || '',
  },
};
