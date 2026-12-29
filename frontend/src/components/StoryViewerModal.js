import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  StyleSheet,
  Animated,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Avatar from '~/components/Avatar';
import { formatRelativeTime, toHandle } from '~/utils/helpers';
import { triggerLightHaptic } from '~/utils/haptics';

const STORY_DURATION_MS = 5000;

/**
 * StoryViewerModal — Full-screen Instagram Story viewer for live/recent matches.
 * Features segmented top progress bars, tap-left/tap-right navigation, hold-to-pause, and live match CTA.
 */
function StoryViewerModal({
  visible,
  stories = [],
  initialIndex = 0,
  onClose,
  onOpenMatch,
  onToggleLike,
}) {
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const [activeIndex, setActiveIndex] = useState(initialIndex);
  const progressAnim = useRef(new Animated.Value(0)).current;
  const animRef = useRef(null);
  const isPausedRef = useRef(false);
  const pausedProgressRef = useRef(0);
  const pressInTimeRef = useRef(0);
  const activeIndexRef = useRef(activeIndex);
  const storiesLengthRef = useRef(stories.length);
  const onCloseRef = useRef(onClose);

  activeIndexRef.current = activeIndex;
  storiesLengthRef.current = stories.length;
  onCloseRef.current = onClose;

  useEffect(() => {
    if (visible) {
      setActiveIndex(Math.min(initialIndex, Math.max(0, stories.length - 1)));
    } else {
      isPausedRef.current = false;
      pausedProgressRef.current = 0;
      animRef.current?.stop();
    }
  }, [visible, initialIndex, stories.length]);

  const startProgress = useCallback(
    (fromValue = 0, durationMs = STORY_DURATION_MS) => {
      animRef.current?.stop();
      isPausedRef.current = false;
      pausedProgressRef.current = fromValue;
      progressAnim.setValue(fromValue);
      const safeDuration = Math.max(50, durationMs);

      const anim = Animated.timing(progressAnim, {
        toValue: 1,
        duration: safeDuration,
        useNativeDriver: false,
      });
      animRef.current = anim;

      anim.start(({ finished }) => {
        if (finished && !isPausedRef.current) {
          if (activeIndexRef.current < storiesLengthRef.current - 1) {
            setActiveIndex((idx) => idx + 1);
          } else {
            onCloseRef.current?.();
          }
        }
      });
    },
    [progressAnim]
  );

  useEffect(() => {
    if (!visible || stories.length === 0) {
      animRef.current?.stop();
      return undefined;
    }

    startProgress(0, STORY_DURATION_MS);

    return () => {
      animRef.current?.stop();
    };
  }, [visible, activeIndex, stories.length, startProgress]);

  const currentStory = stories[activeIndex];
  if (!visible || !currentStory) return null;

  const teamA = currentStory?.teams?.[0]?.name || 'Team A';
  const teamB = currentStory?.teams?.[1]?.name || 'Team B';
  const hostName = currentStory?.createdByUserId?.name || teamA;
  const hostAvatar = currentStory?.createdByUserId?.avatar || null;
  const isLive = currentStory?.status === 'live';
  const runs = currentStory?.score?.runs ?? 0;
  const wickets = currentStory?.score?.wickets ?? 0;
  const oversStr = `${currentStory?.score?.overs ?? 0}.${currentStory?.score?.balls ?? 0}`;
  const isLiked = Boolean(currentStory?.social?.isLiked);
  const recentBalls = Array.isArray(currentStory?.currentOver) ? currentStory.currentOver : [];

  const handlePressIn = () => {
    pressInTimeRef.current = Date.now();
    isPausedRef.current = true;
    progressAnim.stopAnimation((val) => {
      const clamped = Math.max(0, Math.min(1, Number(val) || 0));
      pausedProgressRef.current = clamped;
    });
  };

  const handlePressOut = () => {
    if (!isPausedRef.current) return;
    isPausedRef.current = false;
    const remaining = Math.max(50, (1 - pausedProgressRef.current) * STORY_DURATION_MS);
    startProgress(pausedProgressRef.current, remaining);
  };

  const goPrev = () => {
    if (Date.now() - pressInTimeRef.current >= 200) return;
    triggerLightHaptic();
    if (activeIndex > 0) {
      setActiveIndex((idx) => idx - 1);
    } else {
      startProgress(0, STORY_DURATION_MS);
    }
  };

  const goNext = () => {
    if (Date.now() - pressInTimeRef.current >= 200) return;
    triggerLightHaptic();
    if (activeIndex < stories.length - 1) {
      setActiveIndex((idx) => idx + 1);
    } else {
      onClose?.();
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent={false}
      onRequestClose={onClose}
      accessibilityViewIsModal
    >
      <View
        style={[styles.container, { paddingTop: insets.top + 8, paddingBottom: Math.max(insets.bottom, 16) }]}
      >
        {/* Segmented Progress Bars */}
        <View style={styles.progressRow}>
          {stories.map((s, idx) => {
            const widthInterpolated = progressAnim.interpolate({
              inputRange: [0, 1],
              outputRange: ['0%', '100%'],
            });
            return (
              <View key={s.matchId || s._id || idx} style={styles.progressTrack}>
                {idx < activeIndex ? (
                  <View style={[styles.progressFill, { width: '100%' }]} />
                ) : idx === activeIndex ? (
                  <Animated.View style={[styles.progressFill, { width: widthInterpolated }]} />
                ) : null}
              </View>
            );
          })}
        </View>

        {/* Story Header */}
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <Avatar uri={hostAvatar} name={hostName} size={34} />
            <View>
              <View style={styles.headerTitleRow}>
                <Text style={styles.headerUsername}>{toHandle(hostName)}</Text>
                <Text style={styles.headerTime}>
                  {formatRelativeTime(currentStory.updatedAt || currentStory.createdAt)}
                </Text>
                {isLive && (
                  <View style={styles.liveTag}>
                    <Text style={styles.liveTagText}>LIVE</Text>
                  </View>
                )}
              </View>
              <Text style={styles.headerSub}>
                {(currentStory.format || 'T20').toUpperCase()} • {currentStory.matchId}
              </Text>
            </View>
          </View>

          <TouchableOpacity
            onPress={onClose}
            style={styles.closeBtn}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            accessibilityRole="button"
            accessibilityLabel="Close story"
          >
            <Ionicons name="close" size={28} color="#FFFFFF" />
          </TouchableOpacity>
        </View>

        {/* Tap Zones + Story Card Body */}
        <View style={styles.body}>
          <View style={styles.tapZonesContainer}>
            <TouchableOpacity
              style={[styles.leftTapZone, { width: screenWidth * 0.35 }]}
              activeOpacity={1}
              onPressIn={handlePressIn}
              onPressOut={handlePressOut}
              onPress={goPrev}
              accessibilityRole="button"
              accessibilityLabel="Previous story"
            />
            <TouchableOpacity
              style={styles.rightTapZone}
              activeOpacity={1}
              onPressIn={handlePressIn}
              onPressOut={handlePressOut}
              onPress={goNext}
              accessibilityRole="button"
              accessibilityLabel="Next story"
            />
          </View>

          <View pointerEvents="none" style={styles.storyContent}>
            <Text style={styles.teamsHeadline}>
              {teamA} vs {teamB}
            </Text>

            <View style={styles.scoreSticker}>
              <Text style={styles.scoreNumber}>
                {runs}/{wickets}
              </Text>
              <Text style={styles.oversText}>
                {oversStr} / {currentStory.overs || 20} Overs
              </Text>
              {currentStory.target ? (
                <Text style={styles.targetText}>Target: {currentStory.target}</Text>
              ) : null}
            </View>

            {currentStory.current?.strikerName ? (
              <View style={styles.playersSticker}>
                <Text style={styles.playerLine}>
                  Batting: {currentStory.current.strikerName}
                  {currentStory.current.nonStrikerName ? ` & ${currentStory.current.nonStrikerName}` : ''}
                </Text>
                {currentStory.current.bowlerName ? (
                  <Text style={styles.playerLine}>Bowling: {currentStory.current.bowlerName}</Text>
                ) : null}
              </View>
            ) : null}

            {recentBalls.length > 0 && (
              <View style={styles.ballsRow}>
                {recentBalls.slice(-6).map((b, i) => (
                  <View key={`${b}-${i}`} style={styles.ballChip}>
                    <Text style={styles.ballChipText}>{String(b)}</Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        </View>

        {/* Bottom CTA Footer */}
        <View style={styles.footer}>
          <TouchableOpacity
            style={styles.watchBtn}
            onPress={() => {
              onClose?.();
              onOpenMatch?.(currentStory);
            }}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel={isLive ? 'Open live match' : 'View full scorecard'}
          >
            <Text style={styles.watchBtnText}>
              {isLive ? 'Open Live Match' : 'View Full Scorecard'}
            </Text>
            <Ionicons name="arrow-forward" size={16} color="#FFFFFF" />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.heartBtn}
            onPress={() => {
              triggerLightHaptic();
              onToggleLike?.(currentStory);
            }}
            accessibilityRole="button"
            accessibilityLabel={isLiked ? 'Unlike match' : 'Like match'}
            accessibilityState={{ selected: isLiked }}
          >
            <Ionicons
              name={isLiked ? 'heart' : 'heart-outline'}
              size={26}
              color={isLiked ? '#ED4956' : '#FFFFFF'}
            />
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 12,
    backgroundColor: '#000000',
  },
  progressRow: {
    flexDirection: 'row',
    gap: 4,
    marginBottom: 12,
  },
  progressTrack: {
    flex: 1,
    height: 2.5,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.28)',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#FFFFFF',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  headerUsername: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  headerTime: {
    color: 'rgba(255,255,255,0.65)',
    fontSize: 12.5,
  },
  liveTag: {
    backgroundColor: '#ED4956',
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 4,
  },
  liveTagText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '700',
  },
  headerSub: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 11.5,
    marginTop: 1,
  },
  closeBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  tapZonesContainer: {
    ...StyleSheet.absoluteFillObject,
    flexDirection: 'row',
    zIndex: 2,
  },
  leftTapZone: {
    height: '100%',
  },
  rightTapZone: {
    flex: 1,
    height: '100%',
  },
  storyContent: {
    alignItems: 'center',
    paddingHorizontal: 20,
    gap: 18,
  },
  teamsHeadline: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '700',
    textAlign: 'center',
  },
  scoreSticker: {
    backgroundColor: '#121212',
    borderRadius: 16,
    paddingHorizontal: 28,
    paddingVertical: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#262626',
  },
  scoreNumber: {
    color: '#FFFFFF',
    fontSize: 48,
    fontWeight: '800',
    letterSpacing: -1,
  },
  oversText: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 15,
    fontWeight: '600',
    marginTop: 4,
  },
  targetText: {
    color: '#FCAF45',
    fontSize: 13,
    fontWeight: '600',
    marginTop: 6,
  },
  playersSticker: {
    alignItems: 'center',
    gap: 4,
  },
  playerLine: {
    color: 'rgba(255,255,255,0.88)',
    fontSize: 14,
    fontWeight: '500',
  },
  ballsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  ballChip: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#121212',
    borderWidth: 1,
    borderColor: '#262626',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ballChipText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingTop: 12,
  },
  watchBtn: {
    flex: 1,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#0095F6',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  watchBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  heartBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#121212',
    borderWidth: 1,
    borderColor: '#262626',
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export default StoryViewerModal;
