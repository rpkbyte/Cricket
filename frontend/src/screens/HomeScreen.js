import React, { useState, useCallback, useMemo, useRef } from 'react';
import {
  View,
  Text,
  FlatList,
  ScrollView,
  StyleSheet,
  StatusBar,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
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
import ResponsiveShell from '~/components/ResponsiveShell';
import { FeedSkeleton, ErrorState, EmptyState } from '~/components/StateViews';
import { showToast } from '~/components/Toast';
import { showAlert, showConfirm } from '~/utils/dialog';
import { toHandle } from '~/utils/helpers';
import { triggerLightHaptic } from '~/utils/haptics';

const PAGE_SIZE = 15;

const FEED_MODES = [
  { id: 'all', label: 'All Matches' },
  { id: 'following', label: 'Following' },
];

/**
 * HomeScreen — Modern Instagram-style Home Feed
 * Top bar (Wordmark + Create / Heart Notifications / Live Center),
 * horizontal Stories rail for live & active matches, All/Following feed switcher,
 * and paginated virtualized match feed cards inside ResponsiveShell.
 */
function HomeScreen() {
  const { colors, isDark } = useTheme();
  const navigation = useNavigation();
  const dispatch = useDispatch();
  const currentUser = useSelector(selectUser);
  const isLoggedIn = useSelector(selectIsLoggedIn);

  const styles = useMemo(() => createStyles(colors), [colors]);

  const [matches, setMatches] = useState([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [feedMode, setFeedMode] = useState('all');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(null);

  const matchesCountRef = useRef(0);
  matchesCountRef.current = matches.length;
  const loadingMoreRef = useRef(false);

  // Modals state
  const [storyViewer, setStoryViewer] = useState({ visible: false, index: 0 });
  const [commentMatch, setCommentMatch] = useState(null);
  const [optionsMatch, setOptionsMatch] = useState(null);

  const fetchMatches = useCallback(async (targetPage = 1, { refresh = false, silent = false } = {}) => {
    const isFirstPage = targetPage === 1;
    if (!isFirstPage) {
      if (loadingMoreRef.current) return;
      loadingMoreRef.current = true;
      setLoadingMore(true);
    } else if (refresh) {
      setRefreshing(true);
      setError(null);
    } else if (!silent) {
      setLoading(true);
      setError(null);
    }

    try {
      const res = await matchApi.getMatches({ page: targetPage, limit: PAGE_SIZE });
      if (res && res.success === false) {
        throw new Error(res.message || 'Failed to load matches');
      }

      const data = res?.data || res;
      const list = Array.isArray(data?.matches)
        ? data.matches
        : Array.isArray(data)
          ? data
          : [];
      const pagination = res?.data?.pagination || data?.pagination;
      const resolvedPage = pagination?.page ?? targetPage;
      const totalPages =
        pagination?.pages ?? (list.length >= PAGE_SIZE ? resolvedPage + 1 : resolvedPage);

      setPage(resolvedPage);
      setHasMore(resolvedPage < totalPages);
      setError(null);

      if (isFirstPage) {
        setMatches(list);
      } else {
        setMatches((prev) => {
          const seen = new Set(prev.map((m) => m.matchId || m._id));
          const uniqueNext = list.filter((m) => !seen.has(m.matchId || m._id));
          return [...prev, ...uniqueNext];
        });
      }
    } catch (err) {
      const message = err?.message || 'Could not load matches. Please try again.';
      console.warn('[HomeScreen] Failed to fetch matches:', message);
      if (isFirstPage) {
        if (matchesCountRef.current === 0) {
          setError(message);
        } else if (refresh) {
          showToast(message, 'error');
        }
      } else {
        showToast('Could not load more matches', 'error');
      }
    } finally {
      if (isFirstPage) {
        setLoading(false);
        setRefreshing(false);
      } else {
        loadingMoreRef.current = false;
        setLoadingMore(false);
      }
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchMatches(1, { silent: matchesCountRef.current > 0 });
      if (isLoggedIn) {
        dispatch(fetchNotificationsThunk());
      }
    }, [fetchMatches, isLoggedIn, dispatch])
  );

  const promptSignIn = useCallback(
    (message) => {
      showConfirm({
        title: 'Sign in required',
        message,
        confirmText: 'Sign in',
        cancelText: 'Cancel',
        onConfirm: () => navigation.navigate(SCREENS.PROFILE),
      });
    },
    [navigation]
  );

  // Order stories: live matches first, then break/waiting/recent
  const storyMatches = useMemo(() => {
    const priority = { live: 0, break: 1, waiting: 2, completed: 3 };
    return [...matches]
      .sort((a, b) => (priority[a.status] ?? 4) - (priority[b.status] ?? 4))
      .slice(0, 12);
  }, [matches]);

  const displayedMatches = useMemo(() => {
    if (feedMode !== 'following') return matches;
    const currentId = currentUser?._id?.toString();
    return matches.filter((m) => {
      const hostId = (m.createdByUserId?._id || m.createdByUserId)?.toString();
      return Boolean(
        m.social?.isFollowingHost ||
          (currentId && hostId && hostId === currentId) ||
          (m.createdByUserId?._id &&
            currentUser?._id &&
            m.createdByUserId._id === currentUser._id)
      );
    });
  }, [matches, feedMode, currentUser?._id]);

  const updateMatchSocial = useCallback((matchId, updater) => {
    setMatches((prev) =>
      prev.map((m) => {
        if (m.matchId !== matchId) return m;
        const currentSocial = m.social || {};
        return {
          ...m,
          social:
            typeof updater === 'function'
              ? updater(currentSocial)
              : { ...currentSocial, ...updater },
        };
      })
    );
  }, []);

  const handleToggleLike = useCallback(
    async (match) => {
      if (!isLoggedIn) {
        promptSignIn('Sign in on the Profile tab to like matches.');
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
        showToast(err?.message || 'Could not update like', 'error');
      }
    },
    [isLoggedIn, promptSignIn, updateMatchSocial]
  );

  const handleToggleBookmark = useCallback(
    async (match) => {
      if (!isLoggedIn) {
        promptSignIn('Sign in on the Profile tab to save matches.');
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
          showToast(res.data.bookmarked ? 'Match saved' : 'Removed from saved');
        }
      } catch (err) {
        updateMatchSocial(match.matchId, { isBookmarked: prevSaved });
        showToast(err?.message || 'Could not update saved match', 'error');
      }
    },
    [isLoggedIn, promptSignIn, updateMatchSocial]
  );

  const handleRequestScorer = useCallback(
    async (match) => {
      if (!isLoggedIn) {
        promptSignIn('Please sign in to request scorer access.');
        return;
      }
      try {
        const res = await matchApi.requestScorer(match.matchId);
        if (res?.success) {
          showToast('Scorer request sent to the match owner.', 'success');
          fetchMatches(1, { refresh: true });
        }
      } catch (err) {
        showAlert('Error', err?.message || 'Could not send request');
      }
    },
    [isLoggedIn, promptSignIn, fetchMatches]
  );

  const handleDeleteMatch = useCallback((match) => {
    showConfirm({
      title: 'Delete Match',
      message: `Delete ${match.teams?.[0]?.name || 'Team A'} vs ${match.teams?.[1]?.name || 'Team B'}?`,
      confirmText: 'Delete',
      cancelText: 'Cancel',
      destructive: true,
      onConfirm: async () => {
        try {
          const res = await matchApi.deleteMatch(match.matchId);
          if (res?.success) {
            setMatches((prev) => prev.filter((m) => m.matchId !== match.matchId));
            showToast('Match deleted', 'success');
          }
        } catch (err) {
          showAlert('Error', err?.message || 'Failed to delete match');
        }
      },
    });
  }, []);

  const handleBlockedUser = useCallback((blockedUserId) => {
    if (!blockedUserId) return;
    const blockedIdStr = blockedUserId.toString();
    setMatches((prev) =>
      prev.filter(
        (m) => (m.createdByUserId?._id || m.createdByUserId)?.toString() !== blockedIdStr
      )
    );
  }, []);

  const handlePressMatch = useCallback(
    (match) => {
      if (match?.matchId) {
        navigation.navigate(SCREENS.LIVE_MATCH, { matchId: match.matchId });
      }
    },
    [navigation]
  );

  const handlePressHost = useCallback(
    (userId, name, avatar) => {
      if (!userId) return;
      if (currentUser?._id && userId.toString() === currentUser._id.toString()) {
        navigation.navigate(SCREENS.PROFILE);
        return;
      }
      navigation.navigate(SCREENS.USER_PROFILE, { userId, name, avatar });
    },
    [currentUser?._id, navigation]
  );

  const handleLoadMore = useCallback(() => {
    if (
      !hasMore ||
      loading ||
      refreshing ||
      loadingMoreRef.current ||
      displayedMatches.length === 0
    ) {
      return;
    }
    fetchMatches(page + 1);
  }, [hasMore, loading, refreshing, displayedMatches.length, page, fetchMatches]);

  const listHeader = useMemo(
    () => (
      <View>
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
            accessibilityRole="button"
            accessibilityLabel="New match"
          >
            <View style={styles.yourStoryWrap}>
              <Avatar
                uri={currentUser?.avatar}
                name={currentUser?.name || '+'}
                size={62}
              />
              <View
                style={[
                  styles.storyAddBadge,
                  { backgroundColor: colors.primary, borderColor: colors.background },
                ]}
              >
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
            const hostName = match.createdByUserId?.name || teamA;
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
                accessibilityRole="button"
                accessibilityLabel={isLive ? `LIVE ${label}` : label}
              >
                <View style={styles.storyAvatarWrap}>
                  <Avatar
                    uri={match.createdByUserId?.avatar}
                    name={teamA}
                    size={66}
                    showRing={
                      isLive || match.status === 'break' || match.status === 'waiting'
                    }
                    ringColor={
                      isLive || match.status === 'waiting' ? undefined : colors.border
                    }
                  />
                  {isLive && (
                    <View
                      style={[
                        styles.storyLiveTag,
                        { backgroundColor: colors.badgeDangerBg || colors.danger, borderColor: colors.background },
                      ]}
                    >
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

        {/* Feed Mode Switcher Pills */}
        <View style={styles.feedFilterBar} accessibilityRole="tablist">
          {FEED_MODES.map((mode) => {
            const active = feedMode === mode.id;
            return (
              <TouchableOpacity
                key={mode.id}
                style={[styles.filterPill, active && styles.filterPillActive]}
                onPress={() => {
                  triggerLightHaptic();
                  setFeedMode(mode.id);
                }}
                activeOpacity={0.75}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                accessibilityLabel={mode.label}
              >
                <Text style={[styles.filterPillText, active && styles.filterPillTextActive]}>
                  {mode.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    ),
    [styles, navigation, currentUser, colors, storyMatches, feedMode]
  );

  const renderEmptyComponent = () => {
    if (loading && matches.length === 0) {
      return <FeedSkeleton count={3} />;
    }

    if (feedMode === 'following') {
      if (!isLoggedIn) {
        return (
          <EmptyState
            icon="people-outline"
            title="Sign in for Following feed"
            message="Sign in to follow hosts and players and see their matches here."
            actionLabel="Sign in"
            onAction={() => navigation.navigate(SCREENS.PROFILE)}
          />
        );
      }

      return (
        <EmptyState
          icon="people-outline"
          title="No matches from people you follow"
          message="Follow players and hosts in Explore, or switch back to All Matches."
          actionLabel="Explore Players"
          onAction={() => navigation.navigate(SCREENS.EXPLORE)}
        />
      );
    }

    return (
      <EmptyState
        icon="radio-outline"
        title="No matches in your feed yet"
        message="Start a quick match or follow players to see live ball-by-ball updates here."
        actionLabel="Create a Match"
        onAction={() => navigation.navigate(SCREENS.CREATE)}
      />
    );
  };

  const renderMatchItem = useCallback(
    ({ item }) => (
      <MatchFeedCard
        match={item}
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
    ),
    [
      handlePressMatch,
      handlePressHost,
      handleToggleLike,
      handleToggleBookmark,
      storyMatches,
    ]
  );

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
              accessibilityRole="button"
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
              accessibilityRole="button"
              accessibilityLabel="Live Center"
            >
              <Ionicons name="radio-outline" size={23} color={colors.textPrimary} />
            </TouchableOpacity>
          </View>
        }
      />

      <ResponsiveShell maxWidth={620}>
        {error && matches.length === 0 && !loading ? (
          <ScrollView
            contentContainerStyle={styles.errorScrollContent}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => fetchMatches(1, { refresh: true })}
                tintColor={colors.textSecondary}
              />
            }
          >
            <ErrorState
              title="Unable to load feed"
              message={error}
              onRetry={() => fetchMatches(1)}
            />
          </ScrollView>
        ) : (
          <FlatList
            data={loading && matches.length === 0 ? [] : displayedMatches}
            keyExtractor={(item, index) => item.matchId || item._id || String(index)}
            renderItem={renderMatchItem}
            ListHeaderComponent={listHeader}
            ListEmptyComponent={renderEmptyComponent}
            ListFooterComponent={
              loadingMore ? (
                <View style={styles.footerLoader}>
                  <ActivityIndicator size="small" color={colors.textSecondary} />
                </View>
              ) : null
            }
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            onEndReached={handleLoadMore}
            onEndReachedThreshold={0.4}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => fetchMatches(1, { refresh: true })}
                tintColor={colors.textSecondary}
              />
            }
          />
        )}
      </ResponsiveShell>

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
        onBlocked={handleBlockedUser}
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
    listContent: {
      paddingBottom: 24,
      flexGrow: 1,
    },
    errorScrollContent: {
      flexGrow: 1,
      justifyContent: 'center',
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
    feedFilterBar: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.hairline,
      backgroundColor: colors.background,
    },
    filterPill: {
      height: 30,
      paddingHorizontal: 14,
      borderRadius: 8,
      backgroundColor: colors.chipBg,
      alignItems: 'center',
      justifyContent: 'center',
    },
    filterPillActive: {
      backgroundColor: colors.chipActiveBg,
    },
    filterPillText: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.chipText,
    },
    filterPillTextActive: {
      color: colors.chipActiveText,
    },
    footerLoader: {
      paddingVertical: 18,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
}

export default HomeScreen;
