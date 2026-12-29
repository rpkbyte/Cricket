import React, { useEffect, useState, useMemo, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SectionList,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  StatusBar,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useDispatch, useSelector } from 'react-redux';
import { useTheme } from '~/hooks/useTheme';
import Header from '~/components/Header';
import Avatar from '~/components/Avatar';
import ResponsiveShell from '~/components/ResponsiveShell';
import { ErrorState, EmptyState, RestrictedState } from '~/components/StateViews';
import { showToast } from '~/components/Toast';
import { showAlert } from '~/utils/dialog';
import { SCREENS } from '~/constants';
import { selectIsLoggedIn } from '~/store/authSlice';
import { formatRelativeTime } from '~/utils/helpers';
import { triggerLightHaptic } from '~/utils/haptics';
import {
  fetchNotificationsThunk,
  markAllNotificationsReadThunk,
  handleNotificationActionThunk,
} from '~/store/notificationSlice';

/**
 * Extract readable match code (e.g. MATCH-1234) from notification metadata or populated matchId.
 */
function getMatchCode(item) {
  const metaMatch = item?.meta?.matchId;
  if (typeof metaMatch === 'string' && metaMatch.trim()) {
    return metaMatch.trim();
  }
  if (metaMatch && typeof metaMatch === 'object' && typeof metaMatch.matchId === 'string') {
    return metaMatch.matchId.trim();
  }
  const populated = item?.matchId;
  if (populated && typeof populated === 'object' && typeof populated.matchId === 'string') {
    return populated.matchId.trim();
  }
  return null;
}

/**
 * NotificationScreen — Modern Instagram Activity screen
 * Grouped into Today / This Week / Earlier flat edge-to-edge rows inside ResponsiveShell.
 */
