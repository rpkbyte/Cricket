import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  TextInput,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '~/hooks/useTheme';
import Avatar from '~/components/Avatar';
import authService from '~/services/authService';

const ROLES = [
  { id: 'batsman', label: 'Batsman' },
  { id: 'bowler', label: 'Bowler' },
  { id: 'allrounder', label: 'All-Rounder' },
];

/**
 * EditProfileModal — Instagram-style Edit Profile screen modal (Cancel | Edit profile | Done).
 */
function EditProfileModal({ visible, user, playerProfile, onClose }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const styles = React.useMemo(() => createStyles(colors, insets), [colors, insets]);

  const [name, setName] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [bio, setBio] = useState('');
  const [role, setRole] = useState('allrounder');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (visible) {
      setName(user?.name || '');
      setDisplayName(playerProfile?.displayName || user?.name || '');
      setBio(playerProfile?.bio || '');
      setRole(playerProfile?.role || 'allrounder');
    }
  }, [visible, user, playerProfile]);

  const handleSave = async () => {
    if (!name.trim() || !displayName.trim()) {
      Alert.alert('Validation', 'Name and display name cannot be empty.');
      return;
    }

    setSaving(true);
    try {
      await authService.updateProfile({
        name: name.trim(),
        displayName: displayName.trim(),
        bio: bio.trim(),
        role,
      });
      onClose?.();
    } catch (err) {
      Alert.alert('Error', err?.message || 'Could not update profile');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose} style={styles.headerSide}>
            <Text style={styles.cancelText}>Cancel</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Edit profile</Text>
          <TouchableOpacity onPress={handleSave} disabled={saving} style={[styles.headerSide, styles.headerRight]}>
            {saving ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : (
              <Text style={styles.doneText}>Done</Text>
            )}
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.avatarBlock}>
            <Avatar uri={user?.avatar} name={displayName || name} size={84} />
          </View>

          <View style={styles.fieldRow}>
            <Text style={styles.fieldLabel}>Name</Text>
            <TextInput
              style={styles.fieldInput}
              value={name}
              onChangeText={setName}
              placeholder="Your name"
              placeholderTextColor={colors.textTertiary}
            />
          </View>

          <View style={styles.fieldRow}>
            <Text style={styles.fieldLabel}>Display Name</Text>
            <TextInput
              style={styles.fieldInput}
              value={displayName}
              onChangeText={setDisplayName}
              placeholder="Cricket scoreboard name"
              placeholderTextColor={colors.textTertiary}
            />
          </View>

          <View style={[styles.fieldRow, { alignItems: 'flex-start', paddingVertical: 12 }]}>
            <Text style={[styles.fieldLabel, { paddingTop: 4 }]}>Bio</Text>
            <View style={{ flex: 1 }}>
              <TextInput
                style={[styles.fieldInput, { minHeight: 68, textAlignVertical: 'top' }]}
                value={bio}
                onChangeText={setBio}
                placeholder="Opening batter, gully cricket captain..."
                placeholderTextColor={colors.textTertiary}
                multiline
                maxLength={160}
              />
              <Text style={styles.charCount}>{bio.length}/160</Text>
            </View>
          </View>

          <View style={styles.roleSection}>
            <Text style={styles.roleHeading}>Player Role</Text>
            <View style={styles.roleChips}>
              {ROLES.map((r) => {
                const active = role === r.id;
                return (
                  <TouchableOpacity
                    key={r.id}
                    style={[
                      styles.roleChip,
                      active && { backgroundColor: colors.primary, borderColor: colors.primary },
                    ]}
                    onPress={() => setRole(r.id)}
                  >
                    <Text style={[styles.roleChipText, active && { color: '#FFFFFF' }]}>
                      {r.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

function createStyles(colors, insets) {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    header: {
      paddingTop: insets.top,
      minHeight: insets.top + 46,
      paddingHorizontal: 14,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.hairline,
    },
    headerSide: {
      minWidth: 64,
    },
    headerRight: {
      alignItems: 'flex-end',
    },
    headerTitle: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    cancelText: {
      fontSize: 15,
      color: colors.textPrimary,
    },
    doneText: {
      fontSize: 15,
      fontWeight: '700',
      color: colors.primary,
    },
    content: {
      paddingBottom: 40,
    },
    avatarBlock: {
      alignItems: 'center',
      paddingVertical: 24,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.hairline,
    },
    fieldRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 16,
      minHeight: 48,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.hairline,
    },
    fieldLabel: {
      width: 108,
      fontSize: 14,
      fontWeight: '500',
      color: colors.textPrimary,
    },
    fieldInput: {
      flex: 1,
      fontSize: 14,
      color: colors.textPrimary,
      paddingVertical: 8,
    },
    charCount: {
      fontSize: 11.5,
      color: colors.textSecondary,
      textAlign: 'right',
      marginTop: 4,
    },
    roleSection: {
      paddingHorizontal: 16,
      paddingTop: 20,
    },
    roleHeading: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.textPrimary,
      marginBottom: 12,
    },
    roleChips: {
      flexDirection: 'row',
      gap: 8,
    },
    roleChip: {
      flex: 1,
      height: 36,
      borderRadius: 8,
      backgroundColor: colors.chipBg,
      alignItems: 'center',
      justifyContent: 'center',
    },
    roleChipText: {
      fontSize: 13.5,
      fontWeight: '600',
      color: colors.textPrimary,
    },
  });
}

export default EditProfileModal;
