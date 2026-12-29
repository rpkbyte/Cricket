import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  StatusBar,
  Dimensions,
  ActivityIndicator,
  RefreshControl,
  Modal,
  Alert,
  Share,
  Platform,
} from 'react-native';
import { useSelector } from 'react-redux';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '~/hooks/useTheme';
import Header from '~/components/Header';
import Avatar from '~/components/Avatar';
import EditProfileModal from '~/components/EditProfileModal';
import FollowListModal from '~/components/FollowListModal';
import { authService } from '~/services/authService';
import { userApi } from '~/services/api';
import {
  selectUser,
  selectIsLoggedIn,
  selectAuthLoading,
  selectAuthError,
  selectPlayerProfile,
  selectFollowersCount,
  selectFollowingCount,
} from '~/store/authSlice';
import { ENV, SCREENS } from '~/constants';
import { formatCompactCount, toHandle } from '~/utils/helpers';
import { triggerLightHaptic } from '~/utils/haptics';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const GRID_GAP = 1.5;
const TILE_WIDTH = (SCREEN_WIDTH - GRID_GAP * 2) / 3;
const TILE_HEIGHT = Math.round(TILE_WIDTH * 1.28);

// Configure Google Sign-In safely on native platforms only
let GoogleSigninModule = null;
if (Platform.OS !== 'web') {
  try {
    GoogleSigninModule = require('@react-native-google-signin/google-signin');
    GoogleSigninModule.GoogleSignin?.configure({
      webClientId: ENV.GOOGLE.WEB_CLIENT_ID,
      offlineAccess: true,
    });
  } catch (e) {}
}

/**
 * ProfileScreen (Tab 5 — Profile)
 * Exact modern Instagram Profile layout:
 * - Top bar (@handle + Create + Light/Dark switch + Menu)
 * - Header (84px Avatar left + 3 stat columns Matches / Runs / Wickets right)
 * - Bio + Followers/Following + Edit Profile / Share Profile grey pills
 * - Highlights circles (Achievements & Milestones)
 * - Icon sub-tabs (Grid | Stats | Saved) + 3-column 3:4 match grid
 */
