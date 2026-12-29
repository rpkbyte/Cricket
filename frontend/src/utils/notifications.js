import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { userApi } from '~/services/api';
import { navigate, navigationRef } from '~/navigation/navigationRef';
import { SCREENS } from '~/constants';

// Configure how notifications are displayed when the app is foregrounded (native only)
if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
    }),
  });
}

/**
 * Register for push notifications and send token to backend
 */
export async function registerForPushNotificationsAsync() {
  if (Platform.OS === 'web') return null;

  let token;

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'default',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#0095F6',
    });
  }

  if (Device.isDevice) {
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus !== 'granted') {
      console.warn('Failed to get push token for push notification!');
      return null;
    }

    try {
      const projectId = Constants.expoConfig?.extra?.eas?.projectId || Constants.easConfig?.projectId;
      token = (await Notifications.getExpoPushTokenAsync({
        projectId,
      })).data;

      await userApi.registerFCMToken(token);
    } catch (error) {
      console.error('Error getting push token:', error);
    }
  }

  return token;
}

/**
 * Handle notification click (Deep Linking)
 */
export function setupNotificationListeners() {
  if (Platform.OS === 'web') {
    return () => {};
  }

  let isMounted = true;
  let retryTimer = null;

  const routeFromNotificationResponse = (response, attempts = 0) => {
    if (!isMounted || !response) return;

    const data = response?.notification?.request?.content?.data || {};
    const { matchId, userId, type } = data;

    if (!navigationRef.isReady()) {
      if (attempts < 20) {
        retryTimer = setTimeout(() => {
          routeFromNotificationResponse(response, attempts + 1);
        }, 250);
      }
      return;
    }

    const safeMatchId = typeof matchId === 'string' ? matchId.trim() : matchId;
    const safeUserId = typeof userId === 'string' ? userId.trim() : userId;

    if (type === 'notifications') {
      navigate(SCREENS.NOTIFICATIONS);
    } else if (safeMatchId) {
      navigate(SCREENS.LIVE_MATCH, { matchId: String(safeMatchId) });
    } else if (safeUserId) {
      navigate(SCREENS.USER_PROFILE, { userId: String(safeUserId) });
    } else {
      navigate(SCREENS.NOTIFICATIONS);
    }
  };

  if (typeof Notifications.getLastNotificationResponseAsync === 'function') {
    Notifications.getLastNotificationResponseAsync()
      .then((response) => {
        if (isMounted && response) {
          routeFromNotificationResponse(response);
        }
      })
      .catch((error) => {
        console.warn('Failed to get last notification response:', error);
      });
  }

  const notificationListener =
    typeof Notifications.addNotificationReceivedListener === 'function'
      ? Notifications.addNotificationReceivedListener((notification) => {
          console.log('Notification Received:', notification?.request?.identifier);
        })
      : null;

  const responseListener =
    typeof Notifications.addNotificationResponseReceivedListener === 'function'
      ? Notifications.addNotificationResponseReceivedListener((response) => {
          routeFromNotificationResponse(response);
        })
      : null;

  return () => {
    isMounted = false;
    if (retryTimer) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
    notificationListener?.remove?.();
    responseListener?.remove?.();
  };
}
