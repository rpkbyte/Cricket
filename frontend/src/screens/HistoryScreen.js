import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  StatusBar,
  FlatList,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSelector } from 'react-redux';

import { useTheme } from '~/hooks/useTheme';
import { userApi, matchApi, playerApi } from '~/services/api';
import { SCREENS } from '~/constants';
import { selectUser, selectIsLoggedIn } from '~/store/authSlice';
import Avatar from '~/components/Avatar';
import MatchOptionsSheetModal from '~/components/MatchOptionsSheetModal';
import ResponsiveShell from '~/components/ResponsiveShell';
import { GridSkeleton, ErrorState, EmptyState } from '~/components/StateViews';
import { showToast } from '~/components/Toast';
import { showAlert, showConfirm } from '~/utils/dialog';
import { toHandle } from '~/utils/helpers';
import { triggerLightHaptic } from '~/utils/haptics';

const DESKTOP_BREAKPOINT = 768;
const EXPLORE_MAX_WIDTH = 935;
const GRID_GAP = 1.5;

const CATEGORY_CHIPS = [
  { id: 'all', label: 'All' },
  { id: 'live', label: 'Live' },
  { id: 't20', label: 'T20' },
  { id: 'players', label: 'Players' },
  { id: 'completed', label: 'Completed' },
  { id: 'played', label: 'Played' },
  { id: 'scored', label: 'Scored' },
  { id: 'created', label: 'Created' },
];

/**
 * HistoryScreen (Tab 2 — Explore / Search)
 * Instagram Explore pattern inside ResponsiveShell (maxWidth 935):
 * sticky rounded search bar, category chips, dynamic 3-column 3:4 grid,
 * and player search/follow directory.
 */
