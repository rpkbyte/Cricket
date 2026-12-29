const Activity = require('../models/Activity');
const PlayerProfile = require('../models/PlayerProfile');
const User = require('../models/User');
const { getBlockedUserIds } = require('./moderationService');

/**
 * Create a new activity.
 * @param {string} userId - User ID
 * @param {string} type - Activity type
 * @param {string} matchId - Optional match ID
 * @param {Object} meta - Optional meta data
 */
const createActivity = async (userId, type, matchId = null, meta = null) => {
  return await Activity.create({
    userId,
    type,
    matchId,
    meta,
  });
};

const isViewerAuthorizedForMatch = (match, viewerUserId, viewerProfileId) => {
  if (!match) return true;
  if (match.isPublic) return true;
  if (!viewerUserId) return false;

  const uid = viewerUserId.toString();
  const pidStr = viewerProfileId ? viewerProfileId.toString() : null;

  const creatorId = (match.createdByUserId?._id || match.createdByUserId)?.toString();
  if (creatorId === uid) return true;

  if (Array.isArray(match.scorers) && match.scorers.some((s) => (s?._id || s)?.toString() === uid)) {
    return true;
  }

  if (
    Array.isArray(match.players) &&
    match.players.some((p) => {
      const pid = p.playerId?.toString();
      return pid === uid || (pidStr && pid === pidStr);
    })
  ) {
    return true;
  }

  if (
    Array.isArray(match.teams) &&
    match.teams.some(
      (t) =>
        Array.isArray(t.players) &&
        t.players.some((p) => {
          const pid = p.playerId?.toString();
          return pid === uid || (pidStr && pid === pidStr);
        })
    )
  ) {
    return true;
  }

  return false;
};

/**
 * Get recent activity feed, excluding blocked/deactivated users and unauthorized private matches.
 * @param {number} limit - Number of items to return
 * @param {string|null} viewerUserId - Optional authenticated viewer user ID
 * @returns {Array} List of activities
 */
const getRecentActivities = async (limit = 20, viewerUserId = null) => {
  const [blockedIds, deactivatedUsers, viewerProfile] = await Promise.all([
    viewerUserId ? getBlockedUserIds(viewerUserId) : Promise.resolve([]),
    User.find({ isDeactivated: true }).select('_id').lean(),
    viewerUserId ? PlayerProfile.findOne({ userId: viewerUserId }).select('_id').lean() : Promise.resolve(null),
  ]);

  const excludedUserIds = [
    ...blockedIds.map(String),
    ...deactivatedUsers.map((u) => u._id.toString()),
  ];
  const excludedSet = new Set(excludedUserIds);

  const query = excludedUserIds.length > 0 ? { userId: { $nin: excludedUserIds } } : {};
  const fetchLimit = Math.min(100, Math.max(limit * 3, limit));

  const activities = await Activity.find(query)
    .populate('userId', 'name avatar')
    .populate('matchId', '-balls')
    .sort({ createdAt: -1 })
    .limit(fetchLimit);

  const filtered = activities.filter((act) => {
    if (!act.userId) return false;
    const actorIdStr = (act.userId._id || act.userId).toString();
    if (excludedSet.has(actorIdStr)) return false;

    if (act.matchId) {
      const creatorIdStr = (act.matchId.createdByUserId?._id || act.matchId.createdByUserId)?.toString();
      if (creatorIdStr && excludedSet.has(creatorIdStr)) return false;
      if (!isViewerAuthorizedForMatch(act.matchId, viewerUserId, viewerProfile?._id)) {
        return false;
      }
    }

    return true;
  });

  return filtered.slice(0, limit);
};

module.exports = {
  createActivity,
  getRecentActivities,
};
