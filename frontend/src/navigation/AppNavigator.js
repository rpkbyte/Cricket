import React, { useCallback, useMemo } from 'react';
import { Platform } from 'react-native';
import { NavigationContainer, DefaultTheme, DarkTheme } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import * as Linking from 'expo-linking';
import { useTheme } from '~/hooks/useTheme';
import { SCREENS } from '~/constants';
import BottomTabs from './BottomTabs';
import NotificationScreen from '~/screens/NotificationScreen';
import TossScreen from '~/screens/TossScreen';
import LiveMatchScreen from '~/screens/LiveMatchScreen';
import UserProfileScreen from '~/screens/UserProfileScreen';
import SettingsScreen from '~/screens/SettingsScreen';
import PrivacySecurityScreen from '~/screens/PrivacySecurityScreen';
import HelpSupportScreen from '~/screens/HelpSupportScreen';
import AdminModerationScreen from '~/screens/AdminModerationScreen';
import OnboardingScreen from '~/screens/OnboardingScreen';
import { navigationRef } from './navigationRef';

const Stack = createStackNavigator();

const LINKING_CONFIG = {
  prefixes: [Linking.createURL('/'), 'cricket-app://'],
  config: {
    initialRouteName: SCREENS.MAIN_TABS,
    screens: {
      [SCREENS.MAIN_TABS]: {
        initialRouteName: SCREENS.HOME,
        screens: {
          [SCREENS.HOME]: '',
          [SCREENS.EXPLORE]: 'explore',
          [SCREENS.CREATE]: 'create',
          [SCREENS.LIVE_TAB]: 'live',
          [SCREENS.PROFILE]: 'profile',
        },
      },
      [SCREENS.NOTIFICATIONS]: 'notifications',
      [SCREENS.TOSS]: 'toss/:matchId',
      [SCREENS.LIVE_MATCH]: 'match/:matchId',
      [SCREENS.USER_PROFILE]: 'user/:userId',
      [SCREENS.SETTINGS]: 'settings',
      [SCREENS.PRIVACY_SECURITY]: 'privacy',
      [SCREENS.HELP_SUPPORT]: 'help',
      [SCREENS.ADMIN_MODERATION]: 'admin/moderation',
      [SCREENS.ONBOARDING]: 'onboarding',
    },
  },
};

/**
 * AppNavigator — Root navigation stack with deep linking & Web focus cleanup
 */
function AppNavigator() {
  const { colors, isDark } = useTheme();

  const navTheme = useMemo(() => {
    const baseTheme = isDark ? DarkTheme : DefaultTheme;
    return {
      ...baseTheme,
      dark: isDark,
      colors: {
        ...baseTheme.colors,
        primary: colors.primary,
        background: colors.background,
        card: colors.surface,
        text: colors.textPrimary,
        border: colors.hairline,
        notification: colors.danger,
      },
    };
  }, [isDark, colors]);

  const documentTitleConfig = useMemo(
    () => ({
      formatter: (options, route) => {
        const title = options?.title || route?.name;
        return title ? `${title} | Cricket` : 'Cricket';
      },
    }),
    []
  );

  // Blur retained focus on Web route transitions so aria-hidden inactive screens never trap focus
  const handleStateChange = useCallback(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const activeEl = document.activeElement;
      if (activeEl && activeEl !== document.body && typeof activeEl.blur === 'function') {
        activeEl.blur();
      }
    }
  }, []);

  return (
    <NavigationContainer
      ref={navigationRef}
      linking={LINKING_CONFIG}
      documentTitle={documentTitleConfig}
      onStateChange={handleStateChange}
      theme={navTheme}
    >
      <Stack.Navigator
        initialRouteName={SCREENS.MAIN_TABS}
        screenOptions={{
          headerShown: false,
          cardStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Screen name={SCREENS.MAIN_TABS} component={BottomTabs} />
        <Stack.Screen
          name={SCREENS.NOTIFICATIONS}
          component={NotificationScreen}
          options={{ title: 'Notifications' }}
        />
        <Stack.Screen
          name={SCREENS.TOSS}
          component={TossScreen}
          options={{ title: 'Match Toss' }}
        />
        <Stack.Screen
          name={SCREENS.LIVE_MATCH}
          component={LiveMatchScreen}
          options={{ title: 'Live Match' }}
        />
        <Stack.Screen
          name={SCREENS.USER_PROFILE}
          component={UserProfileScreen}
          options={{ title: 'Player Profile' }}
        />
        <Stack.Screen
          name={SCREENS.SETTINGS}
          component={SettingsScreen}
          options={{ title: 'Settings' }}
        />
        <Stack.Screen
          name={SCREENS.PRIVACY_SECURITY}
          component={PrivacySecurityScreen}
          options={{ title: 'Privacy & Security' }}
        />
        <Stack.Screen
          name={SCREENS.HELP_SUPPORT}
          component={HelpSupportScreen}
          options={{ title: 'Help & Support' }}
        />
        <Stack.Screen
          name={SCREENS.ADMIN_MODERATION}
          component={AdminModerationScreen}
          options={{ title: 'Moderation' }}
        />
        <Stack.Screen
          name={SCREENS.ONBOARDING}
          component={OnboardingScreen}
          options={{ title: 'Welcome' }}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

export default AppNavigator;
