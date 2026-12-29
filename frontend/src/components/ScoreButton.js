import React, { useRef } from 'react';
import { TouchableOpacity, Text, StyleSheet, View, Animated, Platform } from 'react-native';
import { useTheme } from '~/hooks/useTheme';
import {
  triggerErrorHaptic,
  triggerHeavyHaptic,
  triggerLightHaptic,
  triggerSuccessHaptic,
} from '~/utils/haptics';

/**
 * ScoreButton — Flat high-contrast cricket scoring key with tactile spring press.
 */
function ScoreButton({
  score,
  label,
  onPress,
  isActive = false,
  disabled = false,
  style,
  accessibilityLabel,
  accessibilityRole = 'button',
}) {
  const { colors, borderRadius, spacing } = useTheme();
  const styles = createStyles(colors, borderRadius, spacing);

  const scaleValue = useRef(new Animated.Value(1)).current;

  const buttonStyle = getButtonStyle(score, isActive, styles);
  const textStyle = getTextStyle(score, isActive, styles);

  const handlePressIn = () => {
    Animated.spring(scaleValue, {
      toValue: 0.94,
      useNativeDriver: Platform.OS !== 'web',
      speed: 55,
      bounciness: 6,
    }).start();
  };

  const handlePressOut = () => {
    Animated.spring(scaleValue, {
      toValue: 1,
      useNativeDriver: Platform.OS !== 'web',
      bounciness: 8,
    }).start();
  };

  const handlePress = () => {
    if (disabled) return;

    if (score === 'W') {
      triggerErrorHaptic();
    } else if (score === 4) {
      triggerSuccessHaptic();
    } else if (score === 6) {
      triggerHeavyHaptic();
    } else {
      triggerLightHaptic();
    }

    if (onPress) onPress(score);
  };

  return (
    <Animated.View style={[{ transform: [{ scale: scaleValue }] }, style]}>
      <TouchableOpacity
        style={[styles.base, buttonStyle, isActive && styles.active, disabled && styles.disabled]}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        onPress={handlePress}
        disabled={disabled}
        activeOpacity={0.75}
        accessibilityRole={accessibilityRole}
        accessibilityLabel={accessibilityLabel || `Score ${label ?? String(score)}`}
        accessibilityState={{ disabled }}
      >
        <Text style={[styles.text, textStyle]}>{label ?? String(score)}</Text>
        {isActive && <View style={[styles.activeDot, { backgroundColor: textStyle.color }]} />}
      </TouchableOpacity>
    </Animated.View>
  );
}

function getButtonStyle(score, isActive, styles) {
  if (isActive) return styles.active;
  switch (score) {
    case 4:
      return styles.variantFour;
    case 6:
      return styles.variantSix;
    case 'W':
      return styles.variantWicket;
    case 'WD':
    case 'NB':
    case 'LB':
    case 'B':
      return styles.variantExtra;
    default:
      return styles.variantDefault;
  }
}

function getTextStyle(score, isActive, styles) {
  if (isActive) return styles.textActive;
  switch (score) {
    case 4:
      return styles.textFour;
    case 6:
      return styles.textSix;
    case 'W':
      return styles.textWicket;
    case 'WD':
    case 'NB':
    case 'LB':
    case 'B':
      return styles.textExtra;
    default:
      return styles.textDefault;
  }
}

function createStyles(colors, borderRadius, spacing) {
  return StyleSheet.create({
    base: {
      width: '100%',
      minWidth: 64,
      height: 54,
      borderRadius: borderRadius.lg,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: colors.border,
      position: 'relative',
    },
    variantDefault: {
      backgroundColor: colors.scoreDefault,
      borderColor: colors.border,
    },
    variantFour: {
      backgroundColor: colors.scoreFour,
      borderColor: colors.scoreFourText + '40',
    },
    variantSix: {
      backgroundColor: colors.scoreSix,
      borderColor: colors.scoreSixText + '40',
    },
    variantWicket: {
      backgroundColor: colors.scoreWicket,
      borderColor: colors.scoreWicketText + '50',
    },
    variantExtra: {
      backgroundColor: colors.scoreExtra,
      borderColor: colors.border,
    },
    active: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    disabled: {
      opacity: 0.4,
    },
    text: {
      fontSize: 18,
      fontWeight: '700',
    },
    textDefault: {
      color: colors.scoreDefaultText,
    },
    textFour: {
      color: colors.scoreFourText,
    },
    textSix: {
      color: colors.scoreSixText,
    },
    textWicket: {
      color: colors.scoreWicketText,
    },
    textExtra: {
      color: colors.scoreExtraText,
    },
    textActive: {
      color: colors.textOnPrimary,
    },
    activeDot: {
      position: 'absolute',
      bottom: 5,
      width: 4,
      height: 4,
      borderRadius: 2,
    },
  });
}

export default ScoreButton;
