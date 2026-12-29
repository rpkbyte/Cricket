import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  StatusBar,
  Animated,
  TouchableOpacity,
  ActivityIndicator,
  ScrollView,
  Platform,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useTheme } from '~/hooks/useTheme';
import { matchApi } from '~/services/api';
import { SCREENS } from '~/constants';
import Header from '~/components/Header';
import ResponsiveShell from '~/components/ResponsiveShell';
import { ErrorState } from '~/components/StateViews';
import { showAlert } from '~/utils/dialog';
import { triggerMediumHaptic, triggerSuccessHaptic } from '~/utils/haptics';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';

/**
 * TossScreen — Clean Instagram stepped layout with 3D coin flip preserved.
 */
function TossScreen() {
  const { colors, isDark } = useTheme();
  const navigation = useNavigation();
  const route = useRoute();
  const matchId = route.params?.matchId;

  const styles = useMemo(() => createStyles(colors), [colors]);

  const [match, setMatch] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [flipping, setFlipping] = useState(false);
  const [result, setResult] = useState(null);
  const [tossStep, setTossStep] = useState(1);
  const [selection, setSelection] = useState(null);
  const [winner, setWinner] = useState(null);
  const [decision, setDecision] = useState(null);
  const [saving, setSaving] = useState(false);
  const [tossCount, setTossCount] = useState(0);

  const flipAnim = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const isMountedRef = useRef(true);
  const flipSequenceRef = useRef(null);

  const safeGoBack = useCallback(() => {
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.navigate(SCREENS.HOME);
    }
  }, [navigation]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      flipSequenceRef.current?.stop();
      flipAnim.stopAnimation();
      scaleAnim.stopAnimation();
    };
  }, [flipAnim, scaleAnim]);

  const fetchMatch = useCallback(async () => {
    if (!matchId) {
      setLoading(false);
      setLoadError('Match ID is missing.');
      showAlert('Error', 'Match ID is missing.');
      safeGoBack();
      return;
    }

    setLoading(true);
    setLoadError(null);
    try {
      const response = await matchApi.getMatch(matchId);
      if (!isMountedRef.current) return;

      if (response.success && response.data?.teams?.length >= 2) {
        setMatch(response.data);
      } else {
        const msg = response?.message || 'Could not fetch valid match teams';
        setLoadError(msg);
        showAlert('Error', msg);
      }
    } catch (error) {
      if (!isMountedRef.current) return;
      const msg = error?.message || 'An unexpected error occurred';
      setLoadError(msg);
      showAlert('Error', msg);
    } finally {
      if (isMountedRef.current) {
        setLoading(false);
      }
    }
  }, [matchId, safeGoBack]);

  useEffect(() => {
    fetchMatch();
  }, [fetchMatch]);

  const handleFlip = () => {
    if (flipping || !match?.teams || match.teams.length < 2 || match.status !== 'waiting') return;

    if (!selection) {
      showAlert('Selection Required', `Please choose Heads or Tails for ${match.teams[0].name}`);
      return;
    }

    triggerMediumHaptic();
    setFlipping(true);
    setResult(null);

    const rounds = 8;
    const outcome = Math.random() > 0.5 ? 'heads' : 'tails';
    const toValue = outcome === 'heads' ? rounds : rounds + 1;

    const sequence = Animated.sequence([
      Animated.parallel([
        Animated.timing(flipAnim, {
          toValue: toValue / 2,
          duration: 750,
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(scaleAnim, {
          toValue: 1.45,
          duration: 380,
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ]),
      Animated.parallel([
        Animated.timing(flipAnim, {
          toValue: toValue,
          duration: 1100,
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(scaleAnim, {
          toValue: 1,
          duration: 750,
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ]),
    ]);

    flipSequenceRef.current = sequence;
    sequence.start(({ finished }) => {
      if (!isMountedRef.current || !finished) return;
      triggerSuccessHaptic();
      setResult(outcome);
      setFlipping(false);

      const won = outcome === selection ? match.teams[0].name : match.teams[1].name;
      setWinner(won);
      setTossCount((prev) => prev + 1);
      setTossStep(3);
    });
  };

  const handleDecision = async (choice) => {
    if (!matchId || saving || match?.status !== 'waiting') return;
    setDecision(choice);
    setSaving(true);
    try {
      const response = await matchApi.updateToss(matchId, {
        winner,
        decision: choice,
        chosenCoin: 'premium_3d',
      });
      if (!isMountedRef.current) return;

      if (response.success) {
        const startResponse = await matchApi.startMatch(matchId);
        if (!isMountedRef.current) return;

        if (startResponse.success) {
          navigation.replace(SCREENS.LIVE_MATCH, { matchId });
        } else {
          showAlert('Error', startResponse?.message || 'Could not start match');
        }
      } else {
        showAlert('Error', response?.message || 'Could not save toss result');
      }
    } catch (error) {
      if (!isMountedRef.current) return;
      showAlert('Error', error?.message || 'Failed to process toss');
    } finally {
      if (isMountedRef.current) {
        setSaving(false);
      }
    }
  };

  if (loading) {
    return (
      <ResponsiveShell maxWidth={620}>
        <View style={[styles.centered, { backgroundColor: colors.background }]}>
          <StatusBar
            barStyle={isDark ? 'light-content' : 'dark-content'}
            backgroundColor={colors.background}
          />
          <ActivityIndicator size="small" color={colors.textSecondary} />
        </View>
      </ResponsiveShell>
    );
  }

  if (!match || !match.teams || match.teams.length < 2) {
    return (
      <ResponsiveShell maxWidth={620}>
        <View style={styles.screen}>
          <StatusBar
            barStyle={isDark ? 'light-content' : 'dark-content'}
            backgroundColor={colors.background}
          />
          <Header title="Match Toss" showBack onBack={safeGoBack} />
          <ErrorState
            title="Unable to load match"
            message={loadError || 'Unable to load match details.'}
            retryLabel="Retry"
            onRetry={fetchMatch}
            style={styles.stateFill}
          />
        </View>
      </ResponsiveShell>
    );
  }

  // Guard against already-tossed / live / break / completed matches
  if (match.status !== 'waiting') {
    const statusLabel =
      match.status === 'completed'
        ? 'Completed'
        : match.status === 'break'
          ? 'Innings Break'
          : 'Live';
    const tossWinner = match.toss?.winner;
    const tossDecision = match.toss?.decision;

    return (
      <ResponsiveShell maxWidth={620}>
        <View style={styles.screen}>
          <StatusBar
            barStyle={isDark ? 'light-content' : 'dark-content'}
            backgroundColor={colors.background}
          />
          <Header
            title="Match Toss"
            showBack
            onBack={safeGoBack}
            rightComponent={<Text style={styles.matchCodeTag}>{match.matchId}</Text>}
          />

          <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
            <View style={styles.matchSummaryBar}>
              <Text style={styles.matchVs}>
                {match.teams[0].name} vs {match.teams[1].name}
              </Text>
              <Text style={styles.matchMeta}>
                {(match.format || 'T20').toUpperCase()} • {match.overs} Overs
              </Text>
            </View>

            <View style={styles.alreadyTossedBox}>
              <View style={styles.statusChip}>
                <Text style={styles.statusChipText}>{statusLabel.toUpperCase()}</Text>
              </View>

              <View style={styles.tossSummaryIcon}>
                <Ionicons name="checkmark-circle-outline" size={34} color={colors.primary} />
              </View>

              <Text style={styles.winnerMsg}>Toss Already Completed</Text>
              <Text style={styles.decisionPrompt}>
                {tossWinner
                  ? `${tossWinner} won the toss${
                      tossDecision ? ` and elected to ${tossDecision} first` : ''
                    }.`
                  : `This match is currently ${statusLabel.toLowerCase()}.`}
              </Text>

              <TouchableOpacity
                style={styles.primaryBtn}
                onPress={() => navigation.replace(SCREENS.LIVE_MATCH, { matchId })}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel="Open Live Match"
              >
                <Text style={styles.primaryBtnText}>Open Live Match</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </ResponsiveShell>
    );
  }

  const rotateY = flipAnim.interpolate({
    inputRange: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
    outputRange: [
      '0deg', '180deg', '360deg', '540deg', '720deg', '900deg', '1080deg', '1260deg',
      '1440deg', '1620deg', '1800deg', '1980deg', '2160deg', '2340deg', '2520deg', '2700deg',
    ],
  });

  const rotateYBack = flipAnim.interpolate({
    inputRange: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
    outputRange: [
      '180deg', '360deg', '540deg', '720deg', '900deg', '1080deg', '1260deg', '1440deg',
      '1620deg', '1800deg', '1980deg', '2160deg', '2340deg', '2520deg', '2700deg', '2880deg',
    ],
  });

  const flipDisabled = !selection || flipping;

  return (
    <ResponsiveShell maxWidth={620}>
      <View style={styles.screen}>
        <StatusBar
          barStyle={isDark ? 'light-content' : 'dark-content'}
          backgroundColor={colors.background}
        />
        <Header
          title="Match Toss"
          showBack
          onBack={safeGoBack}
          rightComponent={<Text style={styles.matchCodeTag}>{match.matchId}</Text>}
        />

        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.matchSummaryBar}>
            <Text style={styles.matchVs}>
              {match.teams[0].name} vs {match.teams[1].name}
            </Text>
            <Text style={styles.matchMeta}>
              {(match.format || 'T20').toUpperCase()} • {match.overs} Overs
            </Text>
          </View>

          {tossStep === 1 && (
            <View style={styles.stepBox}>
              <Text style={styles.callLabel}>{match.teams[0].name}'s Call</Text>
              <View style={styles.selectionRow}>
                <TouchableOpacity
                  style={[styles.selectionBtn, selection === 'heads' && styles.selectionBtnActive]}
                  onPress={() => setSelection('heads')}
                  accessibilityRole="button"
                  accessibilityLabel="Call Heads"
                  accessibilityState={{ selected: selection === 'heads' }}
                >
                  <Text style={[styles.selectionLetter, selection === 'heads' && { color: '#FFFFFF' }]}>
                    H
                  </Text>
                  <Text style={[styles.selectionText, selection === 'heads' && { color: '#FFFFFF' }]}>
                    Heads
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.selectionBtn, selection === 'tails' && styles.selectionBtnActive]}
                  onPress={() => setSelection('tails')}
                  accessibilityRole="button"
                  accessibilityLabel="Call Tails"
                  accessibilityState={{ selected: selection === 'tails' }}
                >
                  <Text style={[styles.selectionLetter, selection === 'tails' && { color: '#FFFFFF' }]}>
                    T
                  </Text>
                  <Text style={[styles.selectionText, selection === 'tails' && { color: '#FFFFFF' }]}>
                    Tails
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          <View style={styles.coinContainer}>
            <Animated.View
              style={[
                styles.coinWrapper,
                {
                  transform: [{ perspective: 1000 }, { scale: scaleAnim }],
                },
              ]}
              accessible
              accessibilityLabel={
                result ? `Coin shows ${result}` : flipping ? 'Coin is flipping' : 'Toss coin'
              }
            >
              <Animated.View
                style={[
                  styles.coinFace,
                  { transform: [{ rotateY }], backfaceVisibility: 'hidden' },
                ]}
              >
                <View style={styles.coinSurface}>
                  <View style={styles.coinInner}>
                    <Text style={styles.coinText}>H</Text>
                    <Text style={styles.coinLabel}>HEADS</Text>
                  </View>
                </View>
              </Animated.View>

              <Animated.View
                style={[
                  styles.coinFace,
                  {
                    position: 'absolute',
                    transform: [{ rotateY: rotateYBack }],
                    backfaceVisibility: 'hidden',
                  },
                ]}
              >
                <View style={styles.coinSurface}>
                  <View style={styles.coinInner}>
                    <Text style={styles.coinText}>T</Text>
                    <Text style={styles.coinLabel}>TAILS</Text>
                  </View>
                </View>
              </Animated.View>
            </Animated.View>

            {result && !flipping && (
              <View style={styles.resultChip}>
                <Text style={styles.resultChipText}>{result.toUpperCase()}</Text>
              </View>
            )}
          </View>

          {tossStep === 1 && (
            <View style={styles.ctaWrap}>
              <TouchableOpacity
                style={[styles.primaryBtn, flipDisabled && styles.primaryBtnDisabled]}
                onPress={handleFlip}
                disabled={flipDisabled}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel="Flip Coin"
                accessibilityState={{ disabled: flipDisabled }}
              >
                <Text style={styles.primaryBtnText}>{flipping ? 'Flipping...' : 'Flip Coin'}</Text>
              </TouchableOpacity>
            </View>
          )}

          {tossStep === 3 && (
            <View style={styles.decisionBox}>
              {tossCount > 1 && (
                <View style={styles.retossBadge}>
                  <Ionicons name="refresh" size={13} color={colors.primary} />
                  <Text style={styles.retossBadgeText}>Toss #{tossCount}</Text>
                </View>
              )}
              <Text style={styles.winnerMsg}>{winner} won the toss</Text>
              <Text style={styles.decisionPrompt}>Choose to bat or bowl first</Text>

              <View style={styles.decisionRow}>
                <TouchableOpacity
                  style={[styles.decisionBtn, decision === 'bat' && { backgroundColor: colors.primary }]}
                  onPress={() => handleDecision('bat')}
                  disabled={saving}
                  accessibilityRole="button"
                  accessibilityLabel="Elect to bat first"
                  accessibilityState={{ selected: decision === 'bat', disabled: saving }}
                >
                  <MaterialCommunityIcons
                    name="cricket"
                    size={28}
                    color={decision === 'bat' ? '#FFFFFF' : colors.textPrimary}
                  />
                  <Text style={[styles.decisionText, decision === 'bat' && { color: '#FFFFFF' }]}>
                    Bat
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.decisionBtn, decision === 'bowl' && { backgroundColor: colors.primary }]}
                  onPress={() => handleDecision('bowl')}
                  disabled={saving}
                  accessibilityRole="button"
                  accessibilityLabel="Elect to bowl first"
                  accessibilityState={{ selected: decision === 'bowl', disabled: saving }}
                >
                  <MaterialCommunityIcons
                    name="tennis-ball"
                    size={28}
                    color={decision === 'bowl' ? '#FFFFFF' : colors.textPrimary}
                  />
                  <Text style={[styles.decisionText, decision === 'bowl' && { color: '#FFFFFF' }]}>
                    Bowl
                  </Text>
                </TouchableOpacity>
              </View>

              {saving && <ActivityIndicator color={colors.primary} style={{ marginTop: 16 }} />}

              {!saving && (
                <TouchableOpacity
                  style={styles.retossBtn}
                  onPress={() => {
                    setResult(null);
                    setWinner(null);
                    setDecision(null);
                    setSelection(null);
                    flipAnim.setValue(0);
                    scaleAnim.setValue(1);
                    setTossStep(1);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="Re-toss coin"
                >
                  <Ionicons name="refresh" size={16} color={colors.textSecondary} />
                  <Text style={styles.retossBtnText}>Re-toss</Text>
                </TouchableOpacity>
              )}
            </View>
          )}
        </ScrollView>
      </View>
    </ResponsiveShell>
  );
}

function createStyles(colors) {
  return StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: colors.background,
    },
    centered: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
    },
    stateFill: {
      flex: 1,
    },
    matchCodeTag: {
      fontSize: 12.5,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    content: {
      alignItems: 'center',
      paddingBottom: 40,
    },
    matchSummaryBar: {
      width: '100%',
      paddingHorizontal: 16,
      paddingVertical: 16,
      backgroundColor: colors.surfaceElevated,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.hairline,
      alignItems: 'center',
      gap: 4,
    },
    matchVs: {
      fontSize: 18,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    matchMeta: {
      fontSize: 13,
      color: colors.textSecondary,
    },
    alreadyTossedBox: {
      width: '100%',
      paddingHorizontal: 24,
      paddingTop: 48,
      alignItems: 'center',
    },
    statusChip: {
      paddingHorizontal: 12,
      paddingVertical: 4,
      borderRadius: 6,
      backgroundColor: colors.chipBg,
      marginBottom: 18,
    },
    statusChipText: {
      fontSize: 11.5,
      fontWeight: '700',
      color: colors.textPrimary,
      letterSpacing: 0.4,
    },
    tossSummaryIcon: {
      width: 68,
      height: 68,
      borderRadius: 34,
      backgroundColor: colors.surfaceElevated,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.hairline,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 16,
    },
    stepBox: {
      width: '100%',
      paddingHorizontal: 16,
      paddingTop: 24,
      alignItems: 'center',
    },
    callLabel: {
      fontSize: 15,
      fontWeight: '600',
      color: colors.textPrimary,
      marginBottom: 14,
    },
    selectionRow: {
      flexDirection: 'row',
      gap: 12,
      width: '100%',
    },
    selectionBtn: {
      flex: 1,
      height: 86,
      borderRadius: 12,
      backgroundColor: colors.chipBg,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.hairline,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 4,
    },
    selectionBtnActive: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    selectionLetter: {
      fontSize: 22,
      fontWeight: '800',
      color: colors.textPrimary,
    },
    selectionText: {
      fontSize: 13.5,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    coinContainer: {
      height: 210,
      justifyContent: 'center',
      alignItems: 'center',
      marginVertical: 20,
    },
    coinWrapper: {
      width: 156,
      height: 156,
      justifyContent: 'center',
      alignItems: 'center',
    },
    coinFace: {
      width: 156,
      height: 156,
      borderRadius: 78,
      overflow: 'hidden',
    },
    coinSurface: {
      width: '100%',
      height: '100%',
      borderRadius: 78,
      backgroundColor: '#D4AF37',
      borderWidth: 2,
      borderColor: '#9A7B1C',
      justifyContent: 'center',
      alignItems: 'center',
      padding: 10,
    },
    coinInner: {
      width: '100%',
      height: '100%',
      borderRadius: 68,
      borderWidth: 2,
      borderColor: '#9A7B1C',
      justifyContent: 'center',
      alignItems: 'center',
    },
    coinText: {
      fontSize: 56,
      fontWeight: '900',
      color: '#5C430D',
    },
    coinLabel: {
      fontSize: 12,
      fontWeight: '800',
      color: '#5C430D',
      marginTop: -4,
    },
    resultChip: {
      marginTop: 14,
      paddingHorizontal: 16,
      paddingVertical: 5,
      borderRadius: 8,
      backgroundColor: colors.chipBg,
    },
    resultChipText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    ctaWrap: {
      width: '100%',
      paddingHorizontal: 16,
    },
    primaryBtn: {
      width: '100%',
      minHeight: 48,
      borderRadius: 8,
      backgroundColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 24,
    },
    primaryBtnDisabled: {
      opacity: 0.45,
    },
    primaryBtnText: {
      color: '#FFFFFF',
      fontSize: 15,
      fontWeight: '600',
    },
    decisionBox: {
      width: '100%',
      paddingHorizontal: 16,
      paddingTop: 10,
      alignItems: 'center',
    },
    retossBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 8,
      backgroundColor: colors.primaryContainer,
      marginBottom: 8,
    },
    retossBadgeText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.primary,
    },
    winnerMsg: {
      fontSize: 19,
      fontWeight: '700',
      color: colors.textPrimary,
      textAlign: 'center',
    },
    decisionPrompt: {
      fontSize: 13.5,
      color: colors.textSecondary,
      textAlign: 'center',
      marginTop: 6,
      marginBottom: 20,
      lineHeight: 19,
    },
    decisionRow: {
      flexDirection: 'row',
      gap: 12,
      width: '100%',
    },
    decisionBtn: {
      flex: 1,
      height: 88,
      borderRadius: 12,
      backgroundColor: colors.chipBg,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
    },
    decisionText: {
      fontSize: 15,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    retossBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginTop: 18,
      paddingHorizontal: 18,
      paddingVertical: 10,
      borderRadius: 8,
      backgroundColor: colors.chipBg,
    },
    retossBtnText: {
      fontSize: 13.5,
      fontWeight: '600',
      color: colors.textSecondary,
    },
  });
}

export default TossScreen;
