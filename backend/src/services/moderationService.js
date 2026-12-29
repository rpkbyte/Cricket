const mongoose = require('mongoose');
const Report = require('../models/Report');
const Block = require('../models/Block');
const Follow = require('../models/Follow');
const FollowRequest = require('../models/FollowRequest');
const User = require('../models/User');
const PlayerProfile = require('../models/PlayerProfile');
const Match = require('../models/Match');
const MatchComment = require('../models/MatchComment');
const Notification = require('../modules/notification/notification.model');
const notificationService = require('../modules/notification/notification.service');
const AppError = require('../utils/AppError');

const VALID_REPORT_TARGET_TYPES = ['match', 'comment', 'user', 'support'];
const VALID_REPORT_REASONS = ['spam', 'harassment', 'hate_speech', 'inappropriate', 'cheating', 'other'];
const VALID_REPORT_RESOLUTION_STATUSES = ['reviewed', 'dismissed', 'action_taken'];

/**
 * Return all user IDs blocked by or blocking `userId`.
 * @param {string|import('mongoose').Types.ObjectId|null} userId
 * @returns {Promise<string[]>}
 */
const getBlockedUserIds = async (userId) => {
  if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
    return [];
  }

  const blocks = await Block.find({
    $or: [{ blockerId: userId }, { blockedId: userId }],
  })
    .select('blockerId blockedId')
    .lean();

  const uidStr = String(userId);
  const blockedSet = new Set();

  for (const b of blocks) {
    const blocker = b.blockerId?.toString();
    const blocked = b.blockedId?.toString();
    if (blocker === uidStr && blocked) blockedSet.add(blocked);
    else if (blocked === uidStr && blocker) blockedSet.add(blocker);
  }

  return Array.from(blockedSet);
};

/**
 * Check whether a block exists in either direction between two users.
 */
const isBlockedBetween = async (userIdA, userIdB) => {
  if (!userIdA || !userIdB) return false;
  if (!mongoose.Types.ObjectId.isValid(userIdA) || !mongoose.Types.ObjectId.isValid(userIdB)) {
    return false;
  }

  const exists = await Block.exists({
    $or: [
      { blockerId: userIdA, blockedId: userIdB },
      { blockerId: userIdB, blockedId: userIdA },
    ],
  });
  return Boolean(exists);
};

const assertModeratorOrAdmin = (user) => {
  if (!user || (user.role !== 'admin' && user.role !== 'moderator')) {
    throw new AppError('Forbidden: moderator or admin role required', 403);
  }
};

/**
 * Submit a moderation report for a match, comment, or user.
 */
const createReport = async (reporterId, { targetType, targetId, reason, details = '' } = {}) => {
  if (!VALID_REPORT_TARGET_TYPES.includes(targetType)) {
    throw new AppError('targetType must be match, comment, user, or support', 400);
  }
  if (typeof targetId !== 'string' || !targetId.trim()) {
    throw new AppError('targetId is required', 400);
  }
  const trimmedTargetId = targetId.trim();

  if (!VALID_REPORT_REASONS.includes(reason)) {
    throw new AppError('Invalid report reason', 400);
  }

  let cleanDetails = '';
  if (details !== undefined && details !== null) {
    if (typeof details !== 'string') {
      throw new AppError('details must be a string', 400);
    }
    cleanDetails = details.trim();
    if (cleanDetails.length > 1000) {
      throw new AppError('details cannot exceed 1000 characters', 400);
    }
  }

  if (targetType === 'user') {
    if (!mongoose.Types.ObjectId.isValid(trimmedTargetId)) {
      throw new AppError('Invalid target user ID', 400);
    }
    if (trimmedTargetId === String(reporterId)) {
      throw new AppError('You cannot report yourself', 400);
    }
    const targetUserExists = await User.exists({
      _id: trimmedTargetId,
      isDeactivated: { $ne: true },
    });
    if (!targetUserExists) {
      throw new AppError('Target user not found', 404);
    }
  } else if (targetType === 'support') {
    // Allow authenticated support/feedback tickets without blocking repeat submissions per user
    return await Report.create({
      reporterId,
      targetType: 'support',
      targetId: trimmedTargetId || String(reporterId),
      reason,
      details: cleanDetails,
    });
  } else if (targetType === 'comment') {
    if (!mongoose.Types.ObjectId.isValid(trimmedTargetId)) {
      throw new AppError('Invalid target comment ID', 400);
    }
    const commentExists = await MatchComment.exists({ _id: trimmedTargetId });
    if (!commentExists) {
      throw new AppError('Target comment not found', 404);
    }
  } else if (targetType === 'match') {
    const matchQuery = mongoose.Types.ObjectId.isValid(trimmedTargetId)
      ? { $or: [{ matchId: trimmedTargetId }, { _id: trimmedTargetId }] }
      : { matchId: trimmedTargetId };
    const matchExists = await Match.exists(matchQuery);
    if (!matchExists) {
      throw new AppError('Target match not found', 404);
    }
  }

  const existingPending = await Report.findOne({
    reporterId,
    targetType,
    targetId: trimmedTargetId,
    status: 'pending',
  });
  if (existingPending) {
    throw new AppError('You have already submitted a pending report for this item', 400);
  }

  const report = await Report.create({
    reporterId,
    targetType,
    targetId: trimmedTargetId,
    reason,
    details: cleanDetails,
  });

  return report;
};

