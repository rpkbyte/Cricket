import React, {
  createContext,
  useContext,
  useState,
  useRef,
  useEffect,
  useCallback,
  useMemo,
} from 'react';
import {
  View,
  Text,
  Animated,
  TouchableOpacity,
  StyleSheet,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '~/hooks/useTheme';

const ToastContext = createContext({
  showToast: () => {},
  hideToast: () => {},
});

let imperativeShowToast = null;
let pendingToast = null;

/**
 * Imperative toast trigger callable outside React components.
 * @param {string} message
 * @param {'info'|'success'|'error'} [type='info']
 * @param {number} [duration=2600]
 */
export function showToast(message, type = 'info', duration = 2600) {
  if (!message) return;
  if (typeof imperativeShowToast === 'function') {
    imperativeShowToast(message, type, duration);
  } else {
    pendingToast = { message, type, duration };
  }
}

export function useToast() {
  return useContext(ToastContext);
}

const USE_NATIVE_DRIVER = Platform.OS !== 'web';

/**
 * ToastProvider — Mount near app root to display slide-in Instagram-style feedback pills.
 */
export function ToastProvider({ children }) {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const [toast, setToast] = useState(null);

  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(18)).current;
  const timerRef = useRef(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const hideToast = useCallback(() => {
    clearTimer();
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 0,
        duration: 160,
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
      Animated.timing(translateY, {
        toValue: 18,
        duration: 160,
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
    ]).start(({ finished }) => {
      if (finished) {
        setToast(null);
      }
    });
  }, [clearTimer, opacity, translateY]);

  const triggerToast = useCallback(
    (message, type = 'info', duration = 2600) => {
      if (!message) return;
      clearTimer();

      const safeType = type === 'success' || type === 'error' ? type : 'info';
      setToast({ id: Date.now(), message: String(message), type: safeType });

      opacity.setValue(0);
      translateY.setValue(18);
      Animated.parallel([
        Animated.timing(opacity, {
          toValue: 1,
          duration: 200,
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.spring(translateY, {
          toValue: 0,
          friction: 8,
          tension: 120,
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ]).start();

      timerRef.current = setTimeout(() => {
        hideToast();
      }, Math.max(1200, Number(duration) || 2600));
    },
    [clearTimer, hideToast, opacity, translateY]
  );

  useEffect(() => {
    imperativeShowToast = triggerToast;
    if (pendingToast) {
      const { message, type, duration } = pendingToast;
      pendingToast = null;
      triggerToast(message, type, duration);
    }
    return () => {
      imperativeShowToast = null;
      clearTimer();
    };
  }, [triggerToast, clearTimer]);

  const contextValue = useMemo(
    () => ({
      showToast: triggerToast,
      hideToast,
    }),
    [triggerToast, hideToast]
  );

  const pillColors = useMemo(() => {
    const type = toast?.type || 'info';
    if (type === 'success') {
      return {
        bg: isDark ? '#162F1E' : '#1A7F37',
        border: isDark ? '#255233' : '#1A7F37',
        icon: isDark ? '#34C759' : '#FFFFFF',
        iconName: 'checkmark-circle',
        text: '#FFFFFF',
      };
    }
    if (type === 'error') {
      return {
        bg: '#C81E2E',
        border: '#C81E2E',
        icon: '#FFFFFF',
        iconName: 'alert-circle',
        text: '#FFFFFF',
      };
    }
    return {
      bg: isDark ? '#262626' : '#1C1C1E',
      border: isDark ? colors.border : '#1C1C1E',
      icon: colors.primary,
      iconName: 'information-circle',
      text: '#FFFFFF',
    };
  }, [toast?.type, isDark, colors.border, colors.primary]);

  return (
    <ToastContext.Provider value={contextValue}>
      <View style={styles.root}>
        {children}

        {toast ? (
          <View
            style={[styles.overlay, { bottom: Math.max(insets.bottom, 8) + 58 }]}
            pointerEvents="box-none"
          >
            <Animated.View
              style={[
                styles.animatedWrap,
                {
                  opacity,
                  transform: [{ translateY }],
                },
              ]}
              accessibilityLiveRegion="polite"
              accessibilityRole="alert"
            >
              <TouchableOpacity
                activeOpacity={0.9}
                onPress={hideToast}
                style={[
                  styles.pill,
                  {
                    backgroundColor: pillColors.bg,
                    borderColor: pillColors.border,
                  },
                ]}
              >
                <Ionicons
                  name={pillColors.iconName}
                  size={18}
                  color={pillColors.icon}
                  style={styles.icon}
                />
                <Text style={[styles.message, { color: pillColors.text }]} numberOfLines={3}>
                  {toast.message}
                </Text>
              </TouchableOpacity>
            </Animated.View>
          </View>
        ) : null}
      </View>
    </ToastContext.Provider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  overlay: {
    position: 'absolute',
    left: 16,
    right: 16,
    alignItems: 'center',
    zIndex: 9999,
  },
  animatedWrap: {
    width: '100%',
    maxWidth: 420,
    alignItems: 'center',
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
  },
  icon: {
    marginRight: 9,
  },
  message: {
    flexShrink: 1,
    fontSize: 13.5,
    fontWeight: '600',
    lineHeight: 18,
  },
});

export default ToastProvider;