function HistoryScreen() {
  const { colors, isDark } = useTheme();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const currentUser = useSelector(selectUser);
  const isLoggedIn = useSelector(selectIsLoggedIn);

  const isWide = windowWidth >= DESKTOP_BREAKPOINT;
  const containerWidth = Math.min(windowWidth, EXPLORE_MAX_WIDTH);
  const availableGridWidth = isWide ? Math.max(0, containerWidth - 2) : containerWidth;
  const tileWidth = Math.floor((availableGridWidth - GRID_GAP * 2) / 3);
  const tileHeight = Math.round(tileWidth * 1.28);

  const styles = useMemo(() => createStyles(colors, insets), [colors, insets]);

  const [myMatches, setMyMatches] = useState([]);
  const [publicMatches, setPublicMatches] = useState([]);
  const [players, setPlayers] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState('all');
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [playersLoading, setPlayersLoading] = useState(false);
  const [matchesError, setMatchesError] = useState(null);
  const [playersError, setPlayersError] = useState(null);
  const [optionsMatch, setOptionsMatch] = useState(null);

  const hasMatchesRef = useRef(false);
  hasMatchesRef.current = myMatches.length > 0 || publicMatches.length > 0;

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

  const fetchAllMatches = useCallback(
    async (showLoader = true) => {
      if (showLoader) setIsLoading(true);
      setMatchesError(null);
      try {
        if (isLoggedIn) {
          const [publicResult, historyResult] = await Promise.allSettled([
            matchApi.getMatches({ limit: 45 }),
            userApi.getMatchHistory(),
          ]);

          const publicOk =
            publicResult.status === 'fulfilled' && publicResult.value?.success;
          const historyOk =
            historyResult.status === 'fulfilled' && historyResult.value?.success;

          if (publicOk) {
            setPublicMatches(publicResult.value.data?.matches || []);
          }
          if (historyOk) {
            setMyMatches(historyResult.value.data || []);
          }

          if (!publicOk && !historyOk) {
            const errMsg =
              publicResult.reason?.message ||
              historyResult.reason?.message ||
              publicResult.value?.message ||
              'Could not load matches.';
            throw new Error(errMsg);
          }
        } else {
          const publicRes = await matchApi.getMatches({ limit: 45 });
          if (publicRes && publicRes.success === false) {
            throw new Error(publicRes.message || 'Could not load matches.');
          }
          setPublicMatches(publicRes?.data?.matches || []);
          setMyMatches([]);
        }
      } catch (err) {
        const message = err?.message || 'Could not load matches. Please try again.';
        console.warn('[Explore] Error fetching matches:', message);
        if (!hasMatchesRef.current) {
          setMatchesError(message);
        } else {
          showToast(message, 'error');
        }
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [isLoggedIn]
  );

  const fetchPlayers = useCallback(async (q = '') => {
    setPlayersLoading(true);
    setPlayersError(null);
    try {
      const res = await playerApi.explorePlayers(q);
      if (res && res.success === false) {
        throw new Error(res.message || 'Could not load players.');
      }
      setPlayers(res?.data || []);
    } catch (err) {
      const message = err?.message || 'Could not load players. Please try again.';
      console.warn('[Explore] Error fetching players:', message);
      setPlayersError(message);
    } finally {
      setPlayersLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAllMatches(true);
  }, [fetchAllMatches]);

  useEffect(() => {
    if (activeCategory === 'players' || searchQuery.trim().length >= 2) {
      const timer = setTimeout(() => {
        fetchPlayers(searchQuery.trim());
      }, 250);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [activeCategory, searchQuery, fetchPlayers]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    if (activeCategory === 'players') {
      await fetchPlayers(searchQuery.trim());
      setIsRefreshing(false);
    } else {
      await fetchAllMatches(false);
    }
  };

  const handleToggleFollow = async (targetUserId) => {
    if (!isLoggedIn) {
      promptSignIn('Sign in on the Profile tab to follow players.');
      return;
    }
    triggerLightHaptic();
    try {
      const res = await userApi.toggleFollow(targetUserId);
      if (res?.success) {
        const following = Boolean(res.data?.following);
        const requested = Boolean(res.data?.requested);
        setPlayers((prev) =>
          prev.map((p) => {
            const uid = p.userId?._id || p.userId;
            if (uid?.toString() !== targetUserId.toString()) return p;
            return {
              ...p,
              isFollowing: following,
              hasRequestedFollow: requested,
              followersCount: res.data?.followersCount ?? p.followersCount,
            };
          })
        );
        if (requested) {
          showToast('Follow request sent', 'success');
        }
      }
    } catch (err) {
      showAlert('Error', err?.message || 'Could not update follow status');
    }
  };

  const handleToggleBookmark = useCallback(
    async (match) => {
      if (!isLoggedIn) {
        promptSignIn('Sign in on the Profile tab to save matches.');
        return;
      }
      try {
        const res = await matchApi.toggleBookmark(match.matchId);
        if (res?.success) {
          const applyBookmark = (list) =>
            list.map((m) =>
              m.matchId === match.matchId
                ? {
                    ...m,
                    social: {
                      ...(m.social || {}),
                      isBookmarked: res.data.bookmarked,
                      bookmarksCount: res.data.bookmarksCount,
                    },
                  }
                : m
            );
          setMyMatches(applyBookmark);
          setPublicMatches(applyBookmark);
          showToast(res.data.bookmarked ? 'Match saved' : 'Removed from saved');
        }
      } catch (err) {
        showToast(err?.message || 'Could not update saved match', 'error');
      }
    },
    [isLoggedIn, promptSignIn]
  );

  const handleDeleteMatch = useCallback((match) => {
    showConfirm({
      title: 'Delete Match',
      message: `Delete ${match.teams?.[0]?.name || 'Team A'} vs ${match.teams?.[1]?.name || 'Team B'} (${match.matchId})?`,
      confirmText: 'Delete',
      cancelText: 'Cancel',
      destructive: true,
      onConfirm: async () => {
        try {
          const res = await matchApi.deleteMatch(match.matchId);
          if (res?.success) {
            setMyMatches((prev) => prev.filter((m) => m.matchId !== match.matchId));
            setPublicMatches((prev) => prev.filter((m) => m.matchId !== match.matchId));
            showToast('Match deleted', 'success');
          }
        } catch (err) {
          showAlert('Error', err?.message || 'Could not delete match');
        }
      },
    });
  }, []);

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
          fetchAllMatches(false);
        }
      } catch (err) {
        showAlert('Error', err?.message || 'Failed to send scorer request');
      }
    },
    [isLoggedIn, promptSignIn, fetchAllMatches]
  );

  const handleBlockedUser = useCallback((blockedUserId) => {
    if (!blockedUserId) return;
    const blockedIdStr = blockedUserId.toString();
    const excludeBlocked = (list) =>
      list.filter(
        (m) => (m.createdByUserId?._id || m.createdByUserId)?.toString() !== blockedIdStr
      );
    setMyMatches(excludeBlocked);
    setPublicMatches(excludeBlocked);
    setPlayers((prev) =>
      prev.filter((p) => (p.userId?._id || p.userId)?.toString() !== blockedIdStr)
    );
  }, []);

  const filteredMatches = useMemo(() => {
    const map = new Map();
    myMatches.forEach((m) => map.set(m.matchId, m));
    publicMatches.forEach((m) => {
      if (!map.has(m.matchId)) map.set(m.matchId, m);
    });

    let list = Array.from(map.values()).sort(
      (a, b) => new Date(b.createdAt) - new Date(a.createdAt)
    );

    if (activeCategory === 'live') {
      list = list.filter((m) => m.status === 'live' || m.status === 'break');
    } else if (activeCategory === 't20') {
      list = list.filter((m) => (m.format || '').toUpperCase() === 'T20');
    } else if (activeCategory === 'completed') {
      list = list.filter((m) => m.status === 'completed');
    } else if (activeCategory === 'played') {
      list = list.filter((m) => m.roles?.includes('player'));
    } else if (activeCategory === 'scored') {
      list = list.filter((m) => m.roles?.includes('scorer'));
    } else if (activeCategory === 'created') {
      list = list.filter((m) => m.roles?.includes('creator'));
    }

    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter((m) => {
        const teamA = (m.teams?.[0]?.name || '').toLowerCase();
        const teamB = (m.teams?.[1]?.name || '').toLowerCase();
        const id = (m.matchId || '').toLowerCase();
        const host = (m.createdByUserId?.name || '').toLowerCase();
        const fmt = (m.format || '').toLowerCase();
        return (
          teamA.includes(q) ||
          teamB.includes(q) ||
          id.includes(q) ||
          host.includes(q) ||
          fmt.includes(q)
        );
      });
    }

    return list;
  }, [myMatches, publicMatches, activeCategory, searchQuery]);

  const initials = (name) => (name || '?').trim().substring(0, 3).toUpperCase();

  const renderGridTile = ({ item }) => {
    const teamA = item.teams?.[0]?.name || 'Team A';
    const teamB = item.teams?.[1]?.name || 'Team B';
    const isLive = item.status === 'live';
    const isCompleted = item.status === 'completed';
    const runs = item.score?.runs ?? 0;
    const wickets = item.score?.wickets ?? 0;
    const overs = `${item.score?.overs ?? 0}.${item.score?.balls ?? 0}`;
    const scoreSummary =
      isLive || isCompleted || item.status === 'break'
        ? `${runs} for ${wickets} in ${overs} overs`
        : 'waiting to start';

    return (
      <TouchableOpacity
        style={[styles.gridTile, { width: tileWidth, height: tileHeight }]}
        activeOpacity={0.82}
        accessibilityRole="button"
        accessibilityLabel={`${teamA} versus ${teamB}, ${scoreSummary}`}
        onPress={() => {
          triggerLightHaptic();
          navigation.navigate(SCREENS.LIVE_MATCH, { matchId: item.matchId });
        }}
        onLongPress={() => {
          triggerLightHaptic();
          setOptionsMatch(item);
        }}
      >
        <View style={styles.tileTopRow}>
          {isLive ? (
            <View style={[styles.liveDot, { backgroundColor: colors.danger }]} />
          ) : (
            <Text style={styles.tileFormat}>{(item.format || 'T20').toUpperCase()}</Text>
          )}
          {item.performance && (
            <Text style={styles.tilePerfBadge}>
              {item.performance.runs}R • {item.performance.wickets}W
            </Text>
          )}
        </View>

        <View style={styles.tileCenter}>
          <Text style={styles.tileMatchup} numberOfLines={1}>
            {initials(teamA)} v {initials(teamB)}
          </Text>
          <Text style={styles.tileScore}>
            {isLive || isCompleted || item.status === 'break'
              ? `${runs}/${wickets}`
              : 'WAIT'}
          </Text>
          <Text style={styles.tileOvers} numberOfLines={1}>
            {isLive || isCompleted || item.status === 'break'
              ? `${overs} Ov`
              : `${item.overs || 20} Ov`}
          </Text>
        </View>

        <Text style={styles.tileFooter} numberOfLines={1}>
          {teamA}
        </Text>
      </TouchableOpacity>
    );
  };

  const renderPlayerRow = ({ item }) => {
    const uid = item.userId?._id || item.userId;
    const name = item.userId?.name || item.displayName || 'Player';
    const avatar = item.userId?.avatar || null;
    const isMe = currentUser?._id && uid?.toString() === currentUser._id.toString();
    const isFollowing = Boolean(item.isFollowing);
    const isRequested = Boolean(item.hasRequestedFollow);
    const followLabel = isFollowing ? 'Following' : isRequested ? 'Requested' : 'Follow';

    return (
      <TouchableOpacity
        style={styles.playerRow}
        activeOpacity={0.75}
        accessibilityRole="button"
        accessibilityLabel={`View ${name} profile`}
        onPress={() => {
          if (isMe) {
            navigation.navigate(SCREENS.PROFILE);
          } else if (uid) {
            navigation.navigate(SCREENS.USER_PROFILE, {
              userId: uid,
              name,
              avatar,
            });
          }
        }}
      >
        <Avatar uri={avatar} name={item.displayName || name} size={46} />
        <View style={styles.playerInfo}>
          <Text style={styles.playerHandle}>{toHandle(item.displayName || name)}</Text>
          <Text style={styles.playerSub} numberOfLines={1}>
            {name} • {(item.role || 'allrounder').toUpperCase()} • {item.stats?.totalRuns || 0}R /{' '}
            {item.stats?.totalWickets || 0}W
          </Text>
        </View>
        {!isMe && uid && (
          <TouchableOpacity
            style={[
              styles.followBtn,
              isFollowing || isRequested ? styles.followingBtn : styles.followPrimaryBtn,
            ]}
            onPress={() => handleToggleFollow(uid)}
            accessibilityRole="button"
            accessibilityLabel={`${followLabel} ${name}`}
            accessibilityState={{ selected: isFollowing || isRequested }}
          >
            <Text
              style={[
                styles.followBtnText,
                { color: isFollowing || isRequested ? colors.textPrimary : '#FFFFFF' },
              ]}
            >
              {followLabel}
            </Text>
          </TouchableOpacity>
        )}
      </TouchableOpacity>
    );
  };

  const isPlayersTab = activeCategory === 'players';

  return (
    <View style={styles.screen}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={colors.background}
      />

      <ResponsiveShell maxWidth={EXPLORE_MAX_WIDTH}>
        {/* Sticky Search Header + Category Chips */}
        <View style={styles.stickyHeader}>
          <View style={styles.searchPill}>
            <Ionicons name="search" size={18} color={colors.textSecondary} />
            <TextInput
              nativeID="explore-search-input"
              style={styles.searchInput}
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Search matches, teams, players"
              placeholderTextColor={colors.textSecondary}
              returnKeyType="search"
              accessibilityLabel="Search matches, teams, and players"
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity
                onPress={() => setSearchQuery('')}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                accessibilityRole="button"
                accessibilityLabel="Clear search"
              >
                <Ionicons name="close-circle" size={18} color={colors.textSecondary} />
              </TouchableOpacity>
            )}
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipsScroll}
          >
            {CATEGORY_CHIPS.map((chip) => {
              const active = activeCategory === chip.id;
              return (
                <TouchableOpacity
                  key={chip.id}
                  style={[
                    styles.chip,
                    active && { backgroundColor: colors.chipActiveBg },
                  ]}
                  onPress={() => {
                    triggerLightHaptic();
                    setActiveCategory(chip.id);
                  }}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={chip.label}
                >
                  <Text
                    style={[
                      styles.chipText,
                      active && { color: colors.chipActiveText },
                    ]}
                  >
                    {chip.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        {/* Body */}
        {isPlayersTab ? (
          playersLoading && !isRefreshing ? (
            <View style={styles.centerBox}>
              <ActivityIndicator size="small" color={colors.textSecondary} />
            </View>
          ) : playersError ? (
            <ScrollView
              contentContainerStyle={styles.stateScroll}
              refreshControl={
                <RefreshControl
                  refreshing={isRefreshing}
                  onRefresh={handleRefresh}
                  tintColor={colors.textSecondary}
                />
              }
            >
              <ErrorState
                title="Unable to load players"
                message={playersError}
                onRetry={() => fetchPlayers(searchQuery.trim())}
              />
            </ScrollView>
          ) : (
            <FlatList
              key="players-list"
              data={players}
              keyExtractor={(item, idx) => item._id || String(idx)}
              renderItem={renderPlayerRow}
              contentContainerStyle={styles.playersListContent}
              refreshControl={
                <RefreshControl
                  refreshing={isRefreshing}
                  onRefresh={handleRefresh}
                  tintColor={colors.textSecondary}
                />
              }
              ListEmptyComponent={
                <EmptyState
                  icon="people-outline"
                  title="No players found"
                  message={
                    searchQuery.trim()
                      ? 'Try searching a different player name.'
                      : 'No discoverable players yet.'
                  }
                  actionLabel={searchQuery.trim() ? 'Clear Search' : undefined}
                  onAction={searchQuery.trim() ? () => setSearchQuery('') : undefined}
                />
              }
            />
          )
        ) : isLoading && !isRefreshing && filteredMatches.length === 0 ? (
          <ScrollView contentContainerStyle={styles.gridContent} showsVerticalScrollIndicator={false}>
            <GridSkeleton count={12} />
          </ScrollView>
        ) : matchesError && filteredMatches.length === 0 ? (
          <ScrollView
            contentContainerStyle={styles.stateScroll}
            refreshControl={
              <RefreshControl
                refreshing={isRefreshing}
                onRefresh={handleRefresh}
                tintColor={colors.textSecondary}
              />
            }
          >
            <ErrorState
              title="Unable to load explore"
              message={matchesError}
              onRetry={() => fetchAllMatches(true)}
            />
          </ScrollView>
        ) : (
          <FlatList
            key="explore-grid-3col"
            data={filteredMatches}
            numColumns={3}
            keyExtractor={(item, index) => item.matchId || item._id || String(index)}
            renderItem={renderGridTile}
            columnWrapperStyle={styles.gridRow}
            contentContainerStyle={styles.gridContent}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={isRefreshing}
                onRefresh={handleRefresh}
                tintColor={colors.textSecondary}
              />
            }
            ListEmptyComponent={
              <EmptyState
                icon="search-outline"
                title="No matching matches"
                message={
                  searchQuery.trim() || activeCategory !== 'all'
                    ? 'Try another category chip or clear your search.'
                    : 'Create a new match to get started.'
                }
                actionLabel={
                  searchQuery.trim() || activeCategory !== 'all'
                    ? 'Reset Filters'
                    : 'Create a Match'
                }
                onAction={() => {
                  if (searchQuery.trim() || activeCategory !== 'all') {
                    setSearchQuery('');
                    setActiveCategory('all');
                  } else {
                    navigation.navigate(SCREENS.CREATE);
                  }
                }}
              />
            }
          />
        )}
      </ResponsiveShell>

      <MatchOptionsSheetModal
        visible={!!optionsMatch}
        match={optionsMatch}
        currentUserId={currentUser?._id}
        onClose={() => setOptionsMatch(null)}
        onOpenMatch={(m) => navigation.navigate(SCREENS.LIVE_MATCH, { matchId: m.matchId })}
        onToggleBookmark={handleToggleBookmark}
        onRequestScorer={handleRequestScorer}
        onDeleteMatch={handleDeleteMatch}
        onBlocked={handleBlockedUser}
      />
    </View>
  );
}

function createStyles(colors, insets) {
  return StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: colors.background,
    },
    stickyHeader: {
      paddingTop: insets.top + 8,
      paddingBottom: 8,
      backgroundColor: colors.background,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.hairline,
    },
    searchPill: {
      marginHorizontal: 12,
      height: 36,
      borderRadius: 10,
      backgroundColor: colors.chipBg,
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 12,
      gap: 8,
    },
    searchInput: {
      flex: 1,
      fontSize: 14,
      color: colors.textPrimary,
      paddingVertical: 0,
    },
    chipsScroll: {
      paddingHorizontal: 12,
      paddingTop: 10,
      gap: 8,
    },
    chip: {
      height: 30,
      paddingHorizontal: 14,
      borderRadius: 8,
      backgroundColor: colors.chipBg,
      alignItems: 'center',
      justifyContent: 'center',
    },
    chipText: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.chipText,
    },
    centerBox: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    stateScroll: {
      flexGrow: 1,
      justifyContent: 'center',
    },
    playersListContent: {
      flexGrow: 1,
      paddingBottom: 24,
    },
    gridContent: {
      flexGrow: 1,
      paddingBottom: 24,
    },
    gridRow: {
      gap: GRID_GAP,
      marginBottom: GRID_GAP,
    },
    gridTile: {
      backgroundColor: colors.surfaceElevated,
      padding: 8,
      justifyContent: 'space-between',
    },
    tileTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    liveDot: {
      width: 7,
      height: 7,
      borderRadius: 3.5,
    },
    tileFormat: {
      fontSize: 10,
      fontWeight: '700',
      color: colors.textSecondary,
    },
    tilePerfBadge: {
      fontSize: 9.5,
      fontWeight: '700',
      color: colors.primary,
    },
    tileCenter: {
      alignItems: 'center',
      gap: 2,
    },
    tileMatchup: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    tileScore: {
      fontSize: 19,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    tileOvers: {
      fontSize: 11,
      color: colors.textSecondary,
    },
    tileFooter: {
      fontSize: 11,
      fontWeight: '500',
      color: colors.textPrimary,
    },
    playerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 14,
      paddingVertical: 10,
      gap: 12,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.hairline,
    },
    playerInfo: {
      flex: 1,
    },
    playerHandle: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    playerSub: {
      fontSize: 12.5,
      color: colors.textSecondary,
      marginTop: 1,
    },
    followBtn: {
      paddingHorizontal: 16,
      height: 32,
      borderRadius: 8,
      alignItems: 'center',
      justifyContent: 'center',
    },
    followPrimaryBtn: {
      backgroundColor: colors.primary,
    },
    followingBtn: {
      backgroundColor: colors.chipBg,
    },
    followBtnText: {
      fontSize: 13,
      fontWeight: '600',
    },
  });
}

export default HistoryScreen;
