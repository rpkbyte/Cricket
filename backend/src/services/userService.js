const mongoose = require('mongoose');
const User = require('../models/User');
const PlayerProfile = require('../models/PlayerProfile');
const Match = require('../models/Match');
const Activity = require('../models/Activity');
const Follow = require('../models/Follow');
const FollowRequest = require('../models/FollowRequest');
const Block = require('../models/Block');
const MatchLike = require('../models/MatchLike');
const MatchBookmark = require('../models/MatchBookmark');
const Notification = require('../modules/notification/notification.model');
const AppError = require('../utils/AppError');
const matchService = require('./matchService');
const socialService = require('./socialService');

const MAX_AVATAR_URL_LENGTH = 2048;
const MAX_AVATAR_DATA_URI_BYTES = 400 * 1024;
const AVATAR_DATA_URI_REGEX = /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/]+={0,2})$/i;

/**
 * Validate avatar value: null, empty string, http/https URL (<=2048 chars),
 * or base64 image data URI (png/jpeg/jpg/webp, <=400KB).
 */
const validateAndNormalizeAvatar = (avatar) => {
  if (avatar === null || avatar === '') {
    return null;
  }

  if (typeof avatar !== 'string') {
    throw new AppError('Avatar must be a valid URL or base64 image data URI', 400);
  }

  const trimmed = avatar.trim();
  if (!trimmed) {
    return null;
  }

  if (trimmed.toLowerCase().startsWith('data:')) {
    const match = AVATAR_DATA_URI_REGEX.exec(trimmed);
    if (!match) {
      throw new AppError('Avatar data URI must be a valid base64 png, jpeg, jpg, or webp image', 400);
    }
    if (Buffer.byteLength(trimmed, 'utf8') > MAX_AVATAR_DATA_URI_BYTES) {
      throw new AppError('Avatar image exceeds maximum allowed size of 400KB', 400);
    }
    const decodedBytes = Buffer.from(match[2], 'base64').length;
    if (decodedBytes === 0 || decodedBytes > MAX_AVATAR_DATA_URI_BYTES) {
      throw new AppError('Avatar image exceeds maximum allowed size of 400KB', 400);
    }
    return trimmed;
  }

  if (trimmed.length > MAX_AVATAR_URL_LENGTH) {
    throw new AppError('Avatar URL cannot exceed 2048 characters', 400);
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch (err) {
    throw new AppError('Avatar must be a valid http:// or https:// URL', 400);
  }

  if ((parsed.protocol !== 'http:' && parsed.protocol !== 'https:') || !parsed.hostname) {
    throw new AppError('Avatar URL must use http:// or https://', 400);
  }

  return trimmed;
};

/**
 * Pick strictly public user fields for non-self viewers (never expose PII).
 */
const toPublicUserSummary = (userDoc) => ({
  _id: userDoc._id,
  name: userDoc.name,
  avatar: userDoc.avatar ?? null,
  isVerified: Boolean(userDoc.isVerified),
  isPrivate: Boolean(userDoc.isPrivate),
  role: userDoc.role || 'user',
  createdAt: userDoc.createdAt,
});

/**
 * Get user profile by ID including player profile, follow stats, block & privacy status.
 * @param {string} userId - MongoDB user ID
 * @param {string|null} viewerUserId - Requesting user ID
 */
const getFullProfile = async (userId, viewerUserId = null) => {
  if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
    throw new AppError('User not found', 404);
  }

  const isSelf = Boolean(viewerUserId && String(viewerUserId) === String(userId));

  const user = isSelf
    ? await User.findById(userId).select('-fcmTokens')
    : await User.findById(userId).select('name avatar isVerified isPrivate role createdAt isDeactivated');

  if (!user || user.isDeactivated) {
    throw new AppError('User not found', 404);
  }

  const [playerProfile, followStats, blockStatus, pendingRequest] = await Promise.all([
    PlayerProfile.findOne({ userId }),
    socialService.getFollowStats(userId, viewerUserId),
    !isSelf && viewerUserId
      ? Promise.all([
          Block.exists({ blockerId: viewerUserId, blockedId: userId }),
          Block.exists({ blockerId: userId, blockedId: viewerUserId }),
        ])
      : Promise.resolve([null, null]),
    !isSelf && viewerUserId
      ? FollowRequest.exists({ requesterId: viewerUserId, targetId: userId, status: 'pending' })
      : Promise.resolve(null),
  ]);

  const isBlockedByViewer = Boolean(blockStatus[0]);
  const isBlockingViewer = Boolean(blockStatus[1]);
  const hasRequestedFollow = Boolean(pendingRequest);

  const safeUser = isSelf ? user : toPublicUserSummary(user);

  const isPrivateRestricted = Boolean(
    user.isPrivate && !isSelf && !followStats.isFollowing
  );
  const isBlockedRestricted = Boolean(!isSelf && (isBlockedByViewer || isBlockingViewer));

  if (isPrivateRestricted || isBlockedRestricted) {
    const publicSummaryProfile = playerProfile
      ? {
          _id: playerProfile._id,
          userId: playerProfile.userId,
          displayName: playerProfile.displayName,
          bio: isBlockedRestricted ? '' : playerProfile.bio,
          role: playerProfile.role,
        }
      : null;

    return {
      _id: safeUser._id,
      name: safeUser.name,
      avatar: safeUser.avatar,
      displayName: playerProfile?.displayName || safeUser.name,
      bio: isBlockedRestricted ? '' : (playerProfile?.bio || ''),
      role: playerProfile?.role || 'allrounder',
      isPrivate: Boolean(safeUser.isPrivate),
      user: safeUser,
      playerProfile: publicSummaryProfile,
      stats: null,
      isPrivateRestricted,
      ...followStats,
      hasRequestedFollow,
      isBlockedByViewer,
      isBlockingViewer,
    };
  }

  return {
    user: safeUser,
    playerProfile,
    stats: playerProfile ? playerProfile.stats : null,
    isPrivateRestricted: false,
    ...followStats,
    hasRequestedFollow,
    isBlockedByViewer,
    isBlockingViewer,
  };
};

