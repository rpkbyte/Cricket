import { Platform } from 'react-native';
import { io } from 'socket.io-client';
import { ENV } from '~/constants';

let socket = null;
let currentUserId = null;
let currentMatchId = null;
const socketErrorListeners = new Set();

const SCORE_UPDATE_EVENTS = [
  'score-updated',
  'match-started',
  'toss-updated',
  'match-created',
];

const getAuthToken = () => {
  try {
    return require('../store').default.getState().auth.token || null;
  } catch (e) {
    return null;
  }
};

export const connectSocket = () => {
  if (!socket) {
    socket = io(ENV.SOCKET_URL, {
      transports: Platform.OS === 'web' ? ['websocket', 'polling'] : ['websocket'],
      autoConnect: true,
      auth: (cb) => {
        const token = getAuthToken();
        cb(token ? { token } : {});
      },
    });

    socket.on('connect', () => {
      console.log('[Socket] Connected with ID:', socket.id);
      if (currentUserId) {
        socket.emit('join-user', currentUserId);
      }
      if (currentMatchId) {
        socket.emit('join-match', currentMatchId);
      }
    });

    socket.on('disconnect', () => {
      console.log('[Socket] Disconnected');
    });

    socket.on('connect_error', (error) => {
      console.error('[Socket] Connection Error:', error);
    });

    socket.on('socket-error', (error) => {
      const message = typeof error === 'string' ? error : error?.message || 'Socket error';
      console.warn('[Socket] Socket Error:', message);
      socketErrorListeners.forEach((cb) => {
        try {
          cb(error);
        } catch (err) {
          console.warn('[Socket] Error in socket-error listener:', err);
        }
      });
    });
  } else if (socket.disconnected && !socket.active) {
    socket.connect();
  }
  return socket;
};

export const disconnectSocket = () => {
  currentUserId = null;
  currentMatchId = null;
  if (socket) {
    socket.removeAllListeners();
    socket.disconnect();
    socket = null;
  }
};

export const reconnectSocketWithAuth = () => {
  const savedMatchId = currentMatchId;
  const savedUserId = currentUserId;
  const hasToken = Boolean(getAuthToken());

  if (socket) {
    socket.removeAllListeners();
    socket.disconnect();
    socket = null;
  }

  currentMatchId = savedMatchId;
  currentUserId = hasToken ? savedUserId : null;

  return connectSocket();
};

export const getSocket = () => socket;

export const listenToSocketErrors = (callback) => {
  if (typeof callback !== 'function') return () => {};
  socketErrorListeners.add(callback);
  return () => {
    socketErrorListeners.delete(callback);
  };
};

export const joinMatch = (matchId) => {
  if (!matchId) return;
  currentMatchId = matchId;
  if (socket && socket.connected) {
    socket.emit('join-match', matchId);
    console.log(`[Socket] Joined match room: ${matchId}`);
  }
};

export const leaveMatch = (matchId) => {
  if (!matchId) return;
  if (currentMatchId === matchId) {
    currentMatchId = null;
  }
  if (socket && socket.connected) {
    socket.emit('leave-match', matchId);
    console.log(`[Socket] Left match room: ${matchId}`);
  }
};

export const joinUser = (userId) => {
  if (!userId) return;
  currentUserId = userId;
  if (socket && socket.connected) {
    socket.emit('join-user', userId);
    console.log(`[Socket] Joined user room: user:${userId}`);
  }
};

export const offScoreUpdates = (callback) => {
  if (!socket || typeof callback !== 'function') return;
  SCORE_UPDATE_EVENTS.forEach((event) => {
    socket.off(event, callback);
  });
};

export const listenToScoreUpdates = (callback) => {
  const activeSocket = socket;
  if (!activeSocket || typeof callback !== 'function') return () => {};
  SCORE_UPDATE_EVENTS.forEach((event) => {
    activeSocket.off(event, callback);
    activeSocket.on(event, callback);
  });
  return () => {
    SCORE_UPDATE_EVENTS.forEach((event) => {
      activeSocket.off(event, callback);
    });
  };
};

export const listenToMatchDeleted = (callback) => {
  const activeSocket = socket;
  if (!activeSocket || typeof callback !== 'function') return () => {};
  activeSocket.off('match-deleted', callback);
  activeSocket.on('match-deleted', callback);
  return () => {
    activeSocket.off('match-deleted', callback);
  };
};

export const listenToNotifications = (callback) => {
  const activeSocket = socket;
  if (!activeSocket || typeof callback !== 'function') return () => {};
  activeSocket.off('notification:new', callback);
  activeSocket.on('notification:new', callback);
  return () => {
    activeSocket.off('notification:new', callback);
  };
};

export const listenToMatchUpdates = (callback) => {
  const activeSocket = socket;
  if (!activeSocket || typeof callback !== 'function') return () => {};
  activeSocket.off('match:update', callback);
  activeSocket.on('match:update', callback);
  return () => {
    activeSocket.off('match:update', callback);
  };
};

export const listenToMatchSocialUpdates = (callback) => {
  const activeSocket = socket;
  if (!activeSocket || typeof callback !== 'function') return () => {};
  activeSocket.off('match-social-updated', callback);
  activeSocket.on('match-social-updated', callback);
  return () => {
    activeSocket.off('match-social-updated', callback);
  };
};

export const removeEventListeners = () => {
  if (!socket) return;
  SCORE_UPDATE_EVENTS.forEach((event) => {
    socket.off(event);
  });
  socket.off('match-deleted');
  socket.off('match:update');
  socket.off('match-social-updated');
};
