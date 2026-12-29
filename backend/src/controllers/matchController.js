const mongoose = require('mongoose');
const { sendResponse } = require('../utils/response');
const catchAsync = require('../utils/catchAsync');
const Match = require('../models/Match');
const User = require('../models/User');
const PlayerProfile = require('../models/PlayerProfile');
const Performance = require('../models/Performance');
const MatchLike = require('../models/MatchLike');
const MatchBookmark = require('../models/MatchBookmark');
const MatchComment = require('../models/MatchComment');
const Notification = require('../modules/notification/notification.model');
const matchService = require('../services/matchService');
const socialService = require('../services/socialService');
const { getBlockedUserIds, isBlockedBetween } = require('../services/moderationService');
const notificationService = require('../modules/notification/notification.service');

/**
 * Parse and validate bounded integer fields such as overs and maxPlayers.
 */
const parseBoundedInteger = (value, defaultValue, min, max) => {
  if (value === undefined) return defaultValue;
  if (value === null || typeof value === 'boolean' || (typeof value === 'string' && !value.trim())) {
    return null;
  }
  const num = Number(value);
  if (!Number.isInteger(num) || num < min || num > max) {
    return null;
  }
  return num;
};

/**
 * Extract canonical string identifier for a team roster player entry.
 */
const getTeamPlayerId = (player) => {
  if (!player) return null;
  return (player.playerId?._id || player.playerId)?.toString() || player.nameSnapshot || null;
};

/**
 * Resolve an incoming ID (which may be a User._id or PlayerProfile._id) to a User._id.
 * Returns null if the ID is invalid or neither record exists.
 */
const resolveUserId = async (id) => {
  if (!id || !mongoose.Types.ObjectId.isValid(id)) {
    return null;
  }
  const user = await User.findById(id).select('_id');
  if (user) return user._id;
  const profile = await PlayerProfile.findById(id).select('userId');
  if (!profile?.userId) return null;
  const profileUser = await User.findById(profile.userId).select('_id');
  return profileUser ? profileUser._id : null;
};

// ... (removed notifyUser helper as it's now integrated in notificationService)

/**
 * @desc    Health check route
 * @route   GET /api/v1/health
 * @access  Public
 */
const checkHealth = catchAsync(async (req, res) => {
  res.status(200).json(
    sendResponse(true, 'Server is healthy', {
      uptime: process.uptime(),
      timestamp: Date.now(),
    })
  );
});

/**
 * @desc    Create a new match
 * @route   POST /api/v1/matches/create
 * @access  Private
 */
const createMatch = catchAsync(async (req, res) => {
  const { matchId, teams, isPublic, toss, format, overs, maxPlayers, players } = req.body;

  if (typeof matchId !== 'string' || !matchId.trim()) {
    return res.status(400).json(sendResponse(false, 'Valid matchId is required'));
  }

  if (!Array.isArray(teams) || teams.length < 2) {
    return res.status(400).json(sendResponse(false, 'Match must have two teams'));
  }

  for (const team of teams) {
    if (!team || typeof team.name !== 'string' || !team.name.trim()) {
      return res.status(400).json(sendResponse(false, 'Each team must have a valid name'));
    }
    if (!Array.isArray(team.players) || team.players.length < 1) {
      return res.status(400).json(sendResponse(false, `Team ${team.name} must have at least 1 player`));
    }
  }

  const parsedOvers = parseBoundedInteger(overs, 20, 1, 100);
  if (parsedOvers === null) {
    return res.status(400).json(sendResponse(false, 'Overs must be an integer between 1 and 100'));
  }

  const parsedMaxPlayers = parseBoundedInteger(maxPlayers, 11, 1, 15);
  if (parsedMaxPlayers === null) {
    return res.status(400).json(sendResponse(false, 'maxPlayers must be an integer between 1 and 15'));
  }

  const resolvedPlayers = [];
  const seenInviteUserIds = new Set();
  if (Array.isArray(players)) {
    for (const p of players) {
      if (!p || !p.playerId || !mongoose.Types.ObjectId.isValid(p.playerId)) {
        continue;
      }
      const resolvedId = await resolveUserId(p.playerId);
      const targetUserId = resolvedId || p.playerId;
      const targetIdStr = targetUserId.toString();
      if (!seenInviteUserIds.has(targetIdStr)) {
        seenInviteUserIds.add(targetIdStr);
        resolvedPlayers.push({
          playerId: targetUserId,
          name: p.name,
          status: p.status || 'pending',
        });
      }
    }
  }

  const newMatch = await Match.create({
    matchId: matchId.trim(),
    teams,
    isPublic,
    toss,
    format: format || 'custom',
    overs: parsedOvers,
    maxPlayers: parsedMaxPlayers,
    players: resolvedPlayers,
    createdByUserId: req.user._id,
    activeScorer: req.user._id,
    scorers: [req.user._id],
    status: 'waiting',
  });

  const enrichedMatch = matchService.enrichMatchWithNames(newMatch);

  const io = req.app.get('io');
  if (io) {
    io.to(newMatch.matchId).emit('match-created', enrichedMatch);
  }

  // Send invitations to players
  for (const p of resolvedPlayers) {
    await notificationService.sendNotification({
      userId: p.playerId,
      type: 'player_invite',
      title: 'Match Invitation',
      message: `You have been invited to join the match: ${newMatch.matchId}`,
      matchId: newMatch._id,
      meta: { matchId: newMatch.matchId, creatorId: req.user._id }
    });
  }

  res.status(201).json(sendResponse(true, 'Match created successfully', enrichedMatch));
});

