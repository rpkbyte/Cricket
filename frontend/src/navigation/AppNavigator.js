import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import { useTheme } from '~/hooks/useTheme';
import { SCREENS } from '~/constants';
import BottomTabs from './BottomTabs';
import NotificationScreen from '~/screens/NotificationScreen';
import TossScreen from '~/screens/TossScreen';
import LiveMatchScreen from '~/screens/LiveMatchScreen';
import UserProfileScreen from '~/screens/UserProfileScreen';
import { navigationRef } from './navigationRef';

const Stack = createStackNavigator();

/**
 * AppNavigator — Root navigation stack
 */
function AppNavigator() {
  const { colors, isDark } = useTheme();

  return (
    <NavigationContainer
      ref={navigationRef}
      theme={{
        dark: isDark,
        colors: {
          primary: colors.primary,
          background: colors.background,
          card: colors.surface,
          text: colors.textPrimary,
          border: colors.hairline,
          notification: colors.danger,
        },
      }}
    >
      <Stack.Navigator
        initialRouteName={SCREENS.MAIN_TABS}
        screenOptions={{
          headerShown: false,
          cardStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Screen name={SCREENS.MAIN_TABS} component={BottomTabs} />
        <Stack.Screen name={SCREENS.NOTIFICATIONS} component={NotificationScreen} />
        <Stack.Screen name={SCREENS.TOSS} component={TossScreen} />
        <Stack.Screen name={SCREENS.LIVE_MATCH} component={LiveMatchScreen} />
        <Stack.Screen name={SCREENS.USER_PROFILE} component={UserProfileScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

export default AppNavigator;
