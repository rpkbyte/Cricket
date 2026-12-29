import React, { useEffect, useRef, useMemo } from 'react';
import {
  View,
  Text,
  Animated,
  StyleSheet,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '~/hooks/useTheme';
import Button from '~/components/Button';

/**
 * SkeletonBox — Theme-aware shimmer placeholder block.
 * Animated opacity runs on native only to avoid React Native Web nativeDriver warnings.
 */
export function SkeletonBox({
  width = '100%',
  height = 16,
  borderRadius,
  style,
}) {
  const { colors, borderRadius: themeRadius } = useTheme();
  const opacity = useRef(new Animated.Value(0.65)).current;

  useEffect(() => {
    if (Platform.OS === 'web') {
      return undefined;
    }

    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 1,
          duration: 750,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0.45,
          duration: 750,
          useNativeDriver: true,
        }),
      ])
    );

    loop.start();
    return () => {
      loop.stop();
    };
  }, [opacity]);

  const resolvedRadius = borderRadius !== undefined ? borderRadius : themeRadius.sm;

  return (
    <Animated.View
      style={[
        {
          width,
          height,
          borderRadius: resolvedRadius,
          backgroundColor: colors.chipBg,
          opacity: Platform.OS === 'web' ? 0.75 : opacity,
        },
        style,
      ]}
    />
  );
}

/**
 * FeedSkeleton — Instagram-style match feed card loading placeholders.
 */
export function FeedSkeleton({ count = 2, style }) {
  const { colors } = useTheme();
  const items = useMemo(() => Array.from({ length: Math.max(1, count) }, (_, idx) => idx), [count]);

  return (
    <View style={style}>
      {items.map((idx) => (
        <View
          key={idx}
          style={[
            styles.feedCard,
            {
              backgroundColor: colors.background,
              borderBottomColor: colors.hairline,
            },
          ]}
        >
          <View style={styles.feedHeader}>
            <SkeletonBox width={34} height={34} borderRadius={17} />
            <View style={styles.feedHeaderText}>
              <SkeletonBox width={124} height={12} />
              <SkeletonBox width={82} height={10} style={styles.mt6} />
            </View>
            <SkeletonBox width={20} height={12} />
          </View>

          <View
            style={[
              styles.feedPoster,
              {
                backgroundColor: colors.surfaceElevated,
                borderColor: colors.hairline,
              },
            ]}
          >
            <View style={styles.posterTop}>
              <SkeletonBox width={68} height={18} borderRadius={6} />
              <SkeletonBox width={54} height={12} />
            </View>
            <View style={styles.posterScoreRow}>
              <View style={styles.posterTeam}>
                <SkeletonBox width={40} height={40} borderRadius={20} />
                <SkeletonBox width={64} height={12} style={styles.mt8} />
                <SkeletonBox width={52} height={18} style={styles.mt6} />
              </View>
              <SkeletonBox width={24} height={14} />
              <View style={styles.posterTeam}>
                <SkeletonBox width={40} height={40} borderRadius={20} />
                <SkeletonBox width={64} height={12} style={styles.mt8} />
                <SkeletonBox width={52} height={18} style={styles.mt6} />
              </View>
            </View>
          </View>

          <View style={styles.feedActions}>
            <SkeletonBox width={24} height={24} borderRadius={12} />
            <SkeletonBox width={24} height={24} borderRadius={12} />
            <SkeletonBox width={24} height={24} borderRadius={12} />
          </View>
          <SkeletonBox width="72%" height={12} style={styles.feedCaption} />
          <SkeletonBox width="45%" height={11} style={styles.feedSubCaption} />
        </View>
      ))}
    </View>
  );
}

/**
 * GridSkeleton — 3-column Instagram profile/explore grid placeholder.
 */
export function GridSkeleton({ count = 9, style }) {
  const tiles = useMemo(() => Array.from({ length: Math.max(3, count) }, (_, idx) => idx), [count]);

  return (
    <View style={[styles.gridContainer, style]}>
      {tiles.map((idx) => (
        <View key={idx} style={styles.gridTileWrap}>
          <SkeletonBox width="100%" height="100%" borderRadius={0} />
        </View>
      ))}
    </View>
  );
}

/**
 * ProfileSkeleton — Instagram profile header + bio + highlights + grid skeleton.
 */
export function ProfileSkeleton({ style }) {
  const { colors } = useTheme();

  return (
    <View style={[styles.profileRoot, { backgroundColor: colors.background }, style]}>
      <View style={styles.profileTopRow}>
        <SkeletonBox width={84} height={84} borderRadius={42} />
        <View style={styles.profileStatsRow}>
          {[0, 1, 2].map((col) => (
            <View key={col} style={styles.profileStatCol}>
              <SkeletonBox width={36} height={18} />
              <SkeletonBox width={48} height={11} style={styles.mt6} />
            </View>
          ))}
        </View>
      </View>

      <View style={styles.profileBio}>
        <SkeletonBox width={140} height={14} />
        <SkeletonBox width="76%" height={12} style={styles.mt8} />
        <SkeletonBox width="52%" height={12} style={styles.mt6} />
      </View>

      <View style={styles.profileButtons}>
        <SkeletonBox width="48%" height={34} borderRadius={8} />
        <SkeletonBox width="48%" height={34} borderRadius={8} />
      </View>

      <View style={styles.highlightsRow}>
        {[0, 1, 2, 3].map((item) => (
          <View key={item} style={styles.highlightItem}>
            <SkeletonBox width={60} height={60} borderRadius={30} />
            <SkeletonBox width={44} height={10} style={styles.mt6} />
          </View>
        ))}
      </View>

      <View style={[styles.profileDivider, { borderTopColor: colors.hairline }]}>
        <GridSkeleton count={6} />
      </View>
    </View>
  );
}

