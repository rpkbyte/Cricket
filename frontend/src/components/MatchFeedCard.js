import React, { useRef, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  TouchableWithoutFeedback,
  StyleSheet,
  Animated,
  Share,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '~/hooks/useTheme';
import Avatar from '~/components/Avatar';
import { showToast } from '~/components/Toast';
import { formatCompactCount, formatRelativeTime, toHandle } from '~/utils/helpers';
import { triggerLightHaptic, triggerMediumHaptic } from '~/utils/haptics';

/**
 * MatchFeedCard — Edge-to-edge modern Instagram feed post for a cricket match.
 * Supports double-tap heart burst, like/comment/share/bookmark actions, and Story ring on live matches.
 */
function MatchFeedCard({
  match,
  onPressMatch,
  onPressHost,
  onToggleLike,
  onToggleBookmark,
  onOpenComments,
  onOpenOptions,
  onPressStory,
}) {
  const { colors } = useTheme();
  const styles = React.useMemo(() => createStyles(colors), [colors]);

  const lastTapRef = useRef(0);
  const singleTapTimerRef = useRef(null);
  const heartScale = useRef(new Animated.Value(0)).current;
  const heartOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    return () => {
      if (singleTapTimerRef.current) {
        clearTimeout(singleTapTimerRef.current);
        singleTapTimerRef.current = null;
      }
    };
  }, []);

  const isLive = match?.status === 'live';
  const isBreak =
    match?.status === 'break' ||
    (match?.status === 'completed' && (match?.innings === 1 || !match?.innings));
  const isCompleted = match?.status === 'completed' && !isBreak;

  const teamA = match?.teams?.[0]?.name || 'Team A';
  const teamB = match?.teams?.[1]?.name || 'Team B';
  const hostName = match?.createdByUserId?.name || teamA;
  const hostAvatar = match?.createdByUserId?.avatar || null;
  const hostId = match?.createdByUserId?._id || match?.createdByUserId || null;

  const social = match?.social || {};
  const likesCount = social.likesCount ?? 0;
  const commentsCount = social.commentsCount ?? 0;
  const isLiked = Boolean(social.isLiked);
  const isBookmarked = Boolean(social.isBookmarked);

  const showScore = isLive || isBreak || isCompleted;
  const runs = match?.score?.runs ?? 0;
  const wickets = match?.score?.wickets ?? 0;
  const oversStr = `${match?.score?.overs ?? 0}.${match?.score?.balls ?? 0}`;
  const currentOver = Array.isArray(match?.currentOver) ? match.currentOver.slice(-6) : [];

  const initials = (name) => (name || '?').trim().substring(0, 2).toUpperCase();

  const triggerHeartBurst = () => {
    const useNativeDriver = Platform.OS !== 'web';
    heartScale.setValue(0.3);
    heartOpacity.setValue(1);
    Animated.sequence([
      Animated.spring(heartScale, {
        toValue: 1.18,
        friction: 4,
        tension: 160,
        useNativeDriver,
      }),
      Animated.delay(220),
      Animated.timing(heartOpacity, {
        toValue: 0,
        duration: 240,
        useNativeDriver,
      }),
    ]).start();
  };

  const handleMediaPress = () => {
    const now = Date.now();
    if (now - lastTapRef.current < 280) {
      if (singleTapTimerRef.current) {
        clearTimeout(singleTapTimerRef.current);
        singleTapTimerRef.current = null;
      }
      lastTapRef.current = 0;
      triggerMediumHaptic();
      triggerHeartBurst();
      if (!isLiked && onToggleLike) {
        onToggleLike(match);
      }
      return;
    }

    lastTapRef.current = now;
    if (singleTapTimerRef.current) {
      clearTimeout(singleTapTimerRef.current);
    }
    singleTapTimerRef.current = setTimeout(() => {
      singleTapTimerRef.current = null;
      onPressMatch?.(match);
    }, 260);
  };

  const handleShare = async () => {
    triggerLightHaptic();
    const scoreText = showScore ? ` (${runs}/${wickets} in ${oversStr} Ov)` : '';
    const message = `${teamA} vs ${teamB}${scoreText} — Watch live on Cricket (${match?.matchId})`;

    if (Platform.OS === 'web') {
      const matchUrl =
        typeof window !== 'undefined' && window.location?.origin
          ? `${window.location.origin}/match/${match?.matchId || ''}`
          : '';
      try {
        if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
          await navigator.share({
            title: `${teamA} vs ${teamB}`,
            text: message,
            url: matchUrl || undefined,
          });
          return;
        }
      } catch (err) {
        if (err?.name === 'AbortError') return;
      }

      try {
        if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(matchUrl || message);
          showToast('Match link copied to clipboard', 'success');
          return;
        }
      } catch (e) {}
      showToast('Could not copy match link', 'error');
      return;
    }

    try {
      await Share.share({ message });
    } catch (e) {}
  };

  const getBallPillStyle = (ball) => {
    const upper = String(ball).trim().toUpperCase();
    if (upper === 'W') {
      return { bg: colors.scoreWicket, text: colors.scoreWicketText };
    }
    if (upper === '4') {
      return { bg: colors.scoreFour, text: colors.scoreFourText };
    }
    if (upper === '6') {
      return { bg: colors.scoreSix, text: colors.scoreSixText };
    }
    return { bg: colors.chipBg, text: colors.textPrimary };
  };

  const statusText = isLive
    ? 'LIVE'
    : isBreak
      ? 'BREAK'
      : isCompleted
        ? 'FINAL'
        : 'UPCOMING';

  const statusColor = isLive
    ? '#FFFFFF'
    : isBreak
      ? colors.scoreSixText || colors.warning
      : isCompleted
        ? colors.textSecondary
        : colors.textLink || colors.primary;

  const badgeDangerBg = colors.badgeDangerBg || colors.danger;
  const actionLinkColor = colors.primaryContainerText || colors.textLink || colors.primary;

  const captionSummary = isLive
    ? `${teamA} vs ${teamB} is live now — ${runs}/${wickets} (${oversStr} Ov).`
    : isBreak
      ? `${teamA} vs ${teamB} at innings break (${runs}/${wickets}).`
      : isCompleted
        ? `${teamA} vs ${teamB} completed — final ${runs}/${wickets} in ${oversStr} overs.`
        : `${teamA} vs ${teamB} scheduled (${(match?.format || 'T20').toUpperCase()} • ${match?.overs || 20} Ov).`;

  return (
    <View style={styles.container}>
      {/* Post Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.headerLeft}
          activeOpacity={0.75}
          accessibilityRole="button"
          accessibilityLabel={
            isLive && onPressStory
              ? `Watch live story for ${teamA} versus ${teamB}`
              : `View ${hostName} profile`
          }
          onPress={() => {
            if (isLive && onPressStory) {
              onPressStory(match);
            } else if (hostId && onPressHost) {
              onPressHost(hostId, hostName, hostAvatar);
            } else {
              onPressMatch?.(match);
            }
          }}
        >
          <Avatar uri={hostAvatar} name={hostName} size={34} showRing={isLive} />
          <View style={styles.headerTextCol}>
            <View style={styles.handleRow}>
              <Text style={styles.username} numberOfLines={1}>
                {toHandle(hostName)}
              </Text>
              {isLive && <View style={[styles.liveInlineDot, { backgroundColor: badgeDangerBg }]} />}
            </View>
            <Text style={styles.subline} numberOfLines={1}>
              {(match?.format || 'T20').toUpperCase()} • {match?.overs || 20} Overs
            </Text>
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.moreBtn}
          onPress={() => {
            triggerLightHaptic();
            onOpenOptions?.(match);
          }}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          accessibilityRole="button"
          accessibilityLabel="Match options"
        >
          <Ionicons name="ellipsis-horizontal" size={20} color={colors.textPrimary} />
        </TouchableOpacity>
      </View>

      {/* Edge-to-Edge Match Media Canvas (double-tap for heart) */}
      <View style={styles.mediaCanvas}>
        <TouchableWithoutFeedback
          onPress={handleMediaPress}
          accessible
          accessibilityRole="button"
          accessibilityLabel={`${teamA} versus ${teamB}${showScore ? `, ${runs} for ${wickets} in ${oversStr} overs` : ''}. Double tap to like or tap to view scoreboard`}
        >
          <View>
            <View style={styles.mediaTopRow}>
              <View
                style={[
                  styles.statusBadge,
                  isLive
                    ? { backgroundColor: badgeDangerBg, borderColor: badgeDangerBg }
                    : { backgroundColor: colors.background, borderColor: colors.hairline },
                ]}
              >
                {isLive && <View style={[styles.statusDot, { backgroundColor: '#FFFFFF' }]} />}
                <Text style={[styles.statusLabel, { color: statusColor }]}>{statusText}</Text>
              </View>
              <Text style={styles.matchIdText}>{match?.matchId}</Text>
            </View>

            <View style={styles.matchupRow}>
              <View style={styles.teamCol}>
                <View style={[styles.teamBadge, { backgroundColor: colors.background, borderColor: colors.border }]}>
                  <Text style={styles.teamInitials}>{initials(teamA)}</Text>
                </View>
                <Text style={styles.teamName} numberOfLines={1}>
                  {teamA}
                </Text>
              </View>

              <View style={styles.scoreCenter}>
                {showScore ? (
                  <>
                    <Text style={styles.scoreHero}>
                      {runs}/{wickets}
                    </Text>
                    <Text style={styles.oversHero}>{oversStr} Ov</Text>
                  </>
                ) : (
                  <>
                    <Text style={styles.vsHero}>VS</Text>
                    <Text style={styles.oversHero}>{match?.overs || 20} Overs</Text>
                  </>
                )}
              </View>

              <View style={styles.teamCol}>
                <View style={[styles.teamBadge, { backgroundColor: colors.background, borderColor: colors.border }]}>
                  <Text style={styles.teamInitials}>{initials(teamB)}</Text>
                </View>
                <Text style={styles.teamName} numberOfLines={1}>
                  {teamB}
                </Text>
              </View>
            </View>
          </View>
        </TouchableWithoutFeedback>

        {/* Current Over Pills or Toss Line (kept outside outer button to avoid nested <button> on Web) */}
        <View style={styles.mediaBottomRow}>
          {currentOver.length > 0 ? (
            <View style={styles.ballsStrip}>
              {currentOver.map((b, i) => {
                const pill = getBallPillStyle(b);
                return (
                  <View key={`${b}-${i}`} style={[styles.ballPill, { backgroundColor: pill.bg }]}>
                    <Text style={[styles.ballText, { color: pill.text }]}>{String(b)}</Text>
                  </View>
                );
              })}
            </View>
          ) : match?.toss?.winner ? (
            <Text style={styles.metaCaption} numberOfLines={1}>
              Toss: {match.toss.winner} chose to {match.toss.decision}
            </Text>
          ) : (
            <Text style={styles.metaCaption} numberOfLines={1}>
              Tap to open full scorecard & live balls
            </Text>
          )}

          <TouchableOpacity
            style={styles.openPill}
            onPress={() => onPressMatch?.(match)}
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel={isLive ? 'Watch live match' : 'Open scoreboard'}
          >
            <Text style={[styles.openPillText, { color: actionLinkColor }]}>
              {isLive ? 'Watch' : 'Scoreboard'}
            </Text>
            <Ionicons name="chevron-forward" size={13} color={actionLinkColor} />
          </TouchableOpacity>
        </View>

        {/* Double-Tap Heart Pop */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.heartBurstOverlay,
            {
              opacity: heartOpacity,
              transform: [{ scale: heartScale }],
            },
          ]}
        >
          <Ionicons name="heart" size={88} color="#ED4956" />
        </Animated.View>
      </View>

      {/* Action Bar */}
      <View style={styles.actionsRow}>
        <View style={styles.actionsLeft}>
          <TouchableOpacity
            style={styles.actionBtn}
            onPress={() => {
              triggerLightHaptic();
              onToggleLike?.(match);
            }}
            hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
            accessibilityRole="button"
            accessibilityLabel={
              isLiked
                ? `Unlike match${likesCount ? `, ${likesCount} likes` : ''}`
                : `Like match${likesCount ? `, ${likesCount} likes` : ''}`
            }
            accessibilityState={{ selected: isLiked }}
          >
            <Ionicons
              name={isLiked ? 'heart' : 'heart-outline'}
              size={25}
              color={isLiked ? colors.like : colors.textPrimary}
            />
            {likesCount > 0 && (
              <Text style={styles.actionCount}>{formatCompactCount(likesCount)}</Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.actionBtn}
            onPress={() => {
              triggerLightHaptic();
              onOpenComments?.(match);
            }}
            hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
            accessibilityRole="button"
            accessibilityLabel={`Comments${commentsCount ? `, ${commentsCount}` : ''}`}
          >
            <Ionicons name="chatbubble-outline" size={23} color={colors.textPrimary} />
            {commentsCount > 0 && (
              <Text style={styles.actionCount}>{formatCompactCount(commentsCount)}</Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.actionBtn}
            onPress={handleShare}
            hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
            accessibilityRole="button"
            accessibilityLabel="Share match"
          >
            <Ionicons name="paper-plane-outline" size={23} color={colors.textPrimary} />
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={styles.bookmarkBtn}
          onPress={() => {
            triggerLightHaptic();
            onToggleBookmark?.(match);
          }}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          accessibilityRole="button"
          accessibilityLabel={isBookmarked ? 'Remove saved match' : 'Save match'}
          accessibilityState={{ selected: isBookmarked }}
        >
          <Ionicons
            name={isBookmarked ? 'bookmark' : 'bookmark-outline'}
            size={23}
            color={colors.textPrimary}
          />
        </TouchableOpacity>
      </View>

      {/* Caption & Timestamp */}
      <View style={styles.footer}>
        <Text style={styles.caption}>
          <Text
            style={styles.captionUser}
            onPress={() => hostId && onPressHost?.(hostId, hostName, hostAvatar)}
          >
            {toHandle(hostName)}{' '}
          </Text>
          {captionSummary}
        </Text>

        {commentsCount > 0 && (
          <TouchableOpacity
            onPress={() => onOpenComments?.(match)}
            activeOpacity={0.65}
            accessibilityRole="button"
            accessibilityLabel={`View all ${commentsCount} ${commentsCount === 1 ? 'comment' : 'comments'}`}
          >
            <Text style={styles.viewComments}>
              View all {commentsCount} {commentsCount === 1 ? 'comment' : 'comments'}
            </Text>
          </TouchableOpacity>
        )}

        <Text style={styles.timestamp}>{formatRelativeTime(match?.updatedAt || match?.createdAt, true)}</Text>
      </View>
    </View>
  );
}

