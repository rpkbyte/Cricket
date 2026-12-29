const express = require('express');
const { checkHealth } = require('../controllers/matchController');
const matchRoutes = require('./matchRoutes');
const authRoutes = require('./authRoutes');
const userRoutes = require('./userRoutes');
const playerRoutes = require('./playerRoutes');
const feedRoutes = require('./feedRoutes');
const moderationRoutes = require('./moderationRoutes');
const notificationRoutes = require('../modules/notification/notification.routes');

const router = express.Router();

// Health check
router.get('/health', checkHealth);

// Mount routes
router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/matches', matchRoutes);
router.use('/players', playerRoutes);
router.use('/feed', feedRoutes);
router.use('/moderation', moderationRoutes);
router.use('/notifications', notificationRoutes);

module.exports = router;