/**
 * List users blocked by the authenticated user.
 */
const getBlocks = async (userId) => {
  const blocks = await Block.find({ blockerId: userId })
    .populate('blockedId', 'name avatar isDeactivated')
    .sort({ createdAt: -1 })
    .lean();

  const activeUsers = blocks
    .map((b) => ({ block: b, user: b.blockedId }))
    .filter((entry) => entry.user && !entry.user.isDeactivated);

  const userIds = activeUsers.map((entry) => entry.user._id);
  const profiles = await PlayerProfile.find({ userId: { $in: userIds } })
    .select('userId displayName role bio')
    .lean();
  const profileMap = new Map(profiles.map((p) => [p.userId.toString(), p]));

  return activeUsers.map(({ block, user }) => {
    const profile = profileMap.get(user._id.toString());
    return {
      _id: user._id,
      name: user.name,
      avatar: user.avatar,
      displayName: profile?.displayName || user.name,
      role: profile?.role || 'allrounder',
      bio: profile?.bio || '',
      blockedAt: block.createdAt,
    };
  });
};

/**
 * Block a user and sever Follow & FollowRequest relationships in both directions.
 */
const blockUser = async (blockerId, targetUserId) => {
  if (!mongoose.Types.ObjectId.isValid(targetUserId)) {
    throw new AppError('Invalid user ID', 400);
  }
  if (String(blockerId) === String(targetUserId)) {
    throw new AppError('You cannot block yourself', 400);
  }

  const targetUser = await User.findById(targetUserId).select('_id isDeactivated');
  if (!targetUser || targetUser.isDeactivated) {
    throw new AppError('User not found', 404);
  }

  try {
    await Block.create({ blockerId, blockedId: targetUserId });
  } catch (err) {
    if (err.code !== 11000) {
      throw err;
    }
  }

  await Promise.all([
    Follow.deleteMany({
      $or: [
        { followerId: blockerId, followingId: targetUserId },
        { followerId: targetUserId, followingId: blockerId },
      ],
    }),
    FollowRequest.deleteMany({
      $or: [
        { requesterId: blockerId, targetId: targetUserId },
        { requesterId: targetUserId, targetId: blockerId },
      ],
    }),
  ]);

  return { blockedUserId: targetUserId };
};

/**
 * Unblock a previously blocked user.
 */
const unblockUser = async (blockerId, targetUserId) => {
  if (!mongoose.Types.ObjectId.isValid(targetUserId)) {
    throw new AppError('Invalid user ID', 400);
  }

  await Block.deleteOne({ blockerId, blockedId: targetUserId });
  return { unblockedUserId: targetUserId };
};

/**
 * Get pending incoming follow requests for a private account.
 */
const getFollowRequests = async (userId) => {
  const blockedIds = await getBlockedUserIds(userId);
  const query = {
    targetId: userId,
    status: 'pending',
    ...(blockedIds.length > 0 ? { requesterId: { $nin: blockedIds } } : {}),
  };

  const requests = await FollowRequest.find(query)
    .populate('requesterId', 'name avatar isDeactivated')
    .sort({ createdAt: -1 })
    .lean();

  const validRequests = requests.filter((r) => r.requesterId && !r.requesterId.isDeactivated);
  const requesterIds = validRequests.map((r) => r.requesterId._id);
  const profiles = await PlayerProfile.find({ userId: { $in: requesterIds } })
    .select('userId displayName role bio')
    .lean();
  const profileMap = new Map(profiles.map((p) => [p.userId.toString(), p]));

  return validRequests.map((reqDoc) => {
    const u = reqDoc.requesterId;
    const profile = profileMap.get(u._id.toString());
    return {
      _id: reqDoc._id,
      status: reqDoc.status,
      createdAt: reqDoc.createdAt,
      requester: {
        _id: u._id,
        name: u.name,
        avatar: u.avatar,
        displayName: profile?.displayName || u.name,
        role: profile?.role || 'allrounder',
        bio: profile?.bio || '',
      },
    };
  });
};

/**
 * Accept or reject an incoming follow request.
 */
