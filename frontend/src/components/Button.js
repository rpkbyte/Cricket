import React from 'react';
import { TouchableOpacity, Text, ActivityIndicator, StyleSheet, View } from 'react-native';
import { useTheme } from '~/hooks/useTheme';

/**
 * Button — Flat Instagram-style button (zero neon shadows/glow).
 */
function Button({
  title,
  onPress,
  variant = 'primary',
  size = 'md',
  disabled = false,
  loading = false,
  style,
  textStyle,
  leftIcon,
  rightIcon,
}) {
  const { colors, borderRadius, spacing } = useTheme();

  const styles = React.useMemo(
    () => createStyles(colors, borderRadius, spacing),
    [colors, borderRadius, spacing]
  );

  const isDisabled = disabled || loading;

  return (
    <TouchableOpacity
      style={[
        styles.base,
        styles[`size_${size}`],
        styles[`variant_${variant}`],
        isDisabled && styles.disabled,
        style,
      ]}
      onPress={onPress}
      disabled={isDisabled}
      activeOpacity={0.75}
    >
      {loading ? (
        <ActivityIndicator size="small" color={getSpinnerColor(variant, colors)} />
      ) : (
        <View style={styles.content}>
          {leftIcon && <View style={styles.iconLeft}>{leftIcon}</View>}
          <Text
            style={[
              styles.text,
              styles[`text_${size}`],
              styles[`text_${variant}`],
              isDisabled && styles.textDisabled,
              textStyle,
            ]}
            numberOfLines={1}
          >
            {title}
          </Text>
          {rightIcon && <View style={styles.iconRight}>{rightIcon}</View>}
        </View>
      )}
    </TouchableOpacity>
  );
}

function getSpinnerColor(variant, colors) {
  switch (variant) {
    case 'primary':
      return colors.textOnPrimary;
    case 'danger':
      return colors.textOnDanger;
    case 'secondary':
    case 'outline':
    case 'ghost':
      return colors.textPrimary;
    default:
      return colors.textOnPrimary;
  }
}

function createStyles(colors, borderRadius, spacing) {
  return StyleSheet.create({
    base: {
      borderRadius: borderRadius.md,
      alignItems: 'center',
      justifyContent: 'center',
      flexDirection: 'row',
      borderWidth: 0,
    },
    content: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
    },
    iconLeft: {
      marginRight: spacing[2],
    },
    iconRight: {
      marginLeft: spacing[2],
    },

    size_sm: {
      paddingVertical: 6,
      paddingHorizontal: 14,
      minHeight: 34,
    },
    size_md: {
      paddingVertical: 10,
      paddingHorizontal: 18,
      minHeight: 42,
    },
    size_lg: {
      paddingVertical: 13,
      paddingHorizontal: 24,
      minHeight: 48,
    },

    variant_primary: {
      backgroundColor: colors.primary,
    },
    variant_secondary: {
      backgroundColor: colors.chipBg,
    },
    variant_outline: {
      backgroundColor: 'transparent',
      borderWidth: 1,
      borderColor: colors.border,
    },
    variant_danger: {
      backgroundColor: colors.danger,
    },
    variant_ghost: {
      backgroundColor: 'transparent',
    },

    disabled: {
      opacity: 0.45,
    },

    text: {
      fontWeight: '600',
      letterSpacing: 0,
    },
    text_sm: {
      fontSize: 13,
    },
    text_md: {
      fontSize: 14,
    },
    text_lg: {
      fontSize: 15,
    },

    text_primary: {
      color: colors.textOnPrimary,
    },
    text_secondary: {
      color: colors.chipText,
    },
    text_outline: {
      color: colors.textPrimary,
    },
    text_danger: {
      color: colors.textOnDanger,
    },
    text_ghost: {
      color: colors.primary,
    },
    textDisabled: {
      opacity: 0.75,
    },
  });
}

export default Button;
