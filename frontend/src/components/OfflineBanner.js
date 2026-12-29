import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import NetInfo from '@react-native-community/netinfo';
import { useTheme } from '~/hooks/useTheme';

/**
 * OfflineBanner — Displays a flat non-glassy connection alert when offline.
 */
export function OfflineBanner() {
  const { isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const [isOffline, setIsOffline] = useState(() => {
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean') {
      return !navigator.onLine;
    }
    return false;
  });

  useEffect(() => {
    let mounted = true;
    let unsubscribeNetInfo = null;

    try {
      if (NetInfo && typeof NetInfo.addEventListener === 'function') {
        unsubscribeNetInfo = NetInfo.addEventListener((state) => {
          if (!mounted || !state) return;
          if (state.isConnected === false) {
            setIsOffline(true);
          } else if (state.isConnected === true) {
            setIsOffline(false);
          }
        });
      }
    } catch (err) {
      console.warn('[OfflineBanner] NetInfo listener unavailable:', err?.message);
    }

    const handleOnline = () => {
      if (mounted) setIsOffline(false);
    };
    const handleOffline = () => {
      if (mounted) setIsOffline(true);
    };

    if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('online', handleOnline);
      window.addEventListener('offline', handleOffline);
    }

    return () => {
      mounted = false;
      if (typeof unsubscribeNetInfo === 'function') {
        unsubscribeNetInfo();
      }
      if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('offline', handleOffline);
      }
    };
  }, []);

  if (!isOffline) return null;

  return (
    <View
      style={[
        styles.banner,
        {
          paddingTop: Math.max(insets.top, 8),
          backgroundColor: isDark ? '#262626' : '#C81E2E',
          borderBottomColor: isDark ? '#C81E2E' : '#A91726',
        },
      ]}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
    >
      <View style={styles.inner}>
        <View style={[styles.dot, { backgroundColor: isDark ? '#C81E2E' : 'rgba(255,255,255,0.22)' }]}>
          <Ionicons name="cloud-offline-outline" size={14} color="#FFFFFF" />
        </View>
        <Text style={styles.text} numberOfLines={2}>
          No internet connection — some live updates may pause
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    width: '100%',
    paddingBottom: 8,
    paddingHorizontal: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  inner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  dot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '600',
    flexShrink: 1,
    textAlign: 'center',
  },
});

export default OfflineBanner;