const respondToFollowRequest = async (targetUser, requestId, action) => {
  if (!mongoose.Types.ObjectId.isValid(requestId)) {
    throw new AppError('Invalid follow request ID', 400);
  }
  if (!['accepted', 'rejected'].includes(action)) {
    throw new AppError('Action must be accepted or rejected', 400);
  }

  const followRequest = await FollowRequest.findOne({
    _id: requestId,
    targetId: targetUser._id,
  });
  if (!followRequest) {
    throw new AppError('Follow request not found', 404);
  }
  if (followRequest.status !== 'pending') {
    throw new AppError('Follow request has already been processed', 400);
  }

  if (await isBlockedBetween(targetUser._id, followRequest.requesterId)) {
    await FollowRequest.deleteOne({ _id: followRequest._id });
    throw new AppError('Cannot process follow request due to a user block', 403);
  }

  followRequest.status = action;
  await followRequest.save();

  if (action === 'accepted') {
    try {
      await Follow.create({
        followerId: followRequest.requesterId,
        followingId: targetUser._id,
      });
    } catch (err) {
      if (err.code !== 11000) {
        throw err;
      }
    }

    notificationService
      .sendNotification({
        userId: followRequest.requesterId,
        type: 'follow',
        title: 'Follow Request Accepted',
        message: `${targetUser.name} accepted your follow request.`,
        meta: {
          actorId: targetUser._id,
          actorName: targetUser.name,
          actorAvatar: targetUser.avatar,
        },
      })
      .catch(() => {});
  }

  await Notification.updateMany(
    {
      userId: targetUser._id,
      type: 'follow_request',
      status: 'pending',
      'meta.requestId': followRequest._id,
    },
    { status: action, read: true }
  );

  return { followRequest };
};

/**
 * List moderation reports for admins/moderators.
 */
const getAdminReports = async (adminUser, { status, targetType, page = 1, limit = 30 } = {}) => {
  assertModeratorOrAdmin(adminUser);

  const filter = {};
  if (status) {
    if (!['pending', ...VALID_REPORT_RESOLUTION_STATUSES].includes(status)) {
      throw new AppError('Invalid status filter', 400);
    }
    filter.status = status;
  }
  if (targetType) {
    if (!VALID_REPORT_TARGET_TYPES.includes(targetType)) {
      throw new AppError('Invalid targetType filter', 400);
    }
    filter.targetType = targetType;
  }

  const safePage = Math.max(1, parseInt(page, 10) || 1);
  const safeLimit = Math.min(100, Math.max(1, parseInt(limit, 10) || 30));
  const skip = (safePage - 1) * safeLimit;

  const [reports, total] = await Promise.all([
    Report.find(filter)
      .populate('reporterId', 'name avatar role')
      .populate('resolvedBy', 'name avatar role')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(safeLimit)
      .lean(),
    Report.countDocuments(filter),
  ]);

  return {
    reports,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      pages: Math.ceil(total / safeLimit),
    },
  };
};

/**
 * Resolve a moderation report and optionally take action on the reported target.
 */
const resolveReport = async (adminUser, reportId, { status, resolutionNote, action } = {}) => {
  assertModeratorOrAdmin(adminUser);

  if (!mongoose.Types.ObjectId.isValid(reportId)) {
    throw new AppError('Invalid report ID', 400);
  }
  if (!VALID_REPORT_RESOLUTION_STATUSES.includes(status)) {
    throw new AppError('status must be reviewed, dismissed, or action_taken', 400);
  }

  const report = await Report.findById(reportId);
  if (!report) {
    throw new AppError('Report not found', 404);
  }

  report.status = status;
  report.resolvedBy = adminUser._id;
  if (resolutionNote !== undefined && resolutionNote !== null) {
    if (typeof resolutionNote !== 'string') {
      throw new AppError('resolutionNote must be a string', 400);
    }
    const trimmedNote = resolutionNote.trim();
    if (trimmedNote.length > 500) {
      throw new AppError('resolutionNote cannot exceed 500 characters', 400);
    }
    report.resolutionNote = trimmedNote;
  }

  if (status === 'action_taken' && action !== 'none') {
    if (report.targetType === 'comment') {
      if (mongoose.Types.ObjectId.isValid(report.targetId)) {
        await MatchComment.findByIdAndDelete(report.targetId);
      }
    } else if (report.targetType === 'match') {
      const matchQuery = mongoose.Types.ObjectId.isValid(report.targetId)
        ? { $or: [{ matchId: report.targetId }, { _id: report.targetId }] }
        : { matchId: report.targetId };
      await Match.updateOne(matchQuery, { isPublic: false });
    }
  }

  await report.save();

  const populated = await Report.findById(report._id)
    .populate('reporterId', 'name avatar role')
    .populate('resolvedBy', 'name avatar role')
    .lean();

  return { report: populated };
};

module.exports = {
  getBlockedUserIds,
  isBlockedBetween,
  createReport,
  getBlocks,
  blockUser,
  unblockUser,
  getFollowRequests,
  respondToFollowRequest,
  getAdminReports,
  resolveReport,
};
