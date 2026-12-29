import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  StatusBar,
  Animated,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  FlatList,
  Modal,
  RefreshControl,
  Share,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useRoute, useFocusEffect, useIsFocused } from '@react-navigation/native';
import { useSelector, useDispatch } from 'react-redux';
import { useTheme } from '~/hooks/useTheme';
import useSocket from '~/hooks/useSocket';
import {
  selectScore,
  selectCurrentOver,
  selectTarget,
  fetchMatchThunk,
  addBallThunk,
  startMatchThunk,
  requestScorerThunk,
  scorerResponseThunk,
  resetMatch,
  selectCurrentMatch,
  selectIsLoading,
  setCurrentPlayersThunk,
  takeBreakThunk,
  startSecondInningsThunk,
} from '~/store/matchSlice';
import { selectIsLoggedIn } from '~/store/authSlice';
import { matchApi } from '~/services/api';
import { SCREENS } from '~/constants';
import Header from '~/components/Header';
import Avatar from '~/components/Avatar';
import NotificationIcon from '~/components/NotificationIcon';
import CommentsSheetModal from '~/components/CommentsSheetModal';
import MatchOptionsSheetModal from '~/components/MatchOptionsSheetModal';
import ScorersSheetModal from '~/components/ScorersSheetModal';
import { formatOvers, formatCompactCount, toHandle } from '~/utils/helpers';
import { triggerLightHaptic } from '~/utils/haptics';
import {
  createPreviewMatch,
  applyPreviewBall,
  applyPreviewStartMatch,
  applyPreviewToggleBreak,
  applyPreviewStartSecondInnings,
  applyPreviewSetPlayer,
  applyPreviewRespondScorer,
} from '~/utils/scorerPreview';

import ScoringView from './LiveMatch/ScoringView';
import SpectatorView from './LiveMatch/SpectatorView';
import ActionRequiredModal from '~/components/ActionRequiredModal';

const INITIAL_WICKET_MODAL = {
  visible: false,
  type: null,
  extra: null,
  fielderId: null,
  outPlayerId: null,
  step: 1,
};

const getActionErrorMessage = (err, fallback = 'Action failed') =>
  typeof err === 'string' ? err : err?.message || fallback;

/**
 * LiveMatchScreen
 * - Tab 4 (`LiveTab`, no route matchId): Vertical full-screen Reels-style live match stream
 *   with right-side action rail and 1-tap transition into full Scoring/Spectator view.
 * - Stack detail (`LiveMatch`, with matchId): Real-time Scoring Center, Scorer Requests
 *   management, Spectator Scoreboard, and interactive local Scorer Preview mode.
 */
