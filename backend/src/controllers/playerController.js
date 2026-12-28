const { sendResponse } = require('../utils/response');
const catchAsync = require('../utils/catchAsync');
const playerProfileService = require('../services/playerProfileService');
const performanceService = require('../services/performanceService');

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

const matchService = require('../services/matchService');
const PlayerProfile = require('../models/PlayerProfile');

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

const User = require('../models/User');
const Follow = require('../models/Follow');

/**
 * @desc    Explore players (with optional query filter and follow state)
 * @route   GET /api/v1/players/explore?q=
 * @access  Public (optional auth for isFollowing)
 */
const explorePlayers = catchAsync(async (req, res) => {
  const queryStr = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const limit = Math.min(40, Math.max(1, parseInt(req.query.limit, 10) || 24));

  let filter = {};
  if (queryStr) {
    const escaped = queryStr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const matchedUsers = await User.find({
      $or: [
        { name: { $regex: escaped, $options: 'i' } },
      ],
    })
      .select('_id')
      .limit(limit);
    const userIds = matchedUsers.map((u) => u._id);
    filter = {
      $or: [
        { displayName: { $regex: escaped, $options: 'i' } },
        { bio: { $regex: escaped, $options: 'i' } },
        { userId: { $in: userIds } },
      ],
    };
  }

  const players = await PlayerProfile.find(filter)
    .populate('userId', 'name avatar')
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

  const enriched = players.map((p) => {
    const uid = p.userId?._id?.toString();
    return {
      ...p,
      followersCount: uid ? countMap.get(uid) || 0 : 0,
      isFollowing: uid ? followingSet.has(uid) : false,
    };
  });

  res.status(200).json(sendResponse(true, 'Players fetched successfully', enriched));
});

/**
 * @desc    Search players by name or displayName
 * @route   GET /api/v1/players/search?q=
 * @access  Private
 */
const searchPlayers = catchAsync(async (req, res) => {
  const queryStr = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (!queryStr) {
    return res.status(200).json(sendResponse(true, 'Search query is empty', []));
  }

  const escapedQuery = queryStr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  // Find users matching name or email
  const users = await User.find({
    $or: [
      { name: { $regex: escapedQuery, $options: 'i' } },
      { email: { $regex: escapedQuery, $options: 'i' } },
    ],
  })
    .select('_id')
    .limit(20);

  const userIds = users.map((u) => u._id);

  // Find profiles matching displayName or belonging to found users
  const players = await PlayerProfile.find({
    $or: [{ displayName: { $regex: escapedQuery, $options: 'i' } }, { userId: { $in: userIds } }],
  })
    .populate('userId', 'name avatar')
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
