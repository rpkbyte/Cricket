const User = require('../models/User');
const PlayerProfile = require('../models/PlayerProfile');
const Match = require('../models/Match');
const Activity = require('../models/Activity');
const Notification = require('../modules/notification/notification.model');
const AppError = require('../utils/AppError');
const matchService = require('./matchService');
const socialService = require('./socialService');

/**
 * Get user profile by ID including player profile and follow stats.
 * @param {string} userId - MongoDB user ID
 * @param {string|null} viewerUserId - Requesting user ID
 * @returns {Object} { user, playerProfile, stats, followersCount, followingCount, isFollowing }
 */
const getFullProfile = async (userId, viewerUserId = null) => {
  const user = await User.findById(userId).select('-fcmTokens');
  if (!user) {
    throw new AppError('User not found', 404);
  }

  const [playerProfile, followStats] = await Promise.all([
    PlayerProfile.findOne({ userId }),
    socialService.getFollowStats(userId, viewerUserId),
  ]);

  return {
    user,
    playerProfile,
    stats: playerProfile ? playerProfile.stats : null,
    ...followStats,
  };
};

/**
 * Get dashboard data for the current user
 * Task 1 & 6
 */
const getDashboardData = async (userId) => {
  const user = await User.findById(userId);
  if (!user) throw new AppError('User not found', 404);

  const playerProfile = await PlayerProfile.findOne({ userId });
  const playerProfileId = playerProfile?._id;

  const orConditions = [
    { createdByUserId: userId },
    { scorers: userId },
  ];
  if (playerProfileId) {
    orConditions.push({ 'teams.players.playerId': playerProfileId });
  }

  // Last 5 matches
  const recentMatches = await Match.find({
    $or: orConditions
  })
  .sort({ createdAt: -1 })
  .limit(5)
  .lean();

  // Task 4: Normalize roles for matches
  recentMatches.forEach(match => {
    match.roles = matchService.computeUserRoles(match, userId, playerProfileId);
  });

  // Last 10 activities
  const recentActivity = await Activity.find({ userId })
    .sort({ createdAt: -1 })
    .limit(10)
    .populate('matchId', 'matchId status');

  // Unread notification count
  const notificationsCount = await Notification.countDocuments({ userId, read: false });

  return {
    user,
    playerProfile,
    stats: playerProfile ? playerProfile.stats : null,
    recentMatches,
    recentActivity,
    notificationsCount,
  };
};

/**
 * Update allowed user profile fields.
 * Updates User (name, avatar) and PlayerProfile (displayName).
 * @param {string} userId - MongoDB user ID
 * @param {Object} updates - { name?, displayName?, avatar? }
 * @returns {Object} Updated profile data
 */
const updateProfile = async (userId, updates = {}) => {
  const userUpdates = {};
  if (updates.name !== undefined) {
    if (typeof updates.name !== 'string' || !updates.name.trim()) {
      throw new AppError('Name must be a non-empty string', 400);
    }
    userUpdates.name = updates.name.trim();
  }
  if (updates.avatar !== undefined) userUpdates.avatar = updates.avatar;

  const profileUpdates = {};
  if (updates.displayName !== undefined) {
    if (typeof updates.displayName !== 'string' || !updates.displayName.trim()) {
      throw new AppError('Display name must be a non-empty string', 400);
    }
    profileUpdates.displayName = updates.displayName.trim();
  }
  if (updates.bio !== undefined) {
    if (typeof updates.bio !== 'string') {
      throw new AppError('Bio must be a string', 400);
    }
    const trimmedBio = updates.bio.trim();
    if (trimmedBio.length > 160) {
      throw new AppError('Bio cannot exceed 160 characters', 400);
    }
    profileUpdates.bio = trimmedBio;
  }
  if (updates.role !== undefined) {
    if (!['batsman', 'bowler', 'allrounder'].includes(updates.role)) {
      throw new AppError('Role must be batsman, bowler, or allrounder', 400);
    }
    profileUpdates.role = updates.role;
  }

  let user = null;
  if (Object.keys(userUpdates).length > 0) {
    user = await User.findByIdAndUpdate(userId, userUpdates, {
      new: true,
      runValidators: true,
    }).select('-fcmTokens');
  } else {
    user = await User.findById(userId).select('-fcmTokens');
  }

  if (!user) throw new AppError('User not found', 404);

  let playerProfile = null;
  if (Object.keys(profileUpdates).length > 0) {
    playerProfile = await PlayerProfile.findOneAndUpdate(
      { userId },
      profileUpdates,
      { new: true, runValidators: true }
    );
  } else {
    playerProfile = await PlayerProfile.findOne({ userId });
  }

  const followStats = await socialService.getFollowStats(userId, userId);

  return {
    user,
    playerProfile,
    stats: playerProfile ? playerProfile.stats : null,
    ...followStats,
  };
};

module.exports = {
  getFullProfile,
  getDashboardData,
  updateProfile,
};