function LiveMatchScreen() {
  const { colors, spacing, borderRadius, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const route = useRoute();
  const dispatch = useDispatch();
  const isFocused = useIsFocused();

  const blinkAnim = useRef(new Animated.Value(1)).current;
  const currentMatch = useSelector(selectCurrentMatch);
  const score = useSelector(selectScore);
  const currentOver = useSelector(selectCurrentOver);
  const target = useSelector(selectTarget);
  const isLoading = useSelector(selectIsLoading);
  const currentUser = useSelector((state) => state.auth.user);
  const isLoggedIn = useSelector(selectIsLoggedIn);

  const matchId =
    route.params?.matchId ||
    (isFocused && route.name === SCREENS.LIVE_MATCH ? currentMatch?.matchId : null);

  // Tab 4 Reels stream state
  const [reelsMatches, setReelsMatches] = useState([]);
  const [reelsLoading, setReelsLoading] = useState(false);
  const [reelsRefreshing, setReelsRefreshing] = useState(false);
  const [viewportHeight, setViewportHeight] = useState(640);
  const [commentMatch, setCommentMatch] = useState(null);
  const [optionsMatch, setOptionsMatch] = useState(null);

  // Scorer Preview sandbox state
  const [previewScorerMode, setPreviewScorerMode] = useState(Boolean(route.params?.previewScorer));
  const [previewMatch, setPreviewMatch] = useState(null);

  // Scorers management & request states
  const [scorersSheetVisible, setScorersSheetVisible] = useState(false);
  const [respondingUserId, setRespondingUserId] = useState(null);
  const [requestingScorer, setRequestingScorer] = useState(false);

  const [viewMode, setViewMode] = useState('spectator');
  const [lastPressed, setLastPressed] = useState(null);
  const [replacingPlayer, setReplacingPlayer] = useState(null);
  const [actionModal, setActionModal] = useState({
    visible: false,
    type: null,
    title: '',
    message: '',
    icon: '',
    color: '',
  });
  const [lastPromptedOver, setLastPromptedOver] = useState(-1);
  const [extraBallModal, setExtraBallModal] = useState({ visible: false, type: null });
  const [wicketModal, setWicketModal] = useState(INITIAL_WICKET_MODAL);

  const styles = useMemo(() => createStyles(colors, insets), [colors, insets]);

  const handleGoBack = useCallback(() => {
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.navigate(SCREENS.HOME);
    }
  }, [navigation]);

  const handleMatchDeleted = useCallback(() => {
    Alert.alert('Match Deleted', 'This match has been deleted.', [
      {
        text: 'OK',
        onPress: () => {
          dispatch(resetMatch());
          if (navigation.canGoBack()) {
            navigation.goBack();
          } else {
            navigation.navigate(SCREENS.HOME);
          }
        },
      },
    ]);
  }, [dispatch, navigation]);

  useSocket(matchId, { onMatchDeleted: handleMatchDeleted });

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(blinkAnim, { toValue: 0.25, duration: 650, useNativeDriver: true }),
        Animated.timing(blinkAnim, { toValue: 1, duration: 650, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [blinkAnim]);

  useEffect(() => {
    if (matchId) {
      dispatch(fetchMatchThunk(matchId));
    }
  }, [dispatch, matchId]);

  useEffect(() => {
    setPreviewScorerMode(Boolean(route.params?.previewScorer));
    if (!route.params?.previewScorer) {
      setPreviewMatch(null);
    }
  }, [route.params?.previewScorer, matchId]);

  useEffect(() => {
    if (previewScorerMode && !previewMatch && (currentMatch || !matchId)) {
      setPreviewMatch(createPreviewMatch(currentMatch));
      setViewMode('scoring');
    }
  }, [previewScorerMode, previewMatch, currentMatch, matchId]);

  useEffect(() => {
    return () => {
      if (route.params?.matchId) {
        dispatch(resetMatch());
      }
    };
  }, [dispatch, route.params?.matchId]);

  const fetchLiveMatches = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setReelsRefreshing(true);
    } else {
      setReelsLoading(true);
    }
    try {
      const res = await matchApi.getMatches({ limit: 25 });
      const data = res?.data || res;
      const list = data?.matches || (Array.isArray(data) ? data : []);
      const priority = { live: 0, break: 1, waiting: 2, completed: 3 };
      const sorted = [...list].sort((a, b) => (priority[a.status] ?? 4) - (priority[b.status] ?? 4));
      setReelsMatches(sorted);
    } catch (err) {
      console.warn('[LiveReels] Failed to fetch matches:', err?.message);
      setReelsMatches([]);
    } finally {
      setReelsLoading(false);
      setReelsRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (!matchId) {
        fetchLiveMatches(false);
      }
    }, [matchId, fetchLiveMatches])
  );

  // Active match object (live Redux match vs local Scorer Preview sandbox)
  const effectiveMatch = previewScorerMode ? previewMatch || currentMatch : currentMatch;
  const effectiveOver = previewScorerMode
    ? effectiveMatch?.currentOver || []
    : currentOver;

  // Role detection for live match vs preview sandbox
  const currentUserId = currentUser?._id?.toString();
  const creatorId = (currentMatch?.createdByUserId?._id || currentMatch?.createdByUserId)?.toString();
  const isCreator = !!currentUserId && !!creatorId && creatorId === currentUserId;
  const isScorer =
    !!currentUserId &&
    !!currentMatch?.scorers?.some((s) => (s?._id || s)?.toString() === currentUserId);
  const canScore = isCreator || isScorer;
  const hasRequestedScorer =
    !!currentUserId &&
    !!currentMatch?.scorerRequests?.some(
      (r) => (r.userId?._id || r.userId)?.toString() === currentUserId && r.status === 'pending'
    );

  const effectiveCanScore = previewScorerMode || canScore;
  const effectiveIsCreator = previewScorerMode || isCreator;
  const pendingRequestsCount = (effectiveMatch?.scorerRequests || []).filter(
    (r) => r.status === 'pending'
  ).length;

  useEffect(() => {
    if (previewScorerMode) {
      setViewMode('scoring');
    } else {
      setViewMode(canScore ? 'scoring' : 'spectator');
    }
  }, [canScore, previewScorerMode]);

  useEffect(() => {
    setLastPromptedOver(-1);
  }, [matchId, effectiveMatch?.innings, previewScorerMode]);

  const enterScorerPreview = () => {
    triggerLightHaptic();
    setLastPressed(null);
    setPreviewMatch(createPreviewMatch(currentMatch));
    setPreviewScorerMode(true);
    setViewMode('scoring');
  };

  const exitScorerPreview = () => {
    setLastPressed(null);
    setPreviewScorerMode(false);
    setPreviewMatch(null);
    setActionModal((prev) => ({ ...prev, visible: false }));
    setViewMode(canScore ? 'scoring' : 'spectator');
  };

  const resetWicketModal = () => setWicketModal(INITIAL_WICKET_MODAL);

  const getPlayerId = (player) => {
    if (!player) return '';
    return (player.playerId?._id || player.playerId)?.toString() || player.nameSnapshot || '';
  };

  const getBattingTeamIdx = () => {
    if (typeof effectiveMatch?.battingTeamIndex === 'number') {
      return effectiveMatch.battingTeamIndex;
    }
    if (!effectiveMatch?.teams || effectiveMatch.teams.length < 2) return 0;
    const { toss, teams, innings } = effectiveMatch;
    let firstBattingIdx = 0;
    if (toss?.winner && toss?.decision) {
      const isWinnerBatting = toss.decision === 'bat';
      if (teams[1].name === toss.winner) firstBattingIdx = isWinnerBatting ? 1 : 0;
      else firstBattingIdx = isWinnerBatting ? 0 : 1;
    }
    return innings === 2 ? (firstBattingIdx === 0 ? 1 : 0) : firstBattingIdx;
  };

  const getPlayersForRole = (role) => {
    if (!effectiveMatch?.teams || effectiveMatch.teams.length < 2) return [];
    const battingTeamIdx = getBattingTeamIdx();
    const bowlingTeamIdx = battingTeamIdx === 0 ? 1 : 0;
    const teamIdx = role === 'bowler' ? bowlingTeamIdx : battingTeamIdx;
    return effectiveMatch.teams[teamIdx]?.players || [];
  };

  const getTeamNameForRole = (role) => {
    if (!effectiveMatch?.teams || effectiveMatch.teams.length < 2) return '';
    const battingTeamIdx = getBattingTeamIdx();
    const bowlingTeamIdx = battingTeamIdx === 0 ? 1 : 0;
    const teamIdx = role === 'bowler' ? bowlingTeamIdx : battingTeamIdx;
    return effectiveMatch.teams[teamIdx]?.name || '';
  };

  const battingPlayersCount = getPlayersForRole('striker').length;
  const maxAllowedWickets = Math.max(
    1,
    Math.min(effectiveMatch?.maxPlayers || 11, battingPlayersCount || effectiveMatch?.maxPlayers || 11) - 1
  );
  const isAllOut = (effectiveMatch?.score?.wickets || 0) >= maxAllowedWickets;
  const needsNonStriker =
    battingPlayersCount >= 2 && !isAllOut && !effectiveMatch?.current?.nonStrikerId;

  useEffect(() => {
    if (viewMode === 'scoring' && effectiveMatch?.status === 'live') {
      const legalBalls = effectiveMatch?.computed?.legalBalls || 0;
      const totalOvers = effectiveMatch?.overs || 20;

      if (!effectiveMatch?.current?.strikerId && !actionModal.visible && replacingPlayer?.role !== 'striker') {
        setActionModal({
          visible: true,
          type: 'striker',
          title: 'Wicket Fallen',
          message: 'Select the next batter to continue the innings.',
          icon: 'account-alert',
          color: colors.danger,
        });
      } else if (needsNonStriker && !actionModal.visible && replacingPlayer?.role !== 'nonStriker') {
        setActionModal({
          visible: true,
          type: 'nonStriker',
          title: 'Batter Needed',
          message: 'Select the replacement non-striker to continue.',
          icon: 'account-alert',
          color: colors.danger,
        });
      } else if (legalBalls > 0 && legalBalls % 6 === 0 && legalBalls < totalOvers * 6) {
        const currentCompletedOvers = legalBalls / 6;
        if (lastPromptedOver !== currentCompletedOvers && !actionModal.visible && replacingPlayer?.role !== 'bowler') {
          setLastPromptedOver(currentCompletedOvers);
          setActionModal({
            visible: true,
            type: 'bowler',
            title: 'Over Completed',
            message: 'Choose the bowler for the next over.',
            icon: 'tennis-ball',
            color: colors.primary,
          });
        }
      }
    } else if (actionModal.visible && effectiveMatch?.status !== 'live') {
      setActionModal((prev) => ({ ...prev, visible: false }));
    }
  }, [
    effectiveMatch?.current?.strikerId,
    effectiveMatch?.current?.nonStrikerId,
    effectiveMatch?.computed?.legalBalls,
    effectiveMatch?.score?.wickets,
    viewMode,
    effectiveMatch?.status,
    needsNonStriker,
  ]);

  const isCurrentPlayer = (player, role) => {
    const pid = getPlayerId(player);
    const cur = effectiveMatch?.current;
    if (role === 'striker') return pid === cur?.strikerId;
    if (role === 'nonStriker') return pid === cur?.nonStrikerId;
    if (role === 'bowler') return pid === cur?.bowlerId;
    return false;
  };

  const isOnField = (player) => {
    const pid = getPlayerId(player);
    const cur = effectiveMatch?.current;
    return pid === cur?.strikerId || pid === cur?.nonStrikerId || pid === cur?.bowlerId;
  };

  const handleAddBall = async (ballData) => {
    if (!matchId && !previewScorerMode) return false;
    if (effectiveMatch?.status === 'live') {
      if (!effectiveMatch?.current?.strikerId) {
        setExtraBallModal({ visible: false, type: null });
        resetWicketModal();
        setActionModal({
          visible: true,
          type: 'striker',
          title: 'Action Required',
          message: 'Select the next batter before recording the ball.',
          icon: 'account-alert',
          color: colors.danger,
        });
        return false;
      }
      if (needsNonStriker) {
        setExtraBallModal({ visible: false, type: null });
        resetWicketModal();
        setActionModal({
          visible: true,
          type: 'nonStriker',
          title: 'Action Required',
          message: 'Select the replacement non-striker before recording the ball.',
          icon: 'account-alert',
          color: colors.danger,
        });
        return false;
      }
    }

    const label = ballData.wicket
      ? 'W'
      : ballData.extra
        ? ballData.extra.toUpperCase()
        : ballData.runs;

    if (previewScorerMode) {
      setLastPressed(label);
      setPreviewMatch((prev) => applyPreviewBall(prev, ballData));
      return true;
    }

    try {
      setLastPressed(label);
      await dispatch(addBallThunk({ matchId, payload: ballData })).unwrap();
      return true;
    } catch (err) {
      Alert.alert('Error', getActionErrorMessage(err, 'Failed to record ball'));
      return false;
    }
  };

  const handleExtraBallSelect = async (runs, isWicket = false, extraRuns = 0) => {
    const ok = await handleAddBall({ runs, extra: extraBallModal.type, extraRuns, wicket: isWicket });
    if (ok) setExtraBallModal({ visible: false, type: null });
  };

  const handleWicketSelect = async (type) => {
    if (['caught', 'stumped', 'runOut'].includes(type)) {
      setWicketModal((prev) => ({ ...prev, type, step: 2 }));
    } else {
      const ok = await handleAddBall({
        runs: 0,
        extra: wicketModal.extra,
        wicket: true,
        wicketType: type,
      });
      if (ok) resetWicketModal();
    }
  };

  const handleFielderSelect = async (fielder) => {
    const fid = getPlayerId(fielder);
    if (wicketModal.type === 'runOut') {
      setWicketModal((prev) => ({ ...prev, fielderId: fid, step: 3 }));
    } else {
      const ok = await handleAddBall({
        runs: 0,
        extra: wicketModal.extra,
        wicket: true,
        wicketType: wicketModal.type,
        fielderId: fid,
      });
      if (ok) resetWicketModal();
    }
  };

  const handleOutPlayerSelect = async (role) => {
    const outPlayerId =
      role === 'striker' ? effectiveMatch?.current?.strikerId : effectiveMatch?.current?.nonStrikerId;
    const ok = await handleAddBall({
      runs: 0,
      extra: wicketModal.extra,
      wicket: true,
      wicketType: wicketModal.type,
      fielderId: wicketModal.fielderId,
      outPlayerId,
    });
    if (ok) resetWicketModal();
  };

  const handleStartMatch = async () => {
    if (previewScorerMode) {
      setPreviewMatch((prev) => applyPreviewStartMatch(prev));
      return;
    }
    if (!matchId) return;
    try {
      await dispatch(startMatchThunk(matchId)).unwrap();
    } catch (err) {
      Alert.alert('Error', getActionErrorMessage(err, 'Failed to start match'));
    }
  };

  const handleReplace = async (player) => {
    if (!replacingPlayer) return;
    const playerId = getPlayerId(player);
    if (previewScorerMode) {
      setPreviewMatch((prev) => applyPreviewSetPlayer(prev, { role: replacingPlayer.role, playerId }));
      setReplacingPlayer(null);
      return;
    }
    if (!matchId) return;
    try {
      await dispatch(
        setCurrentPlayersThunk({
          matchId,
          payload: { role: replacingPlayer.role, playerId },
        })
      ).unwrap();
      setReplacingPlayer(null);
    } catch (err) {
      Alert.alert('Error', getActionErrorMessage(err, 'Failed to set player'));
    }
  };

  const handleTakeBreak = async () => {
    if (previewScorerMode) {
      setPreviewMatch((prev) => applyPreviewToggleBreak(prev));
      return;
    }
    if (!matchId) return;
    try {
      await dispatch(takeBreakThunk(matchId)).unwrap();
    } catch (err) {
      Alert.alert('Error', getActionErrorMessage(err, 'Failed to update break'));
    }
  };

  const handleStartSecondInnings = async () => {
    if (previewScorerMode) {
      setPreviewMatch((prev) => applyPreviewStartSecondInnings(prev));
      return;
    }
    if (!matchId) return;
    try {
      await dispatch(startSecondInningsThunk(matchId)).unwrap();
    } catch (err) {
      Alert.alert('Error', getActionErrorMessage(err, 'Failed to start second innings'));
    }
  };

  const handleRequestScorer = async (targetMatch = currentMatch) => {
    const targetId = targetMatch?.matchId || matchId;
    if (!targetId) return;
    if (!isLoggedIn) {
      Alert.alert(
        'Sign in required',
        'Sign in with Google on mobile to send a live scorer request, or tap Preview to try all Scorer controls right here.'
      );
      return;
    }
    setRequestingScorer(true);
    try {
      await dispatch(requestScorerThunk(targetId)).unwrap();
      Alert.alert('Request Sent', 'Your scorer request was sent to the match creator.');
      if (targetId === matchId) {
        dispatch(fetchMatchThunk(targetId));
      }
    } catch (err) {
      Alert.alert('Error', getActionErrorMessage(err, 'Could not request scorer access'));
    } finally {
      setRequestingScorer(false);
    }
  };

  const handleRespondScorerRequest = async (userId, status) => {
    if (previewScorerMode) {
      setPreviewMatch((prev) => applyPreviewRespondScorer(prev, { userId, status }));
      return;
    }
    if (!matchId || !userId) return;
    setRespondingUserId(userId);
    try {
      await dispatch(
        scorerResponseThunk({ matchId, payload: { userId, status } })
      ).unwrap();
    } catch (err) {
      Alert.alert('Error', getActionErrorMessage(err, 'Could not update scorer request'));
    } finally {
      setRespondingUserId(null);
    }
  };

  // Social helpers for Reels Stream
  const updateReelsSocial = useCallback((targetMatchId, updater) => {
    setReelsMatches((prev) =>
      prev.map((m) => {
        if (m.matchId !== targetMatchId) return m;
        const cur = m.social || {};
        return { ...m, social: typeof updater === 'function' ? updater(cur) : { ...cur, ...updater } };
      })
    );
  }, []);

  const handleReelsLike = async (match) => {
    if (!isLoggedIn) {
      Alert.alert('Sign in required', 'Sign in on the Profile tab to like matches.');
      return;
    }
    triggerLightHaptic();
    const prevLiked = Boolean(match.social?.isLiked);
    const prevCount = match.social?.likesCount ?? 0;
    updateReelsSocial(match.matchId, {
      isLiked: !prevLiked,
      likesCount: Math.max(0, prevCount + (prevLiked ? -1 : 1)),
    });
    try {
      const res = await matchApi.toggleLike(match.matchId);
      if (res?.success) {
        updateReelsSocial(match.matchId, {
          isLiked: res.data.liked,
          likesCount: res.data.likesCount,
        });
      }
    } catch (e) {
      updateReelsSocial(match.matchId, { isLiked: prevLiked, likesCount: prevCount });
    }
  };

  const handleReelsBookmark = async (match) => {
    if (!isLoggedIn) {
      Alert.alert('Sign in required', 'Sign in on the Profile tab to save matches.');
      return;
    }
    triggerLightHaptic();
    const prevSaved = Boolean(match.social?.isBookmarked);
    updateReelsSocial(match.matchId, { isBookmarked: !prevSaved });
    try {
      const res = await matchApi.toggleBookmark(match.matchId);
      if (res?.success) {
        updateReelsSocial(match.matchId, { isBookmarked: res.data.bookmarked });
      }
    } catch (e) {
      updateReelsSocial(match.matchId, { isBookmarked: prevSaved });
    }
  };

  // ─── TAB 4: Vertical Full-Screen Reels-Style Live Match Stream ───────────────
  if (!matchId && !previewScorerMode) {
    return (
      <View
        style={styles.reelsScreen}
        onLayout={(e) => {
          const h = e.nativeEvent.layout.height;
          if (h > 200 && Math.abs(h - viewportHeight) > 4) {
            setViewportHeight(h);
          }
        }}
      >
        <StatusBar barStyle="light-content" backgroundColor="#000000" />

        <View style={[styles.reelsTopBar, { top: insets.top + 8 }]}>
          <Text style={styles.reelsTopTitle}>Live</Text>
          <TouchableOpacity
            style={styles.reelsTopRefresh}
            onPress={() => fetchLiveMatches(true)}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Ionicons name="refresh" size={20} color="#FFFFFF" />
          </TouchableOpacity>
        </View>

        {reelsLoading && reelsMatches.length === 0 ? (
          <View style={styles.reelsCenter}>
            <ActivityIndicator size="small" color="#FFFFFF" />
          </View>
        ) : (
          <FlatList
            data={reelsMatches}
            keyExtractor={(item, idx) => item.matchId || item._id || String(idx)}
            pagingEnabled
            snapToInterval={viewportHeight}
            snapToAlignment="start"
            decelerationRate="fast"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={reelsMatches.length === 0 ? { flexGrow: 1 } : undefined}
            refreshControl={
              <RefreshControl
                refreshing={reelsRefreshing}
                onRefresh={() => fetchLiveMatches(true)}
                tintColor="#FFFFFF"
              />
            }
            renderItem={({ item }) => {
              const teamA = item.teams?.[0]?.name || 'Team A';
              const teamB = item.teams?.[1]?.name || 'Team B';
              const hostName = item.createdByUserId?.name || teamA;
              const hostAvatar = item.createdByUserId?.avatar || null;
              const hostId = item.createdByUserId?._id || item.createdByUserId;
              const isItemLive = item.status === 'live';
              const isItemBreak = item.status === 'break';
              const runs = item.score?.runs ?? 0;
              const wickets = item.score?.wickets ?? 0;
              const oversStr = `${item.score?.overs ?? 0}.${item.score?.balls ?? 0}`;
              const social = item.social || {};
              const isItemOwner =
                currentUserId && hostId && hostId.toString() === currentUserId;
              const isItemScorer =
                currentUserId &&
                item.scorers?.some((s) => (s?._id || s)?.toString() === currentUserId);

              return (
                <View style={[styles.reelSlide, { height: viewportHeight }]}>
                  <View style={styles.reelStageCenter}>
                    <View style={styles.reelStatusPill}>
                      {isItemLive && (
                        <Animated.View
                          style={[styles.reelLiveDot, { opacity: blinkAnim, backgroundColor: '#ED4956' }]}
                        />
                      )}
                      <Text style={styles.reelStatusText}>
                        {isItemLive
                          ? 'LIVE MATCH'
                          : isItemBreak
                            ? 'INNINGS BREAK'
                            : (item.status || 'MATCH').toUpperCase()}
                      </Text>
                      <Text style={styles.reelFormatDivider}>•</Text>
                      <Text style={styles.reelFormatText}>
                        {(item.format || 'T20').toUpperCase()} ({item.overs || 20} Ov)
                      </Text>
                    </View>

                    <Text style={styles.reelMatchup} numberOfLines={2}>
                      {teamA} vs {teamB}
                    </Text>

                    <Text style={styles.reelBigScore}>
                      {item.status === 'waiting' ? 'VS' : `${runs}/${wickets}`}
                    </Text>
                    <Text style={styles.reelOvers}>
                      {item.status === 'waiting'
                        ? `${item.overs || 20} Overs • Toss Pending`
                        : `${oversStr} / ${item.overs || 20} Overs`}
                    </Text>

                    {Array.isArray(item.currentOver) && item.currentOver.length > 0 && (
                      <View style={styles.reelBallsRow}>
                        {item.currentOver.slice(-6).map((b, idx) => (
                          <View
                            key={`${b}-${idx}`}
                            style={[
                              styles.reelBallChip,
                              String(b).toUpperCase() === 'W' && { backgroundColor: '#ED4956' },
                            ]}
                          >
                            <Text style={styles.reelBallText}>{String(b)}</Text>
                          </View>
                        ))}
                      </View>
                    )}
                  </View>

                  <View style={styles.reelActionRail}>
                    <TouchableOpacity style={styles.railBtn} onPress={() => handleReelsLike(item)}>
                      <Ionicons
                        name={social.isLiked ? 'heart' : 'heart-outline'}
                        size={28}
                        color={social.isLiked ? '#ED4956' : '#FFFFFF'}
                      />
                      <Text style={styles.railCount}>
                        {formatCompactCount(social.likesCount ?? 0)}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity style={styles.railBtn} onPress={() => setCommentMatch(item)}>
                      <Ionicons name="chatbubble-outline" size={26} color="#FFFFFF" />
                      <Text style={styles.railCount}>
                        {formatCompactCount(social.commentsCount ?? 0)}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity style={styles.railBtn} onPress={() => handleReelsBookmark(item)}>
                      <Ionicons
                        name={social.isBookmarked ? 'bookmark' : 'bookmark-outline'}
                        size={26}
                        color="#FFFFFF"
                      />
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.railBtn}
                      onPress={() => {
                        Share.share({
                          message: `${teamA} vs ${teamB} (${runs}/${wickets} in ${oversStr} Ov) — ${item.matchId}`,
                        }).catch(() => {});
                      }}
                    >
                      <Ionicons name="paper-plane-outline" size={25} color="#FFFFFF" />
                    </TouchableOpacity>

                    <TouchableOpacity style={styles.railBtn} onPress={() => setOptionsMatch(item)}>
                      <Ionicons name="ellipsis-horizontal" size={22} color="#FFFFFF" />
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.railScoreTrigger}
                      onPress={() =>
                        navigation.navigate(SCREENS.LIVE_MATCH, { matchId: item.matchId })
                      }
                    >
                      <MaterialCommunityIcons
                        name={isItemOwner || isItemScorer ? 'pencil' : 'cricket'}
                        size={22}
                        color="#FFFFFF"
                      />
                    </TouchableOpacity>
                  </View>

                  <View style={styles.reelBottomLeft}>
                    <TouchableOpacity
                      style={styles.reelHostRow}
                      onPress={() => {
                        if (hostId && hostId.toString() !== currentUserId) {
                          navigation.navigate(SCREENS.USER_PROFILE, {
                            userId: hostId,
                            name: hostName,
                            avatar: hostAvatar,
                          });
                        }
                      }}
                    >
                      <Avatar uri={hostAvatar} name={hostName} size={32} />
                      <Text style={styles.reelHostHandle}>{toHandle(hostName)}</Text>
                      <View style={styles.reelIdTag}>
                        <Text style={styles.reelIdTagText}>{item.matchId}</Text>
                      </View>
                    </TouchableOpacity>

                    <Text style={styles.reelCaption} numberOfLines={2}>
                      {item.toss?.winner
                        ? `${item.toss.winner} won toss & chose to ${item.toss.decision}`
                        : `${teamA} vs ${teamB} • ${item.maxPlayers || 11} players/side`}
                    </Text>

                    <TouchableOpacity
                      style={styles.reelOpenCta}
                      onPress={() =>
                        navigation.navigate(SCREENS.LIVE_MATCH, { matchId: item.matchId })
                      }
                    >
                      <Text style={styles.reelOpenCtaText}>
                        {isItemOwner || isItemScorer ? 'Open Scoring Controls' : 'Open Full Scoreboard'}
                      </Text>
                      <Ionicons name="chevron-forward" size={15} color="#FFFFFF" />
                    </TouchableOpacity>
                  </View>
                </View>
              );
            }}
            ListEmptyComponent={
              <View style={[styles.reelsCenter, { height: viewportHeight, paddingHorizontal: 32 }]}>
                <MaterialCommunityIcons name="cricket" size={52} color="rgba(255,255,255,0.45)" />
                <Text style={styles.reelEmptyTitle}>No active matches right now</Text>
                <Text style={styles.reelEmptySub}>
                  Start a new match on the + tab or pull down to refresh.
                </Text>
              </View>
            }
          />
        )}

        <CommentsSheetModal
          visible={!!commentMatch}
          match={commentMatch}
          onClose={() => setCommentMatch(null)}
          onCommentsCountChange={(targetId, commentsCount) => {
            updateReelsSocial(targetId, { commentsCount });
          }}
        />

        <MatchOptionsSheetModal
          visible={!!optionsMatch}
          match={optionsMatch}
          currentUserId={currentUserId}
          onClose={() => setOptionsMatch(null)}
          onOpenMatch={(m) => navigation.navigate(SCREENS.LIVE_MATCH, { matchId: m.matchId })}
          onToggleBookmark={handleReelsBookmark}
          onRequestScorer={handleRequestScorer}
        />
      </View>
    );
  }

  // ─── MATCH DETAIL VIEW (Scoring Center / Scorer Preview / Scoreboard) ──────
  if (isLoading && !effectiveMatch) {
    return (
      <View style={[styles.safeArea, styles.centered, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="small" color={colors.textSecondary} />
      </View>
    );
  }

  if (!effectiveMatch && !isLoading) {
    return (
      <View style={[styles.safeArea, { backgroundColor: colors.background }]}>
        <Header title="Match Not Found" showBack onBack={handleGoBack} />
        <View style={[styles.centered, { backgroundColor: colors.background }]}>
          <Ionicons name="alert-circle-outline" size={52} color={colors.textTertiary} />
          <Text style={{ color: colors.textSecondary, marginTop: 12 }}>
            This match may have been deleted.
          </Text>
        </View>
      </View>
    );
  }

  const wicketTypes =
    wicketModal.extra === 'noBall'
      ? ['runOut', 'retired']
      : wicketModal.extra === 'wide'
        ? ['stumped', 'runOut', 'hitWicket', 'retired']
        : ['bowled', 'caught', 'lbw', 'stumped', 'runOut', 'hitWicket', 'retired'];

  return (
    <View style={[styles.safeArea, { backgroundColor: colors.background }]}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={colors.background}
      />

      <Header
        title={
          previewScorerMode
            ? viewMode === 'scoring'
              ? 'Scorer Demo'
              : 'Scoreboard'
            : viewMode === 'scoring'
              ? 'Scoring Center'
              : 'Live Scoreboard'
        }
        showBack
        onBack={handleGoBack}
        rightComponent={
          <View style={styles.headerRight}>
            {effectiveCanScore ? (
              <>
                <TouchableOpacity
                  onPress={() => setScorersSheetVisible(true)}
                  style={styles.scorersHeaderBtn}
                  accessibilityLabel="Scorers and requests"
                >
                  <Ionicons name="people-outline" size={20} color={colors.textPrimary} />
                  {pendingRequestsCount > 0 && (
                    <View style={[styles.pendingDot, { backgroundColor: colors.danger }]}>
                      <Text style={styles.pendingDotText}>{pendingRequestsCount}</Text>
                    </View>
                  )}
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setViewMode((v) => (v === 'scoring' ? 'spectator' : 'scoring'))}
                  style={styles.modeSwitchPill}
                >
                  <MaterialCommunityIcons
                    name={viewMode === 'scoring' ? 'eye-outline' : 'pencil-outline'}
                    size={16}
                    color={colors.textPrimary}
                  />
                  <Text style={[styles.modeSwitchText, { color: colors.textPrimary }]}>
                    {viewMode === 'scoring' ? 'View' : 'Score'}
                  </Text>
                </TouchableOpacity>
              </>
            ) : (
              <TouchableOpacity
                onPress={enterScorerPreview}
                style={styles.modeSwitchPill}
              >
                <MaterialCommunityIcons name="pencil-outline" size={16} color={colors.primary} />
                <Text style={[styles.modeSwitchText, { color: colors.primary }]}>Preview</Text>
              </TouchableOpacity>
            )}
            <NotificationIcon />
          </View>
        }
      />

      {previewScorerMode && (
        <View style={[styles.previewStrip, { backgroundColor: colors.primaryContainer, borderBottomColor: colors.hairline }]}>
          <Text style={[styles.previewStripText, { color: colors.textPrimary }]} numberOfLines={2}>
            Scorer Sandbox: Try 0–6, Wide, No Ball, Wicket, Player Picker, Break & Scorers Sheet locally.
          </Text>
          <TouchableOpacity onPress={exitScorerPreview} style={styles.exitPreviewBtn}>
            <Text style={[styles.exitPreviewText, { color: colors.primary }]}>Exit</Text>
          </TouchableOpacity>
        </View>
      )}

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 24) }}
        showsVerticalScrollIndicator={false}
      >
        {viewMode === 'scoring' ? (
          <ScoringView
            currentMatch={effectiveMatch}
            score={score}
            currentOver={effectiveOver}
            lastPressed={lastPressed}
            isLoading={!previewScorerMode && isLoading}
            isCreator={effectiveIsCreator}
            pendingRequestsCount={pendingRequestsCount}
            onAddBall={handleAddBall}
            onExtraPress={(type) => setExtraBallModal({ visible: true, type })}
            onWicketPress={() => setWicketModal({ ...INITIAL_WICKET_MODAL, visible: true, step: 1 })}
            onStartMatch={handleStartMatch}
            onReplacePlayer={setReplacingPlayer}
            onTakeBreak={handleTakeBreak}
            onStartSecondInnings={handleStartSecondInnings}
            onOpenScorersSheet={() => setScorersSheetVisible(true)}
            colors={colors}
            spacing={spacing}
            borderRadius={borderRadius}
            isDark={isDark}
          />
        ) : (
          <SpectatorView
            currentMatch={effectiveMatch}
            score={score}
            currentOver={effectiveOver}
            target={target}
            colors={colors}
            spacing={spacing}
            borderRadius={borderRadius}
            isDark={isDark}
            blinkAnim={blinkAnim}
            canScore={effectiveCanScore}
            hasRequestedScorer={hasRequestedScorer}
            isPreviewMode={previewScorerMode}
            requestingScorer={requestingScorer}
            onRequestScorer={() => handleRequestScorer(currentMatch)}
            onOpenScorerPreview={enterScorerPreview}
          />
        )}
      </ScrollView>

      {/* Scorers & Requests Sheet */}
      <ScorersSheetModal
        visible={scorersSheetVisible}
        match={effectiveMatch}
        isCreator={effectiveIsCreator}
        respondingUserId={respondingUserId}
        onClose={() => setScorersSheetVisible(false)}
        onRespondRequest={handleRespondScorerRequest}
      />

      {/* Player Picker Bottom Sheet */}
      <Modal
        visible={!!replacingPlayer}
        animationType="slide"
        transparent
        onRequestClose={() => setReplacingPlayer(null)}
      >
        <View style={[styles.modalOverlay, { backgroundColor: colors.overlay }]}>
          <TouchableOpacity style={{ flex: 1 }} activeOpacity={1} onPress={() => setReplacingPlayer(null)} />
          <View style={[styles.modalContent, { backgroundColor: colors.sheetBg }]}>
            <View style={styles.grabberRow}>
              <View style={[styles.grabber, { backgroundColor: colors.border }]} />
            </View>
            <View style={[styles.modalHeader, { borderBottomColor: colors.hairline }]}>
              <View>
                <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>
                  Select{' '}
                  {replacingPlayer?.role === 'striker'
                    ? 'Striker'
                    : replacingPlayer?.role === 'nonStriker'
                      ? 'Non-Striker'
                      : 'Bowler'}
                </Text>
                <Text style={[styles.modalTeamLabel, { color: colors.textSecondary }]}>
                  {getTeamNameForRole(replacingPlayer?.role)}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setReplacingPlayer(null)}>
                <Ionicons name="close" size={24} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <FlatList
              data={getPlayersForRole(replacingPlayer?.role)}
              keyExtractor={(item, index) => `${getPlayerId(item)}-${index}`}
              renderItem={({ item }) => {
                const pid = getPlayerId(item);
                const isCurrent = isCurrentPlayer(item, replacingPlayer?.role);
                const onField = isOnField(item);
                const stats = effectiveMatch?.scorecard?.batting?.[pid];
                const isOut =
                  (replacingPlayer?.role === 'striker' || replacingPlayer?.role === 'nonStriker') &&
                  stats?.status &&
                  stats.status !== 'not out' &&
                  stats.status !== 'yet to bat';
                const isDisabled = isCurrent || isOut || onField;
                const bowlStats = effectiveMatch?.scorecard?.bowling?.[pid];

                return (
                  <TouchableOpacity
                    style={[
                      styles.playerItem,
                      { borderBottomColor: colors.hairline },
                      isCurrent && { backgroundColor: colors.primaryContainer },
                      (isOut || (!isCurrent && onField)) && { opacity: 0.55 },
                    ]}
                    onPress={() => !isDisabled && handleReplace(item)}
                    disabled={isDisabled}
                  >
                    <Avatar uri={item.playerId?.userId?.avatar} name={item.nameSnapshot || '?'} size={40} />
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[
                          styles.playerName,
                          { color: isCurrent ? colors.primary : colors.textPrimary },
                          isOut && { textDecorationLine: 'line-through', color: colors.textTertiary },
                        ]}
                      >
                        {item.nameSnapshot || 'Unknown'}
                      </Text>
                      {isCurrent && (
                        <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '600' }}>
                          Active {replacingPlayer?.role}
                        </Text>
                      )}
                      {!isCurrent && onField && !isOut && (
                        <Text style={{ color: colors.textSecondary, fontSize: 12 }}>On field</Text>
                      )}
                      {isOut && (
                        <Text style={{ color: colors.danger, fontSize: 12 }}>{stats.status}</Text>
                      )}
                      {replacingPlayer?.role === 'bowler' && bowlStats && bowlStats.balls > 0 && (
                        <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
                          {formatOvers(bowlStats.balls)} • {bowlStats.wickets}W / {bowlStats.runs}R
                        </Text>
                      )}
                    </View>
                    {isCurrent ? (
                      <Ionicons name="checkmark-circle" size={20} color={colors.primary} />
                    ) : !isDisabled ? (
                      <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
                    ) : null}
                  </TouchableOpacity>
                );
              }}
              ListEmptyComponent={
                <View style={styles.emptyContainer}>
                  <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
                    No players found in this team.
                  </Text>
                </View>
              }
            />
          </View>
        </View>
      </Modal>

      <ActionRequiredModal
        visible={actionModal.visible}
        title={actionModal.title}
        message={actionModal.message}
        iconName={actionModal.icon}
        iconColor={actionModal.color}
        buttonText={
          actionModal.type === 'striker'
            ? 'Choose Batter'
            : actionModal.type === 'nonStriker'
              ? 'Choose Non-Striker'
              : 'Choose Bowler'
        }
        onAction={() => {
          setActionModal((prev) => ({ ...prev, visible: false }));
          setReplacingPlayer({ role: actionModal.type });
        }}
        onClose={() => setActionModal((prev) => ({ ...prev, visible: false }))}
      />

      {/* Extra Ball Bottom Sheet */}
      <Modal
        visible={extraBallModal.visible}
        animationType="slide"
        transparent
        onRequestClose={() => setExtraBallModal({ visible: false, type: null })}
      >
        <View style={[styles.modalOverlay, { backgroundColor: colors.overlay }]}>
          <TouchableOpacity
            style={{ flex: 1 }}
            activeOpacity={1}
            onPress={() => setExtraBallModal({ visible: false, type: null })}
          />
          <View style={[styles.modalContent, { backgroundColor: colors.sheetBg, height: 'auto', paddingBottom: 32 }]}>
            <View style={styles.grabberRow}>
              <View style={[styles.grabber, { backgroundColor: colors.border }]} />
            </View>
            <View style={[styles.modalHeader, { borderBottomColor: colors.hairline }]}>
              <View>
                <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>
                  {extraBallModal.type === 'noBall' ? 'No Ball Runs' : 'Wide Runs'}
                </Text>
                <Text style={[styles.modalTeamLabel, { color: colors.textSecondary }]}>
                  Select additional runs or wicket for this delivery
                </Text>
              </View>
              <TouchableOpacity onPress={() => setExtraBallModal({ visible: false, type: null })}>
                <Ionicons name="close" size={24} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <View style={{ padding: 16, gap: 18 }}>
              {extraBallModal.type === 'noBall' && (
                <View>
                  <Text style={[styles.modalSectionTitle, { color: colors.textSecondary }]}>
                    Batted Runs (Striker Credit)
                  </Text>
                  <View style={styles.extraRunsGrid}>
                    {[0, 1, 2, 3, 4, 6].map((r) => (
                      <TouchableOpacity
                        key={`bat-${r}`}
                        style={[styles.extraRunBtn, { backgroundColor: colors.primaryContainer }]}
                        onPress={() => handleExtraBallSelect(r, false)}
                      >
                        <Text style={[styles.extraRunText, { color: colors.primary }]}>{r}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              )}

              <View>
                <Text style={[styles.modalSectionTitle, { color: colors.textSecondary }]}>
                  {extraBallModal.type === 'noBall' ? 'Byes / Extras' : 'Additional Runs'}
                </Text>
                <View style={styles.extraRunsGrid}>
                  {[0, 1, 2, 3, 4].map((r) => (
                    <TouchableOpacity
                      key={`extra-${r}`}
                      style={[styles.extraRunBtn, { backgroundColor: colors.chipBg }]}
                      onPress={() => handleExtraBallSelect(0, false, r)}
                    >
                      <Text style={[styles.extraRunText, { color: colors.textPrimary }]}>{r}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              <TouchableOpacity
                style={[styles.extraWicketBtn, { backgroundColor: colors.danger }]}
                onPress={() => {
                  const extraType = extraBallModal.type;
                  setExtraBallModal({ visible: false, type: null });
                  setWicketModal({ ...INITIAL_WICKET_MODAL, visible: true, extra: extraType, step: 1 });
                }}
              >
                <Text style={styles.extraWicketBtnText}>
                  Wicket ({extraBallModal.type === 'noBall' ? 'Run Out / Retired' : 'Stumped / Run Out'})
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Wicket Details Bottom Sheet */}
      <Modal
        visible={wicketModal.visible}
        animationType="slide"
        transparent
        onRequestClose={resetWicketModal}
      >
        <View style={[styles.modalOverlay, { backgroundColor: colors.overlay }]}>
          <TouchableOpacity style={{ flex: 1 }} activeOpacity={1} onPress={resetWicketModal} />
          <View style={[styles.modalContent, { backgroundColor: colors.sheetBg, height: '72%' }]}>
            <View style={styles.grabberRow}>
              <View style={[styles.grabber, { backgroundColor: colors.border }]} />
            </View>
            <View style={[styles.modalHeader, { borderBottomColor: colors.hairline }]}>
              <View>
                <Text style={[styles.modalTitle, { color: colors.danger }]}>Wicket Details</Text>
                <Text style={[styles.modalTeamLabel, { color: colors.textSecondary }]}>
                  {wicketModal.step === 1
                    ? 'Select dismissal type'
                    : wicketModal.step === 2
                      ? 'Select fielder'
                      : 'Select out player'}
                </Text>
              </View>
              <TouchableOpacity onPress={resetWicketModal}>
                <Ionicons name="close" size={24} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            {wicketModal.step === 1 && (
              <View style={styles.wicketGrid}>
                {wicketTypes.map((type) => (
                  <TouchableOpacity
                    key={type}
                    style={[styles.wicketTypeBtn, { backgroundColor: colors.chipBg }]}
                    onPress={() => handleWicketSelect(type)}
                  >
                    <Text style={[styles.wicketTypeText, { color: colors.textPrimary }]}>
                      {type.replace(/([A-Z])/g, ' $1').replace(/^./, (s) => s.toUpperCase())}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}

            {wicketModal.step === 2 && (
              <FlatList
                data={getPlayersForRole('bowler')}
                keyExtractor={(item, index) => `${getPlayerId(item)}-${index}`}
                renderItem={({ item }) => (
                  <TouchableOpacity
                    style={[styles.playerItem, { borderBottomColor: colors.hairline }]}
                    onPress={() => handleFielderSelect(item)}
                  >
                    <Avatar uri={item.playerId?.userId?.avatar} name={item.nameSnapshot} size={38} />
                    <Text style={[styles.playerName, { color: colors.textPrimary, flex: 1 }]}>
                      {item.nameSnapshot}
                    </Text>
                    <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
                  </TouchableOpacity>
                )}
              />
            )}

            {wicketModal.step === 3 && (
              <View style={{ padding: 16, gap: 10 }}>
                <TouchableOpacity
                  style={[styles.outOptionBtn, { backgroundColor: colors.chipBg }]}
                  onPress={() => handleOutPlayerSelect('striker')}
                >
                  <Text style={[styles.playerName, { color: colors.textPrimary }]}>
                    Striker: {effectiveMatch?.current?.strikerName}
                  </Text>
                </TouchableOpacity>
                {effectiveMatch?.current?.nonStrikerId ? (
                  <TouchableOpacity
                    style={[styles.outOptionBtn, { backgroundColor: colors.chipBg }]}
                    onPress={() => handleOutPlayerSelect('nonStriker')}
                  >
                    <Text style={[styles.playerName, { color: colors.textPrimary }]}>
                      Non-Striker: {effectiveMatch?.current?.nonStrikerName}
                    </Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

function createStyles(colors, insets) {
  return StyleSheet.create({
    safeArea: {
      flex: 1,
    },
    centered: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: 32,
    },
    headerRight: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    scorersHeaderBtn: {
      width: 34,
      height: 34,
      alignItems: 'center',
      justifyContent: 'center',
      position: 'relative',
    },
    pendingDot: {
      position: 'absolute',
      top: 1,
      right: 0,
      minWidth: 16,
      height: 16,
      borderRadius: 8,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 3,
    },
    pendingDotText: {
      color: '#FFFFFF',
      fontSize: 9.5,
      fontWeight: '700',
    },
    modeSwitchPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 10,
      height: 30,
      borderRadius: 8,
      backgroundColor: colors.chipBg,
    },
    modeSwitchText: {
      fontSize: 12.5,
      fontWeight: '600',
    },
    previewStrip: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 14,
      paddingVertical: 8,
      gap: 10,
      borderBottomWidth: StyleSheet.hairlineWidth,
    },
    previewStripText: {
      flex: 1,
      fontSize: 12,
      lineHeight: 16,
      fontWeight: '500',
    },
    exitPreviewBtn: {
      paddingHorizontal: 10,
      paddingVertical: 4,
    },
    exitPreviewText: {
      fontSize: 13,
      fontWeight: '700',
    },
    scroll: {
      flex: 1,
    },

    // Reels Stream
    reelsScreen: {
      flex: 1,
      backgroundColor: '#000000',
    },
    reelsTopBar: {
      position: 'absolute',
      left: 16,
      right: 16,
      zIndex: 10,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    reelsTopTitle: {
      color: '#FFFFFF',
      fontSize: 22,
      fontWeight: '700',
    },
    reelsTopRefresh: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: 'rgba(255,255,255,0.14)',
      alignItems: 'center',
      justifyContent: 'center',
    },
    reelsCenter: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    reelSlide: {
      width: '100%',
      backgroundColor: '#0B0D11',
      justifyContent: 'center',
      position: 'relative',
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: '#262626',
    },
    reelStageCenter: {
      alignItems: 'center',
      paddingHorizontal: 28,
      paddingBottom: 64,
    },
    reelStatusPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 12,
      paddingVertical: 5,
      borderRadius: 14,
      backgroundColor: 'rgba(255,255,255,0.1)',
      marginBottom: 16,
    },
    reelLiveDot: {
      width: 7,
      height: 7,
      borderRadius: 3.5,
    },
    reelStatusText: {
      color: '#FFFFFF',
      fontSize: 11.5,
      fontWeight: '700',
    },
    reelFormatDivider: {
      color: 'rgba(255,255,255,0.5)',
    },
    reelFormatText: {
      color: 'rgba(255,255,255,0.85)',
      fontSize: 11.5,
      fontWeight: '600',
    },
    reelMatchup: {
      color: '#FFFFFF',
      fontSize: 22,
      fontWeight: '700',
      textAlign: 'center',
      marginBottom: 14,
    },
    reelBigScore: {
      color: '#FFFFFF',
      fontSize: 52,
      fontWeight: '800',
      letterSpacing: -1,
    },
    reelOvers: {
      color: 'rgba(255,255,255,0.78)',
      fontSize: 15,
      fontWeight: '600',
      marginTop: 4,
    },
    reelBallsRow: {
      flexDirection: 'row',
      gap: 8,
      marginTop: 18,
    },
    reelBallChip: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: 'rgba(255,255,255,0.16)',
      alignItems: 'center',
      justifyContent: 'center',
    },
    reelBallText: {
      color: '#FFFFFF',
      fontSize: 12.5,
      fontWeight: '700',
    },
    reelActionRail: {
      position: 'absolute',
      right: 12,
      bottom: 22,
      alignItems: 'center',
      gap: 16,
      zIndex: 5,
    },
    railBtn: {
      alignItems: 'center',
      gap: 3,
    },
    railCount: {
      color: '#FFFFFF',
      fontSize: 12,
      fontWeight: '600',
    },
    railScoreTrigger: {
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: '#0095F6',
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 4,
    },
    reelBottomLeft: {
      position: 'absolute',
      left: 14,
      right: 76,
      bottom: 20,
      gap: 8,
    },
    reelHostRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    reelHostHandle: {
      color: '#FFFFFF',
      fontSize: 14,
      fontWeight: '700',
    },
    reelIdTag: {
      paddingHorizontal: 8,
      paddingVertical: 2,
      borderRadius: 6,
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.35)',
    },
    reelIdTagText: {
      color: '#FFFFFF',
      fontSize: 11,
      fontWeight: '600',
    },
    reelCaption: {
      color: 'rgba(255,255,255,0.88)',
      fontSize: 13.5,
      lineHeight: 18,
    },
    reelOpenCta: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      gap: 4,
      paddingHorizontal: 12,
      height: 32,
      borderRadius: 8,
      backgroundColor: 'rgba(255,255,255,0.16)',
    },
    reelOpenCtaText: {
      color: '#FFFFFF',
      fontSize: 12.5,
      fontWeight: '600',
    },
    reelEmptyTitle: {
      color: '#FFFFFF',
      fontSize: 18,
      fontWeight: '700',
      marginTop: 14,
    },
    reelEmptySub: {
      color: 'rgba(255,255,255,0.65)',
      fontSize: 13.5,
      textAlign: 'center',
      marginTop: 6,
    },

    // Bottom sheets
    modalOverlay: {
      flex: 1,
      justifyContent: 'flex-end',
    },
    modalContent: {
      height: '72%',
      borderTopLeftRadius: 16,
      borderTopRightRadius: 16,
      paddingBottom: Math.max(insets.bottom, 16),
    },
    grabberRow: {
      alignItems: 'center',
      paddingVertical: 10,
    },
    grabber: {
      width: 36,
      height: 4,
      borderRadius: 2,
    },
    modalHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: 16,
      paddingBottom: 12,
      borderBottomWidth: StyleSheet.hairlineWidth,
    },
    modalTitle: {
      fontSize: 16,
      fontWeight: '700',
    },
    modalTeamLabel: {
      fontSize: 12.5,
      marginTop: 2,
    },
    playerItem: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 16,
      paddingVertical: 12,
      borderBottomWidth: StyleSheet.hairlineWidth,
      gap: 12,
    },
    playerName: {
      fontSize: 14.5,
      fontWeight: '600',
    },
    emptyContainer: {
      alignItems: 'center',
      paddingTop: 40,
    },
    emptyText: {
      fontSize: 14,
    },
    modalSectionTitle: {
      fontSize: 13,
      fontWeight: '600',
      marginBottom: 10,
    },
    extraRunsGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 10,
    },
    extraRunBtn: {
      width: '30.5%',
      height: 52,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
    },
    extraRunText: {
      fontSize: 17,
      fontWeight: '700',
    },
    extraWicketBtn: {
      height: 46,
      borderRadius: 8,
      alignItems: 'center',
      justifyContent: 'center',
    },
    extraWicketBtnText: {
      color: '#FFFFFF',
      fontSize: 14,
      fontWeight: '700',
    },
    wicketGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      padding: 16,
      gap: 10,
    },
    wicketTypeBtn: {
      width: '48%',
      height: 48,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
    },
    wicketTypeText: {
      fontSize: 14,
      fontWeight: '600',
    },
    outOptionBtn: {
      padding: 16,
      borderRadius: 10,
    },
  });
}

export default LiveMatchScreen;
