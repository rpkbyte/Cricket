import React from 'react';
import { View, StyleSheet } from 'react-native';
import { useTheme } from '~/hooks/useTheme';

/**
 * Card — Flat surface container with 0.5px hairline border (zero shadow/glassmorphism).
 */
function Card({ children, elevated = false, padding = 'md', bordered = true, style }) {
  const { colors, spacing, borderRadius } = useTheme();
  const styles = React.useMemo(
    () => createStyles(colors, spacing, borderRadius, elevated, bordered),
    [colors, spacing, borderRadius, elevated, bordered]
  );

  return (
    <View style={[styles.base, styles[`padding_${padding}`], style]}>
      {children}
    </View>
  );
}

function createStyles(colors, spacing, borderRadius, elevated, bordered) {
  return StyleSheet.create({
    base: {
      backgroundColor: elevated ? colors.surfaceElevated : colors.surface,
      borderRadius: borderRadius.xl,
      borderWidth: bordered ? StyleSheet.hairlineWidth : 0,
      borderColor: colors.hairline,
      overflow: 'hidden',
    },
    padding_none: {
      padding: 0,
    },
    padding_sm: {
      padding: spacing[3],
    },
    padding_md: {
      padding: spacing[4],
    },
    padding_lg: {
      padding: spacing[5],
    },
  });
}

export default Card;
