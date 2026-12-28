import React from 'react';
import { View, Text, Image, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '~/hooks/useTheme';

/**
 * Avatar — Circular Instagram-style avatar with optional Story gradient ring.
 */
function Avatar({
  uri,
  name = '?',
  size = 36,
  showRing = false,
  ringColor,
  style,
}) {
  const { colors } = useTheme();
  const initial = (name || '?').trim().charAt(0).toUpperCase() || '?';
  const ringPadding = showRing ? Math.max(2, Math.round(size * 0.05)) : 0;
  const gapWidth = showRing ? Math.max(1.5, Math.round(size * 0.04)) : 0;
  const innerSize = size - (ringPadding + gapWidth) * 2;

  const avatarContent = uri ? (
    <Image
      source={{ uri }}
      style={[
        styles.image,
        {
          width: innerSize,
          height: innerSize,
          borderRadius: innerSize / 2,
          backgroundColor: colors.surfaceVariant,
        },
      ]}
    />
  ) : (
    <View
      style={[
        styles.fallback,
        {
          width: innerSize,
          height: innerSize,
          borderRadius: innerSize / 2,
          backgroundColor: colors.surfaceVariant,
          borderColor: colors.hairline,
          borderWidth: showRing ? 0 : StyleSheet.hairlineWidth,
        },
      ]}
    >
      <Text
        style={[
          styles.initial,
          {
            color: colors.textPrimary,
            fontSize: Math.max(11, Math.round(innerSize * 0.4)),
          },
        ]}
      >
        {initial}
      </Text>
    </View>
  );

  if (!showRing) {
    return <View style={[{ width: size, height: size }, style]}>{avatarContent}</View>;
  }

  if (ringColor) {
    return (
      <View
        style={[
          styles.ringContainer,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            padding: ringPadding,
            backgroundColor: ringColor,
          },
          style,
        ]}
      >
        <View
          style={{
            padding: gapWidth,
            borderRadius: (size - ringPadding * 2) / 2,
            backgroundColor: colors.background,
          }}
        >
          {avatarContent}
        </View>
      </View>
    );
  }

  return (
    <LinearGradient
      colors={colors.storyRing}
      start={{ x: 0.1, y: 0.9 }}
      end={{ x: 0.9, y: 0.1 }}
      style={[
        styles.ringContainer,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          padding: ringPadding,
        },
        style,
      ]}
    >
      <View
        style={{
          padding: gapWidth,
          borderRadius: (size - ringPadding * 2) / 2,
          backgroundColor: colors.background,
        }}
      >
        {avatarContent}
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  ringContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  image: {
    resizeMode: 'cover',
  },
  fallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  initial: {
    fontWeight: '700',
  },
});

export default Avatar;
