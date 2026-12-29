const mongoose = require('mongoose');
const Notification = require('./notification.model');
const User = require('../../models/User');
const logger = require('../../utils/logger');
const { getIO } = require('../../sockets/index');

/**
 * Send notification to a user via DB, FCM and Socket.IO
 * 
 * @param {Object} params
 * @param {string} params.userId - Receiver user ID
 * @param {string} params.type - Notification type (player_invite, invite_response, etc.)
 * @param {string} params.title - Notification title
 * @param {string} params.message - Notification body
 * @param {string} [params.matchId] - Optional match reference
 * @param {Object} [params.meta] - Flexible data object
 */
const sendNotification = async ({
  userId,
  type,
  title,
  message,
  matchId = null,
  meta = {}
}) => {
  try {
    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
      logger.warn(`Notification skipped: invalid userId ${userId}`);
      return null;
    }

    let targetUserId = userId;

    // 1. Resolve ID: If not a User, it might be a PlayerProfile ID
    let user = await User.findById(targetUserId).select('fcmTokens');

    if (!user) {
      const PlayerProfile = require('../../models/PlayerProfile');
      const profile = await PlayerProfile.findById(targetUserId);
      if (profile && profile.userId) {
        targetUserId = profile.userId;
        user = await User.findById(targetUserId).select('fcmTokens');
      }
    }

    if (!user) {
      logger.warn(`Notification skipped: recipient user not found for id ${userId}`);
      return null;
    }

    // 2. Save notification in DB using the resolved User ID
    const notification = await Notification.create({
      userId: targetUserId,
      type,
      title,
      message,
      matchId,
      meta,
      status:
        type === 'player_invite' || type === 'scorer_request' || type === 'follow_request'
          ? 'pending'
          : 'none'
    });

    // 3. Send Push Notifications (FCM or Expo)
    if (user.fcmTokens && user.fcmTokens.length > 0) {
      const expoTokens = user.fcmTokens.filter(token => token.startsWith('ExponentPushToken'));
      const fcmTokens = user.fcmTokens.filter(token => !token.startsWith('ExponentPushToken'));

      // Send Expo Push
      if (expoTokens.length > 0) {
        const { Expo } = require('expo-server-sdk');
        const expo = new Expo();
        const messages = expoTokens.map(token => ({
          to: token,
          sound: 'default',
          title,
          body: message,
          data: { ...meta, type, matchId: String(matchId || '') }
        }));

        try {
          const chunks = expo.chunkPushNotifications(messages);
          for (const chunk of chunks) {
            await expo.sendPushNotificationsAsync(chunk);
          }
          logger.info(`Expo push sent to user ${targetUserId}`);
        } catch (expoError) {
          logger.error('Expo send error:', expoError);
        }
      }

      // Send FCM Push
      if (fcmTokens.length > 0) {
        const admin = require('../../config/firebase');
        if (admin.apps && admin.apps.length > 0) {
          const messages = fcmTokens.map(token => ({
            token,
            notification: { title, body: message },
            data: { ...meta, type, matchId: String(matchId || '') }
          }));

          try {
            await admin.messaging().sendEach(messages);
            logger.info(`FCM push sent to user ${targetUserId}`);
          } catch (fcmError) {
            logger.error('FCM send error:', fcmError);
          }
        } else {
          logger.warn('FCM push skipped: Firebase Admin not initialized');
        }
      }
    }

    // 4. Emit via Socket.IO
    const io = getIO();
    if (io) {
      io.to(`user:${targetUserId}`).emit('notification:new', notification);
      logger.info(`Socket notification emitted to room user:${targetUserId}`);
    }

    return notification;
  } catch (error) {
    logger.error('Error sending notification:', error);
    throw error;
  }
};

module.exports = {
  sendNotification
};