/**
 * @desc    Get current user's match history
 * @route   GET /api/v1/users/me/matches
 * @access  Private
 */
const getMyMatches = catchAsync(async (req, res) => {
  const playerProfile = await PlayerProfile.findOne({ userId: req.user._id });
  const matches = await matchService.getMatchHistory(req.user._id, playerProfile?._id);

  // Fetch performances for this user across these matches
  const performances = playerProfile
    ? await Performance.find({ playerId: playerProfile._id, matchId: { $in: matches.map(m => m._id) } })
    : [];

  const perfMap = new Map(performances.map(p => [p.matchId.toString(), p]));

  const matchesWithRoles = matches.map(match => {
    const matchObj = match.toObject();
    matchObj.roles = matchService.computeUserRoles(match, req.user._id, playerProfile?._id);

    const performance = perfMap.get(match._id.toString());
    if (performance) {
      matchObj.performance = {
        runs: performance.batting.runs,
        wickets: performance.bowling.wickets,
        balls: performance.batting.balls,
        overs: performance.bowling.overs
      };
    } else {
      matchObj.performance = null;
    }

    return matchObj;
  });

  const enrichedMyMatches = await socialService.enrichMatchesWithSocial(matchesWithRoles, req.user._id);

  res.status(200).json(sendResponse(true, 'Match history fetched successfully', enrichedMyMatches));
});

/**
 * @desc    Get a single match by ID
 * @route   GET /api/v1/matches/:matchId
 * @access  Public
 */
const getMatchById = catchAsync(async (req, res) => {
  const { matchId } = req.params;
  const match = await Match.findOne({ matchId })
    .populate('createdByUserId', 'name avatar')
    .populate('scorers', 'name avatar')
    .populate('scorerRequests.userId', 'name avatar')
    .populate('teams.players.playerId');

  if (!match) {
    return res.status(404).json(sendResponse(false, 'Match not found'));
  }

  let playerProfile = null;
  if (req.user) {
    playerProfile = await PlayerProfile.findOne({ userId: req.user._id });
  }

  if (!match.isPublic) {
    if (!req.user) {
      return res.status(401).json(sendResponse(false, 'Authentication required to view a private match'));
    }

    const userIdStr = req.user._id.toString();
    const profileIdStr = playerProfile?._id?.toString();

    const isCreator = match.createdByUserId && (match.createdByUserId._id || match.createdByUserId).toString() === userIdStr;
    const isScorer = Array.isArray(match.scorers) && match.scorers.some(s => s && (s._id || s).toString() === userIdStr);
    const isInvitedPlayer = Array.isArray(match.players) && match.players.some(p => {
      const pid = p.playerId && (p.playerId._id || p.playerId).toString();
      return pid === userIdStr || (profileIdStr && pid === profileIdStr);
    });
    const isTeamPlayer = Array.isArray(match.teams) && match.teams.some(team =>
      Array.isArray(team.players) && team.players.some(p => {
        const pid = p.playerId && (p.playerId._id || p.playerId).toString();
        return (profileIdStr && pid === profileIdStr) || pid === userIdStr;
      })
    );

    if (!isCreator && !isScorer && !isInvitedPlayer && !isTeamPlayer) {
      return res.status(403).json(sendResponse(false, 'Not authorized to view this private match'));
    }
  }

  // Include roles if user is authenticated
  const matchObj = matchService.enrichMatchWithNames(match);
  if (req.user) {
    matchObj.roles = matchService.computeUserRoles(match, req.user._id, playerProfile?._id);
  }
  const [socialEnriched] = await socialService.enrichMatchesWithSocial([matchObj], req.user?._id || null);

  res.status(200).json(sendResponse(true, 'Match fetched successfully', socialEnriched || matchObj));
});

