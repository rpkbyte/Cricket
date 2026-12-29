import React, { useState } from 'react';
import { View, Text, Modal, TouchableOpacity, StyleSheet, Share, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '~/hooks/useTheme';
import { moderationApi } from '~/services/api';
import ReportModal from '~/components/ReportModal';
import { showToast } from '~/components/Toast';
import { showConfirm } from '~/utils/dialog';
import { triggerLightHaptic } from '~/utils/haptics';

/**
 * MatchOptionsSheetModal — Instagram ••• bottom sheet modal for match actions.
 */
function MatchOptionsSheetModal({
  visible,
  match,
  currentUserId,
  onClose,
  onOpenMatch,
  onToggleBookmark,
  onRequestScorer,
  onDeleteMatch,
  onBlocked,
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const styles = React.useMemo(() => createStyles(colors, insets), [colors, insets]);
  const [reportTarget, setReportTarget] = useState(null);

  if ((!visible || !match) && !reportTarget) return null;

  const creatorId = match
    ? (match.createdByUserId?._id || match.createdByUserId)?.toString()
    : null;
  const isOwner = Boolean(currentUserId && creatorId && creatorId === currentUserId.toString());
  const isScorer = Boolean(
    match &&
      currentUserId &&
      match.scorers?.some((s) => (s?._id || s)?.toString() === currentUserId.toString())
  );
  const hasRequested = Boolean(
    match &&
      currentUserId &&
      match.scorerRequests?.some(
        (r) => (r.userId?._id || r.userId)?.toString() === currentUserId.toString()
      )
  );
  const isBookmarked = Boolean(match?.social?.isBookmarked);
  const canRequestScorer = Boolean(match && !isOwner && !isScorer && match.status !== 'completed');
  const dangerColor = colors.dangerText || colors.danger;

  const getMatchUrl = () => {
    const id = match?.matchId || match?._id || '';
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.origin) {
      return `${window.location.origin}/match/${id}`;
    }
    return `https://cricket.app/match/${id}`;
  };

  const handleCopyLink = async () => {
    triggerLightHaptic();
    const url = getMatchUrl();
    if (Platform.OS === 'web') {
      try {
        if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(url);
        }
      } catch (e) {}
      showToast('Match link copied', 'success');
      onClose?.();
      return;
    }

    try {
      await Share.share({ message: url, url });
    } catch (e) {}
    showToast('Match link copied');
    onClose?.();
  };

  const handleShare = async () => {
    triggerLightHaptic();
    const teamA = match?.teams?.[0]?.name || 'Team A';
    const teamB = match?.teams?.[1]?.name || 'Team B';
    const shareText = `${teamA} vs ${teamB} (${match?.matchId}) — Follow live on Cricket!`;

    if (Platform.OS === 'web') {
      const matchUrl = getMatchUrl();
      try {
        if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
          await navigator.share({
            title: `${teamA} vs ${teamB}`,
            text: shareText,
            url: matchUrl,
          });
          onClose?.();
          return;
        }
      } catch (err) {
        if (err?.name === 'AbortError') {
          onClose?.();
          return;
        }
      }

      try {
        if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(matchUrl || shareText);
          showToast('Match link copied', 'success');
        }
      } catch (e) {}
      onClose?.();
      return;
    }

    try {
      await Share.share({ message: shareText });
    } catch (e) {}
    onClose?.();
  };

  const handleReportMatch = () => {
    if (!match) return;
    triggerLightHaptic();
    setReportTarget({
      targetId: match.matchId || match._id,
      targetUserId: creatorId || undefined,
      targetUserName: match.createdByUserId?.name || 'match host',
    });
  };

  const handleBlockHost = async () => {
    if (!creatorId || !match) return;
    triggerLightHaptic();
    const hostName = match.createdByUserId?.name || 'this host';
    const targetCreatorId = creatorId;
    const matchSnapshot = match;
    onClose?.();

    const confirmed = await showConfirm({
      title: `Block ${hostName}?`,
      message:
        'They will not be able to view your matches or interact with you, and their matches will be hidden from your feed.',
      confirmText: 'Block',
      cancelText: 'Cancel',
      destructive: true,
    });

    if (!confirmed) return;

    try {
      await moderationApi.blockUser(targetCreatorId);
      showToast(`${hostName} blocked`, 'success');
      onBlocked?.(targetCreatorId, matchSnapshot);
    } catch (err) {
      showToast(err?.message || 'Could not block host', 'error');
    }
  };

  return (
    <>
      <Modal
        visible={Boolean(visible && match && !reportTarget)}
        animationType="slide"
        transparent
        onRequestClose={onClose}
        accessibilityViewIsModal
      >
        <View style={[styles.overlay, { backgroundColor: colors.overlay }]}>
          <TouchableOpacity
            style={styles.backdrop}
            activeOpacity={1}
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Dismiss match options"
          />
          <View style={styles.sheet}>
            <View style={styles.grabberRow}>
              <View style={styles.grabber} />
            </View>

            {/* Instagram Quick Square Actions */}
            <View style={styles.quickGrid}>
              <TouchableOpacity
                style={styles.quickTile}
                accessibilityRole="button"
                accessibilityLabel={isBookmarked ? 'Remove saved match' : 'Save match'}
                accessibilityState={{ selected: isBookmarked }}
                onPress={() => {
                  triggerLightHaptic();
                  onToggleBookmark?.(match);
                  onClose?.();
                }}
              >
                <Ionicons
                  name={isBookmarked ? 'bookmark' : 'bookmark-outline'}
                  size={22}
                  color={colors.textPrimary}
                />
                <Text style={styles.quickLabel}>{isBookmarked ? 'Saved' : 'Save'}</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.quickTile}
                onPress={handleShare}
                accessibilityRole="button"
                accessibilityLabel="Share match"
              >
                <Ionicons name="paper-plane-outline" size={22} color={colors.textPrimary} />
                <Text style={styles.quickLabel}>Share</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.quickTile}
                accessibilityRole="button"
                accessibilityLabel="Open scoreboard"
                onPress={() => {
                  onClose?.();
                  onOpenMatch?.(match);
                }}
              >
                <Ionicons name="stats-chart-outline" size={22} color={colors.textPrimary} />
                <Text style={styles.quickLabel}>Scoreboard</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.divider} />

            {/* List Options */}
            <TouchableOpacity
              style={styles.optionRow}
              accessibilityRole="button"
              accessibilityLabel="Open live match center"
              onPress={() => {
                onClose?.();
                onOpenMatch?.(match);
              }}
            >
              <Ionicons name="radio-outline" size={21} color={colors.textPrimary} />
              <Text style={styles.optionText}>Open Live Match Center</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.optionRow}
              onPress={handleCopyLink}
              accessibilityRole="button"
              accessibilityLabel="Copy match link"
            >
              <Ionicons name="link-outline" size={21} color={colors.textPrimary} />
              <Text style={styles.optionText}>Copy link</Text>
            </TouchableOpacity>

            {canRequestScorer && (
              <TouchableOpacity
                style={styles.optionRow}
                disabled={hasRequested}
                accessibilityRole="button"
                accessibilityLabel={
                  hasRequested ? 'Scorer request pending' : 'Request to score match'
                }
                accessibilityState={{ disabled: hasRequested }}
                onPress={() => {
                  if (!hasRequested) {
                    onClose?.();
                    onRequestScorer?.(match);
                  }
                }}
              >
                <Ionicons
                  name="create-outline"
                  size={21}
                  color={hasRequested ? colors.textTertiary : colors.textPrimary}
                />
                <Text style={[styles.optionText, hasRequested && { color: colors.textTertiary }]}>
                  {hasRequested ? 'Scorer Request Pending' : 'Request to Score Match'}
                </Text>
              </TouchableOpacity>
            )}

            {!isOwner && (
              <TouchableOpacity
                style={styles.optionRow}
                onPress={handleReportMatch}
                accessibilityRole="button"
                accessibilityLabel="Report match"
              >
                <Ionicons name="flag-outline" size={21} color={dangerColor} />
                <Text style={[styles.optionText, { color: dangerColor }]}>Report match</Text>
              </TouchableOpacity>
            )}

            {!isOwner && creatorId && (
              <TouchableOpacity
                style={styles.optionRow}
                onPress={handleBlockHost}
                accessibilityRole="button"
                accessibilityLabel="Block host"
              >
                <Ionicons name="ban-outline" size={21} color={dangerColor} />
                <Text style={[styles.optionText, { color: dangerColor }]}>Block host</Text>
              </TouchableOpacity>
            )}

            {isOwner && (
              <TouchableOpacity
                style={styles.optionRow}
                accessibilityRole="button"
                accessibilityLabel="Delete match"
                onPress={() => {
                  onClose?.();
                  onDeleteMatch?.(match);
                }}
              >
                <Ionicons name="trash-outline" size={21} color={dangerColor} />
                <Text style={[styles.optionText, { color: dangerColor }]}>Delete Match</Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={styles.cancelRow}
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Cancel"
            >
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <ReportModal
        visible={Boolean(reportTarget)}
        onClose={() => {
          setReportTarget(null);
          onClose?.();
        }}
        targetType="match"
        targetId={reportTarget?.targetId}
        targetUserId={reportTarget?.targetUserId}
        targetUserName={reportTarget?.targetUserName}
        onSubmitted={(res) => {
          if (res?.blocked && res?.targetUserId) {
            onBlocked?.(res.targetUserId, match);
          }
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
    quickGrid: {
      flexDirection: 'row',
      paddingHorizontal: 16,
      paddingBottom: 14,
      gap: 10,
    },
    quickTile: {
      flex: 1,
      backgroundColor: colors.chipBg,
      borderRadius: 12,
      paddingVertical: 14,
      alignItems: 'center',
      gap: 6,
    },
    quickLabel: {
      fontSize: 12.5,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    divider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: colors.hairline,
    },
    optionRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 14,
      paddingHorizontal: 18,
      paddingVertical: 15,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.hairline,
    },
    optionText: {
      fontSize: 15,
      fontWeight: '500',
      color: colors.textPrimary,
    },
    cancelRow: {
      alignItems: 'center',
      paddingVertical: 14,
    },
    cancelText: {
      fontSize: 15,
      fontWeight: '600',
      color: colors.textSecondary,
    },
  });
}

export default MatchOptionsSheetModal;
