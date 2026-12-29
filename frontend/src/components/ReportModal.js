import React, { useState, useEffect, useMemo } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  Pressable,
  ScrollView,
  Switch,
  KeyboardAvoidingView,
  StyleSheet,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '~/hooks/useTheme';
import { moderationApi } from '~/services/api';
import Input from '~/components/Input';
import Button from '~/components/Button';
import { showToast } from '~/components/Toast';

const REPORT_REASONS = [
  { id: 'spam', label: 'Spam' },
  { id: 'harassment', label: 'Harassment' },
  { id: 'hate_speech', label: 'Hate speech' },
  { id: 'inappropriate', label: 'Inappropriate' },
  { id: 'cheating', label: 'Match tampering/Cheating' },
  { id: 'other', label: 'Other' },
];

/**
 * ReportModal — Reusable Instagram-style bottom sheet for reporting a match, comment, or user.
 */
export function ReportModal({
  visible = false,
  onClose,
  targetType = 'match',
  targetId,
  targetUserId,
  targetUserName,
  onSubmitted,
}) {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();

  const [selectedReason, setSelectedReason] = useState(REPORT_REASONS[0].id);
  const [details, setDetails] = useState('');
  const [blockUser, setBlockUser] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const styles = useMemo(() => createStyles(colors, isDark, insets), [colors, isDark, insets]);

  useEffect(() => {
    if (visible) {
      setSelectedReason(REPORT_REASONS[0].id);
      setDetails('');
      setBlockUser(false);
      setSubmitting(false);
    }
  }, [visible, targetType, targetId]);

  useEffect(() => {
    if (!visible || Platform.OS !== 'web' || typeof window === 'undefined') {
      return undefined;
    }

    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !submitting) {
        onClose?.();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [visible, submitting, onClose]);

  if (!visible) return null;

  const targetLabel =
    targetType === 'comment'
      ? 'Comment'
      : targetType === 'user'
        ? 'Account'
        : 'Match';

  const handleSubmit = async () => {
    if (!targetId || submitting) return;
    setSubmitting(true);
    try {
      await moderationApi.reportContent({
        targetType,
        targetId,
        reason: selectedReason,
        details: details.trim() || undefined,
      });

      let blocked = false;
      if (blockUser && targetUserId) {
        await moderationApi.blockUser(targetUserId);
        blocked = true;
      }

      showToast(
        blocked
          ? 'Report submitted and user blocked.'
          : 'Thanks for letting us know. Your report has been submitted.',
        'success'
      );

      onSubmitted?.({ targetType, targetId, reason: selectedReason, blocked, targetUserId });
      onClose?.();
    } catch (err) {
      showToast(err?.message || 'Could not submit report. Please try again.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={() => !submitting && onClose?.()}
      statusBarTranslucent
    >
      <KeyboardAvoidingView
        style={[styles.overlay, { backgroundColor: colors.overlay }]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Pressable
          style={styles.backdrop}
          onPress={() => !submitting && onClose?.()}
          accessibilityLabel="Close report modal"
        />

        <View
          style={styles.sheet}
          accessibilityViewIsModal
        >
          <View style={styles.grabberRow}>
            <View style={styles.grabber} />
          </View>

          <View style={styles.header}>
            <View style={styles.headerSide} />
            <Text style={styles.headerTitle}>Report {targetLabel}</Text>
            <TouchableOpacity
              style={[styles.headerSide, styles.headerRight]}
              onPress={() => !submitting && onClose?.()}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityRole="button"
              accessibilityLabel="Close"
            >
              <Ionicons name="close" size={22} color={colors.textPrimary} />
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <Text style={styles.sectionTitle}>Why are you reporting this?</Text>
            <Text style={styles.sectionSubtitle}>
              Your report is anonymous. Help us keep the Cricket community safe and fair.
            </Text>

            <View style={styles.chipsWrap}>
              {REPORT_REASONS.map((reason) => {
                const active = selectedReason === reason.id;
                return (
                  <TouchableOpacity
                    key={reason.id}
                    style={[
                      styles.chip,
                      active && styles.chipActive,
                    ]}
                    onPress={() => setSelectedReason(reason.id)}
                    activeOpacity={0.75}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        active && styles.chipTextActive,
                      ]}
                    >
                      {reason.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Input
              label="Additional details (optional)"
              value={details}
              onChangeText={setDetails}
              placeholder="Share extra context for our moderation team..."
              multiline
              numberOfLines={3}
              maxLength={500}
              inputStyle={styles.detailsInput}
              style={styles.inputWrapper}
            />

            {targetUserId ? (
              <View style={styles.blockRow}>
                <View style={styles.blockInfo}>
                  <Text style={styles.blockTitle}>
                    Block {targetUserName ? targetUserName : 'user'}
                  </Text>
                  <Text style={styles.blockSub}>
                    They won’t be able to view your matches or interact with you.
                  </Text>
                </View>
                <Switch
                  value={blockUser}
                  onValueChange={setBlockUser}
                  trackColor={{ false: colors.chipBg, true: colors.danger }}
                  thumbColor="#FFFFFF"
                />
              </View>
            ) : null}

            <Button
              title={submitting ? 'Submitting...' : 'Submit Report'}
              onPress={handleSubmit}
              variant={blockUser ? 'danger' : 'primary'}
              loading={submitting}
              disabled={!targetId || submitting}
              style={styles.submitBtn}
            />
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function createStyles(colors, isDark, insets) {
  return StyleSheet.create({
    overlay: {
      flex: 1,
      justifyContent: 'flex-end',
    },
    backdrop: {
      flex: 1,
    },
    sheet: {
      width: '100%',
      maxWidth: 620,
      alignSelf: 'center',
      backgroundColor: isDark ? colors.surfaceElevated : colors.surface,
      borderTopLeftRadius: 16,
      borderTopRightRadius: 16,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderColor: colors.hairline,
      maxHeight: '86%',
      paddingBottom: Math.max(insets.bottom, 16),
    },
    grabberRow: {
      alignItems: 'center',
      paddingTop: 10,
      paddingBottom: 6,
    },
    grabber: {
      width: 36,
      height: 4,
      borderRadius: 2,
      backgroundColor: colors.textTertiary,
      opacity: 0.45,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      paddingVertical: 10,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.hairline,
    },
    headerSide: {
      width: 32,
    },
    headerRight: {
      alignItems: 'flex-end',
    },
    headerTitle: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.textPrimary,
      textAlign: 'center',
    },
    scroll: {
      flexGrow: 0,
    },
    content: {
      paddingHorizontal: 16,
      paddingTop: 16,
      paddingBottom: 12,
    },
    sectionTitle: {
      fontSize: 15,
      fontWeight: '700',
      color: colors.textPrimary,
      marginBottom: 4,
    },
    sectionSubtitle: {
      fontSize: 13,
      lineHeight: 18,
      color: colors.textSecondary,
      marginBottom: 14,
    },
    chipsWrap: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      marginBottom: 18,
    },
    chip: {
      paddingHorizontal: 13,
      paddingVertical: 8,
      borderRadius: 8,
      backgroundColor: colors.chipBg,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.hairline,
    },
    chipActive: {
      backgroundColor: colors.chipActiveBg,
      borderColor: colors.chipActiveBg,
    },
    chipText: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.chipText,
    },
    chipTextActive: {
      color: colors.chipActiveText,
    },
    inputWrapper: {
      marginBottom: 14,
    },
    detailsInput: {
      minHeight: 74,
      textAlignVertical: 'top',
    },
    blockRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: 12,
      paddingHorizontal: 12,
      borderRadius: 10,
      backgroundColor: colors.background,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.hairline,
      marginBottom: 16,
      gap: 12,
    },
    blockInfo: {
      flex: 1,
    },
    blockTitle: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.textPrimary,
      marginBottom: 2,
    },
    blockSub: {
      fontSize: 12,
      lineHeight: 16,
      color: colors.textSecondary,
    },
    submitBtn: {
      marginTop: 4,
    },
  });
}

export default ReportModal;
