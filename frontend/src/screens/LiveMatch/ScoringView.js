import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import ScoreButton from '~/components/ScoreButton';
import { formatOvers } from '~/utils/helpers';

/**
 * ScoringView — Flat Instagram-styled live scoring controls for Creators and Scorers.
 */
const ScoringView = ({
  currentMatch,
  score,
  lastPressed,
  isLoading,
  isCreator = false,
  pendingRequestsCount = 0,
  onAddBall,
  onExtraPress,
  onWicketPress,
  onStartMatch,
  onReplacePlayer,
  onTakeBreak,
  onStartSecondInnings,
  onOpenScorersSheet,
  onUndoBall,
  canUndo = false,
  isOffline = false,
  colors,
}) => {
  const linkColor = colors.textLink || colors.primary;
  const dangerTextColor = colors.dangerText || colors.danger;
  const badgeDangerBg = colors.badgeDangerBg || colors.danger;
  const undoDisabled = !canUndo || isLoading || isOffline;
  const isWaiting = currentMatch?.status === 'waiting';
  const isBreak = currentMatch?.status === 'break';
  const isCompleted = currentMatch?.status === 'completed';

  const crr = currentMatch?.computed?.crr ?? 0;
  const rrr = currentMatch?.computed?.rrr ?? null;

  const getBattingTeamIdx = () => {
    if (typeof currentMatch?.battingTeamIndex === 'number') {
      return currentMatch.battingTeamIndex;
    }
    if (!currentMatch?.teams || currentMatch.teams.length < 2) return 0;
    const { toss, teams, innings } = currentMatch;
    let firstBattingIdx = 0;
    if (toss?.winner && toss?.decision) {
      const isWinnerBatting = toss.decision === 'bat';
      if (teams[1].name === toss.winner) firstBattingIdx = isWinnerBatting ? 1 : 0;
      else firstBattingIdx = isWinnerBatting ? 0 : 1;
    }
    return innings === 2 ? (firstBattingIdx === 0 ? 1 : 0) : firstBattingIdx;
  };

  const battingIdx = getBattingTeamIdx();
  const battingTeamName = currentMatch?.teams?.[battingIdx]?.name || score?.teamA?.name || 'Batting Team';
  const battingRuns = currentMatch?.score?.runs ?? 0;
  const battingWickets = currentMatch?.score?.wickets ?? 0;
  const hasBallEvents = Array.isArray(currentMatch?.balls) && currentMatch.balls.length > 0;
  const fallbackLegalBalls =
    (currentMatch?.score?.overs || 0) * 6 + (currentMatch?.score?.balls || 0);
  const totalLegalBalls = hasBallEvents
    ? (currentMatch?.computed?.legalBalls ?? fallbackLegalBalls)
    : fallbackLegalBalls;
  const effectiveCrr = hasBallEvents
    ? crr
    : (totalLegalBalls > 0 ? parseFloat((battingRuns / (totalLegalBalls / 6)).toFixed(2)) : 0);

  if (isWaiting) {
    return (
      <View style={styles.stateBox}>
        <View style={[styles.stateIconCircle, { borderColor: colors.border }]}>
          <MaterialCommunityIcons name="cricket" size={38} color={colors.primary} />
        </View>
        <Text style={[styles.stateTitle, { color: colors.textPrimary }]}>Match Ready</Text>
        <Text style={[styles.stateSubtitle, { color: colors.textSecondary }]}>
          Teams and toss are set. Start the first innings whenever you are ready.
        </Text>
        <TouchableOpacity
          style={[styles.primaryCta, { backgroundColor: colors.primary }]}
          onPress={onStartMatch}
          disabled={isLoading}
          accessibilityRole="button"
          accessibilityLabel="Start match"
          accessibilityState={{ disabled: Boolean(isLoading) }}
        >
          {isLoading ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.primaryCtaText}>Start Match</Text>
          )}
        </TouchableOpacity>
      </View>
    );
  }

  const isOldCompleted = isCompleted && (currentMatch?.innings === 1 || !currentMatch?.innings);
  const showCompleted = isCompleted && !isOldCompleted;

  if (showCompleted) {
    return (
      <View style={styles.stateBox}>
        <View style={[styles.stateIconCircle, { borderColor: colors.border }]}>
          <MaterialCommunityIcons name="trophy-outline" size={38} color={colors.primary} />
        </View>
        <Text style={[styles.stateTitle, { color: colors.textPrimary }]}>Match Completed</Text>
        <Text style={[styles.stateSubtitle, { color: colors.textSecondary }]}>
          Final score: {battingTeamName} {battingRuns}/{battingWickets} ({formatOvers(totalLegalBalls)}).
        </Text>
      </View>
    );
  }

  if (isBreak || isOldCompleted) {
    const isInningsBreak =
      (currentMatch?.innings === 1 || !currentMatch?.innings) && (currentMatch?.target || isOldCompleted);
    return (
      <View style={styles.stateBox}>
        <View style={[styles.stateIconCircle, { borderColor: colors.border }]}>
          <MaterialCommunityIcons name="coffee-outline" size={38} color={colors.primary} />
        </View>
        <Text style={[styles.stateTitle, { color: colors.textPrimary }]}>
          {isInningsBreak ? 'Innings Break' : 'Team Break'}
        </Text>
        <Text style={[styles.stateSubtitle, { color: colors.textSecondary }]}>
          {isInningsBreak
            ? `First innings finished${currentMatch?.target ? ` — Target ${currentMatch.target}` : ''}. Start the second innings when ready.`
            : 'Match scoring is currently paused.'}
        </Text>
        <TouchableOpacity
          style={[styles.primaryCta, { backgroundColor: colors.primary }]}
          onPress={isInningsBreak ? onStartSecondInnings : onTakeBreak}
          disabled={isLoading}
          accessibilityRole="button"
          accessibilityLabel={isInningsBreak ? 'Start second innings' : 'Resume match'}
          accessibilityState={{ disabled: Boolean(isLoading) }}
        >
          {isLoading ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.primaryCtaText}>
              {isInningsBreak ? 'Start 2nd Innings' : 'Resume Match'}
            </Text>
          )}
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Edge-to-Edge Live Score Header */}
      <View
        style={[
          styles.scoreSummaryBar,
          { backgroundColor: colors.surfaceElevated, borderBottomColor: colors.hairline },
        ]}
      >
        <View style={styles.scoreRowTop}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.teamLabel, { color: colors.textSecondary }]}>{battingTeamName}</Text>
            <Text style={[styles.scoreHero, { color: colors.textPrimary }]}>
              {battingRuns}/{battingWickets}
            </Text>
          </View>

          <View style={{ alignItems: 'flex-end', gap: 4 }}>
            <View style={[styles.livePill, { backgroundColor: colors.dangerContainer }]}>
              <View style={[styles.liveDot, { backgroundColor: badgeDangerBg }]} />
              <Text style={[styles.livePillText, { color: dangerTextColor }]}>Live Scoring</Text>
            </View>
            <Text style={[styles.oversLabel, { color: colors.textPrimary }]}>
              {formatOvers(totalLegalBalls)}
            </Text>
            {currentMatch?.current?.freeHit && (
              <View style={[styles.freeHitPill, { backgroundColor: badgeDangerBg }]}>
                <Text style={styles.freeHitText}>Free Hit</Text>
              </View>
            )}
          </View>
        </View>

        <View style={[styles.rateStrip, { borderTopColor: colors.hairline }]}>
          <Text style={[styles.rateItem, { color: colors.textSecondary }]}>
            CRR <Text style={{ color: colors.textPrimary, fontWeight: '700' }}>{effectiveCrr.toFixed(2)}</Text>
          </Text>
          {rrr !== null && (
            <Text style={[styles.rateItem, { color: colors.textSecondary }]}>
              RRR{' '}
              <Text
                style={{
                  color: rrr > effectiveCrr ? dangerTextColor : colors.success,
                  fontWeight: '700',
                }}
              >
                {rrr.toFixed(2)}
              </Text>
            </Text>
          )}
          <Text style={[styles.rateItem, { color: colors.textSecondary }]}>
            Last{' '}
            <Text style={{ color: linkColor, fontWeight: '700' }}>
              {lastPressed !== null && lastPressed !== undefined ? String(lastPressed) : '—'}
            </Text>
          </Text>
        </View>

        {onOpenScorersSheet && (
          <TouchableOpacity
            style={[styles.scorersBar, { borderTopColor: colors.hairline }]}
            onPress={onOpenScorersSheet}
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel={
              isCreator ? 'Manage scorers and pending requests' : 'View active match scorers'
            }
          >
            <View style={styles.scorersBarLeft}>
              <Ionicons name="people-outline" size={16} color={colors.textPrimary} />
              <Text style={[styles.scorersBarText, { color: colors.textPrimary }]}>
                {isCreator ? 'Manage Scorers & Requests' : 'Active Match Scorers'}
              </Text>
            </View>
            <View style={styles.scorersBarRight}>
              {pendingRequestsCount > 0 && (
                <View style={[styles.reqBadge, { backgroundColor: badgeDangerBg }]}>
                  <Text style={styles.reqBadgeText}>{pendingRequestsCount} pending</Text>
                </View>
              )}
              <Ionicons name="chevron-forward" size={16} color={colors.textSecondary} />
            </View>
          </TouchableOpacity>
        )}
      </View>

      {isOffline && (
        <View
          style={[
            styles.offlineStrip,
            { backgroundColor: colors.dangerContainer, borderBottomColor: colors.hairline },
          ]}
          accessibilityRole="alert"
        >
          <Ionicons name="cloud-offline-outline" size={15} color={dangerTextColor} />
          <Text style={[styles.offlineText, { color: dangerTextColor }]}>
            Offline — Reconnect to undo or sync live deliveries
          </Text>
        </View>
      )}

      {/* Quick Score Grid */}
      <View style={[styles.sectionBlock, { borderBottomColor: colors.hairline }]}>
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>Record Delivery</Text>
          <View style={styles.headerActionGroup}>
            <TouchableOpacity
              style={[
                styles.breakBtn,
                { backgroundColor: colors.chipBg },
                undoDisabled && styles.disabledBtn,
              ]}
              onPress={() => onUndoBall?.()}
              disabled={undoDisabled}
              accessibilityRole="button"
              accessibilityLabel="Undo last ball"
              accessibilityState={{ disabled: undoDisabled }}
            >
              <Ionicons
                name="arrow-undo-outline"
                size={14}
                color={undoDisabled ? (colors.textTertiary || colors.textSecondary) : colors.textPrimary}
              />
              <Text
                style={[
                  styles.breakBtnText,
                  {
                    color: undoDisabled
                      ? (colors.textTertiary || colors.textSecondary)
                      : colors.textPrimary,
                  },
                ]}
              >
                Undo
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.breakBtn, { backgroundColor: colors.chipBg }]}
              onPress={onTakeBreak}
              disabled={isLoading}
              accessibilityRole="button"
              accessibilityLabel="Take break"
              accessibilityState={{ disabled: Boolean(isLoading) }}
            >
              <MaterialCommunityIcons name="coffee-outline" size={14} color={colors.textPrimary} />
              <Text style={[styles.breakBtnText, { color: colors.textPrimary }]}>Break</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.scoreGrid}>
          {[0, 1, 2, 3, 4, 6].map((val) => (
            <ScoreButton
              key={val}
              label={String(val)}
              score={val}
              style={styles.scoreGridItem}
              onPress={() => onAddBall({ runs: val, extra: null, wicket: false })}
              disabled={isLoading}
              accessibilityRole="button"
              accessibilityLabel={`Score ${val} ${val === 1 ? 'run' : 'runs'}`}
            />
          ))}
        </View>

        <View style={styles.specialGrid}>
          <TouchableOpacity
            style={[styles.specialBtn, { backgroundColor: colors.chipBg }]}
            onPress={() => onExtraPress('wide')}
            disabled={isLoading}
            accessibilityRole="button"
            accessibilityLabel="Wide ball"
            accessibilityState={{ disabled: Boolean(isLoading) }}
          >
            <Text style={[styles.specialBtnText, { color: colors.textPrimary }]}>Wide</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.specialBtn, { backgroundColor: colors.chipBg }]}
            onPress={() => onExtraPress('noBall')}
            disabled={isLoading}
            accessibilityRole="button"
            accessibilityLabel="No ball"
            accessibilityState={{ disabled: Boolean(isLoading) }}
          >
            <Text style={[styles.specialBtnText, { color: colors.textPrimary }]}>No Ball</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.specialBtn, { backgroundColor: badgeDangerBg }]}
            onPress={onWicketPress}
            disabled={isLoading}
            accessibilityRole="button"
            accessibilityLabel="Wicket"
            accessibilityState={{ disabled: Boolean(isLoading) }}
          >
            <Text style={[styles.specialBtnText, { color: '#FFFFFF' }]}>Wicket</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* On-Field Players */}
      <View style={styles.sectionBlockNoBorder}>
        <Text style={[styles.sectionTitle, { color: colors.textPrimary, marginBottom: 8 }]}>On Field</Text>

        {[
          {
            role: 'striker',
            label: 'Striker',
            name: currentMatch?.current?.strikerName || 'Select striker',
            id: currentMatch?.current?.strikerId,
            icon: <Ionicons name="flash" size={16} color={linkColor} />,
          },
          {
            role: 'nonStriker',
            label: 'Non-Striker',
            name: currentMatch?.current?.nonStrikerName || 'Select non-striker',
            id: currentMatch?.current?.nonStrikerId,
            icon: <Ionicons name="person-outline" size={16} color={colors.textSecondary} />,
          },
          {
            role: 'bowler',
            label: 'Bowler',
            name: currentMatch?.current?.bowlerName || 'Select bowler',
            id: currentMatch?.current?.bowlerId,
            icon: <MaterialCommunityIcons name="tennis-ball" size={16} color={colors.textSecondary} />,
          },
        ].map((item) => (
          <TouchableOpacity
            key={item.role}
            style={[styles.fieldRow, { borderBottomColor: colors.hairline }]}
            onPress={() => onReplacePlayer({ id: item.id, name: item.name, role: item.role })}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel={`Select ${item.label}, currently ${item.name}`}
          >
            <View style={styles.fieldLeft}>
              {item.icon}
              <Text style={[styles.fieldRole, { color: colors.textSecondary }]}>{item.label}</Text>
            </View>
            <View style={styles.fieldRight}>
              <Text style={[styles.fieldName, { color: colors.textPrimary }]}>{item.name}</Text>
              <Ionicons name="chevron-forward" size={16} color={colors.textTertiary || colors.textSecondary} />
            </View>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingBottom: 24,
  },
  stateBox: {
    paddingHorizontal: 28,
    paddingVertical: 56,
    alignItems: 'center',
    gap: 10,
  },
  stateIconCircle: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  stateTitle: {
    fontSize: 20,
    fontWeight: '700',
  },
  stateSubtitle: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 10,
  },
  primaryCta: {
    width: '100%',
    maxWidth: 300,
    height: 44,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryCtaText: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '600',
  },
  scoreSummaryBar: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  scoreRowTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  teamLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  scoreHero: {
    fontSize: 34,
    fontWeight: '700',
    letterSpacing: -0.6,
    marginTop: 2,
  },
  livePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  livePillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  oversLabel: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  freeHitPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  freeHitText: {
    color: '#FFFFFF',
    fontSize: 10.5,
    fontWeight: '700',
  },
  rateStrip: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  rateItem: {
    fontSize: 13,
  },
  scorersBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  scorersBarLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  scorersBarText: {
    fontSize: 13,
    fontWeight: '600',
  },
  scorersBarRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  reqBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  reqBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  sectionBlock: {
    paddingHorizontal: 16,
    paddingVertical: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  sectionBlockNoBorder: {
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  headerActionGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  offlineStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  offlineText: {
    fontSize: 12.5,
    fontWeight: '600',
    flex: 1,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  breakBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    height: 30,
    borderRadius: 8,
  },
  disabledBtn: {
    opacity: 0.45,
  },
  breakBtnText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  scoreGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  scoreGridItem: {
    width: '31.5%',
  },
  specialGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  specialBtn: {
    flex: 1,
    height: 42,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  specialBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  fieldRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  fieldLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  fieldRole: {
    fontSize: 13.5,
    fontWeight: '500',
  },
  fieldRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  fieldName: {
    fontSize: 14.5,
    fontWeight: '600',
  },
});

export default ScoringView;
