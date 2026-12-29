import React from 'react';
import { View, StyleSheet, useWindowDimensions } from 'react-native';
import { useTheme } from '~/hooks/useTheme';

const DESKTOP_BREAKPOINT = 768;

/**
 * ResponsiveShell — Centers content on Web/Tablet with subtle hairline side borders,
 * while spanning full width cleanly on mobile viewports.
 */
export function ResponsiveShell({
  children,
  maxWidth = 620,
  showSideBorders = true,
  style,
  contentStyle,
}) {
  const { width } = useWindowDimensions();
  const { colors } = useTheme();
  const isWide = width >= DESKTOP_BREAKPOINT;

  return (
    <View
      style={[
        styles.outer,
        { backgroundColor: colors.background },
        isWide && styles.outerCentered,
        style,
      ]}
    >
      <View
        style={[
          styles.inner,
          { backgroundColor: colors.background },
          isWide && { maxWidth },
          isWide &&
            showSideBorders && {
              borderLeftWidth: StyleSheet.hairlineWidth,
              borderRightWidth: StyleSheet.hairlineWidth,
              borderColor: colors.hairline,
            },
          contentStyle,
        ]}
      >
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    flex: 1,
    width: '100%',
  },
  outerCentered: {
    alignItems: 'center',
  },
  inner: {
    flex: 1,
    width: '100%',
  },
});

export default ResponsiveShell;