/**
 * @desc    Start a match
 * @route   PATCH /api/v1/matches/:matchId/start
 * @access  Private
 */
const startMatch = catchAsync(async (req, res) => {
  const match = req.match || await Match.findOne({ matchId: req.params.matchId });

  if (!match) {
    return res.status(404).json(sendResponse(false, 'Match not found'));
  }

  if (match.status !== 'waiting') {
    return res.status(400).json(sendResponse(false, 'Match has already started or completed'));
  }

  if (!match.teams || match.teams.length < 2) {
    return res.status(400).json(sendResponse(false, 'Both teams must exist to start the match'));
  }

  const { battingTeam, bowlingTeam } = matchService.getInningsTeams(match);

  if (!battingTeam?.players || battingTeam.players.length < 1) {
    return res.status(400).json(sendResponse(false, 'Batting team must have at least 1 player'));
  }

  if (!bowlingTeam?.players || bowlingTeam.players.length < 1) {
    return res.status(400).json(sendResponse(false, 'Bowling team must have at least 1 player'));
  }

  match.status = 'live';
  match.current = {
    strikerId: getTeamPlayerId(battingTeam.players[0]),
    nonStrikerId: getTeamPlayerId(battingTeam.players[1]),
    bowlerId: getTeamPlayerId(bowlingTeam.players[0]),
    freeHit: false,
  };

  await match.save();

  const enrichedMatch = matchService.enrichMatchWithNames(match);

  const io = req.app.get('io');
  if (io) {
    io.to(match.matchId).emit('match-started', enrichedMatch);
  }

  res.status(200).json(sendResponse(true, 'Match started', enrichedMatch));
});

/**
 * @desc    Process a new ball
 * @route   POST /api/v1/matches/:matchId/ball
 * @access  Private
 */
const addBall = catchAsync(async (req, res) => {
  const match = req.match || await Match.findOne({ matchId: req.params.matchId });

  if (!match) {
    return res.status(404).json(sendResponse(false, 'Match not found'));
  }

  if (match.status !== 'live') {
    return res.status(400).json(sendResponse(false, 'Match not live'));
  }

  const ballData = req.body;
  const updatedMatch = matchService.processBall(match, ballData);

  await updatedMatch.save();

  // If match completed, finalize stats
  if (updatedMatch.status === 'completed') {
    await matchService.finalizeMatch(updatedMatch);
  }

  const enrichedMatch = matchService.enrichMatchWithNames(updatedMatch);

  const io = req.app.get('io');
  if (io) {
    io.to(updatedMatch.matchId).emit('score-updated', enrichedMatch);
  }

  res.status(200).json(sendResponse(true, 'Ball added successfully', enrichedMatch));
});

/**
 * @desc    Undo the last ball of the current innings
 * @route   POST /api/v1/matches/:matchId/undo-ball
 * @access  Private (Scorer/Creator)
 */
const undoBall = catchAsync(async (req, res) => {
  const match = req.match || (await Match.findOne({ matchId: req.params.matchId }));

  if (!match) {
    return res.status(404).json(sendResponse(false, 'Match not found'));
  }

  const updatedMatch = matchService.undoLastBall(match);
  await updatedMatch.save();

  const enrichedMatch = matchService.enrichMatchWithNames(updatedMatch);

  const io = req.app.get('io');
  if (io) {
    io.to(updatedMatch.matchId).emit('score-updated', enrichedMatch);
  }

  res.status(200).json(sendResponse(true, 'Last ball undone successfully', enrichedMatch));
});

/**
 * @desc    Get public matches
 * @route   GET /api/v1/matches/public
 * @access  Public
 */
