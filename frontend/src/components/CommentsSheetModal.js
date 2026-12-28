import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  Modal,
  FlatList,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSelector } from 'react-redux';
import { useTheme } from '~/hooks/useTheme';
import { matchApi } from '~/services/api';
import { selectUser, selectIsLoggedIn } from '~/store/authSlice';
import Avatar from '~/components/Avatar';
import { formatRelativeTime, toHandle } from '~/utils/helpers';
import { triggerLightHaptic } from '~/utils/haptics';

/**
 * CommentsSheetModal — Instagram-style bottom sheet modal for match comments.
 * Persists comments directly to MongoDB via /matches/:matchId/comments.
 */
function CommentsSheetModal({ visible, match, onClose, onCommentsCountChange }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const currentUser = useSelector(selectUser);
  const isLoggedIn = useSelector(selectIsLoggedIn);
  const styles = React.useMemo(() => createStyles(colors, insets), [colors, insets]);

  const [comments, setComments] = useState([]);
  const [loading, setLoading] = useState(false);
  const [posting, setPosting] = useState(false);
  const [draft, setDraft] = useState('');

  const matchId = match?.matchId;

  const loadComments = useCallback(async () => {
    if (!matchId) return;
    setLoading(true);
    try {
      const res = await matchApi.getComments(matchId);
      if (res?.success) {
        setComments(res.data?.comments || []);
      }
    } catch (err) {
      console.warn('[CommentsSheet] Failed to load comments:', err?.message);
    } finally {
      setLoading(false);
    }
  }, [matchId]);

  useEffect(() => {
    if (visible && matchId) {
      loadComments();
    } else {
      setDraft('');
    }
  }, [visible, matchId, loadComments]);

  const handlePost = async () => {
    const trimmed = draft.trim();
    if (!trimmed || !matchId || posting) return;

    if (!isLoggedIn) {
      Alert.alert('Sign in required', 'Sign in on the Profile tab to post comments.');
      return;
    }

    setPosting(true);
    try {
      const res = await matchApi.addComment(matchId, trimmed);
      if (res?.success && res.data?.comment) {
        triggerLightHaptic();
        setComments((prev) => [res.data.comment, ...prev]);
        setDraft('');
        onCommentsCountChange?.(matchId, res.data.commentsCount);
      }
    } catch (err) {
      Alert.alert('Error', err?.message || 'Could not post comment');
    } finally {
      setPosting(false);
    }
  };

  const handleDelete = async (commentId) => {
    if (!matchId) return;
    try {
      const res = await matchApi.deleteComment(matchId, commentId);
      if (res?.success) {
        setComments((prev) => prev.filter((c) => c._id !== commentId));
        onCommentsCountChange?.(matchId, res.data?.commentsCount);
      }
    } catch (err) {
      Alert.alert('Error', err?.message || 'Could not delete comment');
    }
  };

  const matchCreatorId = (match?.createdByUserId?._id || match?.createdByUserId)?.toString();

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={[styles.overlay, { backgroundColor: colors.overlay }]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.grabberRow}>
            <View style={styles.grabber} />
          </View>

          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>Comments</Text>
            <TouchableOpacity onPress={onClose} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Ionicons name="close" size={22} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          {loading ? (
            <View style={styles.centerBox}>
              <ActivityIndicator size="small" color={colors.primary} />
            </View>
          ) : (
            <FlatList
              data={comments}
              keyExtractor={(item) => item._id}
              contentContainerStyle={styles.listContent}
              keyboardShouldPersistTaps="handled"
              renderItem={({ item }) => {
                const author = item.userId || {};
                const canDelete =
                  currentUser?._id &&
                  (author._id?.toString() === currentUser._id.toString() ||
                    matchCreatorId === currentUser._id.toString());

                return (
                  <View style={styles.commentRow}>
                    <Avatar uri={author.avatar} name={author.name || '?'} size={34} />
                    <View style={styles.commentBody}>
                      <View style={styles.commentMetaRow}>
                        <Text style={styles.commentAuthor}>{toHandle(author.name || 'player')}</Text>
                        <Text style={styles.commentTime}>{formatRelativeTime(item.createdAt)}</Text>
                      </View>
                      <Text style={styles.commentText}>{item.text}</Text>
                    </View>
                    {canDelete && (
                      <TouchableOpacity
                        onPress={() => handleDelete(item._id)}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        style={styles.deleteBtn}
                      >
                        <Ionicons name="trash-outline" size={16} color={colors.textSecondary} />
                      </TouchableOpacity>
                    )}
                  </View>
                );
              }}
              ListEmptyComponent={
                <View style={styles.emptyBox}>
                  <Text style={styles.emptyTitle}>No comments yet</Text>
                  <Text style={styles.emptySub}>Start the conversation on this match.</Text>
                </View>
              }
            />
          )}

          {/* Sticky Comment Input */}
          <View style={styles.inputBar}>
            <Avatar uri={currentUser?.avatar} name={currentUser?.name || '?'} size={32} />
            <TextInput
              style={styles.input}
              value={draft}
              onChangeText={setDraft}
              placeholder={isLoggedIn ? `Comment as ${toHandle(currentUser?.name)}...` : 'Sign in to comment...'}
              placeholderTextColor={colors.textTertiary}
              maxLength={500}
              multiline={false}
              returnKeyType="send"
              onSubmitEditing={handlePost}
            />
            <TouchableOpacity
              onPress={handlePost}
              disabled={!draft.trim() || posting}
              style={styles.postBtn}
            >
              {posting ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : (
                <Text style={[styles.postText, !draft.trim() && styles.postTextDisabled]}>
                  Post
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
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
      height: '72%',
      backgroundColor: colors.sheetBg,
      borderTopLeftRadius: 16,
      borderTopRightRadius: 16,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderColor: colors.hairline,
    },
    grabberRow: {
      alignItems: 'center',
      paddingTop: 10,
      paddingBottom: 4,
    },
    grabber: {
      width: 36,
      height: 4,
      borderRadius: 2,
      backgroundColor: colors.border,
    },
    sheetHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      paddingVertical: 10,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.hairline,
    },
    sheetTitle: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    centerBox: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    listContent: {
      paddingHorizontal: 16,
      paddingVertical: 12,
      flexGrow: 1,
    },
    commentRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 12,
      marginBottom: 16,
    },
    commentBody: {
      flex: 1,
    },
    commentMetaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginBottom: 2,
    },
    commentAuthor: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    commentTime: {
      fontSize: 12,
      color: colors.textSecondary,
    },
    commentText: {
      fontSize: 14,
      lineHeight: 19,
      color: colors.textPrimary,
    },
    deleteBtn: {
      padding: 4,
    },
    emptyBox: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 60,
    },
    emptyTitle: {
      fontSize: 17,
      fontWeight: '700',
      color: colors.textPrimary,
      marginBottom: 4,
    },
    emptySub: {
      fontSize: 13.5,
      color: colors.textSecondary,
    },
    inputBar: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: 14,
      paddingTop: 10,
      paddingBottom: Math.max(insets.bottom, 12),
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.hairline,
      backgroundColor: colors.sheetBg,
    },
    input: {
      flex: 1,
      height: 38,
      borderRadius: 19,
      paddingHorizontal: 14,
      backgroundColor: colors.chipBg,
      color: colors.textPrimary,
      fontSize: 14,
    },
    postBtn: {
      paddingHorizontal: 8,
      paddingVertical: 6,
    },
    postText: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.primary,
    },
    postTextDisabled: {
      opacity: 0.4,
    },
  });
}

export default CommentsSheetModal;
