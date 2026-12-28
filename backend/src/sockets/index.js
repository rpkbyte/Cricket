const logger = require('../utils/logger');

let ioInstance = null;
const userSockets = new Map(); // userId -> Set(socketId)

const socketHandler = (io) => {
  ioInstance = io;

  io.on('connection', (socket) => {
    logger.info(`New client connected: ${socket.id}`);

    // Join a specific match room
    socket.on('join-match', (matchId) => {
      if (!matchId || typeof matchId !== 'string') return;
      socket.join(matchId);
      logger.info(`Socket ${socket.id} joined room: ${matchId}`);
      socket.emit('room-joined', { matchId });
    });

    // Leave a specific match room
    socket.on('leave-match', (matchId) => {
      if (matchId && typeof matchId === 'string') {
        socket.leave(matchId);
        logger.info(`Socket ${socket.id} left room: ${matchId}`);
      }
    });

    // Join a private user room for notifications
    socket.on('join-user', (userId) => {
      if (!userId) return;
      const uid = String(userId);
      // User joins room: user:{userId}
      const room = `user:${uid}`;
      socket.join(room);

      // Maintain mapping
      if (!userSockets.has(uid)) {
        userSockets.set(uid, new Set());
      }
      userSockets.get(uid).add(socket.id);

      // Store userId on socket for cleanup
      socket.userId = uid;

      logger.info(`Socket ${socket.id} joined user room: ${room}`);
    });

    // Handle generic score updates
    socket.on('update-score', (data) => {
      if (!data || typeof data !== 'object' || !data.matchId || typeof data.matchId !== 'string') {
        return;
      }
      const { matchId, scoreData } = data;
      socket.to(matchId).emit('score-update', scoreData);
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
  getUserSockets
};
