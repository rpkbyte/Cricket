import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { userApi } from './api';
import { disconnectSocket } from './socket';
import store from '../store';
import { loginSuccess, logout, setLoading, setError, setAuth } from '../store/authSlice';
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
        authService.refreshProfile();
      } else {
        store.dispatch(setError(response.message || 'Login failed'));
      }
    } catch (error) {
      store.dispatch(setError(error.message || 'Login failed'));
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
