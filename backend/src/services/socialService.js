const mongoose = require('mongoose');
const Match = require('../models/Match');
const MatchLike = require('../models/MatchLike');
const MatchBookmark = require('../models/MatchBookmark');
const MatchComment = require('../models/MatchComment');
const Follow = require('../models/Follow');
const FollowRequest = require('../models/FollowRequest');
const User = require('../models/User');
const PlayerProfile = require('../models/PlayerProfile');
const Notification = require('../modules/notification/notification.model');
const AppError = require('../utils/AppError');
const notificationService = require('../modules/notification/notification.service');
const { getBlockedUserIds, isBlockedBetween } = require('./moderationService');

/**
 * Find a match by matchId string (e.g. MATCH-1234) or MongoDB _id,
 * and verify access if the match is private.
 */
const resolveAccessibleMatch = async (matchIdOrCode, userId = null) => {
  const query = mongoose.Types.ObjectId.isValid(matchIdOrCode)
    ? { $or: [{ matchId: matchIdOrCode }, { _id: matchIdOrCode }] }
    : { matchId: matchIdOrCode };

  const match = await Match.findOne(query);
  if (!match) {
    throw new AppError('Match not found', 404);
  }

  if (!match.isPublic) {
    if (!userId) {
      throw new AppError('Authentication required for private match', 401);
    }
    const uid = userId.toString();
    const playerProfile = await PlayerProfile.findOne({ userId }).select('_id');
    const pidStr = playerProfile?._id?.toString();

    const isCreator = match.createdByUserId?.toString() === uid;
    const isScorer = Array.isArray(match.scorers) && match.scorers.some((s) => s?.toString() === uid);
    const isInvited = Array.isArray(match.players) && match.players.some((p) => {
      const pid = p.playerId?.toString();
      return pid === uid || (pidStr && pid === pidStr);
    });
    const isTeamPlayer = Array.isArray(match.teams) && match.teams.some((t) =>
      Array.isArray(t.players) && t.players.some((p) => {
        const pid = p.playerId?.toString();
        return pid === uid || (pidStr && pid === pidStr);
      })
    );

    if (!isCreator && !isScorer && !isInvited && !isTeamPlayer) {
      throw new AppError('Not authorized to access this private match', 403);
    }
  }

  return match;
};

/**
 * Attach social aggregates (`likesCount`, `commentsCount`, `bookmarksCount`,
 * `isLiked`, `isBookmarked`, `isFollowingHost`) to an array of Match docs/objects.
 */
const enrichMatchesWithSocial = async (matches = [], currentUserId = null) => {
  if (!Array.isArray(matches) || matches.length === 0) return [];

  const plainMatches = matches.map((m) => (m?.toObject ? m.toObject() : { ...m }));
  const matchObjectIds = plainMatches.map((m) => m._id).filter(Boolean);
  const hostUserIds = Array.from(
    new Set(
      plainMatches
        .map((m) => (m.createdByUserId?._id || m.createdByUserId)?.toString())
        .filter((id) => id && mongoose.Types.ObjectId.isValid(id))
    )
  ).map((id) => new mongoose.Types.ObjectId(id));

  const [likeCounts, commentCounts, bookmarkCounts, userLikes, userBookmarks, userFollows] =
    await Promise.all([
      MatchLike.aggregate([
        { $match: { matchId: { $in: matchObjectIds } } },
        { $group: { _id: '$matchId', count: { $sum: 1 } } },
      ]),
      MatchComment.aggregate([
        { $match: { matchId: { $in: matchObjectIds } } },
        { $group: { _id: '$matchId', count: { $sum: 1 } } },
      ]),
      MatchBookmark.aggregate([
        { $match: { matchId: { $in: matchObjectIds } } },
        { $group: { _id: '$matchId', count: { $sum: 1 } } },
      ]),
      currentUserId
        ? MatchLike.find({ matchId: { $in: matchObjectIds }, userId: currentUserId }).select('matchId').lean()
        : Promise.resolve([]),
      currentUserId
        ? MatchBookmark.find({ matchId: { $in: matchObjectIds }, userId: currentUserId }).select('matchId').lean()
        : Promise.resolve([]),
      currentUserId && hostUserIds.length > 0
        ? Follow.find({ followerId: currentUserId, followingId: { $in: hostUserIds } }).select('followingId').lean()
        : Promise.resolve([]),
    ]);

  const likeMap = new Map(likeCounts.map((r) => [r._id.toString(), r.count]));
  const commentMap = new Map(commentCounts.map((r) => [r._id.toString(), r.count]));
  const bookmarkMap = new Map(bookmarkCounts.map((r) => [r._id.toString(), r.count]));
  const likedSet = new Set(userLikes.map((l) => l.matchId.toString()));
  const bookmarkedSet = new Set(userBookmarks.map((b) => b.matchId.toString()));
  const followingSet = new Set(userFollows.map((f) => f.followingId.toString()));

  return plainMatches.map((m) => {
    const idStr = m._id?.toString();
    const hostIdStr = (m.createdByUserId?._id || m.createdByUserId)?.toString();
    return {
      ...m,
      social: {
        likesCount: likeMap.get(idStr) || 0,
        commentsCount: commentMap.get(idStr) || 0,
        bookmarksCount: bookmarkMap.get(idStr) || 0,
        isLiked: likedSet.has(idStr),
        isBookmarked: bookmarkedSet.has(idStr),
        isFollowingHost: hostIdStr ? followingSet.has(hostIdStr) : false,
      },
    };
  });
};