const getPublicMatches = catchAsync(async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 24));
  const skip = (page - 1) * limit;

  const filter = { isPublic: true };
  if (req.user?._id) {
    const blockedIds = await getBlockedUserIds(req.user._id);
    if (blockedIds.length > 0) {
      filter.createdByUserId = { $nin: blockedIds };
    }
  }

  const [matches, total] = await Promise.all([
    Match.find(filter)
      .select('-balls')
      .populate('createdByUserId', 'name avatar')
      .populate('scorers', 'name avatar')
      .populate('scorerRequests.userId', 'name avatar')
      .sort('-createdAt')
      .skip(skip)
      .limit(limit),
    Match.countDocuments(filter),
  ]);

  const enrichedMatches = await socialService.enrichMatchesWithSocial(matches, req.user?._id || null);

  res.status(200).json(sendResponse(true, 'Public matches fetched successfully', {
    matches: enrichedMatches,
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit)
    }
  }));
});

/**
 * @desc    Invite a player to a match
 * @route   POST /api/v1/matches/:id/invite-player
 * @access  Private
 */
const invitePlayer = catchAsync(async (req, res) => {
  const { id } = req.params;
  const { userId, name } = req.body;

  if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
    return res.status(400).json(sendResponse(false, 'Valid userId is required'));
  }

  const match = await Match.findOne({ matchId: id });
  if (!match) return res.status(404).json(sendResponse(false, 'Match not found'));

  const userIdStr = req.user._id.toString();
  const isCreator = match.createdByUserId.equals(req.user._id);
  const isScorer = match.scorers.some((sId) => sId.toString() === userIdStr);
  if (!isCreator && !isScorer) {
    return res.status(403).json(sendResponse(false, 'Not authorized to invite players'));
  }

  const resolvedUserId = await resolveUserId(userId);
  if (!resolvedUserId) {
    return res.status(404).json(sendResponse(false, 'Target user not found'));
  }

  const alreadyInvited = match.players.find(
    (p) => p.playerId?.toString() === resolvedUserId.toString()
  );
  if (alreadyInvited) return res.status(400).json(sendResponse(false, 'Player already invited'));

  match.players.push({ playerId: resolvedUserId, name, status: 'pending' });
  await match.save();

  await notificationService.sendNotification({
    userId: resolvedUserId,
    type: 'player_invite',
    title: 'Match Invitation',
    message: `You have been invited to join the match: ${match.matchId}`,
    matchId: match._id,
    meta: { matchId: match.matchId, creatorId: req.user._id }
  });

  res.status(200).json(sendResponse(true, 'Player invited successfully', match));
});

/**
 * @desc    Accept or reject match invitation
 * @route   PATCH /api/v1/matches/:id/player-response
 * @access  Private
 */
const playerResponse = catchAsync(async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;

  if (!['accepted', 'rejected'].includes(status)) {
    return res.status(400).json(sendResponse(false, 'Invalid status'));
  }

  const match = await Match.findOne({ matchId: id });
  if (!match) return res.status(404).json(sendResponse(false, 'Match not found'));

  const playerProfile = await PlayerProfile.findOne({ userId: req.user._id }).select('_id');
  const userIdStr = req.user._id.toString();
  const profileIdStr = playerProfile?._id?.toString();

  const playerIndex = match.players.findIndex((p) => {
    const pid = p.playerId?.toString();
    return pid === userIdStr || (profileIdStr && pid === profileIdStr);
  });
  if (playerIndex === -1) return res.status(403).json(sendResponse(false, 'You are not invited to this match'));

  match.players[playerIndex].status = status;
  await match.save();

  await notificationService.sendNotification({
    userId: match.createdByUserId,
    type: 'invite_response',
    title: 'Invitation Response',
    message: `${req.user.name} has ${status} your match invitation.`,
    matchId: match._id,
    meta: { matchId: match.matchId, status, responderId: req.user._id }
  });

  res.status(200).json(sendResponse(true, `Invitation ${status}`, match));
});

/**
 * @desc    Request to be a scorer for a match
 * @route   POST /api/v1/matches/:id/request-scorer
 * @access  Private
 */
