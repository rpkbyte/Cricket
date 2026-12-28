import React, { useEffect, useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SectionList,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  RefreshControl,
  StatusBar,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useDispatch, useSelector } from 'react-redux';
import { useTheme } from '~/hooks/useTheme';
import Header from '~/components/Header';
import Avatar from '~/components/Avatar';
import { SCREENS } from '~/constants';
import { selectIsLoggedIn } from '~/store/authSlice';
import { formatRelativeTime } from '~/utils/helpers';
import {
  fetchNotificationsThunk,
  markNotificationReadThunk,
  handleNotificationActionThunk,
} from '~/store/notificationSlice';

/**
 * NotificationScreen — Modern Instagram Activity screen
 * Grouped into Today / This Week / Earlier flat edge-to-edge rows with inline action pills.
 */
function NotificationScreen({ navigation }) {
  const { colors, isDark } = useTheme();
  const dispatch = useDispatch();
  const isLoggedIn = useSelector(selectIsLoggedIn);
  const { notifications, isLoading } = useSelector((state) => state.notifications);
  const [refreshing, setRefreshing] = useState(false);

  const styles = useMemo(() => createStyles(colors), [colors]);

  useEffect(() => {
    if (isLoggedIn) {
      dispatch(fetchNotificationsThunk());
    }
  }, [dispatch, isLoggedIn]);

  useEffect(() => {
    if (!isLoggedIn) return;
    const unreadIds = notifications.filter((n) => !n.read).map((n) => n._id);
    if (unreadIds.length > 0) {
      unreadIds.forEach((id) => {
        dispatch(markNotificationReadThunk(id));
      });
    }
  }, [notifications.length, dispatch, isLoggedIn]);

  const onRefresh = async () => {
    if (!isLoggedIn) return;
    setRefreshing(true);
    await dispatch(fetchNotificationsThunk());
    setRefreshing(false);
  };

  const onAction = async (id, action) => {
    const resultAction = await dispatch(handleNotificationActionThunk({ id, action }));
    if (handleNotificationActionThunk.fulfilled.match(resultAction)) {
      Alert.alert('Updated', `Request ${action}.`);
    } else {
      Alert.alert('Error', resultAction.payload || 'Action failed');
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
      case 'player_invite':
        return { name: 'mail-unread', color: colors.primary };
      case 'scorer_request':
        return { name: 'create', color: colors.primary };
      default:
        return { name: 'notifications', color: colors.textPrimary };
    }
  };

  const renderItem = ({ item }) => {
    const isActionable =
      (item.type === 'player_invite' || item.type === 'scorer_request') && item.status === 'pending';
    const iconMeta = getIconForType(item.type);
    const actorAvatar = item.meta?.actorAvatar || null;
    const actorName = item.meta?.actorName || item.title;
    const matchCode = item.meta?.matchId;

    const handleRowPress = () => {
      if (matchCode && typeof matchCode === 'string') {
        navigation.navigate(SCREENS.LIVE_MATCH, { matchId: matchCode });
      } else if (item.type === 'follow' && item.meta?.actorId) {
        navigation.navigate(SCREENS.USER_PROFILE, {
          userId: item.meta.actorId,
          name: item.meta.actorName,
          avatar: item.meta.actorAvatar,
        });
      }
    };

    return (
      <TouchableOpacity
        style={styles.row}
        activeOpacity={0.75}
        onPress={handleRowPress}
        disabled={!matchCode && !(item.type === 'follow' && item.meta?.actorId)}
      >
        {/* Left Avatar / Activity Icon */}
        {actorAvatar ? (
          <Avatar uri={actorAvatar} name={actorName} size={44} />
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
            >
              <Text style={styles.acceptText}>Accept</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.pillActionBtn, { backgroundColor: colors.chipBg }]}
              onPress={() => onAction(item._id, 'rejected')}
            >
              <Text style={[styles.declineText, { color: colors.textPrimary }]}>Decline</Text>
            </TouchableOpacity>
          </View>
        ) : matchCode ? (
          <View style={styles.matchThumb}>
            <Text style={styles.matchThumbText}>MATCH</Text>
          </View>
        ) : null}
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.screen}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor={colors.background} />
      <Header title="Notifications" showBack alignLeft titleStyle={styles.headerTitle} />

      {isLoading && !refreshing && notifications.length === 0 ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="small" color={colors.textSecondary} />
        </View>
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
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.textSecondary} />
          }
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <View style={styles.emptyIconRing}>
                <Ionicons name="heart-outline" size={32} color={colors.textPrimary} />
              </View>
              <Text style={styles.emptyTitle}>Activity on your matches</Text>
              <Text style={styles.emptySub}>
                When players invite you, request scoring access, like, comment, or follow you, it appears here.
              </Text>
            </View>
          }
        />
      )}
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
    emptyBox: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 36,
      paddingTop: 100,
      gap: 8,
    },
    emptyIconRing: {
      width: 68,
      height: 68,
      borderRadius: 34,
      borderWidth: 1.5,
      borderColor: colors.textPrimary,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 6,
    },
    emptyTitle: {
      fontSize: 17,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    emptySub: {
      fontSize: 13.5,
      color: colors.textSecondary,
      textAlign: 'center',
      lineHeight: 19,
    },
  });
}

export default NotificationScreen;