const ProfileScreen = () => {
  const { colors, isDark, toggleTheme } = useTheme();
  const insets = useSafeAreaInsets();
  const user = useSelector(selectUser);
  const playerProfile = useSelector(selectPlayerProfile);
  const followersCount = useSelector(selectFollowersCount);
  const followingCount = useSelector(selectFollowingCount);
  const isLoggedIn = useSelector(selectIsLoggedIn);
  const isLoading = useSelector(selectAuthLoading);
  const error = useSelector(selectAuthError);
  const navigation = useNavigation();

  const styles = useMemo(() => createStyles(colors, insets), [colors, insets]);

  const [isRefreshing, setIsRefreshing] = useState(false);
  const [subTab, setSubTab] = useState('grid'); // 'grid' | 'stats' | 'saved'
  const [myMatches, setMyMatches] = useState([]);
  const [savedMatches, setSavedMatches] = useState([]);
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [menuVisible, setMenuVisible] = useState(false);
  const [followModal, setFollowModal] = useState({ visible: false, mode: 'followers' });

  const loadProfileData = useCallback(async () => {
    if (!isLoggedIn) return;
    setIsRefreshing(true);
    try {
      await authService.refreshProfile();
      const [matchesRes, bookmarksRes] = await Promise.all([
        userApi.getMatchHistory(),
        userApi.getBookmarks(),
      ]);
      if (matchesRes?.success) {
        setMyMatches(matchesRes.data || []);
      }
      if (bookmarksRes?.success) {
        setSavedMatches(bookmarksRes.data || []);
      }
    } catch (err) {
      console.warn('[Profile] Error loading data:', err?.message);
    } finally {
      setIsRefreshing(false);
    }
  }, [isLoggedIn]);

  useFocusEffect(
    useCallback(() => {
      if (isLoggedIn) {
        loadProfileData();
      }
    }, [isLoggedIn, loadProfileData])
  );

  useEffect(() => {
    if (!isLoggedIn) {
      setMyMatches([]);
      setSavedMatches([]);
    }
  }, [isLoggedIn]);

  const handleLogin = async () => {
    if (Platform.OS === 'web' || !GoogleSigninModule?.GoogleSignin) {
      Alert.alert(
        'Native Sign-In',
        'Google Sign-In uses native Android/iOS Play Services. Open on a mobile device or simulator to sign in.'
      );
      return;
    }

    const { GoogleSignin, statusCodes } = GoogleSigninModule;
    try {
      await GoogleSignin.hasPlayServices();
      const userInfo = await GoogleSignin.signIn();
      const idToken = userInfo?.data?.idToken || userInfo?.idToken;
      if (idToken) {
        authService.handleGoogleLogin(idToken);
      }
    } catch (err) {
      if (err.code === statusCodes?.SIGN_IN_CANCELLED) {
        console.log('[GoogleAuth] Cancelled');
      } else if (err.code === statusCodes?.IN_PROGRESS) {
        console.log('[GoogleAuth] In progress');
      } else {
        console.error('[GoogleAuth] Error:', err);
        Alert.alert('Sign-In Failed', err?.message || 'Unable to sign in with Google');
      }
    }
  };

  const handleShareProfile = async () => {
    triggerLightHaptic();
    const stats = playerProfile?.stats || {};
    const name = playerProfile?.displayName || user?.name || 'Cricketer';
    try {
      await Share.share({
        message: `${name} (@${toHandle(name)}) on Cricket — ${stats.matchesPlayed || 0} Matches, ${stats.totalRuns || 0} Runs, ${stats.totalWickets || 0} Wickets.`,
      });
    } catch (e) {}
  };

  const handleLogout = () => {
    setMenuVisible(false);
    authService.logout();
  };

  const handle = toHandle(playerProfile?.displayName || user?.name || 'cricketer');
  const stats = playerProfile?.stats || {};
  const achievements = playerProfile?.achievements || [];
  const hasLiveMatch = myMatches.some((m) => m.status === 'live');

  const highlights = useMemo(() => {
    const items = [
      {
        id: 'played',
        title: `${stats.matchesPlayed || 0} Played`,
        icon: 'trophy-outline',
        detail: `You have played ${stats.matchesPlayed || 0} matches with ${stats.totalRuns || 0} runs and ${stats.totalWickets || 0} wickets.`,
      },
      {
        id: 'created',
        title: `${stats.matchesCreated || 0} Hosted`,
        icon: 'add-circle-outline',
        detail: `You created and hosted ${stats.matchesCreated || 0} cricket matches.`,
      },
      {
        id: 'scored',
        title: `${stats.matchesScored || 0} Scored`,
        icon: 'create-outline',
        detail: `You scored live balls in ${stats.matchesScored || 0} matches.`,
      },
    ];

    achievements.slice(0, 6).forEach((ach, idx) => {
      items.push({
        id: ach._id || `ach-${idx}`,
        title: ach.title,
        icon: 'ribbon-outline',
        detail: ach.description || ach.title,
      });
    });

    return items;
  }, [stats, achievements]);

  const roleLabel =
    playerProfile?.role === 'batsman'
      ? 'Batsman'
      : playerProfile?.role === 'bowler'
        ? 'Bowler'
        : 'All-Rounder';

  const initials = (n) => (n || '?').trim().substring(0, 3).toUpperCase();

  const renderGridMatches = (list, emptyTitle, emptySub) => {
    if (list.length === 0) {
      return (
        <View style={styles.emptyGridBox}>
          <View style={styles.emptyIconCircle}>
            <Ionicons name="camera-outline" size={30} color={colors.textPrimary} />
          </View>
          <Text style={styles.emptyGridTitle}>{emptyTitle}</Text>
          <Text style={styles.emptyGridSub}>{emptySub}</Text>
        </View>
      );
    }

    return (
      <View style={styles.gridWrap}>
        {list.map((item, idx) => {
          const teamA = item.teams?.[0]?.name || 'Team A';
          const teamB = item.teams?.[1]?.name || 'Team B';
          const isLive = item.status === 'live';
          const runs = item.score?.runs ?? 0;
          const wickets = item.score?.wickets ?? 0;

          return (
            <TouchableOpacity
              key={item.matchId || item._id || idx}
              style={styles.gridTile}
              activeOpacity={0.82}
              onPress={() => navigation.navigate(SCREENS.LIVE_MATCH, { matchId: item.matchId })}
            >
              <View style={styles.tileTop}>
                {isLive ? (
                  <View style={[styles.liveDot, { backgroundColor: colors.danger }]} />
                ) : (
                  <Text style={styles.tileFormat}>{(item.format || 'T20').toUpperCase()}</Text>
                )}
              </View>
              <View style={styles.tileMid}>
                <Text style={styles.tileMatchup} numberOfLines={1}>
                  {initials(teamA)} v {initials(teamB)}
                </Text>
                <Text style={styles.tileScore}>
                  {item.status === 'waiting' ? 'WAIT' : `${runs}/${wickets}`}
                </Text>
              </View>
              <Text style={styles.tileBottom} numberOfLines={1}>
                {item.performance
                  ? `${item.performance.runs}R • ${item.performance.wickets}W`
                  : `${item.overs || 20} Ov`}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    );
  };

  if (!isLoggedIn) {
    return (
      <View style={styles.screen}>
        <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor={colors.background} />
        <Header
          title="Profile"
          alignLeft
          rightComponent={
            <TouchableOpacity onPress={toggleTheme} style={styles.headerIconBtn}>
              <Ionicons name={isDark ? 'sunny-outline' : 'moon-outline'} size={22} color={colors.textPrimary} />
            </TouchableOpacity>
          }
        />

        <View style={styles.guestWrap}>
          <View style={styles.guestLogoCircle}>
            <MaterialCommunityIcons name="cricket" size={44} color={colors.textPrimary} />
          </View>
          <Text style={styles.guestTitle}>Cricket Profile</Text>
          <Text style={styles.guestSub}>
            Sign in with Google to track your matches, runs, wickets, saved scorecards, and followers.
          </Text>

          <TouchableOpacity
            style={styles.googleCta}
            onPress={handleLogin}
            disabled={isLoading}
            activeOpacity={0.85}
          >
            {isLoading ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <>
                <Ionicons name="logo-google" size={18} color="#FFFFFF" />
                <Text style={styles.googleCtaText}>Continue with Google</Text>
              </>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.previewCta}
            onPress={() =>
              navigation.navigate(SCREENS.LIVE_MATCH, {
                matchId: 'MATCH-LIVE1',
                previewScorer: true,
              })
            }
            activeOpacity={0.85}
          >
            <MaterialCommunityIcons name="cricket" size={18} color={colors.textPrimary} />
            <Text style={styles.previewCtaText}>Preview Scorer Center (Demo)</Text>
          </TouchableOpacity>

          {error ? <Text style={styles.errorText}>{error}</Text> : null}
        </View>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor={colors.background} />

      {/* Instagram Profile Top Bar */}
      <Header
        title={handle}
        alignLeft
        showHairline={false}
        titleStyle={styles.topUsername}
        rightComponent={
          <View style={styles.headerRight}>
            <TouchableOpacity
              style={styles.headerIconBtn}
              onPress={() => {
                triggerLightHaptic();
                navigation.navigate(SCREENS.CREATE);
              }}
              accessibilityLabel="Create match"
            >
              <MaterialCommunityIcons name="plus-box-outline" size={24} color={colors.textPrimary} />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.headerIconBtn}
              onPress={() => {
                triggerLightHaptic();
                toggleTheme();
              }}
              accessibilityLabel="Toggle theme"
            >
              <Ionicons name={isDark ? 'sunny-outline' : 'moon-outline'} size={22} color={colors.textPrimary} />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.headerIconBtn}
              onPress={() => {
                triggerLightHaptic();
                setMenuVisible(true);
              }}
              accessibilityLabel="Profile menu"
            >
              <Ionicons name="menu-outline" size={26} color={colors.textPrimary} />
            </TouchableOpacity>
          </View>
        }
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={loadProfileData}
            tintColor={colors.textSecondary}
          />
        }
      >
        {/* Profile Header Row: Avatar Left + 3 Stat Columns Right */}
        <View style={styles.profileHeaderRow}>
          <Avatar uri={user?.avatar} name={playerProfile?.displayName || user?.name} size={84} showRing={hasLiveMatch} />

          <View style={styles.statsColumns}>
            <TouchableOpacity style={styles.statCol} onPress={() => setSubTab('grid')}>
              <Text style={styles.statCount}>{formatCompactCount(stats.matchesPlayed || myMatches.length || 0)}</Text>
              <Text style={styles.statLabel}>Matches</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.statCol} onPress={() => setSubTab('stats')}>
              <Text style={styles.statCount}>{formatCompactCount(stats.totalRuns || 0)}</Text>
              <Text style={styles.statLabel}>Runs</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.statCol} onPress={() => setSubTab('stats')}>
              <Text style={styles.statCount}>{formatCompactCount(stats.totalWickets || 0)}</Text>
              <Text style={styles.statLabel}>Wickets</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Bio Block */}
        <View style={styles.bioBlock}>
          <Text style={styles.displayName}>{playerProfile?.displayName || user?.name}</Text>
          <Text style={styles.roleCategory}>{roleLabel}</Text>
          {playerProfile?.bio ? (
            <Text style={styles.bioText}>{playerProfile.bio}</Text>
          ) : (
            <Text style={styles.bioPlaceholder}>Tap Edit profile to add your cricket bio</Text>
          )}

          <View style={styles.followInlineRow}>
            <TouchableOpacity onPress={() => setFollowModal({ visible: true, mode: 'followers' })}>
              <Text style={styles.followInlineText}>
                <Text style={styles.followInlineBold}>{followersCount}</Text> followers
              </Text>
            </TouchableOpacity>
            <Text style={styles.followDot}>•</Text>
            <TouchableOpacity onPress={() => setFollowModal({ visible: true, mode: 'following' })}>
              <Text style={styles.followInlineText}>
                <Text style={styles.followInlineBold}>{followingCount}</Text> following
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Dual Grey Pill Buttons: Edit Profile + Share Profile */}
        <View style={styles.actionButtonsRow}>
          <TouchableOpacity
            style={styles.pillBtn}
            onPress={() => {
              triggerLightHaptic();
              setEditModalVisible(true);
            }}
            activeOpacity={0.75}
          >
            <Text style={styles.pillBtnText}>Edit profile</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.pillBtn} onPress={handleShareProfile} activeOpacity={0.75}>
            <Text style={styles.pillBtnText}>Share profile</Text>
          </TouchableOpacity>
        </View>

        {/* Highlights Circles */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.highlightsRow}
        >
          {highlights.map((h) => (
            <TouchableOpacity
              key={h.id}
              style={styles.highlightItem}
              onPress={() => Alert.alert(h.title, h.detail)}
              activeOpacity={0.75}
            >
              <View style={styles.highlightCircleOuter}>
                <View style={styles.highlightCircleInner}>
                  <Ionicons name={h.icon} size={24} color={colors.textPrimary} />
                </View>
              </View>
              <Text style={styles.highlightLabel} numberOfLines={1}>
                {h.title}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {/* Icon Sub-Tabs: Grid | Stats | Saved */}
        <View style={styles.subTabsRow}>
          <TouchableOpacity
            style={[styles.subTab, subTab === 'grid' && styles.subTabActive]}
            onPress={() => setSubTab('grid')}
          >
            <Ionicons
              name={subTab === 'grid' ? 'grid' : 'grid-outline'}
              size={22}
              color={subTab === 'grid' ? colors.textPrimary : colors.textSecondary}
            />
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.subTab, subTab === 'stats' && styles.subTabActive]}
            onPress={() => setSubTab('stats')}
          >
            <Ionicons
              name={subTab === 'stats' ? 'stats-chart' : 'stats-chart-outline'}
              size={22}
              color={subTab === 'stats' ? colors.textPrimary : colors.textSecondary}
            />
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.subTab, subTab === 'saved' && styles.subTabActive]}
            onPress={() => setSubTab('saved')}
          >
            <Ionicons
              name={subTab === 'saved' ? 'bookmark' : 'bookmark-outline'}
              size={22}
              color={subTab === 'saved' ? colors.textPrimary : colors.textSecondary}
            />
          </TouchableOpacity>
        </View>

        {/* Sub-Tab Content */}
        {subTab === 'grid' &&
          renderGridMatches(
            myMatches,
            'No matches yet',
            'Matches you create, play in, or score will appear in this grid.'
          )}

        {subTab === 'saved' &&
          renderGridMatches(
            savedMatches,
            'No saved matches',
            'Bookmark matches from your Home feed or Live center to revisit them here.'
          )}

        {subTab === 'stats' && (
          <View style={styles.statsTabContent}>
            {[
              { label: 'Matches Played', value: stats.matchesPlayed || 0, icon: 'trophy-outline' },
              { label: 'Total Career Runs', value: stats.totalRuns || 0, icon: 'flash-outline' },
              { label: 'Total Career Wickets', value: stats.totalWickets || 0, icon: 'baseball-outline' },
              { label: 'Matches Hosted', value: stats.matchesCreated || 0, icon: 'add-circle-outline' },
              { label: 'Matches Scored', value: stats.matchesScored || 0, icon: 'create-outline' },
            ].map((row) => (
              <View key={row.label} style={styles.statDetailRow}>
                <View style={styles.statDetailLeft}>
                  <Ionicons name={row.icon} size={20} color={colors.textSecondary} />
                  <Text style={styles.statDetailLabel}>{row.label}</Text>
                </View>
                <Text style={styles.statDetailValue}>{row.value}</Text>
              </View>
            ))}

            {achievements.length > 0 && (
              <View style={styles.achievementsSection}>
                <Text style={styles.achievementsHeading}>Earned Badges</Text>
                {achievements.map((a, idx) => (
                  <View key={a._id || idx} style={styles.achievementRow}>
                    <Ionicons name="ribbon" size={20} color={colors.primary} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.achievementTitle}>{a.title}</Text>
                      <Text style={styles.achievementDesc}>{a.description}</Text>
                    </View>
                  </View>
                ))}
              </View>
            )}
          </View>
        )}
      </ScrollView>

      {/* Edit Profile Modal */}
      <EditProfileModal
        visible={editModalVisible}
        user={user}
        playerProfile={playerProfile}
        onClose={() => setEditModalVisible(false)}
      />

      {/* Followers / Following Modal */}
      <FollowListModal
        visible={followModal.visible}
        userId={user?._id}
        mode={followModal.mode}
        onClose={() => setFollowModal((prev) => ({ ...prev, visible: false }))}
        onSelectUser={(uid, name, avatar) => {
          if (uid !== user?._id) {
            navigation.navigate(SCREENS.USER_PROFILE, { userId: uid, name, avatar });
          }
        }}
      />

      {/* Account Menu Bottom Sheet */}
      <Modal
        visible={menuVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setMenuVisible(false)}
      >
        <View style={[styles.menuOverlay, { backgroundColor: colors.overlay }]}>
          <TouchableOpacity style={{ flex: 1 }} activeOpacity={1} onPress={() => setMenuVisible(false)} />
          <View style={styles.menuSheet}>
            <View style={styles.grabberRow}>
              <View style={styles.grabber} />
            </View>

            <TouchableOpacity
              style={styles.menuRow}
              onPress={() => {
                setMenuVisible(false);
                toggleTheme();
              }}
            >
              <Ionicons name={isDark ? 'sunny-outline' : 'moon-outline'} size={22} color={colors.textPrimary} />
              <Text style={styles.menuText}>Switch to {isDark ? 'Light' : 'OLED Dark'} mode</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.menuRow}
              onPress={() => {
                setMenuVisible(false);
                setEditModalVisible(true);
              }}
            >
              <Ionicons name="person-outline" size={22} color={colors.textPrimary} />
              <Text style={styles.menuText}>Edit profile & bio</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.menuRow}
              onPress={() => {
                setMenuVisible(false);
                setSubTab('saved');
              }}
            >
              <Ionicons name="bookmark-outline" size={22} color={colors.textPrimary} />
              <Text style={styles.menuText}>Saved matches</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.menuRow}
              onPress={() => {
                setMenuVisible(false);
                loadProfileData();
              }}
            >
              <Ionicons name="refresh-outline" size={22} color={colors.textPrimary} />
              <Text style={styles.menuText}>Refresh career stats</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.menuRow} onPress={handleLogout}>
              <Ionicons name="log-out-outline" size={22} color={colors.danger} />
              <Text style={[styles.menuText, { color: colors.danger }]}>Log out</Text>
            </TouchableOpacity>

            <Text style={styles.versionNote}>Cricket v{ENV.APP_VERSION}</Text>
          </View>
        </View>
      </Modal>
    </View>
  );
};

