import React from 'react';
import { View, Text, StyleSheet, Modal, TouchableOpacity } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '~/hooks/useTheme';

const ActionRequiredModal = ({
  visible,
  title,
  message,
  iconName,
  iconColor,
  buttonText,
  onAction,
  onClose,
}) => {
  const { colors } = useTheme();
  const accentColor = iconColor || colors.textLink || colors.primary;
  const actionColor = colors.textLink || colors.primary;

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent
      onRequestClose={onClose}
      accessibilityViewIsModal
    >
      <View style={[styles.overlay, { backgroundColor: colors.overlay }]}>
        <View style={[styles.modalContent, { backgroundColor: colors.sheetBg, borderColor: colors.hairline }]}>
          <View style={[styles.iconContainer, { backgroundColor: colors.surfaceVariant }]}>
            <MaterialCommunityIcons name={iconName || 'alert-circle-outline'} size={34} color={accentColor} />
          </View>

          <Text style={[styles.title, { color: colors.textPrimary }]}>{title}</Text>
          <Text style={[styles.message, { color: colors.textSecondary }]}>{message}</Text>

          <View style={[styles.divider, { backgroundColor: colors.hairline }]} />

          <TouchableOpacity
            style={styles.primaryActionRow}
            onPress={onAction}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel={buttonText || 'Continue'}
          >
            <Text style={[styles.primaryActionText, { color: actionColor }]}>{buttonText}</Text>
            <Ionicons name="arrow-forward" size={16} color={actionColor} style={{ marginLeft: 6 }} />
          </TouchableOpacity>

          {onClose && (
            <>
              <View style={[styles.divider, { backgroundColor: colors.hairline }]} />
              <TouchableOpacity
                style={styles.secondaryActionRow}
                onPress={onClose}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel="Dismiss for later"
              >
                <Text style={[styles.secondaryActionText, { color: colors.textSecondary }]}>Later</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  modalContent: {
    width: '100%',
    maxWidth: 340,
    borderRadius: 16,
    paddingTop: 24,
    alignItems: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  iconContainer: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 6,
    paddingHorizontal: 20,
  },
  message: {
    fontSize: 14,
    textAlign: 'center',
    marginBottom: 20,
    lineHeight: 20,
    paddingHorizontal: 20,
  },
  divider: {
    width: '100%',
    height: StyleSheet.hairlineWidth,
  },
  primaryActionRow: {
    width: '100%',
    flexDirection: 'row',
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryActionText: {
    fontSize: 15,
    fontWeight: '700',
  },
  secondaryActionRow: {
    width: '100%',
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryActionText: {
    fontSize: 14,
    fontWeight: '500',
  },
});

export default ActionRequiredModal;
