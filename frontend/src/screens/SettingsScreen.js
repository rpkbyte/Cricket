import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Switch,
  Modal,
  StyleSheet,
  StatusBar,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSelector } from 'react-redux';
import { useNavigation } from '@react-navigation/native';
import { useTheme } from '~/hooks/useTheme';
import { ENV, SCREENS } from '~/constants';
import {
  selectUser,
  selectPlayerProfile,
  selectIsLoggedIn,
} from '~/store/authSlice';
import { userApi } from '~/services/api';
import authService from '~/services/authService';
import Header from '~/components/Header';
import Avatar from '~/components/Avatar';
import Card from '~/components/Card';
import Button from '~/components/Button';
import Input from '~/components/Input';
import ResponsiveShell from '~/components/ResponsiveShell';
import { showToast } from '~/components/Toast';
import { showAlert, showConfirm } from '~/utils/dialog';
import { toHandle } from '~/utils/helpers';
import { triggerLightHaptic } from '~/utils/haptics';

/**
 * SettingsScreen — Instagram-minimal flat Settings & Account hub.
 */
function SettingsScreen() {
  const { colors, isDark, themeMode, toggleTheme, setThemeMode } = useTheme();
  const navigation = useNavigation();
  const user = useSelector(selectUser);
  const playerProfile = useSelector(selectPlayerProfile);
  const isLoggedIn = useSelector(selectIsLoggedIn);

  const styles = useMemo(() => createStyles(colors), [colors]);

  const [deleteModalVisible, setDeleteModalVisible] = useState(false);
  const [deleteInput, setDeleteInput] = useState('');
  const [deleting, setDeleting] = useState(false);

  const displayName = playerProfile?.displayName || user?.name || 'Cricketer';
  const handle = toHandle(displayName);
  const isModeratorOrAdmin = user?.role === 'admin' || user?.role === 'moderator';
  const roleBadgeLabel = user?.role === 'admin' ? 'ADMIN' : 'MODERATOR';

  const handleThemeSwitch = (nextIsDark) => {
    triggerLightHaptic();
    if (typeof setThemeMode === 'function') {
      setThemeMode(nextIsDark ? 'dark' : 'light');
    } else if (nextIsDark !== isDark) {
      toggleTheme();
    }
  };

  const handleSelectMode = (mode) => {
    triggerLightHaptic();
    if (typeof setThemeMode === 'function') {
      setThemeMode(mode);
    } else {
      if (mode === 'dark' && !isDark) toggleTheme();
      if (mode === 'light' && isDark) toggleTheme();
    }
  };

  const handleLogout = async () => {
    triggerLightHaptic();
    const confirmed = await showConfirm({
      title: 'Log out?',
      message: 'You can sign back in anytime with your Google account.',
      confirmText: 'Log out',
      cancelText: 'Cancel',
      destructive: true,
    });
    if (!confirmed) return;
    await authService.logout();
    showToast('Logged out', 'info');
    navigation.navigate(SCREENS.PROFILE);
  };

  const openDeleteModal = () => {
    triggerLightHaptic();
    setDeleteInput('');
    setDeleteModalVisible(true);
  };

  const closeDeleteModal = () => {
    if (deleting) return;
    setDeleteModalVisible(false);
    setDeleteInput('');
  };

  const handleConfirmDeleteAccount = async () => {
    if (deleteInput.trim() !== 'DELETE' || deleting) return;
    setDeleting(true);
    try {
      await userApi.deleteAccount();
      await authService.logout();
      setDeleteModalVisible(false);
      setDeleteInput('');
      showToast('Account deleted', 'success');
      navigation.navigate(SCREENS.PROFILE);
    } catch (err) {
      showAlert('Delete failed', err?.message || 'Could not delete your account. Please try again.');
    } finally {
      setDeleting(false);
    }
  };

  const activeMode =
    typeof setThemeMode === 'function'
      ? themeMode || 'system'
      : isDark
        ? 'dark'
        : 'light';
  const appearanceOptions =
    typeof setThemeMode === 'function'
      ? [
          { id: 'light', label: 'Light' },
          { id: 'dark', label: 'Dark' },
          { id: 'system', label: 'System' },
        ]
      : [
          { id: 'light', label: 'Light' },
          { id: 'dark', label: 'Dark' },
        ];

  return (
    <View style={styles.screen}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={colors.background}
      />

      <Header title="Settings" showBack alignLeft />

      <ResponsiveShell>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
          {/* Account Header Summary */}
          <Card padding="md" style={styles.accountCard}>
            {isLoggedIn && user ? (
              <TouchableOpacity
                style={styles.accountRow}
                activeOpacity={0.75}
                onPress={() => navigation.navigate(SCREENS.PROFILE)}
              >
                <Avatar uri={user.avatar} name={displayName} size={54} />
                <View style={styles.accountMeta}>
                  <View style={styles.accountNameRow}>
                    <Text style={styles.accountName} numberOfLines={1}>
                      {displayName}
                    </Text>
                    {isModeratorOrAdmin && (
                      <View style={styles.roleBadge}>
                        <Text style={styles.roleBadgeText}>{roleBadgeLabel}</Text>
                      </View>
                    )}
                  </View>
                  <Text style={styles.accountHandle} numberOfLines={1}>
                    @{handle}
                  </Text>
                  {user.email ? (
                    <Text style={styles.accountEmail} numberOfLines={1}>
                      {user.email}
                    </Text>
                  ) : null}
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={styles.accountRow}
                activeOpacity={0.75}
                onPress={() => navigation.navigate(SCREENS.PROFILE)}
              >
                <View style={styles.guestAvatar}>
                  <Ionicons name="person-outline" size={24} color={colors.textSecondary} />
                </View>
                <View style={styles.accountMeta}>
                  <Text style={styles.accountName}>Guest Mode</Text>
                  <Text style={styles.accountEmail}>
                    Sign in on Profile to sync matches, stats, and privacy controls.
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
              </TouchableOpacity>
            )}
          </Card>

          {/* Appearance */}
          <Text style={styles.sectionTitle}>Appearance</Text>
          <Card padding="none" style={styles.sectionCard}>
            <View style={styles.row}>
              <Ionicons
                name={isDark ? 'moon-outline' : 'sunny-outline'}
                size={22}
                color={colors.textPrimary}
                style={styles.rowIcon}
              />
              <View style={styles.rowBody}>
                <Text style={styles.rowLabel}>Dark mode</Text>
                <Text style={styles.rowSub}>
                  {isDark ? 'OLED black surface (#000000)' : 'Clean light surface (#FFFFFF)'}
                </Text>
              </View>
              <Switch
                value={isDark}
                onValueChange={handleThemeSwitch}
                trackColor={{ false: colors.border, true: colors.primary }}
                thumbColor="#FFFFFF"
                accessibilityLabel="Toggle dark mode"
              />
            </View>

            <View style={styles.hairline} />

            <View style={styles.modeSelectorRow}>
              {appearanceOptions.map((opt) => {
                const selected = activeMode === opt.id;
                return (
                  <TouchableOpacity
                    key={opt.id}
                    style={[
                      styles.modePill,
                      selected ? styles.modePillActive : styles.modePillInactive,
                    ]}
                    onPress={() => handleSelectMode(opt.id)}
                    activeOpacity={0.75}
                  >
                    <Text
                      style={[
                        styles.modePillText,
                        { color: selected ? colors.chipActiveText : colors.chipText },
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </Card>

          {/* Preferences & Discovery */}
          <Text style={styles.sectionTitle}>Preferences & Discovery</Text>
          <Card padding="none" style={styles.sectionCard}>
            <SettingsRow
              icon="compass-outline"
              label="Replay Onboarding"
              subtitle="Tour live scoring, stories, and social tools"
              colors={colors}
              styles={styles}
              onPress={() => navigation.navigate(SCREENS.ONBOARDING)}
            />
          </Card>

          {/* Privacy & Security */}
          <Text style={styles.sectionTitle}>Privacy & Security</Text>
          <Card padding="none" style={styles.sectionCard}>
            <SettingsRow
              icon="lock-closed-outline"
              label="Privacy & Security"
              subtitle="Private account, follow requests, blocked users"
              colors={colors}
              styles={styles}
              onPress={() => navigation.navigate(SCREENS.PRIVACY_SECURITY)}
            />
          </Card>

          {/* Moderation Queue (Admin / Moderator only) */}
          {isModeratorOrAdmin && (
            <>
              <Text style={styles.sectionTitle}>Moderation</Text>
              <Card padding="none" style={styles.sectionCard}>
                <SettingsRow
                  icon="shield-checkmark-outline"
                  label="Moderation Queue"
                  subtitle="Review reported matches, comments, and accounts"
                  colors={colors}
                  styles={styles}
                  onPress={() => navigation.navigate(SCREENS.ADMIN_MODERATION)}
                />
              </Card>
            </>
          )}

          {/* Help, Legal & Feedback */}
          <Text style={styles.sectionTitle}>Support & Legal</Text>
          <Card padding="none" style={styles.sectionCard}>
            <SettingsRow
              icon="help-circle-outline"
              label="Help, Legal & Feedback"
              subtitle="FAQs, Privacy Policy, Terms of Use & Contact"
              colors={colors}
              styles={styles}
              onPress={() => navigation.navigate(SCREENS.HELP_SUPPORT)}
            />
          </Card>

          {/* Session */}
          {isLoggedIn && (
            <>
              <Text style={styles.sectionTitle}>Session</Text>
              <Card padding="none" style={styles.sectionCard}>
                <SettingsRow
                  icon="log-out-outline"
                  label="Log out"
                  colors={colors}
                  styles={styles}
                  onPress={handleLogout}
                  showChevron={false}
                />
                <View style={styles.hairline} />
                <SettingsRow
                  icon="trash-outline"
                  label="Delete Account"
                  subtitle="Permanently erase your account and stats"
                  colors={colors}
                  styles={styles}
                  danger
                  onPress={openDeleteModal}
                  showChevron={false}
                />
              </Card>
            </>
          )}

          <Text style={styles.versionText}>Cricket v{ENV.APP_VERSION}</Text>
        </ScrollView>
      </ResponsiveShell>

      {/* Destructive Account Deletion Confirmation Modal */}
      <Modal
        visible={deleteModalVisible}
        transparent
        animationType="fade"
        onRequestClose={closeDeleteModal}
      >
        <KeyboardAvoidingView
          style={[styles.modalOverlay, { backgroundColor: colors.overlay }]}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View style={styles.dangerIconWrap}>
                <Ionicons name="warning-outline" size={24} color={colors.danger} />
              </View>
              <Text style={styles.modalTitle}>Delete Account</Text>
              <Text style={styles.modalDesc}>
                This permanently removes your user account, career profile, follow connections, and active session. This action cannot be undone.
              </Text>
            </View>

            <View style={styles.modalBody}>
              <Input
                label="Type DELETE to confirm"
                value={deleteInput}
                onChangeText={setDeleteInput}
                placeholder="DELETE"
                autoCapitalize="characters"
                autoCorrect={false}
                nativeID="delete-account-confirm"
                accessibilityLabel="Type DELETE to confirm"
                style={{ marginBottom: 12 }}
              />

              <View style={styles.modalActions}>
                <Button
                  title="Cancel"
                  variant="secondary"
                  onPress={closeDeleteModal}
                  disabled={deleting}
                  style={{ flex: 1 }}
                />
                <Button
                  title="Delete"
                  variant="danger"
                  onPress={handleConfirmDeleteAccount}
                  disabled={deleteInput.trim() !== 'DELETE' || deleting}
                  loading={deleting}
                  style={{ flex: 1 }}
                />
              </View>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

function SettingsRow({ icon, label, subtitle, onPress, colors, styles, danger = false, showChevron = true }) {
  return (
    <TouchableOpacity
      style={styles.row}
      onPress={onPress}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Ionicons
        name={icon}
        size={22}
        color={danger ? colors.danger : colors.textPrimary}
        style={styles.rowIcon}
      />
      <View style={styles.rowBody}>
        <Text style={[styles.rowLabel, danger && { color: colors.danger }]}>{label}</Text>
        {subtitle ? (
          <Text style={styles.rowSub} numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {showChevron && <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />}
    </TouchableOpacity>
  );
}

function createStyles(colors) {
  return StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: colors.background,
    },
    scrollContent: {
      padding: 16,
      paddingBottom: 40,
    },
    accountCard: {
      marginBottom: 20,
    },
    accountRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 14,
    },
    guestAvatar: {
      width: 54,
      height: 54,
      borderRadius: 27,
      backgroundColor: colors.chipBg,
      alignItems: 'center',
      justifyContent: 'center',
    },
    accountMeta: {
      flex: 1,
    },
    accountNameRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    accountName: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.textPrimary,
      flexShrink: 1,
    },
    roleBadge: {
      paddingHorizontal: 8,
      paddingVertical: 2,
      borderRadius: 6,
      backgroundColor: colors.primaryContainer,
    },
    roleBadgeText: {
      fontSize: 10.5,
      fontWeight: '700',
      color: colors.primary,
      letterSpacing: 0.3,
    },
    accountHandle: {
      fontSize: 13.5,
      color: colors.textSecondary,
      marginTop: 2,
    },
    accountEmail: {
      fontSize: 12.5,
      color: colors.textTertiary,
      marginTop: 2,
    },
    sectionTitle: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.textSecondary,
      marginBottom: 8,
      marginLeft: 4,
    },
    sectionCard: {
      marginBottom: 20,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: 54,
      paddingHorizontal: 14,
      paddingVertical: 12,
    },
    rowIcon: {
      marginRight: 14,
    },
    rowBody: {
      flex: 1,
      marginRight: 8,
    },
    rowLabel: {
      fontSize: 15,
      fontWeight: '500',
      color: colors.textPrimary,
    },
    rowSub: {
      fontSize: 12.5,
      color: colors.textSecondary,
      marginTop: 2,
      lineHeight: 17,
    },
    hairline: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: colors.hairline,
      marginLeft: 50,
    },
    modeSelectorRow: {
      flexDirection: 'row',
      padding: 12,
      gap: 8,
    },
    modePill: {
      flex: 1,
      height: 34,
      borderRadius: 8,
      alignItems: 'center',
      justifyContent: 'center',
    },
    modePillActive: {
      backgroundColor: colors.chipActiveBg,
    },
    modePillInactive: {
      backgroundColor: colors.chipBg,
    },
    modePillText: {
      fontSize: 13,
      fontWeight: '600',
    },
    versionText: {
      textAlign: 'center',
      fontSize: 12,
      color: colors.textTertiary,
      marginTop: 8,
    },
    modalOverlay: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: 24,
    },
    modalCard: {
      width: '100%',
      maxWidth: 380,
      backgroundColor: colors.sheetBg,
      borderRadius: 12,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.hairline,
      overflow: 'hidden',
    },
    modalHeader: {
      padding: 20,
      paddingBottom: 12,
      alignItems: 'center',
    },
    dangerIconWrap: {
      width: 48,
      height: 48,
      borderRadius: 24,
      backgroundColor: colors.dangerContainer,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 12,
    },
    modalTitle: {
      fontSize: 17,
      fontWeight: '700',
      color: colors.textPrimary,
      marginBottom: 6,
    },
    modalDesc: {
      fontSize: 13.5,
      color: colors.textSecondary,
      textAlign: 'center',
      lineHeight: 19,
    },
    modalBody: {
      paddingHorizontal: 20,
      paddingBottom: 20,
    },
    modalActions: {
      flexDirection: 'row',
      gap: 10,
      marginTop: 4,
    },
  });
}

export default SettingsScreen;
