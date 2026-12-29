import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Platform,
  Appearance,
  DevSettings,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { lightColors, darkColors } from '~/theme/colors';

/**
 * ErrorBoundary — Root crash guard displaying a flat Instagram-style recovery screen.
 */
export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
    };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('[ErrorBoundary] Uncaught render error:', error, errorInfo);
    if (typeof this.props.onError === 'function') {
      try {
        this.props.onError(error, errorInfo);
      } catch (e) {}
    }
  }

  handleReload = () => {
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.reload) {
      window.location.reload();
      return;
    }

    if (typeof this.props.onReset === 'function') {
      this.props.onReset();
    }

    try {
      if (DevSettings && typeof DevSettings.reload === 'function') {
        DevSettings.reload();
        return;
      }
    } catch (e) {
      // Fall through to local boundary state reset
    }

    this.setState({ hasError: false, error: null });
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const isDark = Appearance.getColorScheme() === 'dark';
    const colors = isDark ? darkColors : lightColors;

    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <View style={styles.card}>
          <View
            style={[
              styles.iconCircle,
              {
                borderColor: colors.hairline,
                backgroundColor: colors.surfaceElevated,
              },
            ]}
          >
            <Ionicons name="alert-circle-outline" size={34} color={colors.textPrimary} />
          </View>

          <Text style={[styles.title, { color: colors.textPrimary }]}>
            Something went wrong
          </Text>

          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            An unexpected error interrupted this screen. Reload the app to continue.
          </Text>

          {__DEV__ && this.state.error?.message ? (
            <View
              style={[
                styles.devBox,
                {
                  backgroundColor: colors.surfaceElevated,
                  borderColor: colors.hairline,
                },
              ]}
            >
              <Text style={[styles.devText, { color: colors.danger }]} numberOfLines={4}>
                {this.state.error.message}
              </Text>
            </View>
          ) : null}

          <TouchableOpacity
            style={[styles.reloadBtn, { backgroundColor: colors.primary }]}
            onPress={this.handleReload}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="Reload App"
          >
            <Ionicons name="refresh" size={16} color={colors.textOnPrimary} style={styles.btnIcon} />
            <Text style={[styles.reloadBtnText, { color: colors.textOnPrimary }]}>
              Reload App
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    alignItems: 'center',
  },
  iconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: -0.3,
    textAlign: 'center',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    marginBottom: 22,
  },
  devBox: {
    width: '100%',
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 10,
    marginBottom: 18,
  },
  devText: {
    fontSize: 12,
    lineHeight: 16,
    textAlign: 'center',
  },
  reloadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 44,
    paddingHorizontal: 24,
    borderRadius: 8,
    minWidth: 168,
  },
  btnIcon: {
    marginRight: 8,
  },
  reloadBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
});

export default ErrorBoundary;
