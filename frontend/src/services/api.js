import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ENV } from '~/constants';
import { disconnectSocket } from './socket';

const DEVICE_ID_STORAGE_KEY = '@cricket_device_id';
let cachedDeviceId = null;
let deviceIdInitPromise = null;

const createDeviceId = () =>
  `device-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 10)}`;

export const getDeviceId = async () => {
  if (cachedDeviceId) return cachedDeviceId;
  if (!deviceIdInitPromise) {
    deviceIdInitPromise = (async () => {
      try {
        const stored = await AsyncStorage.getItem(DEVICE_ID_STORAGE_KEY);
        if (stored) {
          cachedDeviceId = stored;
          return stored;
        }
        const generated = createDeviceId();
        cachedDeviceId = generated;
        await AsyncStorage.setItem(DEVICE_ID_STORAGE_KEY, generated);
        return generated;
      } catch (storageError) {
        if (!cachedDeviceId) {
          cachedDeviceId = createDeviceId();
        }
        return cachedDeviceId;
      } finally {
        deviceIdInitPromise = null;
      }
    })();
  }
  return deviceIdInitPromise;
};

// ─── Axios Instance ────────────────────────────────────────────────────────────
const apiClient = axios.create({
  baseURL: ENV.API_BASE_URL,
  timeout: ENV.REQUEST_TIMEOUT,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
});

