import React, { useEffect, useMemo } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  Pressable,
  StyleSheet,
  Platform,
} from 'react-native';
import { useTheme } from '~/hooks/useTheme';

/**
 * ConfirmDialog — Flat Instagram-styled centered modal for alerts & confirmations.
 */
function ConfirmDialog({
  visible = false,
  title = '',
  message = '',
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  showCancel = true,
  destructive = false,
  onConfirm,
  onCancel,
  onClose,
}) {
  const { colors, isDark } = useTheme();
  const hasCancel = Boolean(showCancel && cancelText);

  const styles = useMemo(
    () => createStyles(colors, isDark),
    [colors, isDark]
  );

  const handleDismiss = React.useCallback(() => {
    if (hasCancel) {
      if (onCancel) {
        onCancel();
      } else if (onClose) {
        onClose();
      }
    } else if (onConfirm) {
      onConfirm();
    } else if (onClose) {
      onClose();
    }
  }, [hasCancel, onCancel, onConfirm, onClose]);

  useEffect(() => {
    if (!visible || Platform.OS !== 'web' || typeof window === 'undefined') {
      return undefined;
    }

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        handleDismiss();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [visible, handleDismiss]);

  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={handleDismiss}
      statusBarTranslucent
    >
      <View style={[styles.overlay, { backgroundColor: colors.overlay }]}>
        <Pressable
          style={styles.backdrop}
          onPress={handleDismiss}
          accessibilityLabel="Dismiss dialog"
        />

        <View
          style={styles.card}
          accessibilityViewIsModal
          accessibilityRole="alert"
        >
          <View style={styles.body}>
            {title ? <Text style={styles.title}>{title}</Text> : null}
            {message ? <Text style={styles.message}>{message}</Text> : null}
          </View>

          <View style={styles.actionsRow}>
            {hasCancel ? (
              <>
                <TouchableOpacity
                  style={styles.actionBtn}
                  onPress={onCancel || onClose}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  accessibilityLabel={cancelText}
                >
                  <Text style={styles.cancelText} numberOfLines={2}>
                    {cancelText}
                  </Text>
                </TouchableOpacity>
                <View style={styles.verticalDivider} />
              </>
            ) : null}

            <TouchableOpacity
              style={styles.actionBtn}
              onPress={onConfirm || onClose}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel={confirmText}
            >
              <Text
                style={[
                  styles.confirmText,
                  destructive && styles.destructiveText,
                ]}
                numberOfLines={2}
              >
                {confirmText}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

function createStyles(colors, isDark) {
  return StyleSheet.create({
    overlay: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 28,
    },
    backdrop: {
      ...StyleSheet.absoluteFillObject,
    },
    card: {
      width: '100%',
      maxWidth: 320,
      backgroundColor: isDark ? colors.surfaceElevated : colors.surface,
      borderRadius: 14,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.hairline,
      overflow: 'hidden',
    },
    body: {
      paddingTop: 22,
      paddingBottom: 18,
      paddingHorizontal: 20,
      alignItems: 'center',
    },
    title: {
      fontSize: 17,
      fontWeight: '700',
      color: colors.textPrimary,
      textAlign: 'center',
      marginBottom: 6,
      letterSpacing: -0.2,
    },
    message: {
      fontSize: 13.5,
      lineHeight: 19,
      color: colors.textSecondary,
      textAlign: 'center',
    },
    actionsRow: {
      flexDirection: 'row',
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.hairline,
      minHeight: 46,
    },
    actionBtn: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 12,
      paddingHorizontal: 10,
    },
    verticalDivider: {
      width: StyleSheet.hairlineWidth,
      backgroundColor: colors.hairline,
    },
    cancelText: {
      fontSize: 15,
      fontWeight: '500',
      color: colors.textPrimary,
      textAlign: 'center',
    },
    confirmText: {
      fontSize: 15,
      fontWeight: '700',
      color: colors.primary,
      textAlign: 'center',
    },
    destructiveText: {
      color: colors.danger,
    },
  });
}

export { ConfirmDialog };
export default ConfirmDialog;
