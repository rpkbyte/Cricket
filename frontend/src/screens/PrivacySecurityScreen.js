import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  Switch,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  StyleSheet,
  StatusBar,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { useTheme } from '~/hooks/useTheme';
import { SCREENS } from '~/constants';
import { selectUser, selectIsLoggedIn, setPrivacy } from '~/store/authSlice';
import { userApi, moderationApi } from '~/services/api';
import authService from '~/services/authService';
import Header from '~/components/Header';
import Card from '~/components/Card';
import Avatar from '~/components/Avatar';
import ResponsiveShell from '~/components/ResponsiveShell';
import { EmptyState, ErrorState, RestrictedState } from '~/components/StateViews';
import { showToast } from '~/components/Toast';
import { showAlert } from '~/utils/dialog';
import { toHandle } from '~/utils/helpers';
import { triggerLightHaptic } from '~/utils/haptics';

function normalizeFollowRequest(item) {
  const requesterObj = item?.requester || item?.follower || item?.followerId || item?.user || item || {};
  const requestId = item?._id || item?.id || requesterObj?._id;
  const userId = requesterObj?._id || item?.requesterId || item?.userId;
  const name = requesterObj?.displayName || requesterObj?.name || item?.name || 'Player';
  const avatar = requesterObj?.avatar || item?.avatar || null;
  const handle = requesterObj?.handle || toHandle(name);
  return { requestId, userId, name, avatar, handle };
}

function normalizeBlockedUser(item) {
  const targetObj = item?.blockedUser || item?.blockedId || item?.targetUser || item?.user || item || {};
  const blockedId = targetObj?._id || item?.blockedUserId || item?._id || item?.id;
  const name = targetObj?.displayName || targetObj?.name || item?.name || 'Player';
  const avatar = targetObj?.avatar || item?.avatar || null;
  const handle = targetObj?.handle || toHandle(name);
  return { blockedId, name, avatar, handle };
}

function extractList(res, fallbackKey) {
  if (!res) return [];
  if (Array.isArray(res)) return res;
  if (Array.isArray(res.data)) return res.data;
  if (fallbackKey && Array.isArray(res.data?.[fallbackKey])) return res.data[fallbackKey];
  if (fallbackKey && Array.isArray(res[fallbackKey])) return res[fallbackKey];
  return [];
}

/**
 * PrivacySecurityScreen — Account Privacy toggle, Follow Requests, and Blocked Users.
 */
