const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const mongoSanitize = require('express-mongo-sanitize');
const morgan = require('morgan');

const config = require('./config');
const routes = require('./routes');
const errorHandler = require('./middleware/errorHandler');
const { sendResponse } = require('./utils/response');

const app = express();

// Trust first proxy hop (needed by express-rate-limit when X-Forwarded-For is set)
app.set('trust proxy', 1);

// --- Security Middleware ---
// Set security HTTP headers
app.use(helmet());

// Enable CORS (reflect request origin when wildcard is configured with credentials: true)
const corsOrigin = config.corsOrigins === '*' ? true : config.corsOrigins;
app.use(
  cors({
    origin: corsOrigin,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
    allowedHeaders: ['Content-Type', 'Authorization', 'x-device-id'],
    credentials: true,
  })
);

// Rate limiting
const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;

const limiter = rateLimit({
  windowMs: config.rateLimit.windowMs,
  max: config.rateLimit.max,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    res.status(429).json(sendResponse(false, 'Too many requests from this IP, please try again later.'));
  },
});

const authLimiter = rateLimit({
  windowMs: FIFTEEN_MINUTES_MS,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    res.status(429).json(sendResponse(false, 'Too many authentication attempts, please try again later.'));
  },
});

const writeLimiter = rateLimit({
  windowMs: FIFTEEN_MINUTES_MS,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    res.status(429).json(sendResponse(false, 'Too many write requests from this IP, please try again later.'));
  },
});

app.use('/api', limiter);
app.use('/api/v1/auth', authLimiter);
app.use('/api/v1/moderation', writeLimiter);
app.use('/api/v1', (req, res, next) => {
  if (
    ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) &&
    !req.path.startsWith('/moderation') &&
    !req.path.startsWith('/auth')
  ) {
    return writeLimiter(req, res, next);
  }
  return next();
});

// --- Body Parsers & Sanitization ---
// Allow 512kb JSON body ONLY on avatar upload endpoint; keep 100kb default everywhere else
const avatarJsonParser = express.json({ limit: '512kb' });
const defaultJsonParser = express.json({ limit: '100kb' });

app.use((req, res, next) => {
  if (req.path === '/api/v1/users/me/avatar' || req.path === '/api/v1/users/me/avatar/') {
    return avatarJsonParser(req, res, next);
  }
  return defaultJsonParser(req, res, next);
});
app.use(express.urlencoded({ extended: true, limit: '100kb' }));

// Data sanitization against NoSQL query injection (Express 5 compatibility fix)
app.use((req, res, next) => {
  Object.defineProperty(req, 'query', {
    value: { ...req.query },
    writable: true,
    configurable: true,
    enumerable: true,
  });
  next();
});
app.use(mongoSanitize());

// --- Logging ---
if (config.env === 'development') {
  app.use(morgan('dev'));
}

// --- Routes ---
app.use('/api/v1', routes);

// Handle undefined routes
app.use((req, res, next) => {
  res.status(404).json(sendResponse(false, `Can't find ${req.originalUrl} on this server!`));
});

// --- Global Error Handler ---
app.use(errorHandler);

module.exports = app;
