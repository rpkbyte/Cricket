import React from 'react';
import { View, Text, Modal, TouchableOpacity, StyleSheet, Share } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '~/hooks/useTheme';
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
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const styles = React.useMemo(() => createStyles(colors, insets), [colors, insets]);

  if (!visible || !match) return null;

  const creatorId = (match.createdByUserId?._id || match.createdByUserId)?.toString();
  const isOwner = Boolean(currentUserId && creatorId && creatorId === currentUserId.toString());
  const isScorer = Boolean(
    currentUserId && match.scorers?.some((s) => (s?._id || s)?.toString() === currentUserId.toString())
  );
  const hasRequested = Boolean(
    currentUserId &&
      match.scorerRequests?.some((r) => (r.userId?._id || r.userId)?.toString() === currentUserId.toString())
  );
  const isBookmarked = Boolean(match.social?.isBookmarked);
  const canRequestScorer = !isOwner && !isScorer && match.status !== 'completed';

  const handleShare = async () => {
    const teamA = match.teams?.[0]?.name || 'Team A';
    const teamB = match.teams?.[1]?.name || 'Team B';
    try {
      await Share.share({
        message: `${teamA} vs ${teamB} (${match.matchId}) — Follow live on Cricket!`,
      });
    } catch (e) {}
    onClose?.();
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={[styles.overlay, { backgroundColor: colors.overlay }]}>
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.grabberRow}>
            <View style={styles.grabber} />
          </View>

          {/* Instagram Quick Square Actions */}
          <View style={styles.quickGrid}>
            <TouchableOpacity
              style={styles.quickTile}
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

            <TouchableOpacity style={styles.quickTile} onPress={handleShare}>
              <Ionicons name="paper-plane-outline" size={22} color={colors.textPrimary} />
              <Text style={styles.quickLabel}>Share</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.quickTile}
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
            onPress={() => {
              onClose?.();
              onOpenMatch?.(match);
            }}
          >
            <Ionicons name="radio-outline" size={21} color={colors.textPrimary} />
            <Text style={styles.optionText}>Open Live Match Center</Text>
          </TouchableOpacity>

          {canRequestScorer && (
            <TouchableOpacity
              style={styles.optionRow}
              disabled={hasRequested}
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

          {isOwner && (
            <TouchableOpacity
              style={styles.optionRow}
              onPress={() => {
                onClose?.();
                onDeleteMatch?.(match);
              }}
            >
              <Ionicons name="trash-outline" size={21} color={colors.danger} />
              <Text style={[styles.optionText, { color: colors.danger }]}>Delete Match</Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity style={styles.cancelRow} onPress={onClose}>
            <Text style={styles.cancelText}>Cancel</Text>
          </TouchableOpacity>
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