const requestScorer = catchAsync(async (req, res) => {
  const { id } = req.params;
  const match = await Match.findOne({ matchId: id });
  if (!match) return res.status(404).json(sendResponse(false, 'Match not found'));

  if (match.status === 'completed') {
    return res.status(400).json(sendResponse(false, 'Cannot request scorer access for a completed match'));
  }

  const userIdStr = req.user._id.toString();
  if (match.createdByUserId.toString() === userIdStr) {
    return res.status(400).json(sendResponse(false, 'Match creator is already a scorer'));
  }

  if (match.scorers.some((sId) => sId.toString() === userIdStr)) {
    return res.status(400).json(sendResponse(false, 'You are already a scorer'));
  }

  if (!match.isPublic) {
    const playerProfile = await PlayerProfile.findOne({ userId: req.user._id }).select('_id');
    const profileIdStr = playerProfile?._id?.toString();

    const isInvitedPlayer =
      Array.isArray(match.players) &&
      match.players.some((p) => {
        const pid = p.playerId?.toString();
        return pid === userIdStr || (profileIdStr && pid === profileIdStr);
      });

    const isTeamPlayer =
      Array.isArray(match.teams) &&
      match.teams.some(
        (team) =>
          Array.isArray(team.players) &&
          team.players.some((p) => {
            const pid = p.playerId?.toString();
            return pid === userIdStr || (profileIdStr && pid === profileIdStr);
          })
      );

    if (!isInvitedPlayer && !isTeamPlayer) {
      return res.status(403).json(sendResponse(false, 'Not authorized to request scorer access for a private match'));
    }
  }

  if (match.createdByUserId && (await isBlockedBetween(req.user._id, match.createdByUserId))) {
    return res.status(403).json(sendResponse(false, 'Cannot request scorer access due to a user block'));
  }

  const existingRequest = match.scorerRequests.find(
    (r) => r.userId?.toString() === userIdStr && r.status === 'pending'
  );
  if (existingRequest) {
    return res.status(400).json(sendResponse(false, 'Request already sent'));
  }

  match.scorerRequests.push({ userId: req.user._id, status: 'pending' });
  await match.save();
  await match.populate([
    { path: 'createdByUserId', select: 'name avatar' },
    { path: 'scorers', select: 'name avatar' },
    { path: 'scorerRequests.userId', select: 'name avatar' },
    { path: 'teams.players.playerId' },
  ]);

  const enrichedMatch = matchService.enrichMatchWithNames(match);
  const io = req.app.get('io');
  if (io) {
    io.to(match.matchId).emit('score-updated', enrichedMatch);
  }

  await notificationService.sendNotification({
    userId: match.createdByUserId,
    type: 'scorer_request',
    title: 'Scorer Request',
    message: `${req.user.name} wants to be a scorer for match: ${match.matchId}`,
    matchId: match._id,
    meta: { matchId: match.matchId, requesterId: req.user._id }
  });

  res.status(200).json(sendResponse(true, 'Scorer request sent', enrichedMatch));
});

/**
 * @desc    Approve or reject scorer request
 * @route   PATCH /api/v1/matches/:id/scorer-response
 * @access  Private
 */
const scorerResponse = catchAsync(async (req, res) => {
  const { id } = req.params;
  const { userId, status } = req.body;

  if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
    return res.status(400).json(sendResponse(false, 'Valid userId is required'));
  }

  if (!['accepted', 'rejected'].includes(status)) {
    return res.status(400).json(sendResponse(false, 'Invalid status'));
  }

  const match = await Match.findOne({ matchId: id });
  if (!match) return res.status(404).json(sendResponse(false, 'Match not found'));

  if (!match.createdByUserId.equals(req.user._id)) {
    return res.status(403).json(sendResponse(false, 'Not authorized to approve scorers'));
  }

  const targetUserIdStr = userId.toString();
  let requestIndex = match.scorerRequests.findIndex(
    (r) => r.userId?.toString() === targetUserIdStr && r.status === 'pending'
  );
  if (requestIndex === -1) {
    requestIndex = match.scorerRequests.findIndex((r) => r.userId?.toString() === targetUserIdStr);
  }
  if (requestIndex === -1) return res.status(404).json(sendResponse(false, 'Request not found'));

  match.scorerRequests[requestIndex].status = status;
  if (status === 'accepted') {
    if (!match.scorers.some((sId) => sId.toString() === targetUserIdStr)) {
      match.scorers.push(userId);
    }
  }
  await match.save();

  // Keep any matching pending scorer_request notification in sync
  await Notification.updateMany(
    {
      userId: req.user._id,
      type: 'scorer_request',
      matchId: match._id,
      status: 'pending',
      'meta.requesterId': new mongoose.Types.ObjectId(targetUserIdStr),
    },
    { status, read: true }
  );

  await match.populate([
    { path: 'createdByUserId', select: 'name avatar' },
    { path: 'scorers', select: 'name avatar' },
    { path: 'scorerRequests.userId', select: 'name avatar' },
    { path: 'teams.players.playerId' },
  ]);

  const enrichedMatch = matchService.enrichMatchWithNames(match);
  const io = req.app.get('io');
  if (io) {
    io.to(match.matchId).emit('score-updated', enrichedMatch);
  }

  await notificationService.sendNotification({
    userId,
    type: 'scorer_response',
    title: 'Scorer Request Response',
    message: `Your request to score match ${match.matchId} was ${status}`,
    matchId: match._id,
    meta: { matchId: match.matchId, status, creatorId: req.user._id }
  });

  res.status(200).json(sendResponse(true, `Scorer request ${status}`, enrichedMatch));
});

