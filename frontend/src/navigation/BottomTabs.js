import React, { useRef, useEffect } from 'react';
import { Animated, View, StyleSheet } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSelector } from 'react-redux';
import { useTheme } from '~/hooks/useTheme';
import { SCREENS } from '~/constants';
import { selectUser } from '~/store/authSlice';
import { triggerLightHaptic } from '~/utils/haptics';
import Avatar from '~/components/Avatar';

import HomeScreen from '~/screens/HomeScreen';
import HistoryScreen from '~/screens/HistoryScreen';
import QuickMatchScreen from '~/screens/QuickMatchScreen';
import LiveMatchScreen from '~/screens/LiveMatchScreen';
import ProfileScreen from '~/screens/ProfileScreen';

const Tab = createBottomTabNavigator();

/**
 * Animated icon wrapper providing Instagram-like subtle tap/focus bounce.
 */
function BounceTabIcon({ focused, children }) {
  const scale = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (focused) {
      scale.setValue(0.86);
      Animated.spring(scale, {
        toValue: 1,
        friction: 5,
        tension: 180,
        useNativeDriver: true,
      }).start();
    }
  }, [focused, scale]);

  return (
    <Animated.View style={[styles.iconBox, { transform: [{ scale }] }]}>
      {children}
    </Animated.View>
  );
}

/**
 * BottomTabs — Exact modern Instagram flat 5-tab bar (49px + safe area bottom, 0.5px hairline top border).
 */
function BottomTabs() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const user = useSelector(selectUser);

  const tabBarHeight = 49 + insets.bottom;

  return (
    <Tab.Navigator
      initialRouteName={SCREENS.HOME}
      screenListeners={{
        tabPress: () => {
          triggerLightHaptic();
        },
      }}
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarShowLabel: false,
        tabBarActiveTintColor: colors.tabIconActive,
        tabBarInactiveTintColor: colors.tabIconInactive,
        tabBarHideOnKeyboard: true,
        tabBarStyle: {
          height: tabBarHeight,
          paddingBottom: insets.bottom,
          paddingTop: 0,
          backgroundColor: colors.tabBarBg,
          borderTopWidth: StyleSheet.hairlineWidth,
          borderTopColor: colors.tabBarBorder,
          elevation: 0,
          shadowOpacity: 0,
        },
        tabBarIcon: ({ focused, color }) => {
          if (route.name === SCREENS.HOME) {
            return (
              <BounceTabIcon focused={focused}>
                <Ionicons name={focused ? 'home' : 'home-outline'} size={24} color={color} />
              </BounceTabIcon>
            );
          }

          if (route.name === SCREENS.EXPLORE) {
            return (
              <BounceTabIcon focused={focused}>
                <Ionicons name={focused ? 'search' : 'search-outline'} size={25} color={color} />
              </BounceTabIcon>
            );
          }

          if (route.name === SCREENS.CREATE) {
            return (
              <BounceTabIcon focused={focused}>
                <MaterialCommunityIcons
                  name={focused ? 'plus-box' : 'plus-box-outline'}
                  size={25}
                  color={color}
                />
              </BounceTabIcon>
            );
          }

          if (route.name === SCREENS.LIVE_TAB) {
            return (
              <BounceTabIcon focused={focused}>
                <MaterialCommunityIcons
                  name={focused ? 'movie-play' : 'movie-play-outline'}
                  size={25}
                  color={color}
                />
              </BounceTabIcon>
            );
          }

          if (route.name === SCREENS.PROFILE) {
            return (
              <BounceTabIcon focused={focused}>
                {user ? (
                  <View
                    style={[
                      styles.profileRing,
                      {
                        borderColor: focused ? colors.tabIconActive : 'transparent',
                      },
                    ]}
                  >
                    <Avatar uri={user?.avatar} name={user?.name} size={24} />
                  </View>
                ) : (
                  <Ionicons
                    name={focused ? 'person-circle' : 'person-circle-outline'}
                    size={26}
                    color={color}
                  />
                )}
              </BounceTabIcon>
            );
          }

          return null;
        },
      })}
    >
      <Tab.Screen name={SCREENS.HOME} component={HomeScreen} />
      <Tab.Screen name={SCREENS.EXPLORE} component={HistoryScreen} />
      <Tab.Screen name={SCREENS.CREATE} component={QuickMatchScreen} />
      <Tab.Screen name={SCREENS.LIVE_TAB} component={LiveMatchScreen} />
      <Tab.Screen name={SCREENS.PROFILE} component={ProfileScreen} />
    </Tab.Navigator>
  );
}

const styles = StyleSheet.create({
  iconBox: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 44,
    height: 44,
  },
  profileRing: {
    padding: 1.5,
    borderRadius: 16,
    borderWidth: 1.5,
  },
});

export default BottomTabs;