const getSocialSummaryForMatch = async (matchDocId, userId = null) => {
  const [likesCount, commentsCount, bookmarksCount, userLike, userBookmark] = await Promise.all([
    MatchLike.countDocuments({ matchId: matchDocId }),
    MatchComment.countDocuments({ matchId: matchDocId }),
    MatchBookmark.countDocuments({ matchId: matchDocId }),
    userId ? MatchLike.exists({ matchId: matchDocId, userId }) : null,
    userId ? MatchBookmark.exists({ matchId: matchDocId, userId }) : null,
  ]);

  return {
    likesCount,
    commentsCount,
    bookmarksCount,
    isLiked: Boolean(userLike),
    isBookmarked: Boolean(userBookmark),
  };
};

const toggleLike = async (matchIdOrCode, user, io = null) => {
  const match = await resolveAccessibleMatch(matchIdOrCode, user._id);
  if (match.createdByUserId && (await isBlockedBetween(user._id, match.createdByUserId))) {
    throw new AppError('Action not allowed due to a user block', 403);
  }

  const existing = await MatchLike.findOne({ matchId: match._id, userId: user._id });

  let liked = false;
  if (existing) {
    await MatchLike.deleteOne({ _id: existing._id });
    liked = false;
  } else {
    try {
      await MatchLike.create({ matchId: match._id, userId: user._id });
      liked = true;
    } catch (err) {
      if (err.code === 11000) {
        liked = true;
      } else {
        throw err;
      }
    }

    if (match.createdByUserId && match.createdByUserId.toString() !== user._id.toString()) {
      notificationService
        .sendNotification({
          userId: match.createdByUserId,
          type: 'match_like',
          title: 'New Match Like',
          message: `${user.name} liked your match ${match.teams?.[0]?.name || ''} vs ${match.teams?.[1]?.name || match.matchId}.`,
          matchId: match._id,
          meta: { matchId: match.matchId, actorId: user._id, actorName: user.name, actorAvatar: user.avatar },
        })
        .catch(() => {});
    }
  }

  const summary = await getSocialSummaryForMatch(match._id, user._id);
  if (io) {
    io.to(match.matchId).emit('match-social-updated', {
      matchId: match.matchId,
      likesCount: summary.likesCount,
      commentsCount: summary.commentsCount,
      bookmarksCount: summary.bookmarksCount,
    });
  }

  return { liked, ...summary };
};

