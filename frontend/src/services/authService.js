import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { userApi } from './api';
import { disconnectSocket } from './socket';
import store from '../store';
import {
  loginSuccess,
  logout,
  setLoading,
  setError,
  setAuth,
  setPrivacy,
  updateUserAvatar,
} from '../store/authSlice';
import { resetMatch } from '../store/matchSlice';
import { clearNotifications } from '../store/notificationSlice';

const AUTH_STORAGE_KEY = '@cricket_auth_data';

const getGoogleSignin = () => {
  if (Platform.OS === 'web') return null;
  try {
    return require('@react-native-google-signin/google-signin');
  } catch (e) {
    return null;
  }
};

/**
 * Auth Service — handles Google login and session persistence
 */
export const authService = {
  /**
   * Persist auth data to storage
   */
  saveAuthData: async (data) => {
    try {
      await AsyncStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(data));
    } catch (error) {
      console.error('[AuthService] Error saving auth data:', error);
    }
  },

  /**
   * Load auth data from storage
   */
  loadAuthData: async () => {
    try {
      const data = await AsyncStorage.getItem(AUTH_STORAGE_KEY);
      if (data) {
        const parsedData = JSON.parse(data);
        if (parsedData?.token) {
          store.dispatch(loginSuccess(parsedData));
          authService.refreshProfile();
        } else {
          await AsyncStorage.removeItem(AUTH_STORAGE_KEY);
        }
      }
    } catch (error) {
      console.error('[AuthService] Error loading auth data:', error);
    }
  },

  /**
   * Refresh user profile from backend
   */
  refreshProfile: async () => {
    try {
      const response = await userApi.getProfile();
      if (response.success) {
        const token = store.getState().auth.token;
        if (!token) return;
        const authData = {
          user: response.data.user,
          playerProfile: response.data.playerProfile,
          followersCount: response.data.followersCount ?? 0,
          followingCount: response.data.followingCount ?? 0,
          token,
        };
        store.dispatch(setAuth(authData));
        await authService.saveAuthData(authData);
      }
    } catch (error) {
      console.error('[AuthService] Error refreshing profile:', error);
      if (error.status === 401) {
        await authService.logout();
      }
    }
  },

  /**
   * Update user profile & sync Redux + AsyncStorage
   */
  updateProfile: async (updates) => {
    const response = await userApi.updateProfile(updates);
    if (response.success) {
      const token = store.getState().auth.token;
      const authData = {
        user: response.data.user,
        playerProfile: response.data.playerProfile,
        followersCount: response.data.followersCount ?? store.getState().auth.followersCount ?? 0,
        followingCount: response.data.followingCount ?? store.getState().auth.followingCount ?? 0,
        token,
      };
      store.dispatch(setAuth(authData));
      await authService.saveAuthData(authData);
    }
    return response;
  },

  /**
   * Update user avatar & sync Redux + AsyncStorage
   */
  updateAvatar: async (avatar) => {
    const response = await userApi.updateAvatar(avatar);
    if (response?.success !== false) {
      const state = store.getState().auth;
      const nextAvatar =
        response?.data?.avatar !== undefined
          ? response.data.avatar
          : response?.data?.user?.avatar !== undefined
            ? response.data.user.avatar
            : typeof avatar === 'string' || avatar === null
              ? avatar
              : state.user?.avatar || null;

      store.dispatch(updateUserAvatar(nextAvatar));

      if (state.token) {
        const nextUser = response?.data?.user || (state.user ? { ...state.user, avatar: nextAvatar } : null);
        await authService.saveAuthData({
          user: nextUser,
          playerProfile: response?.data?.playerProfile || state.playerProfile,
          followersCount: state.followersCount ?? 0,
          followingCount: state.followingCount ?? 0,
          token: state.token,
        });
      }
    }
    return response;
  },

  /**
   * Update account privacy setting & sync Redux + AsyncStorage
   */
  updatePrivacy: async (isPrivate) => {
    const response = await userApi.updatePrivacy(isPrivate);
    if (response?.success !== false) {
      const nextPrivacy =
        typeof response?.data?.isPrivate === 'boolean'
          ? response.data.isPrivate
          : typeof response?.data?.user?.isPrivate === 'boolean'
            ? response.data.user.isPrivate
            : Boolean(isPrivate);
      store.dispatch(setPrivacy(nextPrivacy));

      const state = store.getState().auth;
      if (state.token && state.user) {
        await authService.saveAuthData({
          user: { ...state.user, isPrivate: nextPrivacy },
          playerProfile: state.playerProfile,
          followersCount: state.followersCount ?? 0,
          followingCount: state.followingCount ?? 0,
          token: state.token,
        });
      }
    }
    return response;
  },

  /**
   * Delete current account on backend & clear local auth session
   */
  deleteAccount: async () => {
    const response = await userApi.deleteAccount();
    if (response?.success !== false) {
      await authService.logout();
    }
    return response;
  },

  /**
   * Complete Google Login flow with backend
   */
  handleGoogleLogin: async (idToken) => {
    store.dispatch(setLoading(true));
    try {
      const response = await userApi.loginWithGoogle(idToken);
      if (response.success) {
        const authData = {
          token: response.data.token,
          user: response.data.user,
          playerProfile: response.data.playerProfile,
          followersCount: response.data.followersCount ?? 0,
          followingCount: response.data.followingCount ?? 0,
        };
        store.dispatch(loginSuccess(authData));
        await authService.saveAuthData(authData);

        if (!response.data?.user || !response.data?.playerProfile) {
          authService.refreshProfile();
        }
      } else {
        store.dispatch(setError(response.message || 'Login failed'));
      }
      return response;
    } catch (error) {
      store.dispatch(setError(error.message || 'Login failed'));
      return null;
    } finally {
      store.dispatch(setLoading(false));
    }
  },

  /**
   * Logout user
   */
  logout: async () => {
    try {
      await AsyncStorage.removeItem(AUTH_STORAGE_KEY);
    } catch (error) {
      console.error('[AuthService] Error removing auth storage:', error);
    }

    try {
      const googleMod = getGoogleSignin();
      const GoogleSignin = googleMod?.GoogleSignin;
      if (typeof GoogleSignin?.hasPreviousSignIn === 'function') {
        if (GoogleSignin.hasPreviousSignIn()) {
          await GoogleSignin.signOut();
        }
      } else if (typeof GoogleSignin?.signOut === 'function') {
        await GoogleSignin.signOut();
      }
    } catch (error) {
      console.warn('[AuthService] Google Sign-Out skipped/failed:', error);
    }

    disconnectSocket();
    store.dispatch(logout());
    store.dispatch(resetMatch());
    store.dispatch(clearNotifications());
  },
};

export default authService;
