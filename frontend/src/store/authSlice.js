import { createSlice } from '@reduxjs/toolkit';

/**
 * Auth slice — manages authentication and user profile state
 */
const initialState = {
  user: null,
  playerProfile: null,
  followersCount: 0,
  followingCount: 0,
  token: null,
  isLoggedIn: false,
  isLoading: false,
  error: null,
};

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    setAuth: (state, action) => {
      state.user = action.payload?.user || null;
      state.token = action.payload?.token || null;
      state.playerProfile = action.payload?.playerProfile || null;
      if (typeof action.payload?.followersCount === 'number') {
        state.followersCount = action.payload.followersCount;
      }
      if (typeof action.payload?.followingCount === 'number') {
        state.followingCount = action.payload.followingCount;
      }
      state.isLoggedIn = !!action.payload?.token;
      state.error = null;
    },
    setPlayerProfile: (state, action) => {
      state.playerProfile = action.payload;
    },
    setFollowCounts: (state, action) => {
      if (typeof action.payload?.followersCount === 'number') {
        state.followersCount = action.payload.followersCount;
      }
      if (typeof action.payload?.followingCount === 'number') {
        state.followingCount = action.payload.followingCount;
      }
    },
    setPrivacy: (state, action) => {
      if (state.user) {
        state.user.isPrivate = Boolean(action.payload);
      }
    },
    updateUserAvatar: (state, action) => {
      if (state.user) {
        state.user.avatar = action.payload;
      }
    },
    loginSuccess: (state, action) => {
      state.user = action.payload?.user || null;
      state.token = action.payload?.token || null;
      state.playerProfile = action.payload?.playerProfile || null;
      state.followersCount = action.payload?.followersCount ?? state.followersCount ?? 0;
      state.followingCount = action.payload?.followingCount ?? state.followingCount ?? 0;
      state.isLoggedIn = !!action.payload?.token;
      state.isLoading = false;
      state.error = null;
    },
    logout: (state) => {
      state.user = null;
      state.token = null;
      state.playerProfile = null;
      state.followersCount = 0;
      state.followingCount = 0;
      state.isLoggedIn = false;
      state.isLoading = false;
      state.error = null;
    },
    setLoading: (state, action) => {
      state.isLoading = action.payload;
    },
    setError: (state, action) => {
      state.error = action.payload;
      state.isLoading = false;
    },
    clearError: (state) => {
      state.error = null;
    },
  },
});

export const {
  setAuth,
  setPlayerProfile,
  setFollowCounts,
  setPrivacy,
  updateUserAvatar,
  loginSuccess,
  logout,
  setLoading,
  setError,
  clearError,
} = authSlice.actions;

// Selectors
export const selectUser = (state) => state.auth.user;
export const selectPlayerProfile = (state) => state.auth.playerProfile;
export const selectFollowersCount = (state) => state.auth.followersCount;
export const selectFollowingCount = (state) => state.auth.followingCount;
export const selectToken = (state) => state.auth.token;
export const selectIsLoggedIn = (state) => state.auth.isLoggedIn;
export const selectAuthLoading = (state) => state.auth.isLoading;
export const selectAuthError = (state) => state.auth.error;

export default authSlice.reducer;