/**
 * Get dashboard data for the current user
 */
const getDashboardData = async (userId) => {
  const user = await User.findById(userId).select('-fcmTokens');
  if (!user || user.isDeactivated) throw new AppError('User not found', 404);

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

  recentMatches.forEach((match) => {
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
 * Updates User (name, avatar) and PlayerProfile (displayName, bio, role).
 */
const updateProfile = async (userId, updates = {}) => {
  const userUpdates = {};
  if (updates.name !== undefined) {
    if (typeof updates.name !== 'string' || !updates.name.trim()) {
      throw new AppError('Name must be a non-empty string', 400);
    }
    userUpdates.name = updates.name.trim();
  }
  if (updates.avatar !== undefined) {
    userUpdates.avatar = validateAndNormalizeAvatar(updates.avatar);
  }
  if (updates.isPrivate !== undefined) {
    if (typeof updates.isPrivate !== 'boolean') {
      throw new AppError('isPrivate must be a boolean', 400);
    }
    userUpdates.isPrivate = updates.isPrivate;
  }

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

  if (!user || user.isDeactivated) throw new AppError('User not found', 404);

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

/**
 * Update account privacy setting (isPrivate).
 */
const updatePrivacy = async (userId, isPrivate) => {
  if (typeof isPrivate !== 'boolean') {
    throw new AppError('isPrivate must be a boolean', 400);
  }

  const user = await User.findByIdAndUpdate(
    userId,
    { isPrivate },
    { new: true, runValidators: true }
  ).select('-fcmTokens');

  if (!user || user.isDeactivated) {
    throw new AppError('User not found', 404);
  }

  return { isPrivate: user.isPrivate, user };
};

/**
 * Anonymize and deactivate user account, unlink identity fields, and purge social links.
 */
const deleteAccount = async (userId) => {
  const user = await User.findById(userId);
  if (!user || user.isDeactivated) {
    throw new AppError('User not found', 404);
  }

  const deletedTag = `deleted_${user._id}_${Date.now()}`;
  user.name = 'Deleted User';
  user.avatar = null;
  user.email = `${deletedTag}@deleted.local`;
  user.providerId = deletedTag;
  user.fcmTokens = [];
  user.isPrivate = true;
  user.isDeactivated = true;
  user.deletedAt = new Date();
  await user.save();

  await Promise.all([
    PlayerProfile.findOneAndUpdate(
      { userId },
      { displayName: 'Deleted User', bio: '' }
    ),
    Follow.deleteMany({ $or: [{ followerId: userId }, { followingId: userId }] }),
    FollowRequest.deleteMany({ $or: [{ requesterId: userId }, { targetId: userId }] }),
    Block.deleteMany({ $or: [{ blockerId: userId }, { blockedId: userId }] }),
    MatchLike.deleteMany({ userId }),
    MatchBookmark.deleteMany({ userId }),
    Notification.deleteMany({
      $or: [
        { userId },
        { 'meta.actorId': userId },
        { 'meta.requesterId': userId },
      ],
    }),
  ]);

  return { deleted: true };
};

module.exports = {
  getFullProfile,
  getDashboardData,
  updateProfile,
  updatePrivacy,
  deleteAccount,
  validateAndNormalizeAvatar,
};