function PrivacySecurityScreen() {
  const { colors, isDark } = useTheme();
  const navigation = useNavigation();
  const dispatch = useDispatch();
  const user = useSelector(selectUser);
  const isLoggedIn = useSelector(selectIsLoggedIn);

  const styles = useMemo(() => createStyles(colors), [colors]);

  const [isPrivate, setIsPrivate] = useState(Boolean(user?.isPrivate));
  const [privacySaving, setPrivacySaving] = useState(false);

  const [followRequests, setFollowRequests] = useState([]);
  const [blockedUsers, setBlockedUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    setIsPrivate(Boolean(user?.isPrivate));
  }, [user?.isPrivate]);

  const loadPrivacyData = useCallback(
    async (isRefresh = false) => {
      if (!isLoggedIn) {
        setLoading(false);
        return;
      }

      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const [reqRes, blockedRes] = await Promise.all([
          moderationApi.getFollowRequests(),
          moderationApi.getBlockedUsers(),
        ]);
        setFollowRequests(extractList(reqRes, 'requests'));
        setBlockedUsers(extractList(blockedRes, 'blockedUsers'));
      } catch (err) {
        setError(err?.message || 'Could not load privacy and safety settings.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [isLoggedIn]
  );

  useFocusEffect(
    useCallback(() => {
      if (isLoggedIn) {
        loadPrivacyData(false);
      }
    }, [isLoggedIn, loadPrivacyData])
  );

  const handleTogglePrivacy = async (nextValue) => {
    if (privacySaving) return;
    triggerLightHaptic();

    const prevValue = isPrivate;
    setIsPrivate(nextValue);
    if (typeof setPrivacy === 'function') {
      dispatch(setPrivacy(nextValue));
    }
    setPrivacySaving(true);

    try {
      await userApi.updatePrivacy(nextValue);
      await authService.refreshProfile?.();
      showToast(nextValue ? 'Account is now private' : 'Account is now public', 'success');
    } catch (err) {
      setIsPrivate(prevValue);
      if (typeof setPrivacy === 'function') {
        dispatch(setPrivacy(prevValue));
      }
      showAlert('Update failed', err?.message || 'Could not update account privacy.');
    } finally {
      setPrivacySaving(false);
    }
  };

  const handleRespondRequest = async (requestId, decision) => {
    if (!requestId || busyId) return;
    triggerLightHaptic();
    setBusyId(requestId);
    try {
      await moderationApi.respondFollowRequest(requestId, decision);
      setFollowRequests((prev) =>
        prev.filter((item) => normalizeFollowRequest(item).requestId !== requestId)
      );
      showToast(
        decision === 'accepted' ? 'Follow request confirmed' : 'Follow request deleted',
        decision === 'accepted' ? 'success' : 'info'
      );
    } catch (err) {
      showAlert('Action failed', err?.message || 'Could not update follow request.');
    } finally {
      setBusyId(null);
    }
  };

  const handleUnblockUser = async (blockedId, name) => {
    if (!blockedId || busyId) return;
    triggerLightHaptic();
    setBusyId(blockedId);
    try {
      await moderationApi.unblockUser(blockedId);
      setBlockedUsers((prev) =>
        prev.filter((item) => normalizeBlockedUser(item).blockedId !== blockedId)
      );
      showToast(`${name} unblocked`, 'success');
    } catch (err) {
      showAlert('Error', err?.message || 'Could not unblock user.');
    } finally {
      setBusyId(null);
    }
  };

  const openUserProfile = (userId, name, avatar) => {
    if (!userId) return;
    navigation.navigate(SCREENS.USER_PROFILE, { userId, name, avatar });
  };

  return (
    <View style={styles.screen}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={colors.background}
      />
      <Header title="Privacy & Security" showBack alignLeft />

      <ResponsiveShell>
        {!isLoggedIn ? (
          <View style={styles.stateWrap}>
            <RestrictedState
              icon="lock-closed-outline"
              title="Sign in required"
              message="Sign in to manage account privacy, follow requests, and blocked users."
              actionLabel="Sign in"
              onAction={() => navigation.navigate(SCREENS.PROFILE)}
            />
          </View>
        ) : loading && !refreshing && followRequests.length === 0 && blockedUsers.length === 0 && !error ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="small" color={colors.textSecondary} />
          </View>
        ) : error && followRequests.length === 0 && blockedUsers.length === 0 ? (
          <View style={styles.stateWrap}>
            <ErrorState
              title="Couldn't load privacy settings"
              message={error}
              onRetry={() => loadPrivacyData(false)}
            />
          </View>
        ) : (
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => loadPrivacyData(true)}
                tintColor={colors.textSecondary}
              />
            }
          >
            {/* Account Privacy */}
            <Text style={styles.sectionTitle}>Account Privacy</Text>
            <Card padding="md" style={styles.sectionCard}>
              <View style={styles.privacyRow}>
                <View style={styles.privacyLeft}>
                  <Ionicons
                    name={isPrivate ? 'lock-closed-outline' : 'globe-outline'}
                    size={22}
                    color={colors.textPrimary}
                  />
                  <Text style={styles.privacyLabel}>Private Account</Text>
                </View>
                <Switch
                  value={isPrivate}
                  onValueChange={handleTogglePrivacy}
                  disabled={privacySaving}
                  trackColor={{ false: colors.border, true: colors.primary }}
                  thumbColor="#FFFFFF"
                  accessibilityLabel="Private Account"
                />
              </View>
              <Text style={styles.privacyCaption}>
                Only approved followers can see your full career stats and follow your profile directly.
              </Text>
            </Card>

            {/* Follow Requests */}
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionTitle}>Follow Requests</Text>
              {followRequests.length > 0 && (
                <Text style={styles.countBadge}>{followRequests.length}</Text>
              )}
            </View>
            <Card padding="none" style={styles.sectionCard}>
              {followRequests.length === 0 ? (
                <View style={styles.inlineEmpty}>
                  <EmptyState
                    icon="person-add-outline"
                    title="No follow requests"
                    message="Pending requests from players wanting to follow your private profile appear here."
                    style={styles.inlineEmptyState}
                  />
                </View>
              ) : (
                followRequests.map((item, idx) => {
                  const req = normalizeFollowRequest(item);
                  const isBusy = busyId === req.requestId;
                  return (
                    <View
                      key={req.requestId || `req-${idx}`}
                      style={[styles.userRow, idx > 0 && styles.rowBorder]}
                    >
                      <TouchableOpacity
                        style={styles.userInfoTap}
                        onPress={() => openUserProfile(req.userId, req.name, req.avatar)}
                        activeOpacity={0.75}
                      >
                        <Avatar uri={req.avatar} name={req.name} size={42} />
                        <View style={styles.userMeta}>
                          <Text style={styles.userName} numberOfLines={1}>
                            {req.name}
                          </Text>
                          <Text style={styles.userHandle} numberOfLines={1}>
                            @{req.handle}
                          </Text>
                        </View>
                      </TouchableOpacity>

                      <View style={styles.pillGroup}>
                        <TouchableOpacity
                          style={[styles.pillBtn, styles.confirmPill]}
                          onPress={() => handleRespondRequest(req.requestId, 'accepted')}
                          disabled={isBusy}
                          activeOpacity={0.75}
                        >
                          {isBusy ? (
                            <ActivityIndicator size="small" color="#FFFFFF" />
                          ) : (
                            <Text style={styles.confirmPillText}>Confirm</Text>
                          )}
                        </TouchableOpacity>

                        <TouchableOpacity
                          style={[styles.pillBtn, styles.secondaryPill]}
                          onPress={() => handleRespondRequest(req.requestId, 'rejected')}
                          disabled={isBusy}
                          activeOpacity={0.75}
                        >
                          <Text style={styles.secondaryPillText}>Delete</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  );
                })
              )}
            </Card>

            {/* Blocked Users */}
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionTitle}>Blocked Users</Text>
              {blockedUsers.length > 0 && (
                <Text style={styles.countBadge}>{blockedUsers.length}</Text>
              )}
            </View>
            <Card padding="none" style={styles.sectionCard}>
              {blockedUsers.length === 0 ? (
                <View style={styles.inlineEmpty}>
                  <EmptyState
                    icon="ban-outline"
                    title="No blocked accounts"
                    message="Players you block won't be able to view your profile or interact with your matches."
                    style={styles.inlineEmptyState}
                  />
                </View>
              ) : (
                blockedUsers.map((item, idx) => {
                  const blocked = normalizeBlockedUser(item);
                  const isBusy = busyId === blocked.blockedId;
                  return (
                    <View
                      key={blocked.blockedId || `blk-${idx}`}
                      style={[styles.userRow, idx > 0 && styles.rowBorder]}
                    >
                      <View style={styles.userInfoTap}>
                        <Avatar uri={blocked.avatar} name={blocked.name} size={42} />
                        <View style={styles.userMeta}>
                          <Text style={styles.userName} numberOfLines={1}>
                            {blocked.name}
                          </Text>
                          <Text style={styles.userHandle} numberOfLines={1}>
                            @{blocked.handle}
                          </Text>
                        </View>
                      </View>

                      <TouchableOpacity
                        style={[styles.pillBtn, styles.secondaryPill]}
                        onPress={() => handleUnblockUser(blocked.blockedId, blocked.name)}
                        disabled={isBusy}
                        activeOpacity={0.75}
                      >
                        {isBusy ? (
                          <ActivityIndicator size="small" color={colors.textPrimary} />
                        ) : (
                          <Text style={styles.secondaryPillText}>Unblock</Text>
                        )}
                      </TouchableOpacity>
                    </View>
                  );
                })
              )}
            </Card>
          </ScrollView>
        )}
      </ResponsiveShell>
    </View>
  );
}

