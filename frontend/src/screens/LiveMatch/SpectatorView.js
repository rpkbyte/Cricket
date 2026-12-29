import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Animated,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import Avatar from '~/components/Avatar';
import { formatOvers } from '~/utils/helpers';

/**
 * SpectatorView — Clean flat Instagram-styled live cricket scoreboard & full scorecard.
 */
const SpectatorView = ({
  currentMatch,
  currentOver,
  colors,
  blinkAnim,
  canScore = false,
  hasRequestedScorer = false,
  requestingScorer = false,
  onRequestScorer,
}) => {
  const [selectedTeamTab, setSelectedTeamTab] = useState(0);

  const isLive = currentMatch?.status === 'live';
  const isBreak = currentMatch?.status === 'break';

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

  const renderDismissal = (stats) => {
    if (!stats || stats.status === 'not out' || stats.status === 'yet to bat') return '';
    const { status, dismissedByName, fielderName } = stats;
    switch (status) {
      case 'bowled':
        return dismissedByName ? `b ${dismissedByName}` : 'bowled';
      case 'caught':
        if (fielderName && dismissedByName) return `c ${fielderName} b ${dismissedByName}`;
        if (fielderName) return `c ${fielderName}`;
        return dismissedByName ? `c & b ${dismissedByName}` : 'caught';
      case 'lbw':
        return dismissedByName ? `lbw b ${dismissedByName}` : 'lbw';
      case 'stumped':
        if (fielderName && dismissedByName) return `st ${fielderName} b ${dismissedByName}`;
        if (fielderName) return `st ${fielderName}`;
        return dismissedByName ? `st b ${dismissedByName}` : 'stumped';
      case 'runOut':
        return fielderName ? `run out (${fielderName})` : 'run out';
      case 'hitWicket':
        return dismissedByName ? `hit wicket b ${dismissedByName}` : 'hit wicket';
      case 'retired':
        return 'retired';
      default:
        return status ? String(status) : 'out';
    }
  };

  const battingIdx = getBattingTeamIdx();
  const bowlingIdx = battingIdx === 0 ? 1 : 0;

  const battingTeamName = currentMatch?.teams?.[battingIdx]?.name || 'Batting Team';
  const bowlingTeamName = currentMatch?.teams?.[bowlingIdx]?.name || 'Bowling Team';

  const currentRuns = currentMatch?.score?.runs || 0;
  const currentWickets = currentMatch?.score?.wickets || 0;
  const hasBallEvents = Array.isArray(currentMatch?.balls) && currentMatch.balls.length > 0;
  const fallbackLegalBalls =
    (currentMatch?.score?.overs || 0) * 6 + (currentMatch?.score?.balls || 0);
  const totalLegalBalls = hasBallEvents
    ? (currentMatch?.computed?.legalBalls ?? fallbackLegalBalls)
    : fallbackLegalBalls;

  const fallbackCrr =
    totalLegalBalls > 0 ? parseFloat((currentRuns / (totalLegalBalls / 6)).toFixed(2)) : 0;
  const crr = hasBallEvents ? (currentMatch?.computed?.crr ?? fallbackCrr) : fallbackCrr;
  const rrr = currentMatch?.computed?.rrr ?? null;

  const parseBallRuns = (ball) => {
    if (typeof ball === 'number') return ball;
    if (!ball || typeof ball !== 'string') return 0;
    const upper = ball.trim().toUpperCase();
    if (upper === 'W') return 0;
    if (upper.endsWith('WD') || upper.endsWith('NB')) {
      const extra = parseInt(upper.slice(0, -2), 10);
      return 1 + (Number.isNaN(extra) ? 0 : extra);
    }
    const num = parseInt(upper, 10);
    return Number.isNaN(num) ? 0 : num;
  };

  const getBallStyle = (ball) => {
    const upper = String(ball).trim().toUpperCase();
    if (upper === 'W') return { bg: colors.scoreWicket, text: colors.scoreWicketText };
    if (upper.includes('WD') || upper.includes('NB')) return { bg: colors.scoreSix, text: colors.scoreSixText };
    if (upper === '4') return { bg: colors.scoreFour, text: colors.scoreFourText };
    if (upper === '6') return { bg: colors.scoreSix, text: colors.scoreSixText };
    return { bg: colors.chipBg, text: colors.textPrimary };
  };

  const strikerStats = currentMatch?.scorecard?.batting?.[currentMatch?.current?.strikerId];
  const nonStrikerStats = currentMatch?.scorecard?.batting?.[currentMatch?.current?.nonStrikerId];
  const bowlerStats = currentMatch?.scorecard?.bowling?.[currentMatch?.current?.bowlerId];
  const bowlerBalls = bowlerStats?.balls || 0;
  const bowlerRuns = bowlerStats?.runs || 0;
  const bowlerEco = bowlerBalls > 0 ? (bowlerRuns / (bowlerBalls / 6)).toFixed(1) : '0.0';

  const linkColor = colors.textLink || colors.primary;
  const dangerTextColor = colors.dangerText || colors.danger;
  const badgeDangerBg = colors.badgeDangerBg || colors.danger;
  const tertiaryTextColor = colors.textTertiary || colors.textDisabled;

  return (
    <View style={styles.container}>
      {/* Edge-to-Edge Score Summary */}
      <View
        style={[
          styles.heroCard,
          { backgroundColor: colors.surfaceElevated, borderBottomColor: colors.hairline },
        ]}
      >
        <View style={styles.heroTopRow}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.battingTeamName, { color: colors.textPrimary }]}>{battingTeamName}</Text>
            <View style={styles.liveRow}>
              <Animated.View
                style={[
                  styles.liveDot,
                  { opacity: isLive ? blinkAnim : 1, backgroundColor: isLive ? badgeDangerBg : colors.textSecondary },
                ]}
              />
              <Text style={[styles.statusMeta, { color: isLive ? dangerTextColor : colors.textSecondary }]}>
                {isLive ? 'Batting Live' : (currentMatch?.status || 'Match').toUpperCase()}
              </Text>
            </View>
          </View>

          <View style={{ alignItems: 'flex-end' }}>
            <Text style={[styles.scoreMain, { color: colors.textPrimary }]}>
              {currentRuns}/{currentWickets}
            </Text>
            <Text style={[styles.oversSub, { color: colors.textSecondary }]}>
              {formatOvers(totalLegalBalls)}
            </Text>
          </View>
        </View>

        <View style={[styles.ratesBar, { borderTopColor: colors.hairline }]}>
          <View style={styles.rateCol}>
            <Text style={[styles.rateLabel, { color: colors.textSecondary }]}>CRR</Text>
            <Text style={[styles.rateValue, { color: colors.textPrimary }]}>{crr.toFixed(2)}</Text>
          </View>

          {rrr !== null && (
            <View style={styles.rateCol}>
              <Text style={[styles.rateLabel, { color: colors.textSecondary }]}>RRR</Text>
              <Text
                style={[
                  styles.rateValue,
                  { color: rrr > crr ? dangerTextColor : colors.success },
                ]}
              >
                {rrr.toFixed(2)}
              </Text>
            </View>
          )}

          <View style={[styles.rateCol, { alignItems: 'flex-end' }]}>
            <Text style={[styles.rateLabel, { color: colors.textSecondary }]}>
              {currentMatch?.pastInnings?.length > 0 ? `${bowlingTeamName} (1st)` : 'Opponent'}
            </Text>
            <Text style={[styles.rateValue, { color: colors.textPrimary }]} numberOfLines={1}>
              {currentMatch?.pastInnings?.length > 0
                ? `${currentMatch.pastInnings[0].runs}/${currentMatch.pastInnings[0].wickets}`
                : bowlingTeamName}
            </Text>
          </View>
        </View>
      </View>

      {/* Break Notice */}
      {isBreak && (
        <View style={[styles.breakBanner, { borderBottomColor: colors.hairline }]}>
          <MaterialCommunityIcons name="coffee-outline" size={20} color={linkColor} />
          <Text style={[styles.breakText, { color: colors.textPrimary }]}>
            {currentMatch?.innings === 1 && currentMatch?.target
              ? `Innings Break • Target ${currentMatch.target}`
              : 'Match paused for break'}
          </Text>
        </View>
      )}

      {/* Spectator Actions: Request to Score */}
      {!canScore && currentMatch?.status !== 'completed' && (
        <View style={[styles.scorerBanner, { borderBottomColor: colors.hairline }]}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.scorerBannerTitle, { color: colors.textPrimary }]}>
              {hasRequestedScorer ? 'Scorer request sent' : 'Score this match'}
            </Text>
            <Text style={[styles.scorerBannerSub, { color: colors.textSecondary }]}>
              {hasRequestedScorer
                ? 'Waiting for the match host to approve your request.'
                : 'Request live scoring access from the match host.'}
            </Text>
          </View>
          <View style={styles.scorerBannerBtns}>
            <TouchableOpacity
              style={[
                styles.scorerActionPill,
                { backgroundColor: hasRequestedScorer ? colors.chipBg : colors.primary },
              ]}
              disabled={hasRequestedScorer || requestingScorer}
              onPress={onRequestScorer}
              accessibilityRole="button"
              accessibilityLabel={
                hasRequestedScorer
                  ? 'Scorer request pending'
                  : requestingScorer
                    ? 'Sending scorer request'
                    : 'Request to score match'
              }
              accessibilityState={{ disabled: hasRequestedScorer || requestingScorer }}
            >
              <Text
                style={[
                  styles.scorerActionText,
                  { color: hasRequestedScorer ? colors.textPrimary : '#FFFFFF' },
                ]}
              >
                {hasRequestedScorer ? 'Pending' : requestingScorer ? '...' : 'Request to Score'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Live Batting & Bowling */}
      {isLive && (
        <>
          <View style={[styles.section, { borderBottomColor: colors.hairline }]}>
            <View style={styles.tableHeaderRow}>
              <Text style={[styles.tableHeadText, { color: colors.textSecondary, flex: 3 }]}>Batter</Text>
              <Text style={[styles.tableHeadNum, { color: colors.textSecondary }]}>R(B)</Text>
              <Text style={[styles.tableHeadNum, { color: colors.textSecondary }]}>4s</Text>
              <Text style={[styles.tableHeadNum, { color: colors.textSecondary }]}>6s</Text>
              <Text style={[styles.tableHeadNum, { color: colors.textSecondary, textAlign: 'right' }]}>SR</Text>
            </View>

            {/* Striker */}
            <View style={styles.tableRow}>
              <View style={[styles.batterNameWrap, { flex: 3 }]}>
                <Ionicons name="flash" size={13} color={linkColor} />
                <Text style={[styles.batterNameBold, { color: colors.textPrimary }]} numberOfLines={1}>
                  {currentMatch?.current?.strikerName || 'Striker'}
                </Text>
                {currentMatch?.current?.freeHit && (
                  <View style={[styles.freeHitBadge, { backgroundColor: badgeDangerBg }]}>
                    <Text style={styles.freeHitText}>FH</Text>
                  </View>
                )}
              </View>
              <Text style={[styles.tableValBold, { color: linkColor }]}>
                {strikerStats?.runs || 0}({strikerStats?.balls || 0})
              </Text>
              <Text style={[styles.tableVal, { color: colors.textPrimary }]}>{strikerStats?.fours || 0}</Text>
              <Text style={[styles.tableVal, { color: colors.textPrimary }]}>{strikerStats?.sixes || 0}</Text>
              <Text style={[styles.tableVal, { color: colors.textPrimary, textAlign: 'right' }]}>
                {(strikerStats?.balls || 0) > 0
                  ? (((strikerStats?.runs || 0) / strikerStats.balls) * 100).toFixed(0)
                  : '0'}
              </Text>
            </View>

            {/* Non-Striker */}
            <View style={styles.tableRow}>
              <View style={[styles.batterNameWrap, { flex: 3 }]}>
                <View style={{ width: 13 }} />
                <Text style={[styles.batterName, { color: colors.textSecondary }]} numberOfLines={1}>
                  {currentMatch?.current?.nonStrikerName || 'Non-Striker'}
                </Text>
              </View>
              <Text style={[styles.tableVal, { color: colors.textSecondary }]}>
                {nonStrikerStats?.runs || 0}({nonStrikerStats?.balls || 0})
              </Text>
              <Text style={[styles.tableVal, { color: colors.textSecondary }]}>{nonStrikerStats?.fours || 0}</Text>
              <Text style={[styles.tableVal, { color: colors.textSecondary }]}>{nonStrikerStats?.sixes || 0}</Text>
              <Text style={[styles.tableVal, { color: colors.textSecondary, textAlign: 'right' }]}>
                {(nonStrikerStats?.balls || 0) > 0
                  ? (((nonStrikerStats?.runs || 0) / nonStrikerStats.balls) * 100).toFixed(0)
                  : '0'}
              </Text>
            </View>

            <View style={[styles.subDivider, { backgroundColor: colors.hairline }]} />

            {/* Bowler */}
            <View style={styles.tableHeaderRow}>
              <Text style={[styles.tableHeadText, { color: colors.textSecondary, flex: 3 }]}>Bowler</Text>
              <Text style={[styles.tableHeadNum, { color: colors.textSecondary }]}>O</Text>
              <Text style={[styles.tableHeadNum, { color: colors.textSecondary }]}>M</Text>
              <Text style={[styles.tableHeadNum, { color: colors.textSecondary }]}>R</Text>
              <Text style={[styles.tableHeadNum, { color: colors.textSecondary }]}>W</Text>
              <Text style={[styles.tableHeadNum, { color: colors.textSecondary, textAlign: 'right' }]}>ECO</Text>
            </View>
            <View style={styles.tableRow}>
              <View style={[styles.batterNameWrap, { flex: 3 }]}>
                <MaterialCommunityIcons name="tennis-ball" size={13} color={colors.textSecondary} />
                <Text style={[styles.batterNameBold, { color: colors.textPrimary }]} numberOfLines={1}>
                  {currentMatch?.current?.bowlerName || 'Bowler'}
                </Text>
              </View>
              <Text style={[styles.tableVal, { color: colors.textPrimary }]}>
                {`${Math.floor(bowlerBalls / 6)}.${bowlerBalls % 6}`}
              </Text>
              <Text style={[styles.tableVal, { color: colors.textPrimary }]}>{bowlerStats?.maidens || 0}</Text>
              <Text style={[styles.tableVal, { color: colors.textPrimary }]}>{bowlerRuns}</Text>
              <Text style={[styles.tableValBold, { color: linkColor }]}>{bowlerStats?.wickets || 0}</Text>
              <Text style={[styles.tableVal, { color: colors.textPrimary, textAlign: 'right' }]}>{bowlerEco}</Text>
            </View>
          </View>

          {/* This Over Strip */}
          <View style={[styles.section, { borderBottomColor: colors.hairline }]}>
            <View style={styles.overHeader}>
              <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>This Over</Text>
              <Text style={[styles.overRunsText, { color: colors.textSecondary }]}>
                {currentOver.reduce((a, b) => a + parseBallRuns(b), 0)} runs
              </Text>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.ballList}>
              {(currentOver.length > 6
                ? currentOver
                : [...currentOver, ...Array(6 - currentOver.length).fill(null)]
              ).map((ball, i) => {
                const pill = ball ? getBallStyle(ball) : null;
                return (
                  <View
                    key={i}
                    style={[
                      styles.ballCircle,
                      pill
                        ? { backgroundColor: pill.bg }
                        : {
                            backgroundColor: colors.surfaceElevated,
                            borderWidth: StyleSheet.hairlineWidth,
                            borderColor: colors.border,
                          },
                    ]}
                  >
                    <Text style={[styles.ballText, { color: pill ? pill.text : tertiaryTextColor }]}>
                      {ball || ''}
                    </Text>
                  </View>
                );
              })}
            </ScrollView>
          </View>
        </>
      )}

      {/* Team Lineups Sub-Tabs */}
      <View
        style={[styles.tabBar, { borderBottomColor: colors.hairline }]}
        accessibilityRole="tablist"
      >
        {[0, 1].map((idx) => {
          const active = selectedTeamTab === idx;
          const teamLabel = currentMatch?.teams?.[idx]?.name || `Team ${idx + 1}`;
          return (
            <TouchableOpacity
              key={idx}
              style={[
                styles.tab,
                active && { borderBottomColor: colors.textPrimary },
              ]}
              onPress={() => setSelectedTeamTab(idx)}
              accessibilityRole="tab"
              accessibilityLabel={`${teamLabel} lineup`}
              accessibilityState={{ selected: active }}
            >
              <Text
                style={[
                  styles.tabText,
                  { color: active ? colors.textPrimary : colors.textSecondary, fontWeight: active ? '700' : '500' },
                ]}
              >
                {teamLabel}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Roster Scorecard List */}
      <View>
        {(currentMatch?.teams?.[selectedTeamTab]?.players || []).map((p, idx) => {
          const pId = (p.playerId?._id || p.playerId)?.toString() || p.nameSnapshot;
          const stats = currentMatch?.scorecard?.batting?.[pId];
          const bowlStats = currentMatch?.scorecard?.bowling?.[pId];
          const playerEco =
            bowlStats && bowlStats.balls > 0
              ? ((bowlStats.runs || 0) / (bowlStats.balls / 6)).toFixed(1)
              : '0.0';
          const playerSr =
            stats && stats.balls > 0
              ? (((stats.runs || 0) / stats.balls) * 100).toFixed(1)
              : '0.0';

          const isBatting =
            pId === currentMatch?.current?.strikerId || pId === currentMatch?.current?.nonStrikerId;
          const isBowling = pId === currentMatch?.current?.bowlerId;
          const isOut = stats?.status && stats.status !== 'not out' && stats.status !== 'yet to bat';

          let statusText = '';
          let statusColor = colors.textSecondary;
          if (isBatting) {
            statusText = 'Batting';
            statusColor = linkColor;
          } else if (isBowling) {
            statusText = 'Bowling';
            statusColor = linkColor;
          } else if (isOut) {
            statusText = renderDismissal(stats);
            statusColor = dangerTextColor;
          } else if (stats && stats.status === 'not out' && stats.balls > 0) {
            statusText = 'Not out';
            statusColor = colors.textPrimary;
          }

          return (
            <View
              key={idx}
              style={[styles.lineupRow, { borderBottomColor: colors.hairline }]}
            >
              <Avatar
                uri={p.playerId?.userId?.avatar}
                name={p.playerId?.displayName || p.nameSnapshot}
                size={36}
              />
              <View style={{ flex: 1 }}>
                <View style={styles.lineupTop}>
                  <Text
                    style={[
                      styles.lineupName,
                      { color: isOut ? colors.textSecondary : colors.textPrimary },
                    ]}
                    numberOfLines={1}
                  >
                    {p.playerId?.displayName || p.nameSnapshot}
                  </Text>
                  {statusText ? (
                    <Text style={[styles.lineupStatus, { color: statusColor }]} numberOfLines={1}>
                      {statusText}
                    </Text>
                  ) : null}
                </View>

                {stats && (stats.balls > 0 || stats.runs > 0 || isBatting || isOut) && (
                  <Text style={[styles.lineupStatText, { color: colors.textSecondary }]}>
                    Bat: {stats.runs || 0} ({stats.balls || 0}) • 4s {stats.fours || 0} • 6s {stats.sixes || 0} • SR {playerSr}
                  </Text>
                )}

                {bowlStats && bowlStats.balls > 0 && (
                  <Text style={[styles.lineupStatText, { color: colors.textSecondary }]}>
                    Bowl: {bowlStats.wickets || 0}/{bowlStats.runs || 0} ({`${Math.floor(bowlStats.balls / 6)}.${bowlStats.balls % 6}`}) • ECO {playerEco}
                  </Text>
                )}
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingBottom: 24,
  },
  heroCard: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  heroTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  battingTeamName: {
    fontSize: 20,
    fontWeight: '700',
  },
  liveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  statusMeta: {
    fontSize: 12,
    fontWeight: '600',
  },
  scoreMain: {
    fontSize: 34,
    fontWeight: '700',
    letterSpacing: -0.6,
  },
  oversSub: {
    fontSize: 13,
    fontWeight: '500',
  },
  ratesBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  rateCol: {
    gap: 2,
  },
  rateLabel: {
    fontSize: 11.5,
    fontWeight: '500',
  },
  rateValue: {
    fontSize: 14.5,
    fontWeight: '700',
  },
  breakBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  breakText: {
    fontSize: 14,
    fontWeight: '600',
  },
  scorerBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  scorerBannerTitle: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  scorerBannerSub: {
    fontSize: 12,
    marginTop: 1,
  },
  scorerBannerBtns: {
    flexDirection: 'row',
    gap: 6,
  },
  scorerActionPill: {
    height: 32,
    paddingHorizontal: 12,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scorerActionText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  section: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  tableHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingBottom: 6,
  },
  tableHeadText: {
    fontSize: 12,
    fontWeight: '600',
  },
  tableHeadNum: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
  },
  batterNameWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  batterNameBold: {
    fontSize: 14,
    fontWeight: '600',
  },
  batterName: {
    fontSize: 14,
    fontWeight: '500',
  },
  tableValBold: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
  },
  tableVal: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '500',
    textAlign: 'center',
  },
  freeHitBadge: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
  },
  freeHitText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '700',
  },
  subDivider: {
    height: StyleSheet.hairlineWidth,
    marginVertical: 10,
  },
  overHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 14.5,
    fontWeight: '700',
  },
  overRunsText: {
    fontSize: 13,
    fontWeight: '500',
  },
  ballList: {
    flexDirection: 'row',
    gap: 8,
  },
  ballCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ballText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  tabBar: {
    flexDirection: 'row',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  tab: {
    flex: 1,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 1.5,
    borderBottomColor: 'transparent',
  },
  tabText: {
    fontSize: 14,
  },
  lineupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  lineupTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  lineupName: {
    fontSize: 14.5,
    fontWeight: '600',
    flex: 1,
  },
  lineupStatus: {
    fontSize: 12,
    fontWeight: '600',
  },
  lineupStatText: {
    fontSize: 12.5,
    marginTop: 2,
  },
});

export default SpectatorView;