/**
 * @desc    Replace a player in a match
 * @route   PATCH /api/v1/matches/:id/replace-player
 * @access  Private
 */
const replacePlayer = catchAsync(async (req, res) => {
  const { id } = req.params;
  const { oldPlayerId, oldPlayerName, newPlayerId, newName } = req.body;

  const match = await Match.findOne({ matchId: id });
  if (!match) return res.status(404).json(sendResponse(false, 'Match not found'));

  if (match.status === 'completed') {
    return res.status(400).json(sendResponse(false, 'Cannot replace players in a completed match'));
  }

  const userIdStr = req.user._id.toString();
  const isCreator = match.createdByUserId.equals(req.user._id);
  const isScorer = match.scorers.some((sId) => sId.toString() === userIdStr);
  if (!isCreator && !isScorer) {
    return res.status(403).json(sendResponse(false, 'Not authorized to manage players'));
  }

  if (typeof newName !== 'string' || !newName.trim()) {
    return res.status(400).json(sendResponse(false, 'newName is required'));
  }

  if (newPlayerId && !mongoose.Types.ObjectId.isValid(newPlayerId)) {
    return res.status(400).json(sendResponse(false, 'Invalid newPlayerId'));
  }

  const trimmedNewName = newName.trim();
  const oldUserId = oldPlayerId ? await resolveUserId(oldPlayerId) : null;
  const newUserId = newPlayerId ? await resolveUserId(newPlayerId) : null;

  // 1. Update match.players
  if (oldPlayerId) {
    match.players = match.players.filter((p) => {
      const pid = p.playerId?.toString();
      return pid !== oldPlayerId.toString() && (!oldUserId || pid !== oldUserId.toString());
    });
  } else if (oldPlayerName) {
    match.players = match.players.filter((p) => p.name !== oldPlayerName);
  }

  if (newPlayerId) {
    const inviteUserId = newUserId || newPlayerId;
    if (!match.players.some((p) => p.playerId?.toString() === inviteUserId.toString())) {
      match.players.push({ playerId: inviteUserId, name: trimmedNewName, status: 'pending' });
    }
  }

  // 2. Update the team player lists
  match.teams.forEach((team) => {
    team.players = team.players.map((p) => {
      const matchIdAttr = p.playerId?.toString();
      if ((oldPlayerId && matchIdAttr === oldPlayerId.toString()) || (oldPlayerName && p.nameSnapshot === oldPlayerName)) {
        return {
          playerId: newPlayerId || null,
          nameSnapshot: trimmedNewName
        };
      }
      return p;
    });
  });

  // 3. Update active on-field players if replaced player was currently on-field
  if (match.current) {
    const newFieldId = newPlayerId ? newPlayerId.toString() : trimmedNewName;
    const matchesOld = (currentId) => {
      if (!currentId) return false;
      const curStr = currentId.toString();
      return (oldPlayerId && curStr === oldPlayerId.toString()) || (oldPlayerName && curStr === oldPlayerName);
    };

    if (matchesOld(match.current.strikerId)) match.current.strikerId = newFieldId;
    if (matchesOld(match.current.nonStrikerId)) match.current.nonStrikerId = newFieldId;
    if (matchesOld(match.current.bowlerId)) match.current.bowlerId = newFieldId;
  }

  await match.save();

  const enrichedMatch = matchService.enrichMatchWithNames(match);
  const io = req.app.get('io');
  if (io) {
    io.to(match.matchId).emit('score-updated', enrichedMatch);
  }

  // 4. Send notification to new player
  if (newPlayerId) {
    await notificationService.sendNotification({
      userId: newUserId || newPlayerId,
      type: 'player_invite',
      title: 'Match Invitation',
      message: `You have been invited to join the match: ${match.matchId}`,
      matchId: match._id,
      meta: { matchId: match.matchId, creatorId: req.user._id }
    });
  }

  res.status(200).json(sendResponse(true, 'Player replaced successfully', enrichedMatch));
});

