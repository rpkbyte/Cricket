import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  StatusBar,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { useSelector, useDispatch } from 'react-redux';
import { matchApi } from '~/services/api';
import { useTheme } from '~/hooks/useTheme';
import { SCREENS } from '~/constants';
import { selectUser, selectIsLoggedIn } from '~/store/authSlice';
import { fetchNotificationsThunk } from '~/store/notificationSlice';
import Header from '~/components/Header';
import NotificationIcon from '~/components/NotificationIcon';
import Avatar from '~/components/Avatar';
import MatchFeedCard from '~/components/MatchFeedCard';
import StoryViewerModal from '~/components/StoryViewerModal';
import CommentsSheetModal from '~/components/CommentsSheetModal';
import MatchOptionsSheetModal from '~/components/MatchOptionsSheetModal';
import { toHandle } from '~/utils/helpers';
import { triggerLightHaptic } from '~/utils/haptics';

/**
 * HomeScreen — Modern Instagram-style Home Feed
 * Top bar (Wordmark + Create / Heart Notifications / Live DM shortcut),
 * horizontal Stories rail for live & active matches, and edge-to-edge match feed cards.
 */
function HomeScreen() {
  const { colors, isDark } = useTheme();
  const navigation = useNavigation();
  const dispatch = useDispatch();
  const currentUser = useSelector(selectUser);
  const isLoggedIn = useSelector(selectIsLoggedIn);

  const styles = useMemo(() => createStyles(colors), [colors]);

  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Modals state
  const [storyViewer, setStoryViewer] = useState({ visible: false, index: 0 });
  const [commentMatch, setCommentMatch] = useState(null);
  const [optionsMatch, setOptionsMatch] = useState(null);

  const fetchMatches = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    try {
      const res = await matchApi.getMatches({ limit: 30 });
      const data = res?.data || res;
      const list = data?.matches || (Array.isArray(data) ? data : []);
      setMatches(list);
    } catch (err) {
      console.warn('[HomeScreen] Failed to fetch matches:', err?.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchMatches(false);
      if (isLoggedIn) {
        dispatch(fetchNotificationsThunk());
      }
    }, [fetchMatches, isLoggedIn, dispatch])
  );

  // Order stories: live matches first, then break/waiting/recent
  const storyMatches = useMemo(() => {
    const priority = { live: 0, break: 1, waiting: 2, completed: 3 };
    return [...matches]
      .sort((a, b) => (priority[a.status] ?? 4) - (priority[b.status] ?? 4))
      .slice(0, 12);
  }, [matches]);

  const updateMatchSocial = useCallback((matchId, updater) => {
    setMatches((prev) =>
      prev.map((m) => {
        if (m.matchId !== matchId) return m;
        const currentSocial = m.social || {};
        return {
          ...m,
          social: typeof updater === 'function' ? updater(currentSocial) : { ...currentSocial, ...updater },
        };
      })
    );
  }, []);

  const handleToggleLike = useCallback(
    async (match) => {
      if (!isLoggedIn) {
        Alert.alert('Sign in required', 'Sign in on the Profile tab to like matches.');
        return;
      }
      const prevLiked = Boolean(match.social?.isLiked);
      const prevCount = match.social?.likesCount ?? 0;

      updateMatchSocial(match.matchId, (s) => ({
        ...s,
        isLiked: !prevLiked,
        likesCount: Math.max(0, prevCount + (prevLiked ? -1 : 1)),
      }));

      try {
        const res = await matchApi.toggleLike(match.matchId);
        if (res?.success) {
          updateMatchSocial(match.matchId, {
            isLiked: res.data.liked,
            likesCount: res.data.likesCount,
          });
        }
      } catch (err) {
        updateMatchSocial(match.matchId, { isLiked: prevLiked, likesCount: prevCount });
      }
    },
    [isLoggedIn, updateMatchSocial]
  );

  const handleToggleBookmark = useCallback(
    async (match) => {
      if (!isLoggedIn) {
        Alert.alert('Sign in required', 'Sign in on the Profile tab to save matches.');
        return;
      }
      const prevSaved = Boolean(match.social?.isBookmarked);
      updateMatchSocial(match.matchId, { isBookmarked: !prevSaved });

      try {
        const res = await matchApi.toggleBookmark(match.matchId);
        if (res?.success) {
          updateMatchSocial(match.matchId, {
            isBookmarked: res.data.bookmarked,
            bookmarksCount: res.data.bookmarksCount,
          });
        }
      } catch (err) {
        updateMatchSocial(match.matchId, { isBookmarked: prevSaved });
      }
    },
    [isLoggedIn, updateMatchSocial]
  );

  const handleRequestScorer = async (match) => {
    if (!isLoggedIn) {
      Alert.alert('Sign in required', 'Please sign in to request scorer access.');
      return;
    }
    try {
      const res = await matchApi.requestScorer(match.matchId);
      if (res?.success) {
        Alert.alert('Request Sent', 'Scorer request sent to the match owner.');
        fetchMatches(true);
      }
    } catch (err) {
      Alert.alert('Error', err?.message || 'Could not send request');
    }
  };

  const handleDeleteMatch = (match) => {
    Alert.alert(
      'Delete Match',
      `Delete ${match.teams?.[0]?.name || 'Team A'} vs ${match.teams?.[1]?.name || 'Team B'}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              const res = await matchApi.deleteMatch(match.matchId);
              if (res?.success) {
                setMatches((prev) => prev.filter((m) => m.matchId !== match.matchId));
              }
            } catch (err) {
              Alert.alert('Error', err?.message || 'Failed to delete match');
            }
          },
        },
      ]
    );
  };

  const handlePressMatch = (match) => {
    if (match?.matchId) {
      navigation.navigate(SCREENS.LIVE_MATCH, { matchId: match.matchId });
    }
  };

  const handlePressHost = (userId, name, avatar) => {
    if (!userId) return;
    if (currentUser?._id && userId.toString() === currentUser._id.toString()) {
      navigation.navigate(SCREENS.PROFILE);
      return;
    }
    navigation.navigate(SCREENS.USER_PROFILE, { userId, name, avatar });
  };

  return (
    <View style={styles.screen}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={colors.background}
      />

      {/* Instagram Home Top Header */}
      <Header
        title="Cricket"
        alignLeft
        showHairline={false}
        titleStyle={styles.wordmark}
        rightComponent={
          <View style={styles.headerActions}>
            <TouchableOpacity
              style={styles.headerIconBtn}
              onPress={() => {
                triggerLightHaptic();
                navigation.navigate(SCREENS.CREATE);
              }}
              accessibilityLabel="Create match"
            >
              <Ionicons name="add-circle-outline" size={25} color={colors.textPrimary} />
            </TouchableOpacity>

            <NotificationIcon />

            <TouchableOpacity
              style={styles.headerIconBtn}
              onPress={() => {
                triggerLightHaptic();
                navigation.navigate(SCREENS.LIVE_TAB);
              }}
              accessibilityLabel="Live center"
            >
              <Ionicons name="paper-plane-outline" size={23} color={colors.textPrimary} />
            </TouchableOpacity>
          </View>
        }
      />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => fetchMatches(true)}
            tintColor={colors.textSecondary}
          />
        }
      >
        {/* Horizontal Stories Rail */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.storiesRail}
          style={styles.storiesRailContainer}
        >
          {/* Your Story / Quick Create */}
          <TouchableOpacity
            style={styles.storyItem}
            onPress={() => {
              triggerLightHaptic();
              navigation.navigate(SCREENS.CREATE);
            }}
            activeOpacity={0.75}
          >
            <View style={styles.yourStoryWrap}>
              <Avatar
                uri={currentUser?.avatar}
                name={currentUser?.name || '+'}
                size={62}
              />
              <View style={[styles.storyAddBadge, { backgroundColor: colors.primary, borderColor: colors.background }]}>
                <Ionicons name="add" size={14} color="#FFFFFF" />
              </View>
            </View>
            <Text style={styles.storyLabel} numberOfLines={1}>
              New match
            </Text>
          </TouchableOpacity>

          {/* Match Stories */}
          {storyMatches.map((match, idx) => {
            const isLive = match.status === 'live';
            const teamA = match.teams?.[0]?.name || 'A';
            const teamB = match.teams?.[1]?.name || 'B';
            const hostName = match.createdByUserId?.name || `${teamA}`;
            const label = isLive ? `${teamA} v ${teamB}` : toHandle(hostName);

            return (
              <TouchableOpacity
                key={match.matchId || match._id || idx}
                style={styles.storyItem}
                onPress={() => {
                  triggerLightHaptic();
                  setStoryViewer({ visible: true, index: idx });
                }}
                activeOpacity={0.75}
              >
                <View style={styles.storyAvatarWrap}>
                  <Avatar
                    uri={match.createdByUserId?.avatar}
                    name={teamA}
                    size={66}
                    showRing={isLive || match.status === 'break' || match.status === 'waiting'}
                    ringColor={isLive || match.status === 'waiting' ? undefined : colors.border}
                  />
                  {isLive && (
                    <View style={[styles.storyLiveTag, { backgroundColor: colors.danger, borderColor: colors.background }]}>
                      <Text style={styles.storyLiveTagText}>LIVE</Text>
                    </View>
                  )}
                </View>
                <Text style={styles.storyLabel} numberOfLines={1}>
                  {label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Feed Posts */}
        {loading && matches.length === 0 ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="small" color={colors.textSecondary} />
          </View>
        ) : matches.length === 0 ? (
          <View style={styles.emptyBox}>
            <Ionicons name="radio-outline" size={44} color={colors.textTertiary} />
            <Text style={styles.emptyTitle}>No matches in your feed yet</Text>
            <Text style={styles.emptySub}>
              Start a quick match or follow players to see live ball-by-ball updates here.
            </Text>
            <TouchableOpacity
              style={[styles.emptyCta, { backgroundColor: colors.primary }]}
              onPress={() => navigation.navigate(SCREENS.CREATE)}
            >
              <Text style={styles.emptyCtaText}>Create a Match</Text>
            </TouchableOpacity>
          </View>
        ) : (
          matches.map((match, index) => (
            <MatchFeedCard
              key={match.matchId || match._id || index}
              match={match}
              onPressMatch={handlePressMatch}
              onPressHost={handlePressHost}
              onToggleLike={handleToggleLike}
              onToggleBookmark={handleToggleBookmark}
              onOpenComments={(m) => setCommentMatch(m)}
              onOpenOptions={(m) => setOptionsMatch(m)}
              onPressStory={(m) => {
                const idx = storyMatches.findIndex((s) => s.matchId === m.matchId);
                setStoryViewer({ visible: true, index: idx >= 0 ? idx : 0 });
              }}
            />
          ))
        )}
      </ScrollView>

      {/* Full-Screen Story Viewer */}
      <StoryViewerModal
        visible={storyViewer.visible}
        stories={storyMatches}
        initialIndex={storyViewer.index}
        onClose={() => setStoryViewer((prev) => ({ ...prev, visible: false }))}
        onOpenMatch={handlePressMatch}
        onToggleLike={handleToggleLike}
      />

      {/* Comments Bottom Sheet */}
      <CommentsSheetModal
        visible={!!commentMatch}
        match={commentMatch}
        onClose={() => setCommentMatch(null)}
        onCommentsCountChange={(matchId, commentsCount) => {
          updateMatchSocial(matchId, { commentsCount });
        }}
      />

      {/* Match Options Bottom Sheet */}
      <MatchOptionsSheetModal
        visible={!!optionsMatch}
        match={optionsMatch}
        currentUserId={currentUser?._id}
        onClose={() => setOptionsMatch(null)}
        onOpenMatch={handlePressMatch}
        onToggleBookmark={handleToggleBookmark}
        onRequestScorer={handleRequestScorer}
        onDeleteMatch={handleDeleteMatch}
      />
    </View>
  );
}

function createStyles(colors) {
  return StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: colors.background,
    },
    wordmark: {
      fontSize: 23,
      fontWeight: '700',
      letterSpacing: -0.6,
    },
    headerActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    headerIconBtn: {
      width: 34,
      height: 34,
      alignItems: 'center',
      justifyContent: 'center',
    },
    scroll: {
      flex: 1,
    },
    scrollContent: {
      paddingBottom: 24,
    },
    storiesRailContainer: {
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.hairline,
    },
    storiesRail: {
      paddingHorizontal: 12,
      paddingVertical: 10,
      gap: 14,
      alignItems: 'flex-start',
    },
    storyItem: {
      width: 70,
      alignItems: 'center',
      gap: 5,
    },
    yourStoryWrap: {
      width: 66,
      height: 66,
      alignItems: 'center',
      justifyContent: 'center',
      position: 'relative',
    },
    storyAddBadge: {
      position: 'absolute',
      right: 1,
      bottom: 1,
      width: 22,
      height: 22,
      borderRadius: 11,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    storyAvatarWrap: {
      position: 'relative',
      alignItems: 'center',
      justifyContent: 'center',
    },
    storyLiveTag: {
      position: 'absolute',
      bottom: -3,
      paddingHorizontal: 5,
      paddingVertical: 1,
      borderRadius: 4,
      borderWidth: 1.5,
    },
    storyLiveTagText: {
      color: '#FFFFFF',
      fontSize: 8.5,
      fontWeight: '700',
      letterSpacing: 0.3,
    },
    storyLabel: {
      fontSize: 11.5,
      color: colors.textPrimary,
      textAlign: 'center',
      maxWidth: 68,
    },
    centerBox: {
      paddingVertical: 64,
      alignItems: 'center',
      justifyContent: 'center',
    },
    emptyBox: {
      paddingHorizontal: 32,
      paddingVertical: 64,
      alignItems: 'center',
      gap: 10,
    },
    emptyTitle: {
      fontSize: 17,
      fontWeight: '700',
      color: colors.textPrimary,
      textAlign: 'center',
    },
    emptySub: {
      fontSize: 13.5,
      color: colors.textSecondary,
      textAlign: 'center',
      lineHeight: 19,
    },
    emptyCta: {
      marginTop: 8,
      paddingHorizontal: 20,
      height: 38,
      borderRadius: 8,
      alignItems: 'center',
      justifyContent: 'center',
    },
    emptyCtaText: {
      color: '#FFFFFF',
      fontSize: 14,
      fontWeight: '600',
    },
  });
}

export default HomeScreen;