function NotificationScreen({ navigation }) {
  const { colors, isDark } = useTheme();
  const dispatch = useDispatch();
  const isLoggedIn = useSelector(selectIsLoggedIn);
  const { notifications, unreadCount, isLoading, error } = useSelector(
    (state) => state.notifications
  );

  const [refreshing, setRefreshing] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const [actionBusyId, setActionBusyId] = useState(null);
  const [fetchError, setFetchError] = useState(null);
  const [clearedStaleError, setClearedStaleError] = useState(false);

  const autoMarkedRef = useRef(false);
  const styles = useMemo(() => createStyles(colors), [colors]);

  const loadNotifications = useCallback(
    async ({ isRefresh = false } = {}) => {
      if (!isLoggedIn) return;
      if (isRefresh) {
        setRefreshing(true);
        autoMarkedRef.current = false;
      }
      setFetchError(null);

      try {
        const res = await dispatch(fetchNotificationsThunk());
        if (fetchNotificationsThunk.rejected.match(res)) {
          const message = res.payload || 'Could not load notifications.';
          setClearedStaleError(false);
          if (notifications.length === 0) {
            setFetchError(message);
          } else {
            showToast(message, 'error');
          }
        } else {
          setFetchError(null);
          setClearedStaleError(true);
        }
      } finally {
        setRefreshing(false);
      }
    },
    [dispatch, isLoggedIn, notifications.length]
  );

  useEffect(() => {
    if (isLoggedIn) {
      loadNotifications();
    } else {
      setFetchError(null);
      autoMarkedRef.current = false;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoggedIn]);

  useEffect(() => {
    if (!isLoggedIn || isLoading) return;
    const hasUnread = notifications.some((n) => !n.read);
    if (hasUnread && !autoMarkedRef.current) {
      autoMarkedRef.current = true;
      dispatch(markAllNotificationsReadThunk());
    } else if (!hasUnread) {
      autoMarkedRef.current = false;
    }
  }, [notifications, isLoading, dispatch, isLoggedIn]);

  const handleMarkAllRead = async () => {
    if (!isLoggedIn || markingAll || unreadCount === 0) return;
    triggerLightHaptic();
    setMarkingAll(true);
    try {
      const res = await dispatch(markAllNotificationsReadThunk());
      if (markAllNotificationsReadThunk.fulfilled.match(res)) {
        showToast('All notifications marked as read', 'success');
      } else {
        showAlert('Error', res.payload || 'Could not mark notifications as read.');
      }
    } finally {
      setMarkingAll(false);
    }
  };

  const onAction = async (id, action) => {
    if (actionBusyId) return;
    triggerLightHaptic();
    setActionBusyId(id);
    try {
      const resultAction = await dispatch(handleNotificationActionThunk({ id, action }));
      if (handleNotificationActionThunk.fulfilled.match(resultAction)) {
        showToast(`Request ${action}.`, action === 'accepted' ? 'success' : 'info');
      } else {
        showAlert('Error', resultAction.payload || 'Action failed');
      }
    } finally {
      setActionBusyId(null);
    }
  };

  const sections = useMemo(() => {
    const now = Date.now();
    const oneDayMs = 24 * 60 * 60 * 1000;
    const sevenDaysMs = 7 * oneDayMs;

    const today = [];
    const thisWeek = [];
    const earlier = [];

    notifications.forEach((n) => {
      const age = now - new Date(n.createdAt).getTime();
      if (age <= oneDayMs) {
        today.push(n);
      } else if (age <= sevenDaysMs) {
        thisWeek.push(n);
      } else {
        earlier.push(n);
      }
    });

    const result = [];
    if (today.length > 0) result.push({ title: 'Today', data: today });
    if (thisWeek.length > 0) result.push({ title: 'This Week', data: thisWeek });
    if (earlier.length > 0) result.push({ title: 'Earlier', data: earlier });
    return result;
  }, [notifications]);

  const getIconForType = (type) => {
    switch (type) {
      case 'match_like':
        return { name: 'heart', color: colors.like };
      case 'match_comment':
        return { name: 'chatbubble', color: colors.primary };
      case 'follow':
        return { name: 'person-add', color: colors.primary };
      case 'follow_request':
        return { name: 'person-add-outline', color: colors.primary };
      case 'player_invite':
        return { name: 'mail-unread', color: colors.primary };
      case 'invite_response':
        return { name: 'checkmark-circle-outline', color: colors.success };
      case 'scorer_request':
        return { name: 'create', color: colors.primary };
      case 'scorer_response':
        return { name: 'ribbon-outline', color: colors.primary };
      default:
        return { name: 'notifications', color: colors.textPrimary };
    }
  };

  const renderItem = ({ item }) => {
    const isFollowRequest = item.type === 'follow_request';
    const isActionable =
      (item.type === 'player_invite' ||
        item.type === 'scorer_request' ||
        (isFollowRequest && Boolean(item.meta?.requestId))) &&
      item.status === 'pending';

    const iconMeta = getIconForType(item.type);
    const actorAvatar = item.meta?.actorAvatar || null;
    const actorName = item.meta?.actorName || item.title;
    const actorId =
      item.meta?.actorId ||
      item.meta?.requesterId ||
      item.meta?.responderId ||
      item.meta?.creatorId ||
      null;
    const matchCode = getMatchCode(item);
    const isBusy = actionBusyId === item._id;

    const canNavigate = Boolean(
      matchCode || isFollowRequest || ((item.type === 'follow' || actorId) && actorId)
    );

    const handleAvatarPress = () => {
      if (!actorId) return;
      triggerLightHaptic();
      navigation.navigate(SCREENS.USER_PROFILE, {
        userId: actorId,
        name: item.meta?.actorName,
        avatar: item.meta?.actorAvatar,
      });
    };

    const handleRowPress = () => {
      if (matchCode) {
        navigation.navigate(SCREENS.LIVE_MATCH, { matchId: matchCode });
      } else if (isFollowRequest) {
        if (item.status === 'pending' || !actorId) {
          navigation.navigate(SCREENS.PRIVACY_SECURITY);
        } else {
          navigation.navigate(SCREENS.USER_PROFILE, {
            userId: actorId,
            name: item.meta?.actorName,
            avatar: item.meta?.actorAvatar,
          });
        }
      } else if (actorId) {
        navigation.navigate(SCREENS.USER_PROFILE, {
          userId: actorId,
          name: item.meta?.actorName,
          avatar: item.meta?.actorAvatar,
        });
      }
    };

    return (
      <TouchableOpacity
        style={[styles.row, !item.read && styles.unreadRow]}
        activeOpacity={0.75}
        onPress={handleRowPress}
        disabled={!canNavigate}
        accessibilityRole={canNavigate ? 'button' : undefined}
        accessibilityLabel={`${item.title}. ${item.message}`}
      >
        {/* Left Avatar / Activity Icon */}
        {actorAvatar ? (
          <TouchableOpacity
            onPress={handleAvatarPress}
            disabled={!actorId}
            activeOpacity={0.75}
            accessibilityRole={actorId ? 'button' : undefined}
            accessibilityLabel={actorId ? `View ${actorName} profile` : undefined}
          >
            <Avatar uri={actorAvatar} name={actorName} size={44} />
          </TouchableOpacity>
        ) : (
          <View style={styles.iconCircle}>
            <Ionicons name={iconMeta.name} size={20} color={iconMeta.color} />
          </View>
        )}

        {/* Middle Message + Time */}
        <View style={styles.rowBody}>
          <Text style={styles.rowText}>
            <Text style={styles.rowTitle}>{item.title} </Text>
            {item.message}{' '}
            <Text style={styles.rowTime}>{formatRelativeTime(item.createdAt)}</Text>
          </Text>

          {item.status !== 'none' && item.status !== 'pending' && (
            <Text
              style={[
                styles.statusBadge,
                { color: item.status === 'accepted' ? colors.success : colors.danger },
              ]}
            >
              {item.status === 'accepted' ? 'Accepted' : 'Declined'}
            </Text>
          )}
        </View>

        {/* Right Inline Action Pills */}
        {isActionable ? (
          <View style={styles.actionsRight}>
            <TouchableOpacity
              style={[styles.pillActionBtn, { backgroundColor: colors.primary }]}
              onPress={() => onAction(item._id, 'accepted')}
              disabled={isBusy}
              accessibilityRole="button"
              accessibilityLabel="Accept request"
              accessibilityState={{ disabled: isBusy }}
            >
              {isBusy ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.acceptText}>Accept</Text>
              )}
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.pillActionBtn, { backgroundColor: colors.chipBg }]}
              onPress={() => onAction(item._id, 'rejected')}
              disabled={isBusy}
              accessibilityRole="button"
              accessibilityLabel="Decline request"
              accessibilityState={{ disabled: isBusy }}
            >
              <Text style={[styles.declineText, { color: colors.textPrimary }]}>Decline</Text>
            </TouchableOpacity>
          </View>
        ) : matchCode ? (
          <View style={styles.matchThumb}>
            <Text style={styles.matchThumbText}>MATCH</Text>
          </View>
        ) : !item.read ? (
          <View style={[styles.unreadDot, { backgroundColor: colors.primary }]} />
        ) : null}
      </TouchableOpacity>
    );
  };

  const displayError = fetchError || (!clearedStaleError ? error : null);

  return (
    <View style={styles.screen}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={colors.background}
      />
      <Header
        title="Notifications"
        showBack
        alignLeft
        titleStyle={styles.headerTitle}
        rightComponent={
          isLoggedIn && unreadCount > 0 ? (
            <TouchableOpacity
              style={styles.markAllBtn}
              onPress={handleMarkAllRead}
              disabled={markingAll}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityRole="button"
              accessibilityLabel="Mark all read"
            >
              <Text style={[styles.markAllText, { color: colors.textLink || colors.primary }]}>
                {markingAll ? 'Marking...' : 'Mark all read'}
              </Text>
            </TouchableOpacity>
          ) : null
        }
      />

      <ResponsiveShell maxWidth={620}>
        {!isLoggedIn ? (
          <View style={styles.stateWrap}>
            <RestrictedState
              icon="heart-outline"
              title="Sign in to view activity"
              message="Sign in to receive match invitations, scorer requests, likes, comments, and follow updates."
              actionLabel="Sign in"
              onAction={() => navigation.navigate(SCREENS.PROFILE)}
            />
          </View>
        ) : isLoading && !refreshing && notifications.length === 0 ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="small" color={colors.textSecondary} />
          </View>
        ) : displayError && notifications.length === 0 ? (
          <ScrollView
            contentContainerStyle={styles.stateScroll}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => loadNotifications({ isRefresh: true })}
                tintColor={colors.textSecondary}
              />
            }
          >
            <ErrorState
              title="Unable to load notifications"
              message={displayError}
              onRetry={() => loadNotifications()}
            />
          </ScrollView>
        ) : (
          <SectionList
            sections={sections}
            keyExtractor={(item) => item._id}
            renderItem={renderItem}
            renderSectionHeader={({ section: { title } }) => (
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>{title}</Text>
              </View>
            )}
            stickySectionHeadersEnabled={false}
            contentContainerStyle={styles.listContent}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => loadNotifications({ isRefresh: true })}
                tintColor={colors.textSecondary}
              />
            }
            ListEmptyComponent={
              <EmptyState
                icon="heart-outline"
                title="Activity on your matches"
                message="When players invite you, request scoring access, like, comment, or follow you, it appears here."
              />
            }
          />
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
    headerTitle: {
      fontSize: 20,
      fontWeight: '700',
    },
    markAllBtn: {
      paddingVertical: 4,
      paddingHorizontal: 6,
    },
    markAllText: {
      fontSize: 13.5,
      fontWeight: '600',
    },
    stateWrap: {
      flex: 1,
      justifyContent: 'center',
      padding: 20,
    },
    stateScroll: {
      flexGrow: 1,
      justifyContent: 'center',
    },
    centerBox: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    listContent: {
      paddingBottom: 32,
      flexGrow: 1,
    },
    sectionHeader: {
      paddingHorizontal: 16,
      paddingTop: 16,
      paddingBottom: 8,
    },
    sectionTitle: {
      fontSize: 15,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 16,
      paddingVertical: 10,
      gap: 12,
    },
    unreadRow: {
      backgroundColor: colors.surfaceElevated,
    },
    iconCircle: {
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: colors.surfaceElevated,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.hairline,
      alignItems: 'center',
      justifyContent: 'center',
    },
    rowBody: {
      flex: 1,
      gap: 2,
    },
    rowText: {
      fontSize: 13.5,
      lineHeight: 18,
      color: colors.textPrimary,
    },
    rowTitle: {
      fontWeight: '600',
      color: colors.textPrimary,
    },
    rowTime: {
      color: colors.textSecondary,
      fontSize: 12.5,
    },
    statusBadge: {
      fontSize: 12,
      fontWeight: '600',
    },
    actionsRight: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    pillActionBtn: {
      height: 30,
      paddingHorizontal: 12,
      borderRadius: 8,
      alignItems: 'center',
      justifyContent: 'center',
    },
    acceptText: {
      color: '#FFFFFF',
      fontSize: 12.5,
      fontWeight: '600',
    },
    declineText: {
      fontSize: 12.5,
      fontWeight: '600',
    },
    matchThumb: {
      width: 42,
      height: 42,
      borderRadius: 4,
      backgroundColor: colors.surfaceElevated,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.hairline,
      alignItems: 'center',
      justifyContent: 'center',
    },
    matchThumbText: {
      fontSize: 9,
      fontWeight: '700',
      color: colors.textSecondary,
    },
    unreadDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
    },
  });
}

export default NotificationScreen;