// ─── Request Interceptor ───────────────────────────────────────────────────────
apiClient.interceptors.request.use(
  async (config) => {
    const devId = cachedDeviceId || (await getDeviceId());
    if (devId) {
      config.headers['x-device-id'] = devId;
    }
    const store = require('../store').default;
    const token = store.getState().auth.token;
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// ─── Response Interceptor ─────────────────────────────────────────────────────
apiClient.interceptors.response.use(
  (response) => response.data,
  async (error) => {
    const status = error.response?.status;
    const message = error.response?.data?.message || error.message;

    if (status === 401) {
      try {
        await AsyncStorage.removeItem('@cricket_auth_data');
      } catch (storageError) {
        console.error('[API] Failed to clear auth storage on 401:', storageError);
      }
      disconnectSocket();
      const store = require('../store').default;
      store.dispatch({ type: 'auth/logout' });
      console.warn('[API] Unauthorized — logged out');
    }

    if (status === 500) {
      console.error('[API] Server error:', message);
    }

    return Promise.reject({ status, message });
  }
);

// ─── Match API ─────────────────────────────────────────────────────────────────
export const matchApi = {
  /** Get list of public matches */
  getMatches: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return apiClient.get(query ? `/matches/public?${query}` : '/matches/public');
  },

  /** Get a single match by ID */
  getMatch: (matchId) => apiClient.get(`/matches/${matchId}`),

  /** Create a new match */
  createMatch: (matchData) => apiClient.post('/matches/create', matchData),

  /** Start a match */
  startMatch: (matchId) => apiClient.patch(`/matches/${matchId}/start`),

  /** Add a ball delivery */
  addBall: (matchId, payload) => apiClient.post(`/matches/${matchId}/ball`, payload),

  /** Undo last ball delivery */
  undoBall: (matchId) => apiClient.post(`/matches/${matchId}/undo-ball`),

  /** Invite a player to a match */
  invitePlayer: (id, payload) => apiClient.post(`/matches/${id}/invite-player`, payload),

  /** Respond to a match invitation */
  respondInvitation: (id, status) => apiClient.patch(`/matches/${id}/player-response`, { status }),

  /** Request to be a scorer */
  requestScorer: (id) => apiClient.post(`/matches/${id}/request-scorer`),

  /** Respond to a scorer request */
  respondScorerRequest: (id, payload) => apiClient.patch(`/matches/${id}/scorer-response`, payload),

  /** Replace a player in a match */
  replacePlayer: (id, payload) => apiClient.patch(`/matches/${id}/replace-player`, payload),

  /** Update toss result */
  updateToss: (matchId, payload) => apiClient.patch(`/matches/${matchId}/toss`, payload),

  /** Delete a match */
  deleteMatch: (matchId) => apiClient.delete(`/matches/${matchId}`),

  /** Set current striker/non-striker/bowler from team roster */
  setCurrentPlayers: (matchId, payload) => apiClient.patch(`/matches/${matchId}/set-players`, payload),

  /** Start second innings */
  startSecondInnings: (matchId) => apiClient.patch(`/matches/${matchId}/start-second-innings`),

  /** Take/resume team break */
  takeBreak: (matchId) => apiClient.patch(`/matches/${matchId}/break`),

  /** Toggle like on a match */
  toggleLike: (matchId) => apiClient.post(`/matches/${matchId}/like`),

  /** Toggle bookmark on a match */
  toggleBookmark: (matchId) => apiClient.post(`/matches/${matchId}/bookmark`),

  /** Get comments for a match */
  getComments: (matchId, page = 1) => apiClient.get(`/matches/${matchId}/comments?page=${page}`),

  /** Add a comment to a match */
  addComment: (matchId, text) => apiClient.post(`/matches/${matchId}/comments`, { text }),

  /** Delete a comment from a match */
  deleteComment: (matchId, commentId) => apiClient.delete(`/matches/${matchId}/comments/${commentId}`),
};

// ─── Player API ───────────────────────────────────────────────────────────────
export const playerApi = {
  /** Search players by name or username */
  searchPlayers: (query) => apiClient.get(`/players/search?q=${encodeURIComponent(query ?? '')}`),

  /** Explore discoverable players */
  explorePlayers: (query = '') => apiClient.get(`/players/explore?q=${encodeURIComponent(query ?? '')}`),

  /** Get public player profile */
  getPlayerProfile: (id) => apiClient.get(`/players/${id}`),

  /** Get player match-by-match performances */
  getPlayerPerformances: (id) => apiClient.get(`/players/${id}/performance`),
};

// ─── User API ──────────────────────────────────────────────────────────────────
export const userApi = {
  /** Login with Google */
  loginWithGoogle: (idToken) => apiClient.post('/auth/google', { idToken }),

  /** Get current user profile */
  getProfile: () => apiClient.get('/users/me'),

  /** Get current user's dashboard summary */
  getDashboard: () => apiClient.get('/users/me/dashboard'),

  /** Update profile (name, displayName, bio, role, avatar) */
  updateProfile: (data) => apiClient.patch('/users/me', data),

  /** Update user avatar */
  updateAvatar: (avatar) => {
    if (typeof FormData !== 'undefined' && avatar instanceof FormData) {
      return apiClient.post('/users/me/avatar', avatar, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
    }
    return apiClient.post('/users/me/avatar', { avatar });
  },

  /** Update user account privacy (public vs private) */
  updatePrivacy: (isPrivate) => apiClient.patch('/users/me/privacy', { isPrivate }),

  /** Permanently delete user account */
  deleteAccount: () => apiClient.delete('/users/me'),

  /** Get user's match history */
  getMatchHistory: () => apiClient.get('/users/me/matches'),

  /** Get user's saved/bookmarked matches */
  getBookmarks: () => apiClient.get('/users/me/bookmarks'),

  /** Get another user's public social profile */
  getUserProfile: (userId) => apiClient.get(`/users/${userId}/profile`),

  /** Toggle follow/unfollow a user */
  toggleFollow: (userId) => apiClient.post(`/users/${userId}/follow`),

  /** Get user's followers */
  getFollowers: (userId) => apiClient.get(`/users/${userId}/followers`),

  /** Get user's following list */
  getFollowing: (userId) => apiClient.get(`/users/${userId}/following`),

  /** Register FCM token */
  registerFCMToken: (token) => apiClient.post('/users/register-fcm-token', { token }),
};

// ─── Feed API ──────────────────────────────────────────────────────────────────
export const feedApi = {
  /** Get recent activity feed */
  getFeed: () => apiClient.get('/feed'),
};

// ─── Notification API ─────────────────────────────────────────────────────────
export const notificationApi = {
  /** Get user notifications */
  getNotifications: () => apiClient.get('/notifications'),
  /** Mark notification as read */
  markRead: (id) => apiClient.patch(`/notifications/${id}/read`),
  /** Mark all notifications as read */
  markAllRead: () => apiClient.patch('/notifications/read-all'),
  /** Handle actionable notification */
  handleAction: (id, action) => apiClient.patch(`/notifications/${id}/action`, { action }),
};

// ─── Moderation & Safety API ──────────────────────────────────────────────────
export const moderationApi = {
  /** Report a match, comment, or user */
  reportContent: ({ targetType, targetId, reason, details }) =>
    apiClient.post('/moderation/reports', { targetType, targetId, reason, details }),
  /** Block a user */
  blockUser: (userId) => apiClient.post(`/moderation/blocks/${userId}`),
  /** Unblock a user */
  unblockUser: (userId) => apiClient.delete(`/moderation/blocks/${userId}`),
  /** Get blocked users list */
  getBlockedUsers: () => apiClient.get('/moderation/blocks'),
  /** Get pending follow requests */
  getFollowRequests: () => apiClient.get('/moderation/follow-requests'),
  /** Respond to a follow request */
  respondFollowRequest: (requestId, status) =>
    apiClient.patch(`/moderation/follow-requests/${requestId}`, { status }),
  /** Admin: list content reports */
  getAdminReports: (status) =>
    apiClient.get(`/moderation/admin/reports${status ? `?status=${encodeURIComponent(status)}` : ''}`),
  /** Admin: resolve or dismiss a report */
  resolveReport: (reportId, payload) =>
    apiClient.patch(`/moderation/admin/reports/${reportId}`, payload),
};

export default apiClient;