const toggleBookmark = async (matchIdOrCode, userId) => {
  const match = await resolveAccessibleMatch(matchIdOrCode, userId);
  const existing = await MatchBookmark.findOne({ matchId: match._id, userId });

  let bookmarked = false;
  if (existing) {
    await MatchBookmark.deleteOne({ _id: existing._id });
    bookmarked = false;
  } else {
    try {
      await MatchBookmark.create({ matchId: match._id, userId });
      bookmarked = true;
    } catch (err) {
      if (err.code === 11000) {
        bookmarked = true;
      } else {
        throw err;
      }
    }
  }

  const summary = await getSocialSummaryForMatch(match._id, userId);
  return { bookmarked, ...summary };
};

const getComments = async (matchIdOrCode, currentUserId = null, { page = 1, limit = 30 } = {}) => {
  const match = await resolveAccessibleMatch(matchIdOrCode, currentUserId);
  const safePage = Math.max(1, parseInt(page, 10) || 1);
  const safeLimit = Math.min(100, Math.max(1, parseInt(limit, 10) || 30));
  const skip = (safePage - 1) * safeLimit;

  const blockedIds = currentUserId ? await getBlockedUserIds(currentUserId) : [];
  const commentFilter = {
    matchId: match._id,
    ...(blockedIds.length > 0 ? { userId: { $nin: blockedIds } } : {}),
  };

  const [comments, total] = await Promise.all([
    MatchComment.find(commentFilter)
      .populate('userId', 'name avatar')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(safeLimit)
      .lean(),
    MatchComment.countDocuments(commentFilter),
  ]);

  return {
    comments,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      pages: Math.ceil(total / safeLimit),
    },
  };
};

const addComment = async (matchIdOrCode, user, text, io = null) => {
  if (typeof text !== 'string' || !text.trim()) {
    throw new AppError('Comment text cannot be empty', 400);
  }
  const trimmed = text.trim();
  if (trimmed.length > 500) {
    throw new AppError('Comment cannot exceed 500 characters', 400);
  }

  const match = await resolveAccessibleMatch(matchIdOrCode, user._id);
  if (match.createdByUserId && (await isBlockedBetween(user._id, match.createdByUserId))) {
    throw new AppError('You cannot comment on this match due to a user block', 403);
  }

  const comment = await MatchComment.create({
    matchId: match._id,
    userId: user._id,
    text: trimmed,
  });

  const populatedComment = await MatchComment.findById(comment._id)
    .populate('userId', 'name avatar')
    .lean();

  if (match.createdByUserId && match.createdByUserId.toString() !== user._id.toString()) {
    notificationService
      .sendNotification({
        userId: match.createdByUserId,
        type: 'match_comment',
        title: 'New Match Comment',
        message: `${user.name} commented: "${trimmed.slice(0, 80)}"`,
        matchId: match._id,
        meta: { matchId: match.matchId, actorId: user._id, actorName: user.name, actorAvatar: user.avatar },
      })
      .catch(() => {});
  }

  const summary = await getSocialSummaryForMatch(match._id, user._id);
  if (io) {
    io.to(match.matchId).emit('match-social-updated', {
      matchId: match.matchId,
      likesCount: summary.likesCount,
      commentsCount: summary.commentsCount,
      bookmarksCount: summary.bookmarksCount,
    });
  }

  return { comment: populatedComment, ...summary };
};

const deleteComment = async (matchIdOrCode, commentId, userId, io = null) => {
  if (!mongoose.Types.ObjectId.isValid(commentId)) {
    throw new AppError('Invalid comment ID', 400);
  }

  const match = await resolveAccessibleMatch(matchIdOrCode, userId);
  const comment = await MatchComment.findOne({ _id: commentId, matchId: match._id });
  if (!comment) {
    throw new AppError('Comment not found', 404);
  }

  const isCommentAuthor = comment.userId.toString() === userId.toString();
  const isMatchCreator = match.createdByUserId?.toString() === userId.toString();
  if (!isCommentAuthor && !isMatchCreator) {
    throw new AppError('Not authorized to delete this comment', 403);
  }

  await MatchComment.deleteOne({ _id: comment._id });
  const summary = await getSocialSummaryForMatch(match._id, userId);

  if (io) {
    io.to(match.matchId).emit('match-social-updated', {
      matchId: match.matchId,
      likesCount: summary.likesCount,
      commentsCount: summary.commentsCount,
      bookmarksCount: summary.bookmarksCount,
    });
  }

  return { deletedId: commentId, ...summary };
};

