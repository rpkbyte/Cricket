const Notification = require('./notification.model');
const User = require('../../models/User');
const PlayerProfile = require('../../models/PlayerProfile');
const Match = require('../../models/Match');
const matchService = require('../../services/matchService');
const { getIO } = require('../../sockets/index');
const { sendResponse } = require('../../utils/response');
const logger = require('../../utils/logger');

/**
 * Get all notifications for the authenticated user
 */
exports.getNotifications = async (req, res) => {
  try {
    const userId = req.user._id || req.user.id;
    const notifications = await Notification.find({ userId })
      .sort({ createdAt: -1 });

    res.status(200).json(
      sendResponse(true, 'Notifications fetched successfully', { notifications })
    );
  } catch (error) {
    logger.error('Error fetching notifications:', error);
    res.status(500).json(sendResponse(false, 'Error fetching notifications'));
  }
};

/**
 * Mark a notification as read
 */
exports.markAsRead = async (req, res) => {
  try {
    const userId = req.user._id || req.user.id;
    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.id, userId },
      { read: true },
      { new: true }
    );

    if (!notification) {
      return res.status(404).json(sendResponse(false, 'Notification not found'));
    }

    res.status(200).json(
      sendResponse(true, 'Notification marked as read', { notification })
    );
  } catch (error) {
    logger.error('Error marking notification as read:', error);
    res.status(500).json(sendResponse(false, 'Error marking notification as read'));
  }
};

/**
 * Mark all notifications as read for the authenticated user
 */
exports.markAllAsRead = async (req, res) => {
  try {
    const userId = req.user._id || req.user.id;
    const result = await Notification.updateMany(
      { userId, read: false },
      { read: true }
    );

    res.status(200).json(
      sendResponse(true, 'All notifications marked as read', {
        modifiedCount: result.modifiedCount ?? result.nModified ?? 0,
      })
    );
  } catch (error) {
    logger.error('Error marking all notifications as read:', error);
    res.status(500).json(sendResponse(false, 'Error marking all notifications as read'));
  }
};

/**
 * Handle actionable notifications (accept/reject)
 */
exports.handleAction = async (req, res) => {
  try {
    const { action } = req.body; // 'accepted' or 'rejected'
    if (!['accepted', 'rejected'].includes(action)) {
      return res.status(400).json(sendResponse(false, 'Invalid action'));
    }

    const userId = req.user._id || req.user.id;
    const notification = await Notification.findOne({ _id: req.params.id, userId });
    if (!notification) {
      return res.status(404).json(sendResponse(false, 'Notification not found'));
    }

    if (notification.status !== 'pending') {
      return res.status(400).json(sendResponse(false, 'Notification has already been processed'));
    }

    // Perform the actual business logic update
    const match = notification.matchId ? await Match.findById(notification.matchId) : null;

    if (match) {
      if (notification.type === 'player_invite') {
        const playerProfile = await PlayerProfile.findOne({ userId }).select('_id');
        const userIdStr = userId.toString();
        const profileIdStr = playerProfile?._id?.toString();

        const playerIndex = match.players.findIndex((p) => {
          const pid = p.playerId?.toString();
          return pid === userIdStr || (profileIdStr && pid === profileIdStr);
        });
        if (playerIndex !== -1) {
          match.players[playerIndex].status = action;
          await match.save();
        }
      } else if (notification.type === 'scorer_request') {
        if (!match.createdByUserId.equals(userId)) {
          return res.status(403).json(sendResponse(false, 'Only the match creator can respond to scorer requests'));
        }

        const requesterId = notification.meta?.requesterId;
        let matchScorerReqIndex = match.scorerRequests.findIndex(
          (r) => r.userId?.toString() === requesterId?.toString() && r.status === 'pending'
        );
        if (matchScorerReqIndex === -1) {
          matchScorerReqIndex = match.scorerRequests.findIndex(
            (r) => r.userId?.toString() === requesterId?.toString()
          );
        }

        if (matchScorerReqIndex !== -1) {
          match.scorerRequests[matchScorerReqIndex].status = action;
          if (action === 'accepted' && requesterId) {
            if (!match.scorers.some((sId) => sId.toString() === requesterId.toString())) {
              match.scorers.push(requesterId);
            }
          }
          await match.save();
        }
      }

      await match.populate([
        { path: 'createdByUserId', select: 'name avatar' },
        { path: 'scorers', select: 'name avatar' },
        { path: 'scorerRequests.userId', select: 'name avatar' },
        { path: 'teams.players.playerId' },
      ]);

      // Emit update to match room
      const io = getIO();
      if (io) {
        io.to(match.matchId).emit('score-updated', matchService.enrichMatchWithNames(match));
      }
    }

    if (notification.type === 'follow_request' && notification.meta?.requestId) {
      const moderationService = require('../../services/moderationService');
      await moderationService.respondToFollowRequest(
        req.user,
        notification.meta.requestId,
        action
      );
      const updatedNotification = await Notification.findById(notification._id);
      return res.status(200).json(
        sendResponse(true, 'Notification action processed', { notification: updatedNotification || notification })
      );
    }

    notification.status = action;
    notification.read = true;
    await notification.save();

    // If it's a match-related action, notify the creator or requester
    if (notification.type === 'player_invite' || notification.type === 'scorer_request') {
      const { sendNotification } = require('./notification.service');

      if (notification.type === 'player_invite' && notification.meta?.creatorId) {
        await sendNotification({
          userId: notification.meta.creatorId,
          type: 'invite_response',
          title: `Invitation ${action}`,
          message: `${req.user.name} has ${action} your invitation.`,
          matchId: notification.matchId,
          meta: { matchId: match?.matchId || '', responderId: userId, action }
        });
      } else if (notification.type === 'scorer_request') {
        const requesterId = notification.meta?.requesterId;
        if (requesterId) {
          await sendNotification({
            userId: requesterId,
            type: 'scorer_response',
            title: `Scorer Request ${action}`,
            message: `Your request to score match ${match?.matchId || ''} was ${action}`,
            matchId: notification.matchId,
            meta: { matchId: match?.matchId || '', status: action, creatorId: userId }
          });
        }
      }
    }

    res.status(200).json(
      sendResponse(true, 'Notification action processed', { notification })
    );
  } catch (error) {
    logger.error('Error handling notification action:', error);
    res.status(500).json(sendResponse(false, 'Error handling notification action'));
  }
};

/**
 * Register FCM token for the user
 */
exports.registerFCMToken = async (req, res) => {
  try {
    const { token } = req.body;
    if (typeof token !== 'string' || token.trim().length === 0) {
      return res.status(400).json(sendResponse(false, 'Token is required'));
    }

    const userId = req.user._id || req.user.id;
    await User.findByIdAndUpdate(userId, {
      $addToSet: { fcmTokens: token.trim() }
    });

    res.status(200).json(
      sendResponse(true, 'FCM token registered successfully')
    );
  } catch (error) {
    logger.error('Error registering FCM token:', error);
    res.status(500).json(sendResponse(false, 'Error registering FCM token'));
  }
};
