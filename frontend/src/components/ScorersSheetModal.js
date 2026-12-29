import React from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '~/hooks/useTheme';
import Avatar from '~/components/Avatar';
import { triggerLightHaptic } from '~/utils/haptics';

/**
 * ScorersSheetModal — Instagram-style bottom sheet for managing match scorers.
 * Lets the match creator review pending scorer requests (Accept / Decline) and view active scorers.
 */
function ScorersSheetModal({
  visible,
  match,
  isCreator,
  respondingUserId,
  onClose,
  onRespondRequest,
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const styles = React.useMemo(() => createStyles(colors, insets), [colors, insets]);

  if (!visible || !match) return null;

  const pendingRequests = (match.scorerRequests || []).filter((r) => r.status === 'pending');
  const hostId = (match.createdByUserId?._id || match.createdByUserId)?.toString();
  const hostName = match.createdByUserId?.name || 'Match Host';
  const hostAvatar = match.createdByUserId?.avatar || null;
  const scorers = match.scorers || [];

  return (
    <Modal
      visible={visible}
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
          accessibilityLabel="Dismiss scorers sheet"
        />
        <View style={styles.sheet}>
          <View style={styles.grabberRow}>
            <View style={styles.grabber} />
          </View>

          <View style={styles.header}>
            <View>
              <Text style={styles.title}>Scorers & Requests</Text>
              <Text style={styles.subtitle}>
                {pendingRequests.length > 0
                  ? `${pendingRequests.length} pending request${pendingRequests.length > 1 ? 's' : ''}`
                  : 'Manage who can score this match'}
              </Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityRole="button"
              accessibilityLabel="Close scorers sheet"
            >
              <Ionicons name="close" size={22} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
            {/* Pending Scorer Requests */}
            <View style={styles.section}>
              <Text style={styles.sectionHeading}>
                Pending Requests ({pendingRequests.length})
              </Text>

              {pendingRequests.length === 0 ? (
                <Text style={styles.emptyText}>
                  No pending scorer requests right now.
                </Text>
              ) : (
                pendingRequests.map((req, idx) => {
                  const uid = (req.userId?._id || req.userId)?.toString();
                  const name = req.userId?.name || req.name || 'Player';
                  const avatar = req.userId?.avatar || null;
                  const isBusy = respondingUserId && uid && respondingUserId === uid;

                  return (
                    <View key={uid || `req-${idx}`} style={styles.row}>
                      <Avatar uri={avatar} name={name} size={40} />
                      <View style={styles.rowInfo}>
                        <Text style={styles.rowName} numberOfLines={1}>{name}</Text>
                        <Text style={styles.rowMeta}>Wants to score this match</Text>
                      </View>
                      {isCreator && (
                        <View style={styles.actionGroup}>
                          <TouchableOpacity
                            style={[styles.pillBtn, styles.acceptBtn]}
                            disabled={!!isBusy}
                            accessibilityRole="button"
                            accessibilityLabel={`Accept ${name} as scorer`}
                            accessibilityState={{ disabled: Boolean(isBusy) }}
                            onPress={() => {
                              triggerLightHaptic();
                              onRespondRequest?.(uid, 'accepted');
                            }}
                          >
                            {isBusy ? (
                              <ActivityIndicator size="small" color={colors.textOnPrimary || '#FFFFFF'} />
                            ) : (
                              <Text style={styles.acceptText}>Accept</Text>
                            )}
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={[styles.pillBtn, styles.declineBtn]}
                            disabled={!!isBusy}
                            accessibilityRole="button"
                            accessibilityLabel={`Decline ${name} scorer request`}
                            accessibilityState={{ disabled: Boolean(isBusy) }}
                            onPress={() => {
                              triggerLightHaptic();
                              onRespondRequest?.(uid, 'rejected');
                            }}
                          >
                            <Text style={styles.declineText}>Decline</Text>
                          </TouchableOpacity>
                        </View>
                      )}
                    </View>
                  );
                })
              )}
            </View>

            {/* Approved Scorers */}
            <View style={styles.section}>
              <Text style={styles.sectionHeading}>Active Scorers</Text>

              <View style={styles.row}>
                <Avatar uri={hostAvatar} name={hostName} size={40} />
                <View style={styles.rowInfo}>
                  <Text style={styles.rowName}>{hostName}</Text>
                  <Text style={styles.rowMeta}>Match Creator • Full control</Text>
                </View>
                <View style={styles.roleTag}>
                  <Text style={styles.roleTagText}>Host</Text>
                </View>
              </View>

              {scorers
                .filter((s) => (s?._id || s)?.toString() !== hostId)
                .map((scorer, idx) => {
                  const sid = (scorer?._id || scorer)?.toString();
                  const sName = scorer?.name || `Scorer ${idx + 1}`;
                  const sAvatar = scorer?.avatar || null;
                  return (
                    <View key={sid || `scorer-${idx}`} style={styles.row}>
                      <Avatar uri={sAvatar} name={sName} size={40} />
                      <View style={styles.rowInfo}>
                        <Text style={styles.rowName}>{sName}</Text>
                        <Text style={styles.rowMeta}>Approved scorer</Text>
                      </View>
                      <View style={[styles.roleTag, { backgroundColor: colors.primaryContainer }]}>
                        <Text
                          style={[
                            styles.roleTagText,
                            { color: colors.primaryContainerText || colors.textLink || colors.primary },
                          ]}
                        >
                          Scorer
                        </Text>
                      </View>
                    </View>
                  );
                })}
            </View>

            <Text style={styles.helperNote}>
              Approved scorers can record deliveries (0–6, Wide, No Ball, Wicket), assign batters/bowlers, and pause or resume innings.
            </Text>
          </ScrollView>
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
      maxHeight: '76%',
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
    subtitle: {
      fontSize: 12.5,
      color: colors.textSecondary,
      marginTop: 2,
    },
    scrollContent: {
      paddingBottom: 12,
    },
    section: {
      paddingHorizontal: 16,
      paddingTop: 14,
      paddingBottom: 8,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.hairline,
    },
    sectionHeading: {
      fontSize: 13.5,
      fontWeight: '700',
      color: colors.textPrimary,
      marginBottom: 10,
    },
    emptyText: {
      fontSize: 13,
      color: colors.textSecondary,
      paddingBottom: 10,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingVertical: 8,
    },
    rowInfo: {
      flex: 1,
    },
    rowName: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    rowMeta: {
      fontSize: 12,
      color: colors.textSecondary,
      marginTop: 1,
    },
    actionGroup: {
      flexDirection: 'row',
      gap: 6,
    },
    pillBtn: {
      height: 30,
      paddingHorizontal: 12,
      borderRadius: 8,
      alignItems: 'center',
      justifyContent: 'center',
    },
    acceptBtn: {
      backgroundColor: colors.primary,
    },
    declineBtn: {
      backgroundColor: colors.chipBg,
    },
    acceptText: {
      color: colors.textOnPrimary || '#FFFFFF',
      fontSize: 12.5,
      fontWeight: '600',
    },
    declineText: {
      color: colors.textPrimary,
      fontSize: 12.5,
      fontWeight: '600',
    },
    roleTag: {
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 8,
      backgroundColor: colors.chipBg,
    },
    roleTagText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    helperNote: {
      fontSize: 12.5,
      color: colors.textSecondary,
      lineHeight: 18,
      paddingHorizontal: 16,
      paddingTop: 14,
    },
  });
}

export default ScorersSheetModal;
