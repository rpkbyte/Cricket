import React, { useState, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  StyleSheet,
  StatusBar,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSelector } from 'react-redux';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { useTheme } from '~/hooks/useTheme';
import { SCREENS } from '~/constants';
import { selectUser, selectIsLoggedIn } from '~/store/authSlice';
import { moderationApi } from '~/services/api';
import Header from '~/components/Header';
import Card from '~/components/Card';
import Button from '~/components/Button';
import ResponsiveShell from '~/components/ResponsiveShell';
import { EmptyState, ErrorState, RestrictedState } from '~/components/StateViews';
import { showToast } from '~/components/Toast';
import { showAlert, showConfirm } from '~/utils/dialog';
import { formatRelativeTime } from '~/utils/helpers';
import { triggerLightHaptic } from '~/utils/haptics';

const FILTER_OPTIONS = [
  { id: 'pending', label: 'Pending' },
  { id: 'action_taken', label: 'Action Taken' },
  { id: 'reviewed', label: 'Reviewed' },
  { id: 'dismissed', label: 'Dismissed' },
];

const STATUS_LABELS = {
  pending: 'Pending',
  action_taken: 'Action Taken',
  reviewed: 'Reviewed',
  dismissed: 'Dismissed',
};

function extractReportsList(res) {
  if (!res) return [];
  if (Array.isArray(res)) return res;
  if (Array.isArray(res.data)) return res.data;
  if (Array.isArray(res.data?.reports)) return res.data.reports;
  if (Array.isArray(res.reports)) return res.reports;
  return [];
}

function getReporterName(report) {
  const reporter = report?.reporterId || report?.reporter || {};
  return reporter?.displayName || reporter?.name || report?.reporterName || 'Community Member';
}

function getTargetLabel(targetType) {
  switch (String(targetType || '').toLowerCase()) {
    case 'match':
      return 'Match';
    case 'comment':
      return 'Comment';
    case 'user':
      return 'User';
    default:
      return targetType ? String(targetType) : 'Content';
  }
}

/**
 * AdminModerationScreen — Moderator & Admin report review queue.
 */
