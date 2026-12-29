const jwt = require('jsonwebtoken');

const config = require('../config');
const User = require('../models/User');
const AppError = require('../utils/AppError');
const catchAsync = require('../utils/catchAsync');

/**
 * Safely extract a Bearer token from the Authorization header.
 * @param {import('express').Request} req
 * @returns {string|null}
 */
const extractBearerToken = (req) => {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    return token || null;
  }
  return null;
};

/**
 * JWT Authentication Middleware.
 * Verifies the Bearer token from the Authorization header
 * and attaches the user document to req.user.
 */
const protect = catchAsync(async (req, res, next) => {
  // 1) Extract token from Authorization header
  const token = extractBearerToken(req);

  if (!token) {
    throw new AppError('Not authenticated. Please log in.', 401);
  }

  // 2) Verify token
  let decoded;
  try {
    decoded = jwt.verify(token, config.jwt.secret);
  } catch (err) {
    throw new AppError('Invalid or expired token', 401);
  }

  // 3) Check if user still exists and is active
  const user = decoded?.id ? await User.findById(decoded.id) : null;
  if (!user || user.isDeactivated) {
    throw new AppError('The user belonging to this token no longer exists.', 401);
  }

  // 4) Attach user to request
  req.user = user;
  next();
});

/**
 * Optional JWT Authentication Middleware.
 * Attaches req.user when a valid Bearer token is provided;
 * otherwise sets req.user = null and continues without failing.
 */
const optionalProtect = catchAsync(async (req, res, next) => {
  const token = extractBearerToken(req);
  if (!token) {
    req.user = null;
    return next();
  }

  try {
    const decoded = jwt.verify(token, config.jwt.secret);
    const user = decoded?.id ? await User.findById(decoded.id) : null;
    req.user = user && !user.isDeactivated ? user : null;
  } catch (err) {
    req.user = null;
  }

  next();
});

module.exports = { protect, optionalProtect };