function createStyles(colors) {
  return StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: colors.background,
    },
    stateWrap: {
      flex: 1,
      justifyContent: 'center',
      padding: 20,
    },
    loadingWrap: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    scrollContent: {
      padding: 16,
      paddingBottom: 40,
    },
    sectionHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 8,
      paddingHorizontal: 4,
    },
    sectionTitle: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.textSecondary,
      marginBottom: 8,
      marginLeft: 4,
    },
    countBadge: {
      fontSize: 12.5,
      fontWeight: '700',
      color: colors.textSecondary,
      marginBottom: 8,
    },
    sectionCard: {
      marginBottom: 22,
    },
    privacyRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    privacyLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    privacyLabel: {
      fontSize: 15,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    privacyCaption: {
      fontSize: 12.5,
      color: colors.textSecondary,
      lineHeight: 18,
      marginTop: 10,
    },
    inlineEmpty: {
      paddingHorizontal: 8,
    },
    inlineEmptyState: {
      paddingVertical: 24,
      paddingHorizontal: 16,
    },
    userRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 14,
      paddingVertical: 12,
      gap: 10,
    },
    rowBorder: {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.hairline,
    },
    userInfoTap: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    userMeta: {
      flex: 1,
    },
    userName: {
      fontSize: 14.5,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    userHandle: {
      fontSize: 12.5,
      color: colors.textSecondary,
      marginTop: 1,
    },
    pillGroup: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    pillBtn: {
      height: 32,
      paddingHorizontal: 14,
      borderRadius: 8,
      alignItems: 'center',
      justifyContent: 'center',
    },
    confirmPill: {
      backgroundColor: colors.primary,
    },
    confirmPillText: {
      fontSize: 13,
      fontWeight: '600',
      color: '#FFFFFF',
    },
    secondaryPill: {
      backgroundColor: colors.chipBg,
    },
    secondaryPillText: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.textPrimary,
    },
  });
}

export default PrivacySecurityScreen;
