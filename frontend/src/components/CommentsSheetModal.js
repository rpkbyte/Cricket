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
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSelector } from 'react-redux';
import { useTheme } from '~/hooks/useTheme';
import { matchApi } from '~/services/api';
import { selectUser, selectIsLoggedIn } from '~/store/authSlice';
import Avatar from '~/components/Avatar';
import ReportModal from '~/components/ReportModal';
import { showToast } from '~/components/Toast';
import { showAlert } from '~/utils/dialog';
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
  const [loadingMore, setLoadingMore] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [posting, setPosting] = useState(false);
  const [draft, setDraft] = useState('');
  const [reportTarget, setReportTarget] = useState(null);

  const matchId = match?.matchId;

  const loadComments = useCallback(
    async (targetPage = 1) => {
      if (!matchId) return;
      if (targetPage === 1) {
        setLoading(true);
      } else {
        setLoadingMore(true);
      }
      try {
        const res = await matchApi.getComments(matchId, targetPage);
        if (res?.success) {
          const fetched = res.data?.comments || [];
          const pagination = res.data?.pagination || {};
          const resolvedPage = pagination.page ?? targetPage;
          const resolvedTotalPages = pagination.pages ?? 1;

          setPage(resolvedPage);
          setTotalPages(resolvedTotalPages);

          if (targetPage === 1) {
            setComments(fetched);
          } else {
            setComments((prev) => {
              const seenIds = new Set(prev.map((c) => c._id));
              const nextUnique = fetched.filter((c) => !seenIds.has(c._id));
              return [...prev, ...nextUnique];
            });
          }
        }
      } catch (err) {
        console.warn('[CommentsSheet] Failed to load comments:', err?.message);
        if (targetPage > 1) {
          showToast('Could not load earlier comments', 'error');
        }
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [matchId]
  );

  useEffect(() => {
    if (visible && matchId) {
      loadComments(1);
    } else {
      setDraft('');
      setComments([]);
      setPage(1);
      setTotalPages(1);
      setReportTarget(null);
    }
  }, [visible, matchId, loadComments]);

  const handlePost = async () => {
    const trimmed = draft.trim();
    if (!trimmed || !matchId || posting) return;

    if (!isLoggedIn) {
      showAlert('Sign in required', 'Sign in on the Profile tab to post comments.');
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
      showToast(err?.message || 'Could not post comment', 'error');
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
      showToast(err?.message || 'Could not delete comment', 'error');
    }
  };

  const matchCreatorId = (match?.createdByUserId?._id || match?.createdByUserId)?.toString();

  return (
    <>
      <Modal
        visible={visible && !reportTarget}
        animationType="slide"
        transparent
        onRequestClose={onClose}
        accessibilityViewIsModal
      >
        <KeyboardAvoidingView
          style={[styles.overlay, { backgroundColor: colors.overlay }]}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <TouchableOpacity
            style={styles.backdrop}
            activeOpacity={1}
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Dismiss comments"
          />
          <View style={styles.sheet}>
            <View style={styles.grabberRow}>
              <View style={styles.grabber} />
            </View>

            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Comments</Text>
              <TouchableOpacity
                onPress={onClose}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                accessibilityRole="button"
                accessibilityLabel="Close comments"
              >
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
                  const authorId = author._id?.toString();
                  const isOwnComment = Boolean(
                    currentUser?._id && authorId && authorId === currentUser._id.toString()
                  );
                  const canDelete = Boolean(
                    currentUser?._id &&
                      (isOwnComment || matchCreatorId === currentUser._id.toString())
                  );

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
                      <View style={styles.commentActions}>
                        {!isOwnComment && (
                          <TouchableOpacity
                            onPress={() => {
                              if (!isLoggedIn) {
                                showAlert('Sign in required', 'Sign in on the Profile tab to report comments.');
                                return;
                              }
                              setReportTarget({
                                id: item._id,
                                userId: author._id,
                                userName: author.name || 'player',
                              });
                            }}
                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                            style={styles.commentActionBtn}
                            accessibilityRole="button"
                            accessibilityLabel={`Report comment by ${author.name || 'player'}`}
                          >
                            <Ionicons name="flag-outline" size={16} color={colors.textSecondary} />
                          </TouchableOpacity>
                        )}
                        {canDelete && (
                          <TouchableOpacity
                            onPress={() => handleDelete(item._id)}
                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                            style={styles.commentActionBtn}
                            accessibilityRole="button"
                            accessibilityLabel="Delete comment"
                          >
                            <Ionicons name="trash-outline" size={16} color={colors.textSecondary} />
                          </TouchableOpacity>
                        )}
                      </View>
                    </View>
                  );
                }}
                ListFooterComponent={
                  page < totalPages ? (
                    <TouchableOpacity
                      style={styles.loadMoreBtn}
                      onPress={() => !loadingMore && loadComments(page + 1)}
                      disabled={loadingMore}
                      activeOpacity={0.75}
                      accessibilityRole="button"
                      accessibilityLabel="Load earlier comments"
                      accessibilityState={{ disabled: loadingMore }}
                    >
                      {loadingMore ? (
                        <ActivityIndicator size="small" color={colors.textLink || colors.primary} />
                      ) : (
                        <Text style={styles.loadMoreText}>Load earlier comments</Text>
                      )}
                    </TouchableOpacity>
                  ) : null
                }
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
                nativeID="comment-input"
                style={styles.input}
                value={draft}
                onChangeText={setDraft}
                placeholder={isLoggedIn ? `Comment as ${toHandle(currentUser?.name)}...` : 'Sign in to comment...'}
                placeholderTextColor={colors.textTertiary}
                maxLength={500}
                multiline={false}
                returnKeyType="send"
                onSubmitEditing={handlePost}
                accessibilityLabel="Add a comment"
              />
              <TouchableOpacity
                onPress={handlePost}
                disabled={!draft.trim() || posting}
                style={styles.postBtn}
                accessibilityRole="button"
                accessibilityLabel="Post comment"
                accessibilityState={{ disabled: !draft.trim() || posting }}
              >
                {posting ? (
                  <ActivityIndicator size="small" color={colors.textLink || colors.primary} />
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

      <ReportModal
        visible={Boolean(reportTarget)}
        onClose={() => setReportTarget(null)}
        targetType="comment"
        targetId={reportTarget?.id}
        targetUserId={reportTarget?.userId}
        targetUserName={reportTarget?.userName}
        onSubmitted={(res) => {
          if (res?.blocked && res?.targetUserId) {
            const blockedId = res.targetUserId.toString();
            setComments((prev) =>
              prev.filter((c) => (c.userId?._id || c.userId)?.toString() !== blockedId)
            );
          }
          setReportTarget(null);
        }}
      />
    </>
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
    commentActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    commentActionBtn: {
      padding: 4,
    },
    loadMoreBtn: {
      paddingVertical: 12,
      alignItems: 'center',
      justifyContent: 'center',
    },
    loadMoreText: {
      fontSize: 13.5,
      fontWeight: '600',
      color: colors.textLink || colors.primary,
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
      color: colors.textLink || colors.primary,
    },
    postTextDisabled: {
      opacity: 0.4,
    },
  });
}

export default CommentsSheetModal;