/**
 * StateBlock — Shared flat centered layout for Empty, Error, and Restricted states.
 */
function StateBlock({
  icon,
  iconColor,
  title,
  message,
  actionLabel,
  onAction,
  actionVariant = 'secondary',
  style,
}) {
  const { colors } = useTheme();

  return (
    <View style={[styles.stateContainer, style]}>
      <View
        style={[
          styles.stateIconCircle,
          {
            backgroundColor: colors.surfaceElevated,
            borderColor: colors.hairline,
          },
        ]}
      >
        <Ionicons name={icon} size={30} color={iconColor || colors.textPrimary} />
      </View>

      {title ? (
        <Text style={[styles.stateTitle, { color: colors.textPrimary }]}>{title}</Text>
      ) : null}

      {message ? (
        <Text style={[styles.stateMessage, { color: colors.textSecondary }]}>{message}</Text>
      ) : null}

      {actionLabel && onAction ? (
        <Button
          title={actionLabel}
          onPress={onAction}
          variant={actionVariant}
          size="sm"
          style={styles.stateButton}
        />
      ) : null}
    </View>
  );
}

export function ErrorState({
  title = 'Unable to load',
  message = 'Something went wrong while loading this view. Please try again.',
  retryLabel = 'Try Again',
  onRetry,
  icon = 'alert-circle-outline',
  style,
}) {
  const { colors } = useTheme();
  return (
    <StateBlock
      icon={icon}
      iconColor={colors.danger}
      title={title}
      message={message}
      actionLabel={onRetry ? retryLabel : undefined}
      onAction={onRetry}
      actionVariant="primary"
      style={style}
    />
  );
}

export function EmptyState({
  icon = 'trophy-outline',
  title = 'Nothing here yet',
  message,
  actionLabel,
  onAction,
  style,
}) {
  return (
    <StateBlock
      icon={icon}
      title={title}
      message={message}
      actionLabel={actionLabel}
      onAction={onAction}
      actionVariant="secondary"
      style={style}
    />
  );
}

export function RestrictedState({
  icon = 'lock-closed-outline',
  title = 'This account is private',
  message = 'Follow this player to see their matches, stats, and activity.',
  actionLabel,
  onAction,
  style,
}) {
  return (
    <StateBlock
      icon={icon}
      title={title}
      message={message}
      actionLabel={actionLabel}
      onAction={onAction}
      actionVariant="primary"
      style={style}
    />
  );
}

const styles = StyleSheet.create({
  mt6: {
    marginTop: 6,
  },
  mt8: {
    marginTop: 8,
  },
  feedCard: {
    paddingBottom: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  feedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  feedHeaderText: {
    flex: 1,
    marginLeft: 10,
  },
  feedPoster: {
    marginHorizontal: 14,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
  },
  posterTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 18,
  },
  posterScoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingVertical: 10,
  },
  posterTeam: {
    alignItems: 'center',
  },
  feedActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 14,
    paddingTop: 12,
  },
  feedCaption: {
    marginHorizontal: 14,
    marginTop: 10,
  },
  feedSubCaption: {
    marginHorizontal: 14,
    marginTop: 6,
  },
  gridContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 1.5,
  },
  gridTileWrap: {
    width: '33%',
    aspectRatio: 0.78,
  },
  profileRoot: {
    flex: 1,
  },
  profileTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 14,
  },
  profileStatsRow: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginLeft: 18,
  },
  profileStatCol: {
    alignItems: 'center',
  },
  profileBio: {
    paddingHorizontal: 16,
    paddingTop: 14,
  },
  profileButtons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 14,
  },
  highlightsRow: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingVertical: 16,
    gap: 14,
  },
  highlightItem: {
    alignItems: 'center',
  },
  profileDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  stateContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    paddingVertical: 44,
  },
  stateIconCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  stateTitle: {
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: -0.2,
    textAlign: 'center',
    marginBottom: 6,
  },
  stateMessage: {
    fontSize: 13.5,
    lineHeight: 19,
    textAlign: 'center',
    maxWidth: 320,
  },
  stateButton: {
    marginTop: 16,
    minWidth: 128,
  },
});

export default {
  SkeletonBox,
  FeedSkeleton,
  GridSkeleton,
  ProfileSkeleton,
  ErrorState,
  EmptyState,
  RestrictedState,
};
