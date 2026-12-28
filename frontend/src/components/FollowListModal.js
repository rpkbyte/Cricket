import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  Modal,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSelector } from 'react-redux';
import { useTheme } from '~/hooks/useTheme';
import { userApi } from '~/services/api';
import { selectUser } from '~/store/authSlice';
import Avatar from '~/components/Avatar';
import { toHandle } from '~/utils/helpers';

/**
 * FollowListModal — Bottom sheet displaying real Followers / Following lists from MongoDB.
 */
function FollowListModal({ visible, userId, mode = 'followers', onClose, onSelectUser }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const currentUser = useSelector(selectUser);
  const styles = React.useMemo(() => createStyles(colors, insets), [colors, insets]);

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);

  const loadList = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    try {
      const res =
        mode === 'followers'
          ? await userApi.getFollowers(userId)
          : await userApi.getFollowing(userId);
      if (res?.success) {
        setItems(res.data || []);
      }
    } catch (err) {
      console.warn('[FollowListModal] Failed:', err?.message);
    } finally {
      setLoading(false);
    }
  }, [userId, mode]);

  useEffect(() => {
    if (visible && userId) {
      loadList();
    }
  }, [visible, userId, loadList]);

  const handleToggleFollow = async (targetId) => {
    try {
      const res = await userApi.toggleFollow(targetId);
      if (res?.success) {
        setItems((prev) =>
          prev.map((u) =>
            u._id === targetId ? { ...u, isFollowing: res.data.following } : u
          )
        );
      }
    } catch (e) {}
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={[styles.overlay, { backgroundColor: colors.overlay }]}>
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.grabberRow}>
            <View style={styles.grabber} />
          </View>
          <View style={styles.header}>
            <Text style={styles.title}>{mode === 'followers' ? 'Followers' : 'Following'}</Text>
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close" size={22} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          {loading ? (
            <View style={styles.center}>
              <ActivityIndicator size="small" color={colors.primary} />
            </View>
          ) : (
            <FlatList
              data={items}
              keyExtractor={(item) => item._id}
              contentContainerStyle={styles.list}
              renderItem={({ item }) => {
                const isMe = currentUser?._id && item._id === currentUser._id;
                return (
                  <TouchableOpacity
                    style={styles.row}
                    onPress={() => {
                      onClose?.();
                      onSelectUser?.(item._id, item.name, item.avatar);
                    }}
                  >
                    <Avatar uri={item.avatar} name={item.displayName || item.name} size={42} />
                    <View style={styles.info}>
                      <Text style={styles.handle}>{toHandle(item.displayName || item.name)}</Text>
                      <Text style={styles.sub} numberOfLines={1}>
                        {item.name} • {item.role || 'allrounder'}
                      </Text>
                    </View>
                    {!isMe && currentUser && (
                      <TouchableOpacity
                        style={[
                          styles.followBtn,
                          item.isFollowing ? styles.followingBtn : styles.primaryBtn,
                        ]}
                        onPress={() => handleToggleFollow(item._id)}
                      >
                        <Text
                          style={[
                            styles.followBtnText,
                            item.isFollowing ? { color: colors.textPrimary } : { color: '#FFFFFF' },
                          ]}
                        >
                          {item.isFollowing ? 'Following' : 'Follow'}
                        </Text>
                      </TouchableOpacity>
                    )}
                  </TouchableOpacity>
                );
              }}
              ListEmptyComponent={
                <View style={styles.center}>
                  <Text style={styles.emptyText}>
                    {mode === 'followers' ? 'No followers yet' : 'Not following anyone yet'}
                  </Text>
                </View>
              }
            />
          )}
        </View>
      </View>
    </Modal>
  );
}

function createStyles(colors, insets) {
  return StyleSheet.create({
    overlay: {
      flex: 1,
      justifyContent: 'flex-end',
    },
    backdrop: {
      flex: 1,
    },
    sheet: {
      height: '68%',
      backgroundColor: colors.sheetBg,
      borderTopLeftRadius: 16,
      borderTopRightRadius: 16,
      paddingBottom: Math.max(insets.bottom, 16),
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
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      paddingBottom: 12,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.hairline,
    },
    title: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    center: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 40,
    },
    list: {
      paddingHorizontal: 16,
      paddingVertical: 10,
      flexGrow: 1,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 10,
      gap: 12,
    },
    info: {
      flex: 1,
    },
    handle: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    sub: {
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
    primaryBtn: {
      backgroundColor: colors.primary,
    },
    followingBtn: {
      backgroundColor: colors.chipBg,
    },
    followBtnText: {
      fontSize: 13,
      fontWeight: '600',
    },
    emptyText: {
      fontSize: 14,
      color: colors.textSecondary,
    },
  });
}

export default FollowListModal;
