const jwt = require('jsonwebtoken');

const config = require('../config');
const Match = require('../models/Match');
const PlayerProfile = require('../models/PlayerProfile');
const logger = require('../utils/logger');

let ioInstance = null;
const userSockets = new Map(); // userId -> Set(socketId)

/**
 * Extract bearer/raw JWT from Socket.IO handshake auth or Authorization header.
 * Returns { hasToken: boolean, token: string|null }.
 */
const extractHandshakeToken = (socket) => {
  const authToken = socket.handshake?.auth?.token;
  if (typeof authToken === 'string' && authToken.trim()) {
    const trimmed = authToken.trim();
    const token = trimmed.startsWith('Bearer ') ? trimmed.slice(7).trim() : trimmed;
    return { hasToken: true, token };
  }

  const authHeader = socket.handshake?.headers?.authorization;
  if (typeof authHeader === 'string' && authHeader.trim()) {
    const trimmed = authHeader.trim();
    const token = trimmed.startsWith('Bearer ') ? trimmed.slice(7).trim() : null;
    return { hasToken: true, token };
  }

  return { hasToken: false, token: null };
};

/**
 * Check whether an authenticated user has access to a private match.
 */
const isUserAuthorizedForMatch = async (match, userId) => {
  if (!match || !userId) return false;
  const uid = String(userId);

  if (match.createdByUserId?.toString() === uid) return true;
  if (Array.isArray(match.scorers) && match.scorers.some((s) => s?.toString() === uid)) {
    return true;
  }

  const playerProfile = await PlayerProfile.findOne({ userId: uid }).select('_id').lean();
  const profileIdStr = playerProfile?._id?.toString();

  const isInvited =
    Array.isArray(match.players) &&
    match.players.some((p) => {
      const pid = p.playerId?.toString();
      return pid === uid || (profileIdStr && pid === profileIdStr);
    });
  if (isInvited) return true;

  const isTeamPlayer =
    Array.isArray(match.teams) &&
    match.teams.some(
      (team) =>
        Array.isArray(team.players) &&
        team.players.some((p) => {
          const pid = p.playerId?.toString();
          return pid === uid || (profileIdStr && pid === profileIdStr);
        })
    );

  return isTeamPlayer;
};

const socketHandler = (io) => {
  ioInstance = io;

  // Socket.IO handshake authentication middleware
  io.use((socket, next) => {
    const { hasToken, token } = extractHandshakeToken(socket);

    if (!hasToken) {
      socket.userId = null;
      return next();
    }

    if (!token) {
      return next(new Error('Invalid authentication token'));
    }

    try {
      const decoded = jwt.verify(token, config.jwt.secret);
      if (!decoded?.id) {
        return next(new Error('Invalid authentication token'));
      }
      socket.userId = String(decoded.id);
      return next();
    } catch (err) {
      return next(new Error('Invalid authentication token'));
    }
  });

  io.on('connection', (socket) => {
    logger.info(`New client connected: ${socket.id} (userId=${socket.userId || 'anonymous'})`);

    // Join a specific match room (enforces private match access)
    socket.on('join-match', async (matchId) => {
      try {
        if (!matchId || typeof matchId !== 'string') return;
        const trimmedMatchId = matchId.trim();
        if (!trimmedMatchId) return;

        const match = await Match.findOne({ matchId: trimmedMatchId })
          .select('isPublic createdByUserId scorers players teams')
          .lean();

        if (match && !match.isPublic) {
          const authorized = await isUserAuthorizedForMatch(match, socket.userId);
          if (!authorized) {
            socket.emit('socket-error', { message: 'Not authorized for private match' });
            return;
          }
        }

        socket.join(trimmedMatchId);
        logger.info(`Socket ${socket.id} joined room: ${trimmedMatchId}`);
        socket.emit('room-joined', { matchId: trimmedMatchId });
      } catch (err) {
        logger.error('Socket join-match error:', err);
        socket.emit('socket-error', { message: 'Failed to join match room' });
      }
    });

    // Leave a specific match room
    socket.on('leave-match', (matchId) => {
      if (matchId && typeof matchId === 'string') {
        socket.leave(matchId.trim());
        logger.info(`Socket ${socket.id} left room: ${matchId.trim()}`);
      }
    });

    // Join authenticated user's own private notification room
    socket.on('join-user', (requestedUserId) => {
      if (!socket.userId) {
        socket.emit('socket-error', { message: 'Authentication required to join user room' });
        return;
      }

      if (requestedUserId !== undefined && requestedUserId !== null && String(requestedUserId) !== socket.userId) {
        socket.emit('socket-error', { message: 'Not authorized to join another user room' });
        return;
      }

      const uid = socket.userId;
      const room = `user:${uid}`;
      socket.join(room);

      if (!userSockets.has(uid)) {
        userSockets.set(uid, new Set());
      }
      userSockets.get(uid).add(socket.id);

      logger.info(`Socket ${socket.id} joined user room: ${room}`);
    });

    // Handle generic score updates (requires authenticated creator or scorer)
    socket.on('update-score', async (data) => {
      try {
        if (!socket.userId) {
          socket.emit('socket-error', { message: 'Authentication required to update score' });
          return;
        }
        if (!data || typeof data !== 'object' || !data.matchId || typeof data.matchId !== 'string') {
          return;
        }

        const trimmedMatchId = data.matchId.trim();
        const match = await Match.findOne({ matchId: trimmedMatchId })
          .select('createdByUserId scorers')
          .lean();

        if (!match) {
          socket.emit('socket-error', { message: 'Match not found' });
          return;
        }

        const isCreator = match.createdByUserId?.toString() === socket.userId;
        const isScorer =
          Array.isArray(match.scorers) && match.scorers.some((s) => s?.toString() === socket.userId);

        if (!isCreator && !isScorer) {
          socket.emit('socket-error', { message: 'Not authorized to update score for this match' });
          return;
        }

        socket.to(trimmedMatchId).emit('score-update', data.scoreData);
      } catch (err) {
        logger.error('Socket update-score error:', err);
        socket.emit('socket-error', { message: 'Failed to broadcast score update' });
      }
    });

    socket.on('disconnect', () => {
      logger.info(`Client disconnected: ${socket.id}`);
      if (socket.userId && userSockets.has(socket.userId)) {
        userSockets.get(socket.userId).delete(socket.id);
        if (userSockets.get(socket.userId).size === 0) {
          userSockets.delete(socket.userId);
        }
      }
    });
  });
};

const getIO = () => ioInstance;
const getUserSockets = (userId) => (userId ? userSockets.get(String(userId)) || new Set() : new Set());

module.exports = {
  socketHandler,
  getIO,
  getUserSockets,
};
