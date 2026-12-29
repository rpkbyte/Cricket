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
  Platform,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '~/hooks/useTheme';
import Avatar from '~/components/Avatar';
import { showToast } from '~/components/Toast';
import { showAlert } from '~/utils/dialog';
import { userApi } from '~/services/api';
import authService from '~/services/authService';

const ROLES = [
  { id: 'batsman', label: 'Batsman' },
  { id: 'bowler', label: 'Bowler' },
  { id: 'allrounder', label: 'All-Rounder' },
];

const SUPPORTED_MIME_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];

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
  const [avatarPreview, setAvatarPreview] = useState(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (visible) {
      setName(user?.name || '');
      setDisplayName(playerProfile?.displayName || user?.name || '');
      setBio(playerProfile?.bio || '');
      setRole(playerProfile?.role || 'allrounder');
      setAvatarPreview(user?.avatar || null);
    }
  }, [visible, user, playerProfile]);

  const handlePickAvatar = async () => {
    if (uploadingAvatar) return;

    try {
      // Request permission only on native platforms so Web keeps immediate click user-activation
      if (Platform.OS !== 'web') {
        const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permission?.granted) {
          showAlert(
            'Permission required',
            'Please allow photo library access in your device settings to change your profile photo.'
          );
          return;
        }
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.5,
        base64: true,
      });

      if (result?.canceled || !result?.assets?.length) {
        return;
      }

      const asset = result.assets[0];
      const mime = SUPPORTED_MIME_TYPES.includes(asset.mimeType)
        ? asset.mimeType
        : 'image/jpeg';
      const dataUri = asset.base64
        ? `data:${mime};base64,${asset.base64}`
        : asset.uri;

      if (!dataUri) {
        showAlert('Upload failed', 'Could not read the selected image.');
        return;
      }

      const previousAvatar = avatarPreview;
      setAvatarPreview(dataUri);
      setUploadingAvatar(true);

      try {
        await userApi.updateAvatar(dataUri);
        await authService.refreshProfile();
        showToast('Profile photo updated', 'success');
      } catch (err) {
        setAvatarPreview(previousAvatar);
        showAlert('Upload failed', err?.message || 'Could not update profile photo.');
      } finally {
        setUploadingAvatar(false);
      }
    } catch (err) {
      showAlert('Photo picker error', err?.message || 'Unable to open photo library.');
    }
  };

  const handleRemoveAvatar = async () => {
    if (uploadingAvatar || !avatarPreview) return;

    const previousAvatar = avatarPreview;
    setAvatarPreview(null);
    setUploadingAvatar(true);

    try {
      try {
        await userApi.updateAvatar(null);
      } catch (err) {
        if (err?.status === 400 || err?.status === 404) {
          await authService.updateProfile({ avatar: null });
        } else {
          throw err;
        }
      }
      await authService.refreshProfile();
      showToast('Profile photo removed', 'info');
    } catch (err) {
      setAvatarPreview(previousAvatar);
      showAlert('Error', err?.message || 'Could not remove profile photo.');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSave = async () => {
    if (!name.trim() || !displayName.trim()) {
      showAlert('Validation', 'Name and display name cannot be empty.');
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
      showToast('Profile updated', 'success');
      onClose?.();
    } catch (err) {
      showAlert('Error', err?.message || 'Could not update profile');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity
            onPress={onClose}
            style={styles.headerSide}
            disabled={saving || uploadingAvatar}
          >
            <Text style={styles.cancelText}>Cancel</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Edit profile</Text>
          <TouchableOpacity
            onPress={handleSave}
            disabled={saving || uploadingAvatar}
            style={[styles.headerSide, styles.headerRight]}
          >
            {saving ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : (
              <Text style={styles.doneText}>Done</Text>
            )}
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.avatarBlock}>
            <TouchableOpacity
              onPress={handlePickAvatar}
              disabled={uploadingAvatar}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel="Change profile photo"
            >
              <View style={styles.avatarWrap}>
                <Avatar uri={avatarPreview} name={displayName || name} size={84} />
                {uploadingAvatar && (
                  <View style={[styles.avatarSpinnerOverlay, { backgroundColor: colors.overlay }]}>
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  </View>
                )}
              </View>
            </TouchableOpacity>

            <View style={styles.avatarActionsRow}>
              <TouchableOpacity
                onPress={handlePickAvatar}
                disabled={uploadingAvatar}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel="Change profile photo"
              >
                <Text style={styles.changePhotoLink}>
                  {uploadingAvatar ? 'Updating photo...' : 'Change profile photo'}
                </Text>
              </TouchableOpacity>

              {Boolean(avatarPreview) && !uploadingAvatar && (
                <TouchableOpacity
                  onPress={handleRemoveAvatar}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  accessibilityLabel="Remove profile photo"
                >
                  <Text style={styles.removePhotoLink}>Remove</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>

          <View style={styles.fieldRow}>
            <Text style={styles.fieldLabel}>Name</Text>
            <TextInput
              style={styles.fieldInput}
              value={name}
              onChangeText={setName}
              placeholder="Your name"
              placeholderTextColor={colors.textTertiary}
              nativeID="edit-name"
              accessibilityLabel="Name"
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
              nativeID="edit-display-name"
              accessibilityLabel="Display Name"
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
                nativeID="edit-bio"
                accessibilityLabel="Bio"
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
    avatarWrap: {
      position: 'relative',
      width: 84,
      height: 84,
      borderRadius: 42,
      overflow: 'hidden',
    },
    avatarSpinnerOverlay: {
      ...StyleSheet.absoluteFillObject,
      alignItems: 'center',
      justifyContent: 'center',
    },
    avatarActionsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 16,
      marginTop: 12,
    },
    changePhotoLink: {
      fontSize: 13.5,
      fontWeight: '600',
      color: colors.primary,
    },
    removePhotoLink: {
      fontSize: 13.5,
      fontWeight: '600',
      color: colors.danger,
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
