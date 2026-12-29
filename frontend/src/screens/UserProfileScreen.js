import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Pressable,
  ScrollView,
  StatusBar,
  Modal,
  Share,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSelector } from 'react-redux';
import { useTheme } from '~/hooks/useTheme';
import Header from '~/components/Header';
import Avatar from '~/components/Avatar';
import FollowListModal from '~/components/FollowListModal';
import ResponsiveShell from '~/components/ResponsiveShell';
import ReportModal from '~/components/ReportModal';
import { ErrorState, RestrictedState, ProfileSkeleton } from '~/components/StateViews';
import { showToast } from '~/components/Toast';
import { showAlert, showConfirm } from '~/utils/dialog';
import { userApi, moderationApi } from '~/services/api';
import { selectUser, selectIsLoggedIn } from '~/store/authSlice';
import { SCREENS } from '~/constants';
import { formatCompactCount, toHandle } from '~/utils/helpers';
import { triggerLightHaptic } from '~/utils/haptics';

/**
 * UserProfileScreen — Public Instagram-style profile for another player/match host
 * with real MongoDB Follow / Requested / Following toggle, private & blocked states,
 * Report/Block actions, stats, bio, and follower modals.
 */
function UserProfileScreen() {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const route = useRoute();
  const currentUser = useSelector(selectUser);
  const isLoggedIn = useSelector(selectIsLoggedIn);

  const { userId, name: fallbackName, avatar: fallbackAvatar } = route.params || {};
  const styles = useMemo(() => createStyles(colors, isDark, insets), [colors, isDark, insets]);

  const [profileData, setProfileData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [followLoading, setFollowLoading] = useState(false);
  const [blockLoading, setBlockLoading] = useState(false);
  const [followModal, setFollowModal] = useState({ visible: false, mode: 'followers' });
  const [menuVisible, setMenuVisible] = useState(false);
  const [reportVisible, setReportVisible] = useState(false);

  const loadProfile = useCallback(async () => {
    if (!userId) {
      setLoading(false);
      setError('User profile not found.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await userApi.getUserProfile(userId);
      if (res?.success) {
        setProfileData(res.data);
      } else {
        setError(res?.message || 'Could not load this profile.');
      }
    } catch (err) {
      console.warn('[UserProfile] Failed:', err?.message);
      setError(err?.message || 'Could not load this profile.');
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  useEffect(() => {
    if (!menuVisible || Platform.OS !== 'web' || typeof window === 'undefined') {
      return undefined;
    }

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setMenuVisible(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [menuVisible]);

  const handleToggleFollow = async () => {
    if (!isLoggedIn) {
      showAlert('Sign in required', 'Sign in on the Profile tab to follow players.');
      return;
    }
    if (!userId || followLoading) return;
    triggerLightHaptic();
    setFollowLoading(true);
    try {
      const res = await userApi.toggleFollow(userId);
      if (res?.success) {
        const nextFollowing = Boolean(res.data?.following);
        const nextRequested = Boolean(res.data?.requested ?? res.data?.hasRequestedFollow);
        const wasFollowing = Boolean(profileData?.isFollowing);
        const wasPrivate = Boolean(profileData?.user?.isPrivate || profileData?.isPrivate);

        setProfileData((prev) =>
          prev
            ? {
                ...prev,
                isFollowing: nextFollowing,
                hasRequestedFollow: nextRequested,
                followersCount: res.data?.followersCount ?? prev.followersCount,
                followingCount: res.data?.followingCount ?? prev.followingCount,
              }
            : prev
        );

        if (nextRequested) {
          showToast('Follow request sent.', 'info');
        } else if (!nextFollowing && profileData?.hasRequestedFollow) {
          showToast('Follow request canceled.', 'info');
        }

        if (wasPrivate && wasFollowing !== nextFollowing) {
          loadProfile();
        }
      } else {
        showAlert('Error', res?.message || 'Could not update follow');
      }
    } catch (err) {
      showAlert('Error', err?.message || 'Could not update follow');
    } finally {
      setFollowLoading(false);
    }
  };

  const user = profileData?.user || { _id: userId, name: fallbackName, avatar: fallbackAvatar };
  const playerProfile = profileData?.playerProfile;
  const stats = profileData?.stats || playerProfile?.stats || {};
  const displayName = playerProfile?.displayName || user?.name || 'Cricketer';
  const handle = toHandle(displayName);
  const isOwnProfile = Boolean(currentUser?._id && userId?.toString() === currentUser._id.toString());

  const isFollowing = Boolean(profileData?.isFollowing);
  const hasRequestedFollow = Boolean(profileData?.hasRequestedFollow);
  const isBlockedByViewer = Boolean(profileData?.isBlockedByViewer);
  const isBlockingViewer = Boolean(profileData?.isBlockingViewer);
  const isPrivateRestricted = Boolean(profileData?.isPrivateRestricted);
  const isBlocked = isBlockedByViewer || isBlockingViewer;
  const canViewDetails = !isBlocked && !isPrivateRestricted;

  const handleToggleBlock = async () => {
    setMenuVisible(false);
    if (!isLoggedIn) {
      showAlert('Sign in required', 'Sign in on the Profile tab to manage blocked accounts.');
      return;
    }
    if (!userId || blockLoading) return;

    const currentlyBlocked = isBlockedByViewer;
    const confirmed = await showConfirm({
      title: currentlyBlocked ? `Unblock ${displayName}?` : `Block ${displayName}?`,
      message: currentlyBlocked
        ? `They will be able to find your profile and view your public matches again.`
        : `They won't be able to view your matches, stats, or interact with you.`,
      confirmText: currentlyBlocked ? 'Unblock' : 'Block',
      cancelText: 'Cancel',
      destructive: !currentlyBlocked,
    });

    if (!confirmed) return;

    setBlockLoading(true);
    try {
      if (currentlyBlocked) {
        await moderationApi.unblockUser(userId);
        showToast(`${displayName} has been unblocked.`, 'success');
      } else {
        await moderationApi.blockUser(userId);
        showToast(`${displayName} has been blocked.`, 'success');
      }
      await loadProfile();
    } catch (err) {
      showToast(err?.message || `Could not ${currentlyBlocked ? 'unblock' : 'block'} user.`, 'error');
    } finally {
      setBlockLoading(false);
    }
  };

  const handleOpenReport = () => {
    setMenuVisible(false);
    if (!isLoggedIn) {
      showAlert('Sign in required', 'Sign in on the Profile tab to report accounts.');
      return;
    }
    setReportVisible(true);
  };

  const handleShareProfile = async () => {
    const shareMessage = `Check out ${displayName} (@${handle}) on Cricket${
      canViewDetails ? ` — ${stats.totalRuns || 0} Runs, ${stats.totalWickets || 0} Wickets.` : '.'
    }`;

    if (Platform.OS === 'web') {
      try {
        if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(shareMessage);
          showToast('Profile info copied to clipboard', 'success');
          return;
        }
      } catch (err) {
        // Fall through to Share.share fallback below
      }
    }

    try {
      await Share.share({ message: shareMessage });
    } catch (err) {
      if (Platform.OS === 'web') {
        showToast('Unable to copy profile link on this browser.', 'error');
      }
    }
  };

  const followBtnLabel = isFollowing ? 'Following' : hasRequestedFollow ? 'Requested' : 'Follow';
  const followBtnSecondary = isFollowing || hasRequestedFollow;

  const headerRight =
    !isOwnProfile && userId ? (
      <TouchableOpacity
        style={styles.headerMenuBtn}
        onPress={() => setMenuVisible(true)}
        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        activeOpacity={0.6}
        accessibilityRole="button"
        accessibilityLabel="More options"
      >
        <Ionicons name="ellipsis-horizontal" size={22} color={colors.textPrimary} />
      </TouchableOpacity>
    ) : null;

  return (
    <ResponsiveShell maxWidth={935}>
      <View style={styles.screen}>
        <StatusBar
          barStyle={isDark ? 'light-content' : 'dark-content'}
          backgroundColor={colors.background}
        />

        <Header
          title={handle}
          showBack
          alignLeft
          titleStyle={styles.topHandle}
          rightComponent={headerRight}
        />

        {loading && !profileData ? (
          <ProfileSkeleton />
        ) : error && !profileData ? (
          <ErrorState
            title="Couldn't load profile"
            message={error}
            retryLabel="Retry"
            onRetry={loadProfile}
            style={styles.stateFill}
          />
        ) : (
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
            <View style={styles.headerRow}>
              <Avatar uri={user?.avatar} name={displayName} size={84} />
              <View style={styles.statsColumns}>
                <View style={styles.statCol}>
                  <Text style={styles.statValue}>
                    {canViewDetails ? formatCompactCount(stats.matchesPlayed || 0) : '—'}
                  </Text>
                  <Text style={styles.statLabel}>Matches</Text>
                </View>
                <View style={styles.statCol}>
                  <Text style={styles.statValue}>
                    {canViewDetails ? formatCompactCount(stats.totalRuns || 0) : '—'}
                  </Text>
                  <Text style={styles.statLabel}>Runs</Text>
                </View>
                <View style={styles.statCol}>
                  <Text style={styles.statValue}>
                    {canViewDetails ? formatCompactCount(stats.totalWickets || 0) : '—'}
                  </Text>
                  <Text style={styles.statLabel}>Wickets</Text>
                </View>
              </View>
            </View>

            <View style={styles.bioBlock}>
              <Text style={styles.displayName}>{displayName}</Text>
              <Text style={styles.roleText}>
                {playerProfile?.role === 'batsman'
                  ? 'Batsman'
                  : playerProfile?.role === 'bowler'
                    ? 'Bowler'
                    : 'All-Rounder'}
              </Text>
              {!isBlocked && playerProfile?.bio ? (
                <Text style={styles.bioText}>{playerProfile.bio}</Text>
              ) : null}

              {!isBlocked && (
                <View style={styles.followInlineRow}>
                  <TouchableOpacity
                    disabled={!canViewDetails}
                    onPress={() => setFollowModal({ visible: true, mode: 'followers' })}
                    accessibilityRole="button"
                    accessibilityLabel={`View ${profileData?.followersCount || 0} followers`}
                    accessibilityState={{ disabled: !canViewDetails }}
                  >
                    <Text style={styles.followInline}>
                      <Text style={styles.followBold}>{profileData?.followersCount || 0}</Text> followers
                    </Text>
                  </TouchableOpacity>
                  <Text style={styles.dot}>•</Text>
                  <TouchableOpacity
                    disabled={!canViewDetails}
                    onPress={() => setFollowModal({ visible: true, mode: 'following' })}
                    accessibilityRole="button"
                    accessibilityLabel={`View ${profileData?.followingCount || 0} following`}
                    accessibilityState={{ disabled: !canViewDetails }}
                  >
                    <Text style={styles.followInline}>
                      <Text style={styles.followBold}>{profileData?.followingCount || 0}</Text> following
                    </Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>

            <View style={styles.actionsRow}>
              {!isOwnProfile && isBlockedByViewer ? (
                <TouchableOpacity
                  style={[styles.actionBtn, styles.primaryBtn, blockLoading && styles.btnDisabled]}
                  onPress={handleToggleBlock}
                  disabled={blockLoading}
                  accessibilityRole="button"
                  accessibilityLabel={`Unblock ${displayName}`}
                >
                  <Text style={[styles.actionBtnText, { color: '#FFFFFF' }]}>
                    {blockLoading ? 'Unblocking...' : 'Unblock'}
                  </Text>
                </TouchableOpacity>
              ) : !isOwnProfile && !isBlockingViewer ? (
                <TouchableOpacity
                  style={[
                    styles.actionBtn,
                    followBtnSecondary ? styles.secondaryBtn : styles.primaryBtn,
                    followLoading && styles.btnDisabled,
                  ]}
                  onPress={handleToggleFollow}
                  disabled={followLoading}
                  accessibilityRole="button"
                  accessibilityLabel={
                    isFollowing
                      ? `Unfollow ${displayName}`
                      : hasRequestedFollow
                        ? `Cancel follow request to ${displayName}`
                        : `Follow ${displayName}`
                  }
                >
                  <Text
                    style={[
                      styles.actionBtnText,
                      { color: followBtnSecondary ? colors.textPrimary : '#FFFFFF' },
                    ]}
                  >
                    {followBtnLabel}
                  </Text>
                </TouchableOpacity>
              ) : null}

              {!isBlocked && (
                <TouchableOpacity
                  style={[styles.actionBtn, styles.secondaryBtn]}
                  onPress={handleShareProfile}
                  accessibilityRole="button"
                  accessibilityLabel="Share profile"
                >
                  <Text style={[styles.actionBtnText, { color: colors.textPrimary }]}>Share profile</Text>
                </TouchableOpacity>
              )}
            </View>

            <View style={styles.sectionDivider} />

            {isBlockedByViewer ? (
              <RestrictedState
                icon="ban-outline"
                title="You Blocked This Account"
                message="Unblock this player to see their career stats and match activity."
                actionLabel="Unblock"
                onAction={handleToggleBlock}
              />
            ) : isBlockingViewer ? (
              <RestrictedState
                icon="ban-outline"
                title="Profile Unavailable"
                message="You cannot view this account's career stats right now."
              />
            ) : isPrivateRestricted ? (
              <RestrictedState
                icon="lock-closed-outline"
                title="This Account is Private"
                message="Follow this account to view their full career stats."
              />
            ) : (
              <View style={styles.statsList}>
                {[
                  { label: 'Matches Played', value: stats.matchesPlayed || 0, icon: 'trophy-outline' },
                  { label: 'Career Runs', value: stats.totalRuns || 0, icon: 'flash-outline' },
                  { label: 'Career Wickets', value: stats.totalWickets || 0, icon: 'baseball-outline' },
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
              </View>
            )}
          </ScrollView>
        )}

        <FollowListModal
          visible={followModal.visible}
          userId={userId}
          mode={followModal.mode}
          onClose={() => setFollowModal((prev) => ({ ...prev, visible: false }))}
          onSelectUser={(uid, name, avatar) => {
            if (uid !== userId) {
              navigation.push(SCREENS.USER_PROFILE, { userId: uid, name, avatar });
            }
          }}
        />

        {/* IG-style Options Bottom Sheet */}
        <Modal
          visible={menuVisible}
          animationType="slide"
          transparent
          onRequestClose={() => setMenuVisible(false)}
          statusBarTranslucent
        >
          <View style={[styles.sheetOverlay, { backgroundColor: colors.overlay }]}>
            <Pressable
              style={styles.sheetBackdrop}
              onPress={() => setMenuVisible(false)}
              accessibilityRole="button"
              accessibilityLabel="Close menu"
            />
            <View style={styles.sheetContainer} accessibilityViewIsModal>
              <View style={styles.sheetGrabberWrap}>
                <View style={styles.sheetGrabber} />
              </View>

              <TouchableOpacity
                style={styles.sheetRow}
                onPress={handleOpenReport}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel="Report User"
              >
                <Ionicons name="flag-outline" size={22} color={colors.danger} />
                <Text style={[styles.sheetRowText, { color: colors.danger }]}>Report User</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.sheetRow}
                onPress={handleToggleBlock}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel={isBlockedByViewer ? 'Unblock User' : 'Block User'}
              >
                <Ionicons
                  name={isBlockedByViewer ? 'checkmark-circle-outline' : 'ban-outline'}
                  size={22}
                  color={isBlockedByViewer ? colors.textPrimary : colors.danger}
                />
                <Text
                  style={[
                    styles.sheetRowText,
                    { color: isBlockedByViewer ? colors.textPrimary : colors.danger },
                  ]}
                >
                  {isBlockedByViewer ? 'Unblock User' : 'Block User'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.sheetRow, styles.sheetCancelRow]}
                onPress={() => setMenuVisible(false)}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel="Cancel"
              >
                <Text style={styles.sheetCancelText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>

        <ReportModal
          visible={reportVisible}
          onClose={() => setReportVisible(false)}
          targetType="user"
          targetId={userId}
          targetUserId={userId}
          targetUserName={displayName}
          onSubmitted={({ blocked }) => {
            if (blocked) {
              loadProfile();
            }
          }}
        />
      </View>
    </ResponsiveShell>
  );
}

function createStyles(colors, isDark, insets) {
  return StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: colors.background,
    },
    topHandle: {
      fontSize: 18,
      fontWeight: '700',
    },
    headerMenuBtn: {
      width: 36,
      height: 36,
      alignItems: 'center',
      justifyContent: 'center',
    },
    stateFill: {
      flex: 1,
    },
    scrollContent: {
      paddingBottom: 32,
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 16,
      paddingTop: 14,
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
    statValue: {
      fontSize: 17,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    statLabel: {
      fontSize: 13,
      color: colors.textPrimary,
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
    roleText: {
      fontSize: 13,
      color: colors.textSecondary,
    },
    bioText: {
      fontSize: 13.5,
      color: colors.textPrimary,
      marginTop: 2,
    },
    followInlineRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginTop: 6,
    },
    followInline: {
      fontSize: 13,
      color: colors.textSecondary,
    },
    followBold: {
      fontWeight: '700',
      color: colors.textPrimary,
    },
    dot: {
      color: colors.textTertiary,
      fontSize: 12,
    },
    actionsRow: {
      flexDirection: 'row',
      paddingHorizontal: 16,
      paddingTop: 14,
      gap: 8,
    },
    actionBtn: {
      flex: 1,
      height: 34,
      borderRadius: 8,
      alignItems: 'center',
      justifyContent: 'center',
    },
    btnDisabled: {
      opacity: 0.6,
    },
    primaryBtn: {
      backgroundColor: colors.primary,
    },
    secondaryBtn: {
      backgroundColor: colors.chipBg,
    },
    actionBtnText: {
      fontSize: 13.5,
      fontWeight: '600',
    },
    sectionDivider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: colors.hairline,
      marginTop: 18,
    },
    statsList: {
      paddingTop: 4,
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
    sheetOverlay: {
      flex: 1,
      justifyContent: 'flex-end',
    },
    sheetBackdrop: {
      flex: 1,
    },
    sheetContainer: {
      width: '100%',
      maxWidth: 620,
      alignSelf: 'center',
      backgroundColor: isDark ? colors.surfaceElevated : colors.surface,
      borderTopLeftRadius: 16,
      borderTopRightRadius: 16,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderColor: colors.hairline,
      paddingBottom: Math.max(insets.bottom, 12),
    },
    sheetGrabberWrap: {
      alignItems: 'center',
      paddingTop: 10,
      paddingBottom: 6,
    },
    sheetGrabber: {
      width: 36,
      height: 4,
      borderRadius: 2,
      backgroundColor: colors.textTertiary,
      opacity: 0.45,
    },
    sheetRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 14,
      paddingHorizontal: 20,
      paddingVertical: 15,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.hairline,
    },
    sheetRowText: {
      fontSize: 15.5,
      fontWeight: '600',
    },
    sheetCancelRow: {
      justifyContent: 'center',
      borderBottomWidth: 0,
    },
    sheetCancelText: {
      fontSize: 15,
      fontWeight: '600',
      color: colors.textSecondary,
    },
  });
}

export default UserProfileScreen;