/**
 * @desc    Update match toss result
 * @route   PATCH /api/v1/matches/:matchId/toss
 * @access  Private
 */
const updateToss = catchAsync(async (req, res) => {
  const { winner, decision, chosenCoin } = req.body;
  const match = req.match || await Match.findOne({ matchId: req.params.matchId });

  if (!match) {
    return res.status(404).json(sendResponse(false, 'Match not found'));
  }

  if (match.status !== 'waiting') {
    return res.status(400).json(sendResponse(false, 'Toss can only be updated while match is waiting'));
  }

  const teamNames = (match.teams || []).map((t) => t.name);
  if (!winner || !teamNames.includes(winner)) {
    return res.status(400).json(sendResponse(false, 'Toss winner must be one of the match teams'));
  }

  if (!['bat', 'bowl'].includes(decision)) {
    return res.status(400).json(sendResponse(false, 'Toss decision must be bat or bowl'));
  }

  match.toss = {
    winner,
    decision,
    meta: chosenCoin !== undefined ? { chosenCoin } : (match.toss?.meta || {}),
  };

  await match.save();

  const enrichedMatch = matchService.enrichMatchWithNames(match);
  const io = req.app.get('io');
  if (io) {
    io.to(match.matchId).emit('toss-updated', enrichedMatch);
  }

  res.status(200).json(sendResponse(true, 'Toss result updated', enrichedMatch));
});

/**
 * @desc    Delete a match
 * @route   DELETE /api/v1/matches/:matchId
 * @access  Private (Creator only)
 */
const deleteMatch = catchAsync(async (req, res) => {
  const match = req.match || await Match.findOne({ matchId: req.params.matchId });

  if (!match) {
    return res.status(404).json(sendResponse(false, 'Match not found'));
  }

  // Double check authorization (redundant if middleware is used but safe)
  if (match.createdByUserId.toString() !== req.user._id.toString()) {
    return res.status(403).json(sendResponse(false, 'Not authorized to delete this match'));
  }

  await Match.deleteOne({ _id: match._id });

  // Clean up associated performances and social records
  await Promise.all([
    Performance.deleteMany({ matchId: match._id }),
    MatchLike.deleteMany({ matchId: match._id }),
    MatchBookmark.deleteMany({ matchId: match._id }),
    MatchComment.deleteMany({ matchId: match._id }),
  ]);

  const io = req.app.get('io');
  if (io) {
    io.to(match.matchId).emit('match-deleted', { matchId: match.matchId });
  }

  res.status(200).json(sendResponse(true, 'Match deleted successfully'));
});

/**
 * @desc    Set current players (striker, non-striker, bowler) from team roster
 * @route   PATCH /api/v1/matches/:matchId/set-players
 * @access  Private (Scorer/Creator)
 */
const setCurrentPlayers = catchAsync(async (req, res) => {
  const match = req.match || await Match.findOne({ matchId: req.params.matchId });

  if (!match) {
    return res.status(404).json(sendResponse(false, 'Match not found'));
  }

  if (match.status !== 'live') {
    return res.status(400).json(sendResponse(false, 'Match is not live'));
  }

  const { role, playerId } = req.body;

  if (!role || !playerId) {
    return res.status(400).json(sendResponse(false, 'role and playerId are required'));
  }

  if (!['striker', 'nonStriker', 'bowler'].includes(role)) {
    return res.status(400).json(sendResponse(false, 'Invalid role. Must be striker, nonStriker, or bowler'));
  }

  const { battingTeam, bowlingTeam } = matchService.getInningsTeams(match);
  const teamToCheck = (role === 'bowler') ? bowlingTeam : battingTeam;

  const playerIdStr = String(playerId);
  const playerInTeam = teamToCheck?.players?.find((p) =>
    ((p.playerId?._id || p.playerId)?.toString() === playerIdStr) || (p.nameSnapshot === playerIdStr)
  );

  if (!playerInTeam) {
    return res.status(400).json(sendResponse(false, 'Player not found in the correct team'));
  }

  // Update current player based on role
  if (!match.current) match.current = {};

  if (role === 'striker') {
    match.current.strikerId = playerIdStr;
  } else if (role === 'nonStriker') {
    match.current.nonStrikerId = playerIdStr;
  } else if (role === 'bowler') {
    match.current.bowlerId = playerIdStr;
  }

  await match.save();

  const enrichedMatch = matchService.enrichMatchWithNames(match);

  const io = req.app.get('io');
  if (io) {
    io.to(match.matchId).emit('score-updated', enrichedMatch);
  }

  res.status(200).json(sendResponse(true, 'Player updated successfully', enrichedMatch));
});

