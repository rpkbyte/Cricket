import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  StatusBar,
  Animated,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  ScrollView,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '~/hooks/useTheme';
import { matchApi } from '~/services/api';
import { SCREENS } from '~/constants';
import Header from '~/components/Header';
import Button from '~/components/Button';
import { triggerMediumHaptic, triggerSuccessHaptic } from '~/utils/haptics';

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
      Alert.alert('Error', 'Match ID is missing.');
      safeGoBack();
      return;
    }

    setLoading(true);
    try {
      const response = await matchApi.getMatch(matchId);
      if (!isMountedRef.current) return;

      if (response.success && response.data?.teams?.length >= 2) {
        setMatch(response.data);
      } else {
        Alert.alert('Error', response?.message || 'Could not fetch valid match teams');
        safeGoBack();
      }
    } catch (error) {
      if (!isMountedRef.current) return;
      Alert.alert('Error', error?.message || 'An unexpected error occurred');
      safeGoBack();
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
    if (flipping || !match?.teams || match.teams.length < 2) return;

    if (!selection) {
      Alert.alert('Selection Required', `Please choose Heads or Tails for ${match.teams[0].name}`);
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
        Animated.timing(flipAnim, { toValue: toValue / 2, duration: 750, useNativeDriver: true }),
        Animated.timing(scaleAnim, { toValue: 1.45, duration: 380, useNativeDriver: true }),
      ]),
      Animated.parallel([
        Animated.timing(flipAnim, { toValue: toValue, duration: 1100, useNativeDriver: true }),
        Animated.timing(scaleAnim, { toValue: 1, duration: 750, useNativeDriver: true }),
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
    if (!matchId || saving) return;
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
          Alert.alert('Error', startResponse?.message || 'Could not start match');
        }
      } else {
        Alert.alert('Error', response?.message || 'Could not save toss result');
      }
    } catch (error) {
      if (!isMountedRef.current) return;
      Alert.alert('Error', error?.message || 'Failed to process toss');
    } finally {
      if (isMountedRef.current) {
        setSaving(false);
      }
    }
  };

  if (loading || !match || !match.teams || match.teams.length < 2) {
    return (
      <View style={[styles.centered, { backgroundColor: colors.background }]}>
        {loading ? (
          <ActivityIndicator size="small" color={colors.textSecondary} />
        ) : (
          <Text style={{ color: colors.textSecondary, fontSize: 14 }}>Unable to load match details.</Text>
        )}
      </View>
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

  return (
    <View style={styles.screen}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor={colors.background} />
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
              >
                <Text style={[styles.selectionLetter, selection === 'heads' && { color: '#FFFFFF' }]}>H</Text>
                <Text style={[styles.selectionText, selection === 'heads' && { color: '#FFFFFF' }]}>Heads</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.selectionBtn, selection === 'tails' && styles.selectionBtnActive]}
                onPress={() => setSelection('tails')}
              >
                <Text style={[styles.selectionLetter, selection === 'tails' && { color: '#FFFFFF' }]}>T</Text>
                <Text style={[styles.selectionText, selection === 'tails' && { color: '#FFFFFF' }]}>Tails</Text>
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
          >
            <Animated.View
              style={[
                styles.coinFace,
                { transform: [{ rotateY }], backfaceVisibility: 'hidden' },
              ]}
            >
              <LinearGradient colors={['#FDB931', '#B8860B', '#FDB931']} style={styles.coinGradient}>
                <View style={styles.coinInner}>
                  <Text style={styles.coinText}>H</Text>
                  <Text style={styles.coinLabel}>HEADS</Text>
                </View>
              </LinearGradient>
            </Animated.View>

            <Animated.View
              style={[
                styles.coinFace,
                { position: 'absolute', transform: [{ rotateY: rotateYBack }], backfaceVisibility: 'hidden' },
              ]}
            >
              <LinearGradient colors={['#FDB931', '#B8860B', '#FDB931']} style={styles.coinGradient}>
                <View style={styles.coinInner}>
                  <Text style={styles.coinText}>T</Text>
                  <Text style={styles.coinLabel}>TAILS</Text>
                </View>
              </LinearGradient>
            </Animated.View>
          </Animated.View>

          {result && !flipping && (
            <View style={styles.resultChip}>
              <Text style={styles.resultChipText}>{result.toUpperCase()}</Text>
            </View>
          )}
        </View>

        {tossStep === 1 && (
          <View style={{ width: '100%', paddingHorizontal: 16 }}>
            <Button title="Flip Coin" onPress={handleFlip} disabled={!selection || flipping} size="lg" />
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
              >
                <MaterialCommunityIcons
                  name="cricket"
                  size={28}
                  color={decision === 'bat' ? '#FFFFFF' : colors.textPrimary}
                />
                <Text style={[styles.decisionText, decision === 'bat' && { color: '#FFFFFF' }]}>Bat</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.decisionBtn, decision === 'bowl' && { backgroundColor: colors.primary }]}
                onPress={() => handleDecision('bowl')}
                disabled={saving}
              >
                <MaterialCommunityIcons
                  name="tennis-ball"
                  size={28}
                  color={decision === 'bowl' ? '#FFFFFF' : colors.textPrimary}
                />
                <Text style={[styles.decisionText, decision === 'bowl' && { color: '#FFFFFF' }]}>Bowl</Text>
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
              >
                <Ionicons name="refresh" size={16} color={colors.textSecondary} />
                <Text style={styles.retossBtnText}>Re-toss</Text>
              </TouchableOpacity>
            )}
          </View>
        )}
      </ScrollView>
    </View>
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
    coinGradient: {
      width: '100%',
      height: '100%',
      borderRadius: 78,
      justifyContent: 'center',
      alignItems: 'center',
      padding: 10,
    },
    coinInner: {
      width: '100%',
      height: '100%',
      borderRadius: 68,
      borderWidth: 2,
      borderColor: 'rgba(255,255,255,0.45)',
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
      marginTop: 4,
      marginBottom: 18,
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