const getBookmarkedMatches = async (userId) => {
  const bookmarks = await MatchBookmark.find({ userId })
    .sort({ createdAt: -1 })
    .select('matchId')
    .lean();

  if (bookmarks.length === 0) return [];

  const blockedIds = await getBlockedUserIds(userId);
  const blockedSet = new Set(blockedIds);

  const orderedIds = bookmarks.map((b) => b.matchId);
  const matches = await Match.find({
    _id: { $in: orderedIds },
    ...(blockedIds.length > 0 ? { createdByUserId: { $nin: blockedIds } } : {}),
  })
    .populate('createdByUserId', 'name avatar')
    .lean();

  const matchMap = new Map(matches.map((m) => [m._id.toString(), m]));
  const orderedMatches = orderedIds
    .map((id) => matchMap.get(id.toString()))
    .filter((m) => m && !blockedSet.has((m.createdByUserId?._id || m.createdByUserId)?.toString()));

  return enrichMatchesWithSocial(orderedMatches, userId);
};

const getFollowStats = async (targetUserId, viewerUserId = null) => {
  if (!targetUserId || !mongoose.Types.ObjectId.isValid(targetUserId)) {
    return { followersCount: 0, followingCount: 0, isFollowing: false };
  }

  const [followersCount, followingCount, existingFollow] = await Promise.all([
    Follow.countDocuments({ followingId: targetUserId }),
    Follow.countDocuments({ followerId: targetUserId }),
    viewerUserId && viewerUserId.toString() !== targetUserId.toString()
      ? Follow.exists({ followerId: viewerUserId, followingId: targetUserId })
      : null,
  ]);

  return {
    followersCount,
    followingCount,
    isFollowing: Boolean(existingFollow),
  };
};

const toggleFollow = async (followerUser, targetUserId) => {
  if (!mongoose.Types.ObjectId.isValid(targetUserId)) {
    throw new AppError('Invalid user ID', 400);
  }
  if (followerUser._id.toString() === targetUserId.toString()) {
    throw new AppError('You cannot follow yourself', 400);
  }

  const targetUser = await User.findById(targetUserId).select('_id name avatar isPrivate isDeactivated');
  if (!targetUser || targetUser.isDeactivated) {
    throw new AppError('User not found', 404);
  }

  if (await isBlockedBetween(followerUser._id, targetUserId)) {
    throw new AppError('Cannot follow this user due to a user block', 403);
  }

  const existing = await Follow.findOne({
    followerId: followerUser._id,
    followingId: targetUserId,
  });

  let following = false;
  let requested = false;

  if (existing) {
    await Promise.all([
      Follow.deleteOne({ _id: existing._id }),
      FollowRequest.deleteMany({ requesterId: followerUser._id, targetId: targetUserId }),
    ]);
    following = false;
    requested = false;
  } else if (targetUser.isPrivate) {
    const existingRequest = await FollowRequest.findOne({
      requesterId: followerUser._id,
      targetId: targetUserId,
    });

    if (existingRequest && existingRequest.status === 'pending') {
      await Promise.all([
        FollowRequest.deleteOne({ _id: existingRequest._id }),
        Notification.deleteMany({
          userId: targetUserId,
          type: 'follow_request',
          status: 'pending',
          'meta.requestId': existingRequest._id,
        }),
      ]);
      requested = false;
    } else {
      const followReq = existingRequest
        ? await FollowRequest.findByIdAndUpdate(
            existingRequest._id,
            { status: 'pending' },
            { new: true }
          )
        : await FollowRequest.create({
            requesterId: followerUser._id,
            targetId: targetUserId,
            status: 'pending',
          });

      requested = true;
      notificationService
        .sendNotification({
          userId: targetUserId,
          type: 'follow_request',
          title: 'Follow Request',
          message: `${followerUser.name} requested to follow you.`,
          meta: {
            actorId: followerUser._id,
            actorName: followerUser.name,
            actorAvatar: followerUser.avatar,
            requestId: followReq._id,
          },
        })
        .catch(() => {});
    }
  } else {
    try {
      await Follow.create({ followerId: followerUser._id, followingId: targetUserId });
      following = true;
    } catch (err) {
      if (err.code === 11000) {
        following = true;
      } else {
        throw err;
      }
    }

    notificationService
      .sendNotification({
        userId: targetUserId,
        type: 'follow',
        title: 'New Follower',
        message: `${followerUser.name} started following you.`,
        meta: {
          actorId: followerUser._id,
          actorName: followerUser.name,
          actorAvatar: followerUser.avatar,
        },
      })
      .catch(() => {});
  }

  const stats = await getFollowStats(targetUserId, followerUser._id);
  return {
    following,
    requested,
    hasRequestedFollow: requested,
    ...stats,
  };
};

