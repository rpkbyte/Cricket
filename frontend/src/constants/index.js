import { Platform } from 'react-native';
import {
  API_BASE_URL,
  SOCKET_URL,
  GOOGLE_ANDROID_CLIENT_ID,
  GOOGLE_IOS_CLIENT_ID,
  GOOGLE_WEB_CLIENT_ID,
} from '@env';

const readEnv = (value) => (typeof value === 'string' && value.trim() ? value.trim() : undefined);

const isLocalWeb =
  Platform.OS === 'web' &&
  typeof window !== 'undefined' &&
  (window.location?.hostname === 'localhost' || window.location?.hostname === '127.0.0.1');

const DEFAULT_HOST = Platform.OS === 'web' ? 'http://localhost:5000' : 'http://10.235.109.72:5000';
const ENV_API_BASE_URL = readEnv(API_BASE_URL);
const ENV_SOCKET_URL = readEnv(SOCKET_URL);

export const ENV = {
  // Base API URL (on local web browser, route directly to localhost:5000 to match CORS & local server)
  API_BASE_URL: isLocalWeb ? 'http://localhost:5000/api/v1' : (ENV_API_BASE_URL || `${DEFAULT_HOST}/api/v1`),

  // WebSocket URL for live match updates
  SOCKET_URL: isLocalWeb ? 'http://localhost:5000' : (ENV_SOCKET_URL || DEFAULT_HOST),

  // App version
  APP_VERSION: '1.0.0',

  // Request timeout in milliseconds
  REQUEST_TIMEOUT: 10000,

  // Google OAuth Client IDs (Loaded from .env safely)
  GOOGLE: {
    ANDROID_CLIENT_ID: readEnv(GOOGLE_ANDROID_CLIENT_ID) || '',
    IOS_CLIENT_ID: readEnv(GOOGLE_IOS_CLIENT_ID) || '',
    WEB_CLIENT_ID: readEnv(GOOGLE_WEB_CLIENT_ID) || '',
  },
};

// Cricket scoring constants
export const SCORE_VALUES = {
  DOT_BALL: 0,
  ONE: 1,
  TWO: 2,
  THREE: 3,
  FOUR: 4,
  SIX: 6,
  WIDE: 'WD',
  NO_BALL: 'NB',
  WICKET: 'W',
  LEG_BYE: 'LB',
  BYE: 'B',
};

// Match types
export const MATCH_TYPES = {
  T20: 'T20',
  ODI: 'ODI',
  TEST: 'TEST',
  T10: 'T10',
};

// Navigation screen names
export const SCREENS = {
  HOME: 'Home',
  EXPLORE: 'Explore',
  HISTORY: 'Explore',
  CREATE: 'Create',
  QUICK_MATCH: 'Create',
  LIVE_TAB: 'LiveTab',
  LIVE_MATCH: 'LiveMatch',
  MATCH_LIST: 'MatchList',
  SCORECARD: 'Scorecard',
  SETTINGS: 'Settings',
  PRIVACY_SECURITY: 'PrivacySecurity',
  HELP_SUPPORT: 'HelpSupport',
  ADMIN_MODERATION: 'AdminModeration',
  ONBOARDING: 'Onboarding',
  PROFILE: 'Profile',
  USER_PROFILE: 'UserProfile',
  NOTIFICATIONS: 'Notifications',
  TOSS: 'Toss',
  MAIN_TABS: 'MainTabs',
};