function createStyles(colors, insets) {
  return StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: colors.background,
    },
    topUsername: {
      fontSize: 20,
      fontWeight: '700',
    },
    headerRight: {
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
    guestWrap: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 32,
      gap: 12,
    },
    guestLogoCircle: {
      width: 84,
      height: 84,
      borderRadius: 42,
      borderWidth: 1.5,
      borderColor: colors.textPrimary,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 4,
    },
    guestTitle: {
      fontSize: 20,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    guestSub: {
      fontSize: 14,
      color: colors.textSecondary,
      textAlign: 'center',
      lineHeight: 20,
      marginBottom: 8,
    },
    googleCta: {
      width: '100%',
      maxWidth: 320,
      height: 44,
      borderRadius: 8,
      backgroundColor: colors.primary,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 10,
    },
    googleCtaText: {
      color: '#FFFFFF',
      fontSize: 14.5,
      fontWeight: '600',
    },
    previewCta: {
      width: '100%',
      maxWidth: 320,
      height: 44,
      borderRadius: 8,
      backgroundColor: colors.chipBg,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
    },
    previewCtaText: {
      color: colors.textPrimary,
      fontSize: 14.5,
      fontWeight: '600',
    },
    errorText: {
      color: colors.danger,
      fontSize: 13,
      marginTop: 6,
    },
    profileHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 16,
      paddingTop: 12,
      paddingBottom: 10,
      gap: 20,
    },
    statsColumns: {
      flex: 1,
      flexDirection: 'row',
      justifyContent: 'space-around',
    },
    statCol: {
      alignItems: 'center',
    },
    statCount: {
      fontSize: 17,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    statLabel: {
      fontSize: 13,
      color: colors.textPrimary,
      marginTop: 1,
    },
    bioBlock: {
      paddingHorizontal: 16,
      gap: 2,
    },
    displayName: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    roleCategory: {
      fontSize: 13,
      color: colors.textSecondary,
    },
    bioText: {
      fontSize: 13.5,
      color: colors.textPrimary,
      lineHeight: 18,
      marginTop: 2,
    },
    bioPlaceholder: {
      fontSize: 13,
      color: colors.textTertiary,
      marginTop: 2,
    },
    followInlineRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginTop: 6,
    },
    followInlineText: {
      fontSize: 13,
      color: colors.textSecondary,
    },
    followInlineBold: {
      fontWeight: '700',
      color: colors.textPrimary,
    },
    followDot: {
      color: colors.textTertiary,
      fontSize: 12,
    },
    actionButtonsRow: {
      flexDirection: 'row',
      paddingHorizontal: 16,
      paddingTop: 14,
      gap: 8,
    },
    pillBtn: {
      flex: 1,
      height: 34,
      borderRadius: 8,
      backgroundColor: colors.chipBg,
      alignItems: 'center',
      justifyContent: 'center',
    },
    pillBtnText: {
      fontSize: 13.5,
      fontWeight: '600',
      color: colors.chipText,
    },
    highlightsRow: {
      paddingHorizontal: 14,
      paddingTop: 16,
      paddingBottom: 14,
      gap: 16,
    },
    highlightItem: {
      width: 66,
      alignItems: 'center',
      gap: 5,
    },
    highlightCircleOuter: {
      width: 62,
      height: 62,
      borderRadius: 31,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 3,
      alignItems: 'center',
      justifyContent: 'center',
    },
    highlightCircleInner: {
      width: '100%',
      height: '100%',
      borderRadius: 28,
      backgroundColor: colors.surfaceElevated,
      alignItems: 'center',
      justifyContent: 'center',
    },
    highlightLabel: {
      fontSize: 11.5,
      color: colors.textPrimary,
      textAlign: 'center',
    },
    subTabsRow: {
      flexDirection: 'row',
      borderTopWidth: StyleSheet.hairlineWidth,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderColor: colors.hairline,
    },
    subTab: {
      flex: 1,
      height: 44,
      alignItems: 'center',
      justifyContent: 'center',
      borderBottomWidth: 1.5,
      borderBottomColor: 'transparent',
    },
    subTabActive: {
      borderBottomColor: colors.textPrimary,
    },
    gridWrap: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: GRID_GAP,
      paddingBottom: 24,
    },
    gridTile: {
      width: TILE_WIDTH,
      height: TILE_HEIGHT,
      backgroundColor: colors.surfaceElevated,
      padding: 8,
      justifyContent: 'space-between',
    },
    tileTop: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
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
    tileMid: {
      alignItems: 'center',
      gap: 2,
    },
    tileMatchup: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    tileScore: {
      fontSize: 18,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    tileBottom: {
      fontSize: 11,
      color: colors.textSecondary,
    },
    emptyGridBox: {
      alignItems: 'center',
      paddingHorizontal: 32,
      paddingVertical: 56,
      gap: 8,
    },
    emptyIconCircle: {
      width: 64,
      height: 64,
      borderRadius: 32,
      borderWidth: 1.5,
      borderColor: colors.textPrimary,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 4,
    },
    emptyGridTitle: {
      fontSize: 17,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    emptyGridSub: {
      fontSize: 13.5,
      color: colors.textSecondary,
      textAlign: 'center',
      lineHeight: 19,
    },
    statsTabContent: {
      paddingBottom: 32,
    },
    statDetailRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      paddingVertical: 15,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.hairline,
    },
    statDetailLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    statDetailLabel: {
      fontSize: 14.5,
      color: colors.textPrimary,
    },
    statDetailValue: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    achievementsSection: {
      paddingHorizontal: 16,
      paddingTop: 18,
      gap: 12,
    },
    achievementsHeading: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    achievementRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingVertical: 8,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.hairline,
    },
    achievementTitle: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    achievementDesc: {
      fontSize: 12.5,
      color: colors.textSecondary,
      marginTop: 1,
    },
    menuOverlay: {
      flex: 1,
      justifyContent: 'flex-end',
    },
    menuSheet: {
      backgroundColor: colors.sheetBg,
      borderTopLeftRadius: 16,
      borderTopRightRadius: 16,
      paddingBottom: Math.max(insets.bottom, 18),
      borderTopWidth: StyleSheet.hairlineWidth,
      borderColor: colors.hairline,
    },
    grabberRow: {
      alignItems: 'center',
      paddingVertical: 10,
    },
    grabber: {
      width: 36,
      height: 4,
      borderRadius: 2,
      backgroundColor: colors.border,
    },
    menuRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 14,
      paddingHorizontal: 18,
      paddingVertical: 15,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.hairline,
    },
    menuText: {
      fontSize: 15,
      fontWeight: '500',
      color: colors.textPrimary,
    },
    versionNote: {
      textAlign: 'center',
      fontSize: 12,
      color: colors.textTertiary,
      paddingTop: 12,
    },
  });
}

export default ProfileScreen;