function createStyles(colors) {
  return StyleSheet.create({
    container: {
      width: '100%',
      backgroundColor: colors.background,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.hairline,
    },
    header: {
      height: 54,
      paddingHorizontal: 12,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    headerLeft: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    headerTextCol: {
      flex: 1,
    },
    handleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
    },
    username: {
      fontSize: 13.5,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    liveInlineDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
    },
    subline: {
      fontSize: 11.5,
      color: colors.textSecondary,
      marginTop: 1,
    },
    moreBtn: {
      width: 36,
      height: 36,
      alignItems: 'flex-end',
      justifyContent: 'center',
    },
    mediaCanvas: {
      width: '100%',
      minHeight: 270,
      backgroundColor: colors.surfaceElevated,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderColor: colors.hairline,
      paddingHorizontal: 18,
      paddingVertical: 18,
      justifyContent: 'space-between',
      position: 'relative',
    },
    mediaTopRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    statusBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 9,
      paddingVertical: 4,
      borderRadius: 6,
      borderWidth: StyleSheet.hairlineWidth,
      gap: 5,
    },
    statusDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
    },
    statusLabel: {
      fontSize: 11,
      fontWeight: '700',
    },
    matchIdText: {
      fontSize: 12,
      fontWeight: '500',
      color: colors.textSecondary,
    },
    matchupRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: 20,
    },
    teamCol: {
      flex: 1,
      alignItems: 'center',
      gap: 8,
    },
    teamBadge: {
      width: 56,
      height: 56,
      borderRadius: 28,
      borderWidth: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    teamInitials: {
      fontSize: 17,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    teamName: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.textPrimary,
      textAlign: 'center',
    },
    scoreCenter: {
      paddingHorizontal: 12,
      alignItems: 'center',
    },
    scoreHero: {
      fontSize: 32,
      fontWeight: '700',
      color: colors.textPrimary,
      letterSpacing: -0.6,
    },
    vsHero: {
      fontSize: 22,
      fontWeight: '700',
      color: colors.textSecondary,
    },
    oversHero: {
      fontSize: 12.5,
      fontWeight: '500',
      color: colors.textSecondary,
      marginTop: 2,
    },
    mediaBottomRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
    },
    ballsStrip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      flex: 1,
    },
    ballPill: {
      minWidth: 26,
      height: 26,
      paddingHorizontal: 6,
      borderRadius: 13,
      alignItems: 'center',
      justifyContent: 'center',
    },
    ballText: {
      fontSize: 11,
      fontWeight: '700',
    },
    metaCaption: {
      fontSize: 12.5,
      color: colors.textSecondary,
      flex: 1,
    },
    openPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 2,
      paddingVertical: 5,
      paddingHorizontal: 10,
      borderRadius: 8,
      backgroundColor: colors.primaryContainer,
    },
    openPillText: {
      fontSize: 12.5,
      fontWeight: '600',
      color: colors.primaryContainerText || colors.textLink || colors.primary,
    },
    heartBurstOverlay: {
      ...StyleSheet.absoluteFillObject,
      alignItems: 'center',
      justifyContent: 'center',
    },
    actionsRow: {
      height: 44,
      paddingHorizontal: 12,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    actionsLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 16,
    },
    actionBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
    },
    actionCount: {
      fontSize: 13.5,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    bookmarkBtn: {
      padding: 4,
    },
    footer: {
      paddingHorizontal: 14,
      paddingBottom: 14,
      gap: 4,
    },
    caption: {
      fontSize: 13.5,
      lineHeight: 18,
      color: colors.textPrimary,
    },
    captionUser: {
      fontWeight: '600',
      color: colors.textPrimary,
    },
    viewComments: {
      fontSize: 13,
      color: colors.textSecondary,
      marginTop: 2,
    },
    timestamp: {
      fontSize: 11.5,
      color: colors.textTertiary || colors.textSecondary,
      marginTop: 2,
    },
  });
}

export default MatchFeedCard;