const getFollowList = async (targetUserId, kind = 'followers', viewerUserId = null) => {
  if (!mongoose.Types.ObjectId.isValid(targetUserId)) {
    throw new AppError('Invalid user ID', 400);
  }

  const targetUser = await User.findById(targetUserId).select('_id isPrivate isDeactivated');
  if (!targetUser || targetUser.isDeactivated) {
    throw new AppError('User not found', 404);
  }

  const isSelf = Boolean(viewerUserId && String(viewerUserId) === String(targetUserId));
  if (!isSelf) {
    if (viewerUserId && (await isBlockedBetween(viewerUserId, targetUserId))) {
      return [];
    }
    if (targetUser.isPrivate) {
      const isFollowingTarget = viewerUserId
        ? await Follow.exists({ followerId: viewerUserId, followingId: targetUserId })
        : false;
      if (!isFollowingTarget) {
        return [];
      }
    }
  }

  const blockedIds = viewerUserId ? await getBlockedUserIds(viewerUserId) : [];
  const isFollowers = kind === 'followers';

  const followQuery = isFollowers
    ? {
        followingId: targetUserId,
        ...(blockedIds.length > 0 ? { followerId: { $nin: blockedIds } } : {}),
      }
    : {
        followerId: targetUserId,
        ...(blockedIds.length > 0 ? { followingId: { $nin: blockedIds } } : {}),
      };

  const rows = await Follow.find(followQuery)
    .populate(isFollowers ? 'followerId' : 'followingId', 'name avatar isDeactivated')
    .sort({ createdAt: -1 })
    .lean();

  const users = rows
    .map((r) => (isFollowers ? r.followerId : r.followingId))
    .filter((u) => u && !u.isDeactivated);

  const userIds = users.map((u) => u._id);
  const [profiles, viewerFollows] = await Promise.all([
    PlayerProfile.find({ userId: { $in: userIds } })
      .select('userId displayName role bio stats')
      .lean(),
    viewerUserId
      ? Follow.find({ followerId: viewerUserId, followingId: { $in: userIds } })
          .select('followingId')
          .lean()
      : Promise.resolve([]),
  ]);

  const profileMap = new Map(profiles.map((p) => [p.userId.toString(), p]));
  const followingSet = new Set(viewerFollows.map((f) => f.followingId.toString()));

  return users.map((u) => {
    const profile = profileMap.get(u._id.toString());
    return {
      _id: u._id,
      name: u.name,
      avatar: u.avatar,
      displayName: profile?.displayName || u.name,
      role: profile?.role || 'allrounder',
      bio: profile?.bio || '',
      isFollowing: followingSet.has(u._id.toString()),
    };
  });
};

module.exports = {
  resolveAccessibleMatch,
  enrichMatchesWithSocial,
  getSocialSummaryForMatch,
  toggleLike,
  toggleBookmark,
  getComments,
  addComment,
  deleteComment,
  getBookmarkedMatches,
  getFollowStats,
  toggleFollow,
  getFollowList,
};