/**
 * @desc    Start second innings
 * @route   PATCH /api/v1/matches/:matchId/start-second-innings
 * @access  Private (Scorer/Creator)
 */
const startSecondInnings = catchAsync(async (req, res) => {
  const match = req.match || await Match.findOne({ matchId: req.params.matchId });

  if (!match) {
    return res.status(404).json(sendResponse(false, 'Match not found'));
  }

  if (match.innings === 2) {
    return res.status(400).json(sendResponse(false, 'Second innings has already started'));
  }

  const isOldCompleted = match.status === 'completed' && (match.innings === 1 || !match.innings);
  if (match.status !== 'break' && !isOldCompleted) {
    return res.status(400).json(sendResponse(false, 'Match must be in a break to start second innings'));
  }

  // Ensure target is set if it was completed by the old logic
  if (!match.target) {
    match.target = match.score.runs + 1;
  }

  // Store first innings score
  if (!match.pastInnings) match.pastInnings = [];
  match.pastInnings.push({
    innings: match.innings || 1,
    runs: match.score.runs,
    wickets: match.score.wickets,
    overs: match.score.overs,
    balls: match.score.balls,
  });

  match.status = 'live';
  match.innings = 2;

  // reset scores for new innings
  match.score.runs = 0;
  match.score.wickets = 0;
  match.score.overs = 0;
  match.score.balls = 0;

  const { battingTeam: secondBattingTeam, bowlingTeam: secondBowlingTeam } = matchService.getInningsTeams(match);

  match.current = {
    strikerId: getTeamPlayerId(secondBattingTeam?.players?.[0]),
    nonStrikerId: getTeamPlayerId(secondBattingTeam?.players?.[1]),
    bowlerId: getTeamPlayerId(secondBowlingTeam?.players?.[0]),
    freeHit: false,
  };
  match.currentOver = [];

  await match.save();

  const enrichedMatch = matchService.enrichMatchWithNames(match);
  const io = req.app.get('io');
  if (io) io.to(match.matchId).emit('score-updated', enrichedMatch);

  res.status(200).json(sendResponse(true, 'Second innings started', enrichedMatch));
});

/**
 * @desc    Take a team break
 * @route   PATCH /api/v1/matches/:matchId/break
 * @access  Private (Scorer/Creator)
 */
const takeBreak = catchAsync(async (req, res) => {
  const match = req.match || await Match.findOne({ matchId: req.params.matchId });

  if (!match) return res.status(404).json(sendResponse(false, 'Match not found'));
  
  if (match.status === 'live') {
    match.status = 'break';
  } else if (match.status === 'break') {
    match.status = 'live';
  } else {
    return res.status(400).json(sendResponse(false, 'Cannot toggle break in current status'));
  }

  await match.save();

  const enrichedMatch = matchService.enrichMatchWithNames(match);
  const io = req.app.get('io');
  if (io) io.to(match.matchId).emit('score-updated', enrichedMatch);

  res.status(200).json(sendResponse(true, `Match is now ${match.status}`, enrichedMatch));
});

module.exports = {
  checkHealth,
  createMatch,
  getMyMatches,
  getMatchById,
  startMatch,
  addBall,
  undoBall,
  getPublicMatches,
  invitePlayer,
  playerResponse,
  requestScorer,
  scorerResponse,
  replacePlayer,
  updateToss,
  deleteMatch,
  setCurrentPlayers,
  startSecondInnings,
  takeBreak,
};