function AdminModerationScreen() {
  const { colors, isDark } = useTheme();
  const navigation = useNavigation();
  const user = useSelector(selectUser);
  const isLoggedIn = useSelector(selectIsLoggedIn);

  const styles = useMemo(() => createStyles(colors), [colors]);

  const isAuthorized = Boolean(
    isLoggedIn && (user?.role === 'admin' || user?.role === 'moderator')
  );

  const [activeFilter, setActiveFilter] = useState('pending');
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [resolvingId, setResolvingId] = useState(null);

  const loadReports = useCallback(
    async (statusFilter = activeFilter, isRefresh = false) => {
      if (!isAuthorized) {
        setLoading(false);
        return;
      }
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const res = await moderationApi.getAdminReports(statusFilter);
        setReports(extractReportsList(res));
      } catch (err) {
        setError(err?.message || 'Could not load moderation queue.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [isAuthorized, activeFilter]
  );

  useFocusEffect(
    useCallback(() => {
      if (isAuthorized) {
        loadReports(activeFilter, false);
      } else {
        setLoading(false);
      }
    }, [isAuthorized, activeFilter, loadReports])
  );

  const handleSelectFilter = (statusId) => {
    if (statusId === activeFilter) return;
    triggerLightHaptic();
    setActiveFilter(statusId);
    loadReports(statusId, false);
  };

  const executeResolve = async (reportId, status, removeContent, successMsg) => {
    if (!reportId || resolvingId) return;
    setResolvingId(reportId);
    try {
      await moderationApi.resolveReport(reportId, {
        status,
        action: removeContent ? 'remove' : 'none',
        removeContent,
      });
      setReports((prev) => prev.filter((r) => (r._id || r.id) !== reportId));
      showToast(successMsg, 'success');
    } catch (err) {
      showAlert('Moderation error', err?.message || 'Failed to resolve report.');
    } finally {
      setResolvingId(null);
    }
  };

  const handleRemoveAndResolve = async (report) => {
    const reportId = report._id || report.id;
    triggerLightHaptic();
    const confirmed = await showConfirm({
      title: 'Remove content & resolve?',
      message: `This will remove the reported ${getTargetLabel(report.targetType).toLowerCase()} and mark this report as Action Taken.`,
      confirmText: 'Remove & Resolve',
      cancelText: 'Cancel',
      destructive: true,
    });
    if (!confirmed) return;
    await executeResolve(reportId, 'action_taken', true, 'Content removed & report resolved');
  };

  const handleMarkReviewed = (report) => {
    const reportId = report._id || report.id;
    triggerLightHaptic();
    executeResolve(reportId, 'reviewed', false, 'Report marked as reviewed');
  };

  const handleDismiss = (report) => {
    const reportId = report._id || report.id;
    triggerLightHaptic();
    executeResolve(reportId, 'dismissed', false, 'Report dismissed');
  };

  return (
    <View style={styles.screen}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={colors.background}
      />
      <Header title="Moderation Queue" showBack alignLeft />

      <ResponsiveShell>
        {!isAuthorized ? (
          <View style={styles.stateWrap}>
            <RestrictedState
              icon="shield-outline"
              title="Access restricted"
              message="Moderator or Admin privileges required."
              actionLabel={isLoggedIn ? 'Go Back' : 'Sign in'}
              onAction={() => {
                if (!isLoggedIn) {
                  navigation.navigate(SCREENS.PROFILE);
                } else if (navigation.canGoBack()) {
                  navigation.goBack();
                } else {
                  navigation.navigate(SCREENS.MAIN_TABS);
                }
              }}
            />
          </View>
        ) : (
          <View style={styles.contentWrap}>
            {/* Filter Chips */}
            <View style={styles.filterBar}>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.filterRow}
              >
                {FILTER_OPTIONS.map((chip) => {
                  const active = activeFilter === chip.id;
                  return (
                    <TouchableOpacity
                      key={chip.id}
                      style={[
                        styles.filterChip,
                        active ? styles.filterChipActive : styles.filterChipInactive,
                      ]}
                      onPress={() => handleSelectFilter(chip.id)}
                      activeOpacity={0.75}
                    >
                      <Text
                        style={[
                          styles.filterChipText,
                          { color: active ? colors.chipActiveText : colors.chipText },
                        ]}
                      >
                        {chip.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>

            {loading && !refreshing ? (
              <View style={styles.centerBox}>
                <ActivityIndicator size="small" color={colors.textSecondary} />
              </View>
            ) : error ? (
              <View style={styles.stateWrap}>
                <ErrorState
                  title="Failed to load reports"
                  message={error}
                  onRetry={() => loadReports(activeFilter, false)}
                />
              </View>
            ) : (
              <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.listContent}
                refreshControl={
                  <RefreshControl
                    refreshing={refreshing}
                    onRefresh={() => loadReports(activeFilter, true)}
                    tintColor={colors.textSecondary}
                  />
                }
              >
                {reports.length === 0 ? (
                  <View style={styles.emptyWrap}>
                    <EmptyState
                      icon="checkmark-done-circle-outline"
                      title={`No ${(STATUS_LABELS[activeFilter] || activeFilter).toLowerCase()} reports`}
                      message="All reports in this category have been handled."
                    />
                  </View>
                ) : (
                  reports.map((report, idx) => {
                    const reportId = report._id || report.id || `rep-${idx}`;
                    const targetLabel = getTargetLabel(report.targetType);
                    const reporterName = getReporterName(report);
                    const statusText = STATUS_LABELS[report.status] || STATUS_LABELS[activeFilter];
                    const isBusy = resolvingId === reportId;
                    const isPending = (report.status || activeFilter) === 'pending';

                    return (
                      <Card key={reportId} padding="md" style={styles.reportCard}>
                        <View style={styles.cardTopRow}>
                          <View style={styles.badgesLeft}>
                            <View style={styles.typePill}>
                              <Text style={styles.typePillText}>{targetLabel.toUpperCase()}</Text>
                            </View>
                            <View
                              style={[
                                styles.statusPill,
                                (report.status || activeFilter) === 'action_taken' && {
                                  backgroundColor: colors.dangerContainer,
                                },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.statusPillText,
                                  (report.status || activeFilter) === 'action_taken' && {
                                    color: colors.danger,
                                  },
                                ]}
                              >
                                {statusText}
                              </Text>
                            </View>
                          </View>

                          {report.createdAt ? (
                            <Text style={styles.timeText}>
                              {formatRelativeTime(report.createdAt)}
                            </Text>
                          ) : null}
                        </View>

                        <Text style={styles.reasonText}>
                          {report.reason || 'Reported content'}
                        </Text>

                        {report.details ? (
                          <Text style={styles.detailsText}>{report.details}</Text>
                        ) : null}

                        <View style={styles.reporterRow}>
                          <Ionicons
                            name="person-outline"
                            size={14}
                            color={colors.textSecondary}
                          />
                          <Text style={styles.reporterText}>
                            Reported by <Text style={styles.reporterBold}>{reporterName}</Text>
                          </Text>
                        </View>

                        {isPending && (
                          <View style={styles.actionsWrap}>
                            <Button
                              title="Remove Content & Resolve"
                              variant="danger"
                              size="sm"
                              onPress={() => handleRemoveAndResolve(report)}
                              disabled={isBusy}
                              loading={isBusy}
                            />
                            <View style={styles.secondaryActionsRow}>
                              <Button
                                title="Mark Reviewed"
                                variant="primary"
                                size="sm"
                                onPress={() => handleMarkReviewed(report)}
                                disabled={isBusy}
                                style={{ flex: 1 }}
                              />
                              <Button
                                title="Dismiss"
                                variant="secondary"
                                size="sm"
                                onPress={() => handleDismiss(report)}
                                disabled={isBusy}
                                style={{ flex: 1 }}
                              />
                            </View>
                          </View>
                        )}
                      </Card>
                    );
                  })
                )}
              </ScrollView>
            )}
          </View>
        )}
      </ResponsiveShell>
    </View>
  );
}

function createStyles(colors) {
  return StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: colors.background,
    },
    contentWrap: {
      flex: 1,
    },
    stateWrap: {
      flex: 1,
      justifyContent: 'center',
      padding: 20,
    },
    centerBox: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    filterBar: {
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.hairline,
    },
    filterRow: {
      paddingHorizontal: 16,
      paddingVertical: 10,
      gap: 8,
    },
    filterChip: {
      height: 34,
      paddingHorizontal: 14,
      borderRadius: 8,
      alignItems: 'center',
      justifyContent: 'center',
    },
    filterChipActive: {
      backgroundColor: colors.chipActiveBg,
    },
    filterChipInactive: {
      backgroundColor: colors.chipBg,
    },
    filterChipText: {
      fontSize: 13,
      fontWeight: '600',
    },
    listContent: {
      padding: 16,
      paddingBottom: 40,
      flexGrow: 1,
    },
    emptyWrap: {
      flex: 1,
      justifyContent: 'center',
      paddingVertical: 48,
    },
    reportCard: {
      marginBottom: 14,
    },
    cardTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 10,
    },
    badgesLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    typePill: {
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 6,
      backgroundColor: colors.chipBg,
    },
    typePillText: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.textPrimary,
      letterSpacing: 0.3,
    },
    statusPill: {
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 6,
      backgroundColor: colors.primaryContainer,
    },
    statusPillText: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.primary,
    },
    timeText: {
      fontSize: 12,
      color: colors.textTertiary,
    },
    reasonText: {
      fontSize: 15.5,
      fontWeight: '700',
      color: colors.textPrimary,
      marginBottom: 6,
    },
    detailsText: {
      fontSize: 13.5,
      color: colors.textSecondary,
      lineHeight: 19,
      marginBottom: 10,
    },
    reporterRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingTop: 10,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.hairline,
    },
    reporterText: {
      fontSize: 12.5,
      color: colors.textSecondary,
    },
    reporterBold: {
      fontWeight: '600',
      color: colors.textPrimary,
    },
    actionsWrap: {
      marginTop: 14,
      gap: 8,
    },
    secondaryActionsRow: {
      flexDirection: 'row',
      gap: 8,
    },
  });
}

export default AdminModerationScreen;
