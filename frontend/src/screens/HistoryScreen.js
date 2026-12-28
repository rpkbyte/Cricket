import React, { useState, useEffect, useMemo, useCallback } from 'react';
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
  Dimensions,
  ScrollView,
  Alert,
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
import { toHandle } from '~/utils/helpers';
import { triggerLightHaptic } from '~/utils/haptics';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const GRID_GAP = 1.5;
const TILE_WIDTH = (SCREEN_WIDTH - GRID_GAP * 2) / 3;
const TILE_HEIGHT = Math.round(TILE_WIDTH * 1.28); // modern Instagram 3:4 grid tile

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
 * Instagram Explore pattern: sticky 36px rounded search bar, category chips,
 * tight 3-column 3:4 grid (1.5px gap) for matches, and real player search/follow directory.
 */
function HistoryScreen() {
  const { colors, isDark } = useTheme();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const currentUser = useSelector(selectUser);
  const isLoggedIn = useSelector(selectIsLoggedIn);

  const styles = useMemo(() => createStyles(colors, insets), [colors, insets]);

  const [myMatches, setMyMatches] = useState([]);
  const [publicMatches, setPublicMatches] = useState([]);
  const [players, setPlayers] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState('all');
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [playersLoading, setPlayersLoading] = useState(false);
  const [optionsMatch, setOptionsMatch] = useState(null);

  const fetchAllMatches = useCallback(
    async (showLoader = true) => {
      if (showLoader) setIsLoading(true);
      try {
        const requests = [matchApi.getMatches({ limit: 45 })];
        if (isLoggedIn) {
          requests.push(userApi.getMatchHistory());
        }
        const [publicRes, historyRes] = await Promise.all(requests);

        if (publicRes?.success) {
          setPublicMatches(publicRes.data?.matches || []);
        }
        if (historyRes?.success) {
          setMyMatches(historyRes.data || []);
        } else if (!isLoggedIn) {
          setMyMatches([]);
        }
      } catch (err) {
        console.warn('[Explore] Error fetching matches:', err?.message);
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [isLoggedIn]
  );

  const fetchPlayers = useCallback(async (q = '') => {
    setPlayersLoading(true);
    try {
      const res = await playerApi.explorePlayers(q);
      if (res?.success) {
        setPlayers(res.data || []);
      }
    } catch (err) {
      console.warn('[Explore] Error fetching players:', err?.message);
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
      Alert.alert('Sign in required', 'Sign in on the Profile tab to follow players.');
      return;
    }
    try {
      const res = await userApi.toggleFollow(targetUserId);
      if (res?.success) {
        setPlayers((prev) =>
          prev.map((p) => {
            const uid = p.userId?._id || p.userId;
            if (uid?.toString() !== targetUserId.toString()) return p;
            return {
              ...p,
              isFollowing: res.data.following,
              followersCount: res.data.followersCount,
            };
          })
        );
      }
    } catch (err) {
      Alert.alert('Error', err?.message || 'Could not update follow status');
    }
  };

  const handleDeleteMatch = (match) => {
    Alert.alert('Delete Match', `Delete ${match.matchId}?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            const res = await matchApi.deleteMatch(match.matchId);
            if (res?.success) {
              fetchAllMatches(false);
            }
          } catch (err) {
            Alert.alert('Error', err?.message || 'Could not delete match');
          }
        },
      },
    ]);
  };

  const handleRequestScorer = async (match) => {
    try {
      const res = await matchApi.requestScorer(match.matchId);
      if (res?.success) {
        Alert.alert('Success', 'Scorer request sent to the match owner.');
        fetchAllMatches(false);
      }
    } catch (err) {
      Alert.alert('Error', err?.message || 'Failed to send scorer request');
    }
  };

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

    return (
      <TouchableOpacity
        style={styles.gridTile}
        activeOpacity={0.82}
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
    const name = item.userId?.name || item.displayName;
    const avatar = item.userId?.avatar || null;
    const isMe = currentUser?._id && uid?.toString() === currentUser._id.toString();

    return (
      <TouchableOpacity
        style={styles.playerRow}
        activeOpacity={0.75}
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
              item.isFollowing ? styles.followingBtn : styles.followPrimaryBtn,
            ]}
            onPress={() => handleToggleFollow(uid)}
          >
            <Text
              style={[
                styles.followBtnText,
                { color: item.isFollowing ? colors.textPrimary : '#FFFFFF' },
              ]}
            >
              {item.isFollowing ? 'Following' : 'Follow'}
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

      {/* Sticky Search Header + Category Chips */}
      <View style={styles.stickyHeader}>
        <View style={styles.searchPill}>
          <Ionicons name="search" size={18} color={colors.textSecondary} />
          <TextInput
            style={styles.searchInput}
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search matches, teams, players"
            placeholderTextColor={colors.textSecondary}
            returnKeyType="search"
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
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
        playersLoading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="small" color={colors.textSecondary} />
          </View>
        ) : (
          <FlatList
            key="players-list"
            data={players}
            keyExtractor={(item, idx) => item._id || String(idx)}
            renderItem={renderPlayerRow}
            refreshControl={
              <RefreshControl
                refreshing={isRefreshing}
                onRefresh={handleRefresh}
                tintColor={colors.textSecondary}
              />
            }
            ListEmptyComponent={
              <View style={styles.emptyBox}>
                <Ionicons name="people-outline" size={40} color={colors.textTertiary} />
                <Text style={styles.emptyTitle}>No players found</Text>
                <Text style={styles.emptySub}>Try searching a different player name.</Text>
              </View>
            }
          />
        )
      ) : isLoading && !isRefreshing ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="small" color={colors.textSecondary} />
        </View>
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
            <View style={styles.emptyBox}>
              <Ionicons name="search-outline" size={40} color={colors.textTertiary} />
              <Text style={styles.emptyTitle}>No matching matches</Text>
              <Text style={styles.emptySub}>
                Try another category chip or create a new match.
              </Text>
            </View>
          }
        />
      )}

      <MatchOptionsSheetModal
        visible={!!optionsMatch}
        match={optionsMatch}
        currentUserId={currentUser?._id}
        onClose={() => setOptionsMatch(null)}
        onOpenMatch={(m) => navigation.navigate(SCREENS.LIVE_MATCH, { matchId: m.matchId })}
        onRequestScorer={handleRequestScorer}
        onDeleteMatch={handleDeleteMatch}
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
    gridContent: {
      paddingBottom: 24,
    },
    gridRow: {
      gap: GRID_GAP,
      marginBottom: GRID_GAP,
    },
    gridTile: {
      width: TILE_WIDTH,
      height: TILE_HEIGHT,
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
    emptyBox: {
      alignItems: 'center',
      paddingHorizontal: 32,
      paddingVertical: 72,
      gap: 8,
    },
    emptyTitle: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    emptySub: {
      fontSize: 13.5,
      color: colors.textSecondary,
      textAlign: 'center',
    },
  });
}

export default HistoryScreen;
