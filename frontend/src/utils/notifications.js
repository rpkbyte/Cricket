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

  const navigateToNotifications = () => {
    if (!isMounted) return;
    if (navigationRef.isReady()) {
      navigate(SCREENS.NOTIFICATIONS);
    } else {
      retryTimer = setTimeout(() => {
        if (isMounted) {
          navigate(SCREENS.NOTIFICATIONS);
        }
      }, 300);
    }
  };

  if (typeof Notifications.getLastNotificationResponseAsync === 'function') {
    Notifications.getLastNotificationResponseAsync()
      .then((response) => {
        if (isMounted && response) {
          navigateToNotifications();
        }
      })
      .catch((error) => {
        console.warn('Failed to get last notification response:', error);
      });
  }

  const notificationListener = Notifications.addNotificationReceivedListener((notification) => {
    console.log('Notification Received:', notification);
  });

  const responseListener = Notifications.addNotificationResponseReceivedListener((response) => {
    console.log('Notification Response:', response);
    navigateToNotifications();
  });

  return () => {
    isMounted = false;
    if (retryTimer) {
      clearTimeout(retryTimer);
    }
    notificationListener.remove();
    responseListener.remove();
  };
}
