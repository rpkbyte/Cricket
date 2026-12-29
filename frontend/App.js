import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { Provider, useDispatch, useSelector } from 'react-redux';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import store from '~/store';
import { ThemeProvider } from '~/theme';
import { useTheme } from '~/hooks/useTheme';
import AppNavigator from '~/navigation/AppNavigator';
import ErrorBoundary from '~/components/ErrorBoundary';
import { ToastProvider } from '~/components/Toast';
import OfflineBanner from '~/components/OfflineBanner';
import { DialogHost } from '~/utils/dialog';

import authService from '~/services/authService';
import {
  reconnectSocketWithAuth,
  disconnectSocket,
  joinUser,
  listenToNotifications,
} from '~/services/socket';
import { addNotification } from '~/store/notificationSlice';
import {
  registerForPushNotificationsAsync,
  setupNotificationListeners,
} from '~/utils/notifications';

/**
 * Main app content to handle auth bootstrap, socket auth lifecycle, push routing & Web SEO metadata
 */
function AppContent() {
  const dispatch = useDispatch();
  const { colors } = useTheme();
  const user = useSelector((state) => state.auth.user);
  const token = useSelector((state) => state.auth.token);
  const wasAuthenticatedRef = React.useRef(false);

  React.useEffect(() => {
    // Load persisted auth session on startup
    authService.loadAuthData().catch((err) => {
      console.error('[App] Failed to load auth data:', err);
    });
  }, []);

  React.useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined' || !document.head) {
      return;
    }

    if (document.documentElement && !document.documentElement.lang) {
      document.documentElement.lang = 'en';
    }

    if (!document.querySelector('meta[name="description"]')) {
      const descMeta = document.createElement('meta');
      descMeta.name = 'description';
      descMeta.content =
        'Cricket — Live ball-by-ball scoring, match scorecards, player profiles, and real-time cricket updates.';
      document.head.appendChild(descMeta);
    }

    if (!document.querySelector('meta[name="theme-color"]')) {
      const themeMeta = document.createElement('meta');
      themeMeta.name = 'theme-color';
      themeMeta.content = colors.background;
      document.head.appendChild(themeMeta);
    }

    if (!document.querySelector('link[rel="manifest"]')) {
      const manifestLink = document.createElement('link');
      manifestLink.rel = 'manifest';
      manifestLink.href = '/manifest.json';
      document.head.appendChild(manifestLink);
    }
  }, [colors.background]);

  React.useEffect(() => {
    if (!user?._id || !token) {
      if (wasAuthenticatedRef.current) {
        wasAuthenticatedRef.current = false;
        disconnectSocket();
      }
      return;
    }

    wasAuthenticatedRef.current = true;
    reconnectSocketWithAuth();
    joinUser(user._id);

    const unsubscribeNotifications = listenToNotifications((notification) => {
      dispatch(addNotification(notification));
    });

    if (Platform.OS !== 'web') {
      registerForPushNotificationsAsync().catch((err) => {
        console.warn('[App] Push notification registration failed:', err);
      });
    }

    return () => {
      unsubscribeNotifications();
    };
  }, [user?._id, token, dispatch]);

  // Handle deep linking / navigation from notifications
  React.useEffect(() => {
    const cleanup = setupNotificationListeners();
    return () => cleanup && cleanup();
  }, []);

  return (
    <View style={styles.root}>
      <OfflineBanner />
      <AppNavigator />
      <DialogHost />
    </View>
  );
}

/**
 * App — Root component
 */
export default function App() {
  return (
    <ErrorBoundary>
      <GestureHandlerRootView style={styles.root}>
        <SafeAreaProvider>
          <Provider store={store}>
            <ThemeProvider>
              <ToastProvider>
                <AppContent />
              </ToastProvider>
            </ThemeProvider>
          </Provider>
        </SafeAreaProvider>
      </GestureHandlerRootView>
    </ErrorBoundary>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});
