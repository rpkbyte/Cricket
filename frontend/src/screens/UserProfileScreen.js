import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  StatusBar,
  ActivityIndicator,
  Alert,
  Share,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useSelector } from 'react-redux';
import { useTheme } from '~/hooks/useTheme';
import Header from '~/components/Header';
import Avatar from '~/components/Avatar';
import FollowListModal from '~/components/FollowListModal';
import { userApi } from '~/services/api';
import { selectUser, selectIsLoggedIn } from '~/store/authSlice';
import { SCREENS } from '~/constants';
import { formatCompactCount, toHandle } from '~/utils/helpers';
import { triggerLightHaptic } from '~/utils/haptics';

/**
 * UserProfileScreen — Public Instagram-style profile for another player/match host
 * with real MongoDB Follow / Following toggle, stats, bio, and follower modals.
 */
function UserProfileScreen() {
  const { colors, isDark } = useTheme();
  const navigation = useNavigation();
  const route = useRoute();
  const currentUser = useSelector(selectUser);
  const isLoggedIn = useSelector(selectIsLoggedIn);

  const { userId, name: fallbackName, avatar: fallbackAvatar } = route.params || {};
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [profileData, setProfileData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [followModal, setFollowModal] = useState({ visible: false, mode: 'followers' });

  const loadProfile = useCallback(async () => {
    if (!userId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await userApi.getUserProfile(userId);
      if (res?.success) {
        setProfileData(res.data);
      }
    } catch (err) {
      console.warn('[UserProfile] Failed:', err?.message);
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const handleToggleFollow = async () => {
    if (!isLoggedIn) {
      Alert.alert('Sign in required', 'Sign in on the Profile tab to follow players.');
      return;
    }
    if (!userId) return;
    triggerLightHaptic();
    try {
      const res = await userApi.toggleFollow(userId);
      if (res?.success) {
        setProfileData((prev) =>
          prev
            ? {
                ...prev,
                isFollowing: res.data.following,
                followersCount: res.data.followersCount,
                followingCount: res.data.followingCount,
              }
            : prev
        );
      }
    } catch (err) {
      Alert.alert('Error', err?.message || 'Could not update follow');
    }
  };

  const user = profileData?.user || { _id: userId, name: fallbackName, avatar: fallbackAvatar };
  const playerProfile = profileData?.playerProfile;
  const stats = profileData?.stats || playerProfile?.stats || {};
  const displayName = playerProfile?.displayName || user?.name || 'Cricketer';
  const handle = toHandle(displayName);
  const isOwnProfile = currentUser?._id && userId?.toString() === currentUser._id.toString();

  return (
    <View style={styles.screen}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor={colors.background} />

      <Header title={handle} showBack alignLeft titleStyle={styles.topHandle} />

      {loading && !profileData ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="small" color={colors.textSecondary} />
        </View>
      ) : (
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
          <View style={styles.headerRow}>
            <Avatar uri={user?.avatar} name={displayName} size={84} />
            <View style={styles.statsColumns}>
              <View style={styles.statCol}>
                <Text style={styles.statValue}>{formatCompactCount(stats.matchesPlayed || 0)}</Text>
                <Text style={styles.statLabel}>Matches</Text>
              </View>
              <View style={styles.statCol}>
                <Text style={styles.statValue}>{formatCompactCount(stats.totalRuns || 0)}</Text>
                <Text style={styles.statLabel}>Runs</Text>
              </View>
              <View style={styles.statCol}>
                <Text style={styles.statValue}>{formatCompactCount(stats.totalWickets || 0)}</Text>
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
            {playerProfile?.bio ? <Text style={styles.bioText}>{playerProfile.bio}</Text> : null}

            <View style={styles.followInlineRow}>
              <TouchableOpacity onPress={() => setFollowModal({ visible: true, mode: 'followers' })}>
                <Text style={styles.followInline}>
                  <Text style={styles.followBold}>{profileData?.followersCount || 0}</Text> followers
                </Text>
              </TouchableOpacity>
              <Text style={styles.dot}>•</Text>
              <TouchableOpacity onPress={() => setFollowModal({ visible: true, mode: 'following' })}>
                <Text style={styles.followInline}>
                  <Text style={styles.followBold}>{profileData?.followingCount || 0}</Text> following
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.actionsRow}>
            {!isOwnProfile && (
              <TouchableOpacity
                style={[
                  styles.actionBtn,
                  profileData?.isFollowing ? styles.secondaryBtn : styles.primaryBtn,
                ]}
                onPress={handleToggleFollow}
              >
                <Text
                  style={[
                    styles.actionBtnText,
                    { color: profileData?.isFollowing ? colors.textPrimary : '#FFFFFF' },
                  ]}
                >
                  {profileData?.isFollowing ? 'Following' : 'Follow'}
                </Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={[styles.actionBtn, styles.secondaryBtn]}
              onPress={() => {
                Share.share({
                  message: `Check out ${displayName} (@${handle}) on Cricket — ${stats.totalRuns || 0} Runs, ${stats.totalWickets || 0} Wickets.`,
                }).catch(() => {});
              }}
            >
              <Text style={[styles.actionBtnText, { color: colors.textPrimary }]}>Share profile</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.sectionDivider} />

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
    </View>
  );
}

function createStyles(colors) {
  return StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: colors.background,
    },
    topHandle: {
      fontSize: 18,
      fontWeight: '700',
    },
    centerBox: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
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
  });
}

export default UserProfileScreen;
