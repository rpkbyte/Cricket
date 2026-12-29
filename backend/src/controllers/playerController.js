const { sendResponse } = require('../utils/response');
const catchAsync = require('../utils/catchAsync');
const playerProfileService = require('../services/playerProfileService');
const performanceService = require('../services/performanceService');
const matchService = require('../services/matchService');
const { getBlockedUserIds } = require('../services/moderationService');
const PlayerProfile = require('../models/PlayerProfile');
const User = require('../models/User');
const Follow = require('../models/Follow');

/**
 * @desc    Get player profile by ID
 * @route   GET /api/v1/players/:id
 * @access  Public
 */
const getPlayerProfile = catchAsync(async (req, res) => {
  const { id } = req.params;
  const profile = await playerProfileService.getProfileById(id);
  res.status(200).json(sendResponse(true, 'Player profile fetched successfully', profile));
});

/**
 * @desc    Get player performances
 * @route   GET /api/v1/players/:id/performance
 * @access  Public
 */
const getPlayerPerformances = catchAsync(async (req, res) => {
  const { id } = req.params;
  const performances = await performanceService.getPlayerPerformances(id);
  res.status(200).json(sendResponse(true, 'Player performances fetched successfully', performances));
});

/**
 * @desc    Recompute stats for current user
 * @route   POST /api/v1/players/me/recompute-stats
 * @access  Private
 */
const recomputeMyStats = catchAsync(async (req, res) => {
  const profile = await PlayerProfile.findOne({ userId: req.user._id });
  if (!profile) {
    return res.status(404).json(sendResponse(false, 'Player profile not found'));
  }

  const stats = await matchService.recomputePlayerStats(profile._id);
  res.status(200).json(sendResponse(true, 'Stats recomputed from performance source of truth', stats));
});

/**
 * @desc    Explore players (with optional query filter and follow state)
 * @route   GET /api/v1/players/explore?q=
 * @access  Public (optional auth for isFollowing and block filtering)
 */
const explorePlayers = catchAsync(async (req, res) => {
  const queryStr = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const limit = Math.min(40, Math.max(1, parseInt(req.query.limit, 10) || 24));

  const [blockedIds, deactivatedUsers] = await Promise.all([
    req.user?._id ? getBlockedUserIds(req.user._id) : Promise.resolve([]),
    User.find({ isDeactivated: true }).select('_id').lean(),
  ]);

  const excludedUserIds = [
    ...blockedIds,
    ...deactivatedUsers.map((u) => u._id),
  ];

  const filter = {};
  if (excludedUserIds.length > 0) {
    filter.userId = { $nin: excludedUserIds };
  }

  if (queryStr) {
    const escaped = queryStr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const matchedUsers = await User.find({
      name: { $regex: escaped, $options: 'i' },
      isDeactivated: { $ne: true },
      ...(excludedUserIds.length > 0 ? { _id: { $nin: excludedUserIds } } : {}),
    })
      .select('_id')
      .limit(limit);
    const userIds = matchedUsers.map((u) => u._id);

    filter.$or = [
      { displayName: { $regex: escaped, $options: 'i' } },
      { bio: { $regex: escaped, $options: 'i' } },
      { userId: { $in: userIds } },
    ];
  }

  const players = await PlayerProfile.find(filter)
    .populate('userId', 'name avatar isPrivate')
    .sort({ 'stats.matchesPlayed': -1, updatedAt: -1 })
    .limit(limit)
    .lean();

  const targetUserIds = players.map((p) => p.userId?._id).filter(Boolean);
  const [followerCounts, viewerFollows] = await Promise.all([
    Follow.aggregate([
      { $match: { followingId: { $in: targetUserIds } } },
      { $group: { _id: '$followingId', count: { $sum: 1 } } },
    ]),
    req.user?._id
      ? Follow.find({ followerId: req.user._id, followingId: { $in: targetUserIds } })
          .select('followingId')
          .lean()
      : Promise.resolve([]),
  ]);

  const countMap = new Map(followerCounts.map((c) => [c._id.toString(), c.count]));
  const followingSet = new Set(viewerFollows.map((f) => f.followingId.toString()));
  const viewerIdStr = req.user?._id?.toString();

  const enriched = players
    .filter((p) => p.userId)
    .map((p) => {
      const uid = p.userId._id.toString();
      const isFollowing = followingSet.has(uid);
      const isSelf = Boolean(viewerIdStr && viewerIdStr === uid);
      const hideStats = Boolean(p.userId.isPrivate && !isSelf && !isFollowing);
      return {
        ...p,
        stats: hideStats ? null : p.stats,
        followersCount: countMap.get(uid) || 0,
        isFollowing,
      };
    });

  res.status(200).json(sendResponse(true, 'Players fetched successfully', enriched));
});

/**
 * @desc    Search players by name or displayName (excludes email search, blocks, deactivated)
 * @route   GET /api/v1/players/search?q=
 * @access  Private
 */
const searchPlayers = catchAsync(async (req, res) => {
  const queryStr = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (!queryStr) {
    return res.status(200).json(sendResponse(true, 'Search query is empty', []));
  }

  const escapedQuery = queryStr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  const [blockedIds, deactivatedUsers] = await Promise.all([
    getBlockedUserIds(req.user._id),
    User.find({ isDeactivated: true }).select('_id').lean(),
  ]);

  const excludedUserIds = [
    ...blockedIds,
    ...deactivatedUsers.map((u) => u._id),
  ];

  // Search ONLY User.name and PlayerProfile.displayName (never email)
  const users = await User.find({
    name: { $regex: escapedQuery, $options: 'i' },
    isDeactivated: { $ne: true },
    ...(excludedUserIds.length > 0 ? { _id: { $nin: excludedUserIds } } : {}),
  })
    .select('_id')
    .limit(20);

  const userIds = users.map((u) => u._id);

  const players = await PlayerProfile.find({
    ...(excludedUserIds.length > 0 ? { userId: { $nin: excludedUserIds } } : {}),
    $or: [{ displayName: { $regex: escapedQuery, $options: 'i' } }, { userId: { $in: userIds } }],
  })
    .populate('userId', 'name avatar isPrivate')
    .limit(20);

  res.status(200).json(sendResponse(true, 'Players found', players));
});

module.exports = {
  getPlayerProfile,
  getPlayerPerformances,
  recomputeMyStats,
  explorePlayers,
  searchPlayers,
};
