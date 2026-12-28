import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSelector } from 'react-redux';
import { useNavigation } from '@react-navigation/native';
import { useTheme } from '~/hooks/useTheme';
import { SCREENS } from '~/constants';
import { triggerLightHaptic } from '~/utils/haptics';

/**
 * NotificationIcon — Instagram Heart notifications icon with #ED4956 unread badge.
 */
const NotificationIcon = ({ color }) => {
  const { colors } = useTheme();
  const navigation = useNavigation();
  const unreadCount = useSelector((state) => state.notifications.unreadCount);

  return (
    <TouchableOpacity
      style={styles.container}
      onPress={() => {
        triggerLightHaptic();
        navigation.navigate(SCREENS.NOTIFICATIONS);
      }}
      activeOpacity={0.65}
      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
      accessibilityLabel="Notifications"
    >
      <Ionicons
        name={unreadCount > 0 ? 'heart' : 'heart-outline'}
        size={25}
        color={color || colors.textPrimary}
      />
      {unreadCount > 0 && (
        <View style={[styles.badge, { backgroundColor: colors.danger, borderColor: colors.background }]}>
          <Text style={styles.badgeText}>{unreadCount > 9 ? '9+' : unreadCount}</Text>
        </View>
      )}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  container: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  badge: {
    position: 'absolute',
    top: 2,
    right: 0,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
    borderWidth: 1.5,
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '700',
    textAlign: 'center',
  },
});

export default NotificationIcon;
