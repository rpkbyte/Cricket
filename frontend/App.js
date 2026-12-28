import React from 'react';
import { Provider, useDispatch, useSelector } from 'react-redux';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { StyleSheet } from 'react-native';
import store from '~/store';
import { ThemeProvider } from '~/theme';
import AppNavigator from '~/navigation/AppNavigator';

import authService from '~/services/authService';
import {
  connectSocket,
  disconnectSocket,
  joinUser,
  listenToNotifications,
} from '~/services/socket';
import { addNotification } from '~/store/notificationSlice';
import { registerForPushNotificationsAsync, setupNotificationListeners } from '~/utils/notifications';

/**
 * Main app content to handle initialization
 */
function AppContent() {
  const dispatch = useDispatch();
  const user = useSelector((state) => state.auth.user);

  React.useEffect(() => {
    // Load persisted auth session on startup
    authService.loadAuthData().catch((err) => {
      console.error('[App] Failed to load auth data:', err);
    });
  }, []);

  React.useEffect(() => {
    if (!user?._id) {
      disconnectSocket();
      return;
    }

    // Setup Socket
    connectSocket();
    joinUser(user._id);

    const unsubscribeNotifications = listenToNotifications((notification) => {
      dispatch(addNotification(notification));
    });

    // Setup Push Notifications
    registerForPushNotificationsAsync().catch((err) => {
      console.warn('[App] Push notification registration failed:', err);
    });

    return () => {
      unsubscribeNotifications();
    };
  }, [user?._id, dispatch]);

  // Handle deep linking / navigation from notifications
  React.useEffect(() => {
    const cleanup = setupNotificationListeners();
    return () => cleanup && cleanup();
  }, []);

  return <AppNavigator />;
}

/**
 * App — Root component
 */
export default function App() {
  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <Provider store={store}>
          <ThemeProvider>
            <AppContent />
          </ThemeProvider>
        </Provider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});
