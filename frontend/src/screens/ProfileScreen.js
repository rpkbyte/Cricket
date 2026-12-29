import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  StatusBar,
  useWindowDimensions,
  ActivityIndicator,
  RefreshControl,
  Modal,
  Share,
  Platform,
} from 'react-native';
import { useSelector } from 'react-redux';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as WebBrowser from 'expo-web-browser';
import * as Google from 'expo-auth-session/providers/google';
import * as AppleAuthentication from 'expo-apple-authentication';

import { useTheme } from '~/hooks/useTheme';
import Header from '~/components/Header';
import Avatar from '~/components/Avatar';
import EditProfileModal from '~/components/EditProfileModal';
import FollowListModal from '~/components/FollowListModal';
import ResponsiveShell from '~/components/ResponsiveShell';
import { ProfileSkeleton, ErrorState, EmptyState } from '~/components/StateViews';
import { showToast } from '~/components/Toast';
import { showAlert, showConfirm } from '~/utils/dialog';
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

const GRID_GAP = 1.5;

WebBrowser.maybeCompleteAuthSession();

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
  const { width: windowWidth } = useWindowDimensions();
  const user = useSelector(selectUser);
  const playerProfile = useSelector(selectPlayerProfile);
  const followersCount = useSelector(selectFollowersCount);
  const followingCount = useSelector(selectFollowingCount);
  const isLoggedIn = useSelector(selectIsLoggedIn);
  const isLoading = useSelector(selectAuthLoading);
  const error = useSelector(selectAuthError);
  const navigation = useNavigation();

  const containerWidth = Math.min(windowWidth, 935);
  const gridContentWidth = Math.max(240, containerWidth - (windowWidth >= 768 ? 2 : 0));
  const tileWidth = Math.floor(((gridContentWidth - GRID_GAP * 2) / 3) * 10) / 10;
  const tileHeight = Math.round(tileWidth * 1.28);

  const styles = useMemo(() => createStyles(colors, insets), [colors, insets]);

  const [isRefreshing, setIsRefreshing] = useState(false);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileLoadError, setProfileLoadError] = useState(null);
  const [subTab, setSubTab] = useState('grid'); // 'grid' | 'stats' | 'saved'
  const [myMatches, setMyMatches] = useState([]);
  const [savedMatches, setSavedMatches] = useState([]);
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [menuVisible, setMenuVisible] = useState(false);
  const [followModal, setFollowModal] = useState({ visible: false, mode: 'followers' });
  const [appleAuthAvailable, setAppleAuthAvailable] = useState(false);

  const hasLoadedOnceRef = useRef(false);
  const handledWebAuthRef = useRef(null);

  const [webAuthRequest, webAuthResponse, promptWebGoogleAsync] = Google.useIdTokenAuthRequest({
    webClientId: ENV.GOOGLE.WEB_CLIENT_ID || '',
    androidClientId: ENV.GOOGLE.ANDROID_CLIENT_ID || '',
    iosClientId: ENV.GOOGLE.IOS_CLIENT_ID || '',
  });

  useEffect(() => {
    let mounted = true;
    if (Platform.OS === 'ios') {
      AppleAuthentication.isAvailableAsync()
        .then((available) => {
          if (mounted) setAppleAuthAvailable(Boolean(available));
        })
        .catch(() => {
          if (mounted) setAppleAuthAvailable(false);
        });
    }
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'web' || !webAuthResponse) return;
    if (handledWebAuthRef.current === webAuthResponse) return;
    handledWebAuthRef.current = webAuthResponse;

    if (webAuthResponse.type === 'success') {
      const idToken =
        webAuthResponse.params?.id_token || webAuthResponse.authentication?.idToken;
      if (!idToken) {
        showAlert(
          'Sign-In Failed',
          'Google did not return an ID token. Please verify your Web OAuth Client ID and redirect URI.'
        );
        return;
      }
      authService.handleGoogleLogin(idToken).then((res) => {
        if (!res?.success) {
          showAlert(
            'Sign-In Failed',
            res?.message || 'Unable to verify your Google account with the server.'
          );
        } else {
          showToast('Signed in with Google', 'success');
        }
      });
    } else if (webAuthResponse.type === 'error') {
      const errorMsg =
        webAuthResponse.error?.message ||
        webAuthResponse.params?.error_description ||
        webAuthResponse.params?.error ||
        'Google Sign-In could not be completed.';
      showAlert('Sign-In Failed', errorMsg);
    }
  }, [webAuthResponse]);

  useEffect(() => {
    if (!menuVisible || Platform.OS !== 'web' || typeof window === 'undefined') {
      return undefined;
    }
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        setMenuVisible(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [menuVisible]);

  const loadProfileData = useCallback(
    async (isRefresh = false) => {
      if (!isLoggedIn) return;
      if (isRefresh) {
        setIsRefreshing(true);
      } else if (!hasLoadedOnceRef.current) {
        setProfileLoading(true);
      }
      setProfileLoadError(null);

      try {
        const [, matchesRes, bookmarksRes] = await Promise.all([
          authService.refreshProfile(),
          userApi.getMatchHistory(),
          userApi.getBookmarks(),
        ]);

        if (matchesRes?.success === false) {
          throw new Error(matchesRes.message || 'Could not load match history.');
        }
        if (bookmarksRes?.success === false) {
          throw new Error(bookmarksRes.message || 'Could not load saved matches.');
        }

        setMyMatches(matchesRes?.data || []);
        setSavedMatches(bookmarksRes?.data || []);
        hasLoadedOnceRef.current = true;
      } catch (err) {
        const msg = err?.message || 'Unable to load your profile right now.';
        console.warn('[Profile] Error loading data:', msg);
        if (!hasLoadedOnceRef.current || !isRefresh) {
          setProfileLoadError(msg);
        } else {
          showToast(msg, 'error');
        }
      } finally {
        setProfileLoading(false);
        setIsRefreshing(false);
      }
    },
    [isLoggedIn]
  );

  useFocusEffect(
    useCallback(() => {
      if (isLoggedIn) {
        loadProfileData(false);
      }
    }, [isLoggedIn, loadProfileData])
  );

  useEffect(() => {
    if (!isLoggedIn) {
      hasLoadedOnceRef.current = false;
      setProfileLoading(false);
      setProfileLoadError(null);
      setMyMatches([]);
      setSavedMatches([]);
    }
  }, [isLoggedIn]);

  const handleLogin = async () => {
    if (Platform.OS === 'web') {
      if (!ENV.GOOGLE.WEB_CLIENT_ID) {
        showAlert(
          'Google Sign-In Unavailable',
          'Web Google OAuth requires GOOGLE_WEB_CLIENT_ID to be configured.'
        );
        return;
      }
      if (!webAuthRequest) {
        showAlert(
          'Google Sign-In Initializing',
          'Google OAuth is preparing. Please try again in a moment.'
        );
        return;
      }
      try {
        await promptWebGoogleAsync();
      } catch (err) {
        showAlert('Sign-In Failed', err?.message || 'Unable to open Google Sign-In.');
      }
      return;
    }

    if (!GoogleSigninModule?.GoogleSignin) {
      showAlert(
        'Native Sign-In Unavailable',
        'Google Sign-In is not available in this build. Please use a development or store build.'
      );
      return;
    }

    const { GoogleSignin, statusCodes } = GoogleSigninModule;
    try {
      await GoogleSignin.hasPlayServices();
      const userInfo = await GoogleSignin.signIn();
      const idToken = userInfo?.data?.idToken || userInfo?.idToken;
      if (idToken) {
        const res = await authService.handleGoogleLogin(idToken);
        if (!res?.success) {
          showAlert('Sign-In Failed', res?.message || 'Unable to sign in with Google');
        } else {
          showToast('Signed in with Google', 'success');
        }
      } else {
        showAlert('Sign-In Failed', 'Google did not return an ID token.');
      }
    } catch (err) {
      if (err.code === statusCodes?.SIGN_IN_CANCELLED) {
        console.log('[GoogleAuth] Cancelled');
      } else if (err.code === statusCodes?.IN_PROGRESS) {
        console.log('[GoogleAuth] In progress');
      } else {
        console.error('[GoogleAuth] Error:', err);
        showAlert('Sign-In Failed', err?.message || 'Unable to sign in with Google');
      }
    }
  };

  const handleAppleLogin = async () => {
    try {
      const credential = await AppleAuthentication.signInAsync({
        requestedScopes: [
          AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
          AppleAuthentication.AppleAuthenticationScope.EMAIL,
        ],
      });
      if (credential?.identityToken) {
        showAlert(
          'Apple Sign-In Pending Backend',
          'Apple authentication succeeded on device, but the backend Apple Sign-In endpoint is not enabled yet. Please sign in with Google for now.'
        );
      } else {
        showAlert('Apple Sign-In Failed', 'Apple did not return an identity token.');
      }
    } catch (err) {
      if (err?.code === 'ERR_REQUEST_CANCELED') {
        return;
      }
      showAlert('Apple Sign-In Unavailable', err?.message || 'Unable to complete Sign in with Apple.');
    }
  };

  const handleShareProfile = async () => {
    triggerLightHaptic();
    const statsData = playerProfile?.stats || {};
    const name = playerProfile?.displayName || user?.name || 'Cricketer';
    const userHandle = toHandle(name);
    const profileUrl =
      Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.origin && user?._id
        ? `${window.location.origin}/user/${user._id}`
        : user?._id
          ? `https://cricket.app/user/${user._id}`
          : '';
    const shareMessage = `${name} (@${userHandle}) on Cricket — ${statsData.matchesPlayed || 0} Matches, ${statsData.totalRuns || 0} Runs, ${statsData.totalWickets || 0} Wickets.${profileUrl ? ` ${profileUrl}` : ''}`;

    if (Platform.OS === 'web') {
      try {
        if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
          await navigator.share({
            title: `${name} (@${userHandle})`,
            text: shareMessage,
            url: profileUrl || undefined,
          });
          return;
        }
      } catch (err) {
        if (err?.name === 'AbortError') return;
      }

      try {
        if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(profileUrl || shareMessage);
          showToast('Profile link copied', 'success');
          return;
        }
      } catch (err) {
        console.warn('[Profile] Clipboard copy failed:', err?.message);
      }

      showAlert('Share Profile', profileUrl || shareMessage);
      return;
    }

    try {
      await Share.share({
        message: shareMessage,
        url: profileUrl || undefined,
      });
    } catch (err) {
      showToast('Could not open share sheet', 'error');
    }
  };

  const handleLogout = async () => {
    setMenuVisible(false);
    const confirmed = await showConfirm({
      title: 'Log out?',
      message: 'You can sign back in anytime with your Google account.',
      confirmText: 'Log out',
      cancelText: 'Cancel',
      destructive: true,
    });
    if (!confirmed) return;
    await authService.logout();
    showToast('Logged out', 'info');
  };

  const navigateFromMenu = (screenName) => {
    setMenuVisible(false);
    navigation.navigate(screenName);
  };

  const isModeratorOrAdmin = user?.role === 'admin' || user?.role === 'moderator';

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

  const renderGridMatches = (list, emptyTitle, emptySub, emptyIcon = 'camera-outline') => {
    if (list.length === 0) {
      return (
        <EmptyState
          icon={emptyIcon}
          title={emptyTitle}
          message={emptySub}
          style={styles.emptyGridState}
        />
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
              style={[styles.gridTile, { width: tileWidth, height: tileHeight }]}
              activeOpacity={0.82}
              onPress={() => navigation.navigate(SCREENS.LIVE_MATCH, { matchId: item.matchId })}
              accessibilityRole="button"
              accessibilityLabel={`${teamA} versus ${teamB} scorecard`}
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
        <ResponsiveShell maxWidth={935}>
          <Header
            title="Profile"
            alignLeft
            rightComponent={
              <View style={styles.headerRight}>
                <TouchableOpacity
                  onPress={toggleTheme}
                  style={styles.headerIconBtn}
                  accessibilityRole="button"
                  accessibilityLabel="Toggle theme"
                >
                  <Ionicons name={isDark ? 'sunny-outline' : 'moon-outline'} size={22} color={colors.textPrimary} />
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => {
                    triggerLightHaptic();
                    navigation.navigate(SCREENS.SETTINGS);
                  }}
                  style={styles.headerIconBtn}
                  accessibilityRole="button"
                  accessibilityLabel="Settings"
                >
                  <Ionicons name="settings-outline" size={22} color={colors.textPrimary} />
                </TouchableOpacity>
              </View>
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
              accessibilityRole="button"
              accessibilityLabel="Continue with Google"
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

            {Platform.OS === 'ios' && appleAuthAvailable && (
              <AppleAuthentication.AppleAuthenticationButton
                buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
                buttonStyle={
                  isDark
                    ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE
                    : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK
                }
                cornerRadius={8}
                style={styles.appleBtn}
                onPress={handleAppleLogin}
              />
            )}

            {error ? <Text style={styles.errorText}>{error}</Text> : null}
          </View>
        </ResponsiveShell>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor={colors.background} />

      <ResponsiveShell maxWidth={935}>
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
                accessibilityRole="button"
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
                accessibilityRole="button"
                accessibilityLabel="Toggle theme"
              >
                <Ionicons name={isDark ? 'sunny-outline' : 'moon-outline'} size={22} color={colors.textPrimary} />
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.headerIconBtn}
                onPress={() => {
                  triggerLightHaptic();
                  navigation.navigate(SCREENS.SETTINGS);
                }}
                accessibilityRole="button"
                accessibilityLabel="Settings"
              >
                <Ionicons name="settings-outline" size={22} color={colors.textPrimary} />
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.headerIconBtn}
                onPress={() => {
                  triggerLightHaptic();
                  setMenuVisible(true);
                }}
                accessibilityRole="button"
                accessibilityLabel="Profile menu"
              >
                <Ionicons name="menu-outline" size={26} color={colors.textPrimary} />
              </TouchableOpacity>
            </View>
          }
        />

        {isLoading || (profileLoading && !hasLoadedOnceRef.current) ? (
          <ScrollView showsVerticalScrollIndicator={false}>
            <ProfileSkeleton />
          </ScrollView>
        ) : profileLoadError ? (
          <View style={styles.errorStateWrap}>
            <ErrorState
              title="Could not load profile"
              message={profileLoadError}
              onRetry={() => loadProfileData(false)}
            />
          </View>
        ) : (
          <ScrollView
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={isRefreshing}
                onRefresh={() => loadProfileData(true)}
                tintColor={colors.textSecondary}
              />
            }
          >
            {/* Profile Header Row: Avatar Left + 3 Stat Columns Right */}
            <View style={styles.profileHeaderRow}>
              <Avatar uri={user?.avatar} name={playerProfile?.displayName || user?.name} size={84} showRing={hasLiveMatch} />

              <View style={styles.statsColumns}>
                <TouchableOpacity
                  style={styles.statCol}
                  onPress={() => setSubTab('grid')}
                  accessibilityRole="button"
                  accessibilityLabel="Matches played"
                >
                  <Text style={styles.statCount}>{formatCompactCount(stats.matchesPlayed || myMatches.length || 0)}</Text>
                  <Text style={styles.statLabel}>Matches</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.statCol}
                  onPress={() => setSubTab('stats')}
                  accessibilityRole="button"
                  accessibilityLabel="Career runs"
                >
                  <Text style={styles.statCount}>{formatCompactCount(stats.totalRuns || 0)}</Text>
                  <Text style={styles.statLabel}>Runs</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.statCol}
                  onPress={() => setSubTab('stats')}
                  accessibilityRole="button"
                  accessibilityLabel="Career wickets"
                >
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
                <TouchableOpacity
                  onPress={() => setFollowModal({ visible: true, mode: 'followers' })}
                  accessibilityRole="button"
                  accessibilityLabel="View followers"
                >
                  <Text style={styles.followInlineText}>
                    <Text style={styles.followInlineBold}>{followersCount}</Text> followers
                  </Text>
                </TouchableOpacity>
                <Text style={styles.followDot}>•</Text>
                <TouchableOpacity
                  onPress={() => setFollowModal({ visible: true, mode: 'following' })}
                  accessibilityRole="button"
                  accessibilityLabel="View following"
                >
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
                accessibilityRole="button"
                accessibilityLabel="Edit profile"
              >
                <Text style={styles.pillBtnText}>Edit profile</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.pillBtn}
                onPress={handleShareProfile}
                activeOpacity={0.75}
                accessibilityRole="button"
                accessibilityLabel="Share profile"
              >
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
                  onPress={() => showAlert(h.title, h.detail)}
                  activeOpacity={0.75}
                  accessibilityRole="button"
                  accessibilityLabel={h.title}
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
                accessibilityRole="tab"
                accessibilityLabel="Matches grid"
                accessibilityState={{ selected: subTab === 'grid' }}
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
                accessibilityRole="tab"
                accessibilityLabel="Career statistics"
                accessibilityState={{ selected: subTab === 'stats' }}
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
                accessibilityRole="tab"
                accessibilityLabel="Saved matches"
                accessibilityState={{ selected: subTab === 'saved' }}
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
                'Bookmark matches from your Home feed or Live center to revisit them here.',
                'bookmark-outline'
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
        )}
      </ResponsiveShell>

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
        statusBarTranslucent
      >
        <View style={[styles.menuOverlay, { backgroundColor: colors.overlay }]}>
          <TouchableOpacity
            style={{ flex: 1 }}
            activeOpacity={1}
            onPress={() => setMenuVisible(false)}
            accessibilityRole="button"
            accessibilityLabel="Close menu"
          />
          <View style={styles.menuSheet} accessibilityViewIsModal>
            <View style={styles.grabberRow}>
              <View style={styles.grabber} />
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              <TouchableOpacity
                style={styles.menuRow}
                onPress={() => navigateFromMenu(SCREENS.SETTINGS)}
                accessibilityRole="button"
                accessibilityLabel="Settings"
              >
                <Ionicons name="settings-outline" size={22} color={colors.textPrimary} />
                <Text style={styles.menuText}>Settings</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.menuRow}
                onPress={() => navigateFromMenu(SCREENS.PRIVACY_SECURITY)}
                accessibilityRole="button"
                accessibilityLabel="Privacy and Security"
              >
                <Ionicons name="lock-closed-outline" size={22} color={colors.textPrimary} />
                <Text style={styles.menuText}>Privacy & Security</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.menuRow}
                onPress={() => navigateFromMenu(SCREENS.HELP_SUPPORT)}
                accessibilityRole="button"
                accessibilityLabel="Help and Support"
              >
                <Ionicons name="help-circle-outline" size={22} color={colors.textPrimary} />
                <Text style={styles.menuText}>Help & Support</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.menuRow}
                onPress={() => navigateFromMenu(SCREENS.ONBOARDING)}
                accessibilityRole="button"
                accessibilityLabel="Replay Onboarding"
              >
                <Ionicons name="compass-outline" size={22} color={colors.textPrimary} />
                <Text style={styles.menuText}>Replay Onboarding</Text>
              </TouchableOpacity>

              {isModeratorOrAdmin && (
                <TouchableOpacity
                  style={styles.menuRow}
                  onPress={() => navigateFromMenu(SCREENS.ADMIN_MODERATION)}
                  accessibilityRole="button"
                  accessibilityLabel="Moderation Queue"
                >
                  <Ionicons name="shield-checkmark-outline" size={22} color={colors.primary} />
                  <Text style={styles.menuText}>Moderation Queue</Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity
                style={styles.menuRow}
                onPress={() => {
                  setMenuVisible(false);
                  toggleTheme();
                }}
                accessibilityRole="button"
                accessibilityLabel="Toggle theme"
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
                accessibilityRole="button"
                accessibilityLabel="Edit profile and bio"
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
                accessibilityRole="button"
                accessibilityLabel="Saved matches"
              >
                <Ionicons name="bookmark-outline" size={22} color={colors.textPrimary} />
                <Text style={styles.menuText}>Saved matches</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.menuRow}
                onPress={() => {
                  setMenuVisible(false);
                  loadProfileData(true);
                }}
                accessibilityRole="button"
                accessibilityLabel="Refresh career stats"
              >
                <Ionicons name="refresh-outline" size={22} color={colors.textPrimary} />
                <Text style={styles.menuText}>Refresh career stats</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.menuRow}
                onPress={handleLogout}
                accessibilityRole="button"
                accessibilityLabel="Log out"
              >
                <Ionicons name="log-out-outline" size={22} color={colors.danger} />
                <Text style={[styles.menuText, { color: colors.danger }]}>Log out</Text>
              </TouchableOpacity>

              <Text style={styles.versionNote}>Cricket v{ENV.APP_VERSION}</Text>
            </ScrollView>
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
      gap: 6,
    },
    headerIconBtn: {
      width: 32,
      height: 32,
      alignItems: 'center',
      justifyContent: 'center',
    },
    errorStateWrap: {
      flex: 1,
      justifyContent: 'center',
    },
    appleBtn: {
      width: '100%',
      maxWidth: 320,
      height: 44,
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
      backgroundColor: colors.surfaceElevated,
      padding: 8,
      justifyContent: 'space-between',
    },
    emptyGridState: {
      paddingVertical: 48,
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
      width: '100%',
      maxWidth: 620,
      alignSelf: 'center',
      maxHeight: '82%',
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
