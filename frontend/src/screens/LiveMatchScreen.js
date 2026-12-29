import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  StatusBar,
  Animated,
  TouchableOpacity,
  ActivityIndicator,
  FlatList,
  Modal,
  RefreshControl,
  Share,
  Platform,
  TextInput,
  KeyboardAvoidingView,
} from 'react-native';
import NetInfo from '@react-native-community/netinfo';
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
  undoBallThunk,
  replacePlayerThunk,
  startMatchThunk,
  requestScorerThunk,
  scorerResponseThunk,
  resetMatch,
  selectCurrentMatch,
  selectIsLoading,
  selectMatchError,
  selectMatchFetchStatus,
  setCurrentPlayersThunk,
  takeBreakThunk,
  startSecondInningsThunk,
} from '~/store/matchSlice';
import { selectIsLoggedIn } from '~/store/authSlice';
import { matchApi, playerApi } from '~/services/api';
import { SCREENS } from '~/constants';
import Header from '~/components/Header';
import Avatar from '~/components/Avatar';
import NotificationIcon from '~/components/NotificationIcon';
import CommentsSheetModal from '~/components/CommentsSheetModal';
import MatchOptionsSheetModal from '~/components/MatchOptionsSheetModal';
import ScorersSheetModal from '~/components/ScorersSheetModal';
import ReportModal from '~/components/ReportModal';
import ResponsiveShell from '~/components/ResponsiveShell';
import { ErrorState, EmptyState, RestrictedState } from '~/components/StateViews';
import { showToast } from '~/components/Toast';
import { showAlert, showConfirm } from '~/utils/dialog';
import { formatOvers, formatCompactCount, toHandle } from '~/utils/helpers';
import { triggerLightHaptic } from '~/utils/haptics';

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

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

const getPlayerObjectId = (player) => {
  const raw = player?.playerId?._id || player?.playerId || null;
  if (!raw) return null;
  const str = raw.toString();
  return OBJECT_ID_REGEX.test(str) ? str : null;
};

/**
 * LiveMatchScreen
 * - Tab 4 (`LiveTab`, no route matchId): Vertical full-screen Reels-style live match stream
 *   with right-side action rail and 1-tap transition into full Scoring/Spectator view.
 * - Stack detail (`LiveMatch`, with matchId): Real-time Scoring Center, Scorer Requests
 *   management, and Spectator Scoreboard.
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
  const matchError = useSelector(selectMatchError);
  const matchFetchStatus = useSelector(selectMatchFetchStatus);
  const currentUser = useSelector((state) => state.auth.user);
  const isLoggedIn = useSelector(selectIsLoggedIn);

  const matchId =
    route.params?.matchId ||
    (isFocused && route.name === SCREENS.LIVE_MATCH ? currentMatch?.matchId : null);

  // Offline detection for ScoringView undo/sync controls
  const [isOffline, setIsOffline] = useState(() => {
    if (
      Platform.OS === 'web' &&
      typeof navigator !== 'undefined' &&
      typeof navigator.onLine === 'boolean'
    ) {
      return !navigator.onLine;
    }
    return false;
  });

  // Tab 4 Reels stream state
  const [reelsMatches, setReelsMatches] = useState([]);
  const [reelsLoading, setReelsLoading] = useState(false);
  const [reelsRefreshing, setReelsRefreshing] = useState(false);
  const [reelsError, setReelsError] = useState(null);
  const [viewportHeight, setViewportHeight] = useState(640);
  const [commentMatch, setCommentMatch] = useState(null);
  const [optionsMatch, setOptionsMatch] = useState(null);
  const [reportModalVisible, setReportModalVisible] = useState(false);

  // Scorers management & request states
  const [scorersSheetVisible, setScorersSheetVisible] = useState(false);
  const [respondingUserId, setRespondingUserId] = useState(null);
  const [requestingScorer, setRequestingScorer] = useState(false);

  const [viewMode, setViewMode] = useState('spectator');
  const [lastPressed, setLastPressed] = useState(null);
  const [replacingPlayer, setReplacingPlayer] = useState(null);
  const [showSquadReplace, setShowSquadReplace] = useState(false);
  const [replaceTarget, setReplaceTarget] = useState(null);
  const [replaceSearchQuery, setReplaceSearchQuery] = useState('');
  const [replaceSearchResults, setReplaceSearchResults] = useState([]);
  const [searchingPlayers, setSearchingPlayers] = useState(false);
  const [replaceSearchError, setReplaceSearchError] = useState(null);
  const [replaceGuestName, setReplaceGuestName] = useState('');
  const [replacingSquad, setReplacingSquad] = useState(false);
  const [invitingUserId, setInvitingUserId] = useState(null);
  const replaceSearchTimerRef = useRef(null);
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
  const linkColor = colors.textLink || colors.primary;
  const dangerTextColor = colors.dangerText || colors.danger;
  const badgeDangerBg = colors.badgeDangerBg || colors.danger;

  useEffect(() => {
    let mounted = true;
    let unsubscribeNetInfo = null;

    try {
      if (NetInfo && typeof NetInfo.addEventListener === 'function') {
        unsubscribeNetInfo = NetInfo.addEventListener((state) => {
          if (!mounted || !state) return;
          if (state.isConnected === false) {
            setIsOffline(true);
          } else if (state.isConnected === true) {
            setIsOffline(false);
          }
        });
      }
    } catch (err) {
      console.warn('[LiveMatchScreen] NetInfo listener unavailable:', err?.message);
    }

    const handleOnline = () => {
      if (mounted) setIsOffline(false);
    };
    const handleOffline = () => {
      if (mounted) setIsOffline(true);
    };

    if (
      Platform.OS === 'web' &&
      typeof window !== 'undefined' &&
      typeof window.addEventListener === 'function'
    ) {
      window.addEventListener('online', handleOnline);
      window.addEventListener('offline', handleOffline);
    }

    return () => {
      mounted = false;
      if (typeof unsubscribeNetInfo === 'function') {
        unsubscribeNetInfo();
      }
      if (
        Platform.OS === 'web' &&
        typeof window !== 'undefined' &&
        typeof window.removeEventListener === 'function'
      ) {
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('offline', handleOffline);
      }
      if (replaceSearchTimerRef.current) {
        clearTimeout(replaceSearchTimerRef.current);
        replaceSearchTimerRef.current = null;
      }
    };
  }, []);

  const handleGoBack = useCallback(() => {
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.navigate(SCREENS.HOME);
    }
  }, [navigation]);

  const handleMatchDeleted = useCallback(() => {
    showAlert({
      title: 'Match Deleted',
      message: 'This match has been deleted.',
      okText: 'OK',
      onOk: () => {
        dispatch(resetMatch());
        if (navigation.canGoBack()) {
          navigation.goBack();
        } else {
          navigation.navigate(SCREENS.HOME);
        }
      },
    });
  }, [dispatch, navigation]);

  useSocket(matchId, { onMatchDeleted: handleMatchDeleted });

  useEffect(() => {
    const useNative = Platform.OS !== 'web';
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(blinkAnim, { toValue: 0.25, duration: 650, useNativeDriver: useNative }),
        Animated.timing(blinkAnim, { toValue: 1, duration: 650, useNativeDriver: useNative }),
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
    setReelsError(null);
    try {
      const res = await matchApi.getMatches({ limit: 25 });
      const data = res?.data || res;
      const list = data?.matches || (Array.isArray(data) ? data : []);
      const priority = { live: 0, break: 1, waiting: 2, completed: 3 };
      const sorted = [...list].sort((a, b) => (priority[a.status] ?? 4) - (priority[b.status] ?? 4));
      setReelsMatches(sorted);
    } catch (err) {
      console.warn('[LiveReels] Failed to fetch matches:', err?.message);
      const message = err?.message || 'Unable to load live matches right now.';
      if (isRefresh) {
        setReelsError(message);
        showToast(message, 'error');
      } else {
        setReelsMatches([]);
        setReelsError(message);
      }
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

  // Role detection for live match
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

  const pendingRequestsCount = (currentMatch?.scorerRequests || []).filter(
    (r) => r.status === 'pending'
  ).length;

  useEffect(() => {
    setViewMode(canScore ? 'scoring' : 'spectator');
  }, [canScore]);

  useEffect(() => {
    setLastPromptedOver(-1);
  }, [matchId, currentMatch?.innings]);

  const resetWicketModal = () => setWicketModal(INITIAL_WICKET_MODAL);

  const getPlayerId = (player) => {
    if (!player) return '';
    return (player.playerId?._id || player.playerId)?.toString() || player.nameSnapshot || '';
  };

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

  const getPlayersForRole = (role) => {
    if (!currentMatch?.teams || currentMatch.teams.length < 2) return [];
    const battingTeamIdx = getBattingTeamIdx();
    const bowlingTeamIdx = battingTeamIdx === 0 ? 1 : 0;
    const teamIdx = role === 'bowler' ? bowlingTeamIdx : battingTeamIdx;
    return currentMatch.teams[teamIdx]?.players || [];
  };

  const getTeamNameForRole = (role) => {
    if (!currentMatch?.teams || currentMatch.teams.length < 2) return '';
    const battingTeamIdx = getBattingTeamIdx();
    const bowlingTeamIdx = battingTeamIdx === 0 ? 1 : 0;
    const teamIdx = role === 'bowler' ? bowlingTeamIdx : battingTeamIdx;
    return currentMatch.teams[teamIdx]?.name || '';
  };

  const battingPlayersCount = getPlayersForRole('striker').length;
  const maxAllowedWickets = Math.max(
    1,
    Math.min(currentMatch?.maxPlayers || 11, battingPlayersCount || currentMatch?.maxPlayers || 11) - 1
  );
  const isAllOut = (currentMatch?.score?.wickets || 0) >= maxAllowedWickets;
  const needsNonStriker =
    battingPlayersCount >= 2 && !isAllOut && !currentMatch?.current?.nonStrikerId;

  useEffect(() => {
    if (viewMode === 'scoring' && currentMatch?.status === 'live') {
      const legalBalls = currentMatch?.computed?.legalBalls || 0;
      const totalOvers = currentMatch?.overs || 20;

      if (!currentMatch?.current?.strikerId && !actionModal.visible && replacingPlayer?.role !== 'striker') {
        setActionModal({
          visible: true,
          type: 'striker',
          title: 'Wicket Fallen',
          message: 'Select the next batter to continue the innings.',
          icon: 'account-alert',
          color: badgeDangerBg,
        });
      } else if (needsNonStriker && !actionModal.visible && replacingPlayer?.role !== 'nonStriker') {
        setActionModal({
          visible: true,
          type: 'nonStriker',
          title: 'Batter Needed',
          message: 'Select the replacement non-striker to continue.',
          icon: 'account-alert',
          color: badgeDangerBg,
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
            color: linkColor,
          });
        }
      }
    } else if (actionModal.visible && currentMatch?.status !== 'live') {
      setActionModal((prev) => ({ ...prev, visible: false }));
    }
  }, [
    currentMatch?.current?.strikerId,
    currentMatch?.current?.nonStrikerId,
    currentMatch?.computed?.legalBalls,
    currentMatch?.score?.wickets,
    viewMode,
    currentMatch?.status,
    needsNonStriker,
  ]);

  const isCurrentPlayer = (player, role) => {
    const pid = getPlayerId(player);
    const cur = currentMatch?.current;
    if (role === 'striker') return pid === cur?.strikerId;
    if (role === 'nonStriker') return pid === cur?.nonStrikerId;
    if (role === 'bowler') return pid === cur?.bowlerId;
    return false;
  };

  const isOnField = (player) => {
    const pid = getPlayerId(player);
    const cur = currentMatch?.current;
    return pid === cur?.strikerId || pid === cur?.nonStrikerId || pid === cur?.bowlerId;
  };

  const handleAddBall = async (ballData) => {
    if (!matchId) return false;
    if (currentMatch?.status === 'live') {
      if (!currentMatch?.current?.strikerId) {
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

    try {
      setLastPressed(label);
      await dispatch(addBallThunk({ matchId, payload: ballData })).unwrap();
      return true;
    } catch (err) {
      showAlert('Error', getActionErrorMessage(err, 'Failed to record ball'));
      return false;
    }
  };

  const canUndo =
    Boolean(
      currentMatch?.balls?.some((b) => (b.innings || 1) === (currentMatch?.innings || 1))
    ) && !currentMatch?.finalizedAt;

  const handleUndoBall = useCallback(() => {
    if (!matchId || !canUndo || isOffline) return;
    showConfirm({
      title: 'Undo Last Ball',
      message: 'Revert the last recorded delivery in this innings?',
      destructive: true,
      confirmText: 'Undo Ball',
      onConfirm: async () => {
        try {
          await dispatch(undoBallThunk(matchId)).unwrap();
          showToast('Last ball undone', 'info');
        } catch (err) {
          showToast(getActionErrorMessage(err, 'Failed to undo ball'), 'error');
        }
      },
    });
  }, [matchId, canUndo, isOffline, dispatch]);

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
      role === 'striker' ? currentMatch?.current?.strikerId : currentMatch?.current?.nonStrikerId;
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
    if (!matchId) return;
    try {
      await dispatch(startMatchThunk(matchId)).unwrap();
    } catch (err) {
      showAlert('Error', getActionErrorMessage(err, 'Failed to start match'));
    }
  };

  const closePlayerPicker = useCallback(() => {
    setReplacingPlayer(null);
    setShowSquadReplace(false);
    setReplaceTarget(null);
    setReplaceSearchQuery('');
    setReplaceSearchResults([]);
    setReplaceSearchError(null);
    setReplaceGuestName('');
    setInvitingUserId(null);
    setReplacingSquad(false);
    if (replaceSearchTimerRef.current) {
      clearTimeout(replaceSearchTimerRef.current);
      replaceSearchTimerRef.current = null;
    }
  }, []);

  const handleOpenSquadReplace = () => {
    const teamPlayers = getPlayersForRole(replacingPlayer?.role);
    const activePlayer =
      teamPlayers.find((p) => getPlayerId(p) === replacingPlayer?.id) ||
      teamPlayers.find((p) => isCurrentPlayer(p, replacingPlayer?.role)) ||
      teamPlayers[0] ||
      null;
    setReplaceTarget(activePlayer);
    setReplaceSearchQuery('');
    setReplaceSearchResults([]);
    setReplaceSearchError(null);
    setReplaceGuestName('');
    setShowSquadReplace(true);
  };

  const handleReplaceSearchChange = (query) => {
    setReplaceSearchQuery(query);
    setReplaceSearchError(null);
    if (replaceSearchTimerRef.current) {
      clearTimeout(replaceSearchTimerRef.current);
      replaceSearchTimerRef.current = null;
    }
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setReplaceSearchResults([]);
      setSearchingPlayers(false);
      return;
    }
    setSearchingPlayers(true);
    replaceSearchTimerRef.current = setTimeout(async () => {
      try {
        const res = await playerApi.searchPlayers(trimmed);
        const list = res?.data || (Array.isArray(res) ? res : []);
        setReplaceSearchResults(Array.isArray(list) ? list : []);
      } catch (err) {
        setReplaceSearchResults([]);
        setReplaceSearchError(err?.message || 'Could not search players');
      } finally {
        setSearchingPlayers(false);
      }
    }, 280);
  };

  const handleConfirmSquadReplace = async ({ newPlayerId = null, newName = '' }) => {
    const trimmedName = (newName || '').trim();
    if (!matchId || !replaceTarget) {
      showAlert('Select player', 'Choose which squad player you want to replace.');
      return;
    }
    if (!trimmedName) {
      showAlert('Name required', 'Enter a replacement player name or select one from search.');
      return;
    }

    const oldPlayerId = getPlayerObjectId(replaceTarget);
    const oldPlayerName = replaceTarget?.nameSnapshot || '';
    const validNewPlayerId =
      newPlayerId && OBJECT_ID_REGEX.test(String(newPlayerId)) ? String(newPlayerId) : null;

    setReplacingSquad(true);
    try {
      await dispatch(
        replacePlayerThunk({
          matchId,
          payload: {
            oldPlayerId,
            oldPlayerName,
            newPlayerId: validNewPlayerId,
            newName: trimmedName,
          },
        })
      ).unwrap();
      showToast(`${oldPlayerName || 'Player'} replaced with ${trimmedName}`, 'success');
      setShowSquadReplace(false);
      setReplaceTarget(null);
      setReplaceSearchQuery('');
      setReplaceSearchResults([]);
      setReplaceSearchError(null);
      setReplaceGuestName('');
    } catch (err) {
      showAlert('Error', getActionErrorMessage(err, 'Failed to replace squad player'));
    } finally {
      setReplacingSquad(false);
    }
  };

  const handleInvitePlayerFromPicker = async (player) => {
    if (!matchId || !player) return;
    if (!isLoggedIn) {
      showAlert('Sign in required', 'Sign in on the Profile tab to invite players.');
      return;
    }
    const targetUserId = player.userId?._id || player.userId || player._id;
    const displayName = (player.displayName || player.userId?.name || player.name || '').trim();
    if (!targetUserId || !OBJECT_ID_REGEX.test(String(targetUserId))) {
      showToast('Invalid player account', 'error');
      return;
    }
    setInvitingUserId(String(targetUserId));
    try {
      await matchApi.invitePlayer(matchId, {
        userId: String(targetUserId),
        name: displayName || 'Player',
      });
      showToast(`Invitation sent to ${displayName || 'player'}`, 'success');
    } catch (err) {
      showToast(err?.message || 'Could not invite player', 'error');
    } finally {
      setInvitingUserId(null);
    }
  };

  const handleReplace = async (player) => {
    if (!matchId || !replacingPlayer) return;
    const playerId = getPlayerId(player);
    try {
      await dispatch(
        setCurrentPlayersThunk({
          matchId,
          payload: { role: replacingPlayer.role, playerId },
        })
      ).unwrap();
      closePlayerPicker();
    } catch (err) {
      showAlert('Error', getActionErrorMessage(err, 'Failed to set player'));
    }
  };

  const handleTakeBreak = async () => {
    if (!matchId) return;
    try {
      await dispatch(takeBreakThunk(matchId)).unwrap();
    } catch (err) {
      showAlert('Error', getActionErrorMessage(err, 'Failed to update break'));
    }
  };

  const handleStartSecondInnings = async () => {
    if (!matchId) return;
    try {
      await dispatch(startSecondInningsThunk(matchId)).unwrap();
    } catch (err) {
      showAlert('Error', getActionErrorMessage(err, 'Failed to start second innings'));
    }
  };

  const handleRequestScorer = async (targetMatch = currentMatch) => {
    const targetId = targetMatch?.matchId || matchId;
    if (!targetId) return;
    if (!isLoggedIn) {
      showAlert('Sign in required', 'Sign in on the Profile tab to request scorer access.');
      return;
    }
    setRequestingScorer(true);
    try {
      await dispatch(requestScorerThunk(targetId)).unwrap();
      showToast('Scorer request sent to the match host', 'success');
      if (targetId === matchId) {
        dispatch(fetchMatchThunk(targetId));
      }
    } catch (err) {
      showAlert('Error', getActionErrorMessage(err, 'Could not request scorer access'));
    } finally {
      setRequestingScorer(false);
    }
  };

  const handleRespondScorerRequest = async (userId, status) => {
    if (!matchId || !userId) return;
    setRespondingUserId(userId);
    try {
      await dispatch(
        scorerResponseThunk({ matchId, payload: { userId, status } })
      ).unwrap();
    } catch (err) {
      showAlert('Error', getActionErrorMessage(err, 'Could not update scorer request'));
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

  const handleReelsBlocked = useCallback((blockedUserId) => {
    if (!blockedUserId) return;
    const blockedStr = blockedUserId.toString();
    setReelsMatches((prev) =>
      prev.filter((m) => (m.createdByUserId?._id || m.createdByUserId)?.toString() !== blockedStr)
    );
    setOptionsMatch(null);
  }, []);

  const handleReelsShare = useCallback(async (item) => {
    const teamA = item.teams?.[0]?.name || 'Team A';
    const teamB = item.teams?.[1]?.name || 'Team B';
    const runs = item.score?.runs ?? 0;
    const wickets = item.score?.wickets ?? 0;
    const oversStr = `${item.score?.overs ?? 0}.${item.score?.balls ?? 0}`;
    const shareMessage = `${teamA} vs ${teamB} (${runs}/${wickets} in ${oversStr} Ov) — ${item.matchId}`;

    if (Platform.OS === 'web') {
      const origin =
        typeof window !== 'undefined' && window.location?.origin ? window.location.origin : '';
      const matchUrl = origin ? `${origin}/match/${item.matchId}` : shareMessage;
      try {
        if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
          await navigator.share({
            title: `${teamA} vs ${teamB}`,
            text: shareMessage,
            url: matchUrl,
          });
          return;
        }
      } catch (err) {
        if (err?.name === 'AbortError') return;
      }

      try {
        if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(matchUrl);
          showToast('Match link copied', 'success');
          return;
        }
      } catch (err) {
        // Fallback below
      }
      showToast('Copy link unavailable in this browser', 'info');
      return;
    }

    Share.share({ message: shareMessage }).catch(() => {});
  }, []);

  const handleReelsLike = async (match) => {
    if (!isLoggedIn) {
      showAlert('Sign in required', 'Sign in on the Profile tab to like matches.');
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
      showAlert('Sign in required', 'Sign in on the Profile tab to save matches.');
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
  if (!matchId) {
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

        <View style={[styles.reelsTopBarWrap, { top: insets.top + 8 }]} pointerEvents="box-none">
          <View style={styles.reelsTopBar}>
            <Text style={styles.reelsTopTitle}>Live</Text>
            <TouchableOpacity
              style={styles.reelsTopRefresh}
              onPress={() => fetchLiveMatches(true)}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityRole="button"
              accessibilityLabel="Refresh live matches"
            >
              <Ionicons name="refresh" size={20} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        </View>

        {reelsLoading && reelsMatches.length === 0 ? (
          <View style={styles.reelsCenter}>
            <ActivityIndicator size="small" color="#FFFFFF" />
          </View>
        ) : reelsError && reelsMatches.length === 0 ? (
          <View style={styles.reelsCenterPadded}>
            <View
              style={[
                styles.reelsErrorCard,
                { backgroundColor: colors.background, borderColor: colors.hairline },
              ]}
            >
              <ErrorState
                title="Couldn't load live matches"
                message={reelsError}
                retryLabel="Retry"
                onRetry={() => fetchLiveMatches(false)}
              />
            </View>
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
                              String(b).toUpperCase() === 'W' && { backgroundColor: badgeDangerBg },
                            ]}
                          >
                            <Text style={styles.reelBallText}>{String(b)}</Text>
                          </View>
                        ))}
                      </View>
                    )}
                  </View>

                  <View style={styles.reelActionRail}>
                    <TouchableOpacity
                      style={styles.railBtn}
                      onPress={() => handleReelsLike(item)}
                      accessibilityRole="button"
                      accessibilityLabel={social.isLiked ? 'Unlike match' : 'Like match'}
                      accessibilityState={{ selected: Boolean(social.isLiked) }}
                    >
                      <Ionicons
                        name={social.isLiked ? 'heart' : 'heart-outline'}
                        size={28}
                        color={social.isLiked ? '#ED4956' : '#FFFFFF'}
                      />
                      <Text style={styles.railCount}>
                        {formatCompactCount(social.likesCount ?? 0)}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.railBtn}
                      onPress={() => setCommentMatch(item)}
                      accessibilityRole="button"
                      accessibilityLabel="Open comments"
                    >
                      <Ionicons name="chatbubble-outline" size={26} color="#FFFFFF" />
                      <Text style={styles.railCount}>
                        {formatCompactCount(social.commentsCount ?? 0)}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.railBtn}
                      onPress={() => handleReelsBookmark(item)}
                      accessibilityRole="button"
                      accessibilityLabel={social.isBookmarked ? 'Remove saved match' : 'Save match'}
                      accessibilityState={{ selected: Boolean(social.isBookmarked) }}
                    >
                      <Ionicons
                        name={social.isBookmarked ? 'bookmark' : 'bookmark-outline'}
                        size={26}
                        color="#FFFFFF"
                      />
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.railBtn}
                      onPress={() => handleReelsShare(item)}
                      accessibilityRole="button"
                      accessibilityLabel="Share match"
                    >
                      <Ionicons name="paper-plane-outline" size={25} color="#FFFFFF" />
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.railBtn}
                      onPress={() => setOptionsMatch(item)}
                      accessibilityRole="button"
                      accessibilityLabel="More match options"
                    >
                      <Ionicons name="ellipsis-horizontal" size={22} color="#FFFFFF" />
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.railScoreTrigger}
                      onPress={() =>
                        navigation.navigate(SCREENS.LIVE_MATCH, { matchId: item.matchId })
                      }
                      accessibilityRole="button"
                      accessibilityLabel={
                        isItemOwner || isItemScorer ? 'Open scoring controls' : 'Open full scoreboard'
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
                      accessibilityRole="button"
                      accessibilityLabel={`View host profile ${hostName}`}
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
                      accessibilityRole="button"
                      accessibilityLabel={
                        isItemOwner || isItemScorer ? 'Open scoring controls' : 'Open full scoreboard'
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
              <View style={[styles.reelsEmptyWrap, { height: viewportHeight }]}>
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
          onBlocked={handleReelsBlocked}
        />
      </View>
    );
  }

  // ─── MATCH DETAIL VIEW (Scoring Center / Live Scoreboard) ──────────────────
  const isInitialMatchLoading =
    (isLoading || matchFetchStatus === 'loading' || (matchFetchStatus === 'idle' && !matchError)) &&
    !currentMatch;

  if (isInitialMatchLoading) {
    return (
      <View style={[styles.safeArea, { backgroundColor: colors.background }]}>
        <Header title="Loading Match" showBack onBack={handleGoBack} />
        <ResponsiveShell maxWidth={680}>
          <View style={styles.centered}>
            <ActivityIndicator size="small" color={colors.textSecondary} />
          </View>
        </ResponsiveShell>
      </View>
    );
  }

  if (!currentMatch) {
    const errStatus =
      matchError && typeof matchError === 'object' ? matchError.status : null;
    const errMessage =
      typeof matchError === 'string' ? matchError : matchError?.message || null;

    if (errStatus === 401) {
      return (
        <View style={[styles.safeArea, { backgroundColor: colors.background }]}>
          <Header title="Sign In Required" showBack onBack={handleGoBack} />
          <ResponsiveShell maxWidth={680}>
            <View style={styles.centered}>
              <RestrictedState
                icon="lock-closed-outline"
                title="Sign in required"
                message="This is a private match. Sign in to verify access."
                actionLabel="Go to Profile"
                onAction={() => navigation.navigate(SCREENS.PROFILE)}
              />
            </View>
          </ResponsiveShell>
        </View>
      );
    }

    if (errStatus === 403) {
      return (
        <View style={[styles.safeArea, { backgroundColor: colors.background }]}>
          <Header title="Private Match" showBack onBack={handleGoBack} />
          <ResponsiveShell maxWidth={680}>
            <View style={styles.centered}>
              <RestrictedState
                icon="shield-outline"
                title="Private match"
                message="Only invited players, approved scorers, and the host can view this match."
                actionLabel="Go Back"
                onAction={handleGoBack}
              />
            </View>
          </ResponsiveShell>
        </View>
      );
    }

    if (matchError && errStatus !== 404) {
      return (
        <View style={[styles.safeArea, { backgroundColor: colors.background }]}>
          <Header title="Unable to Load Match" showBack onBack={handleGoBack} />
          <ResponsiveShell maxWidth={680}>
            <View style={styles.centered}>
              <ErrorState
                title="Couldn't load match"
                message={
                  errMessage ||
                  'Something went wrong while loading this match. Please try again.'
                }
                retryLabel="Retry"
                onRetry={() => dispatch(fetchMatchThunk(matchId))}
              />
            </View>
          </ResponsiveShell>
        </View>
      );
    }

    return (
      <View style={[styles.safeArea, { backgroundColor: colors.background }]}>
        <Header title="Match Not Found" showBack onBack={handleGoBack} />
        <ResponsiveShell maxWidth={680}>
          <View style={styles.centered}>
            <EmptyState
              icon="alert-circle-outline"
              title="Match not found"
              message="This match may have been deleted."
              actionLabel="Go Back"
              onAction={handleGoBack}
            />
          </View>
        </ResponsiveShell>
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
        title={viewMode === 'scoring' ? 'Scoring Center' : 'Live Scoreboard'}
        showBack
        onBack={handleGoBack}
        rightComponent={
          <View style={styles.headerRight}>
            {canScore && (
              <>
                <TouchableOpacity
                  onPress={() => setScorersSheetVisible(true)}
                  style={styles.scorersHeaderBtn}
                  accessibilityRole="button"
                  accessibilityLabel="Scorers and requests"
                >
                  <Ionicons name="people-outline" size={20} color={colors.textPrimary} />
                  {pendingRequestsCount > 0 && (
                    <View style={[styles.pendingDot, { backgroundColor: badgeDangerBg }]}>
                      <Text style={styles.pendingDotText}>{pendingRequestsCount}</Text>
                    </View>
                  )}
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setViewMode((v) => (v === 'scoring' ? 'spectator' : 'scoring'))}
                  style={styles.modeSwitchPill}
                  accessibilityRole="button"
                  accessibilityLabel={
                    viewMode === 'scoring' ? 'Switch to spectator view' : 'Switch to scoring view'
                  }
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
            )}
            {!isCreator && (
              <TouchableOpacity
                onPress={() => {
                  if (!isLoggedIn) {
                    showAlert('Sign in required', 'Sign in on the Profile tab to report this match.');
                    return;
                  }
                  setReportModalVisible(true);
                }}
                style={styles.scorersHeaderBtn}
                accessibilityRole="button"
                accessibilityLabel="Report match"
              >
                <Ionicons name="flag-outline" size={19} color={colors.textPrimary} />
              </TouchableOpacity>
            )}
            <NotificationIcon />
          </View>
        }
      />

      <ResponsiveShell maxWidth={680}>
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 24) }}
          showsVerticalScrollIndicator={false}
        >
          {viewMode === 'scoring' ? (
            <ScoringView
              currentMatch={currentMatch}
              score={score}
              currentOver={currentOver}
              lastPressed={lastPressed}
              isLoading={isLoading}
              isCreator={isCreator}
              pendingRequestsCount={pendingRequestsCount}
              onAddBall={handleAddBall}
              onUndoBall={handleUndoBall}
              canUndo={canUndo}
              isOffline={isOffline}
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
              currentMatch={currentMatch}
              score={score}
              currentOver={currentOver}
              target={target}
              colors={colors}
              spacing={spacing}
              borderRadius={borderRadius}
              isDark={isDark}
              blinkAnim={blinkAnim}
              canScore={canScore}
              hasRequestedScorer={hasRequestedScorer}
              requestingScorer={requestingScorer}
              onRequestScorer={() => handleRequestScorer(currentMatch)}
            />
          )}
        </ScrollView>
      </ResponsiveShell>

      {/* Scorers & Requests Sheet */}
      <ScorersSheetModal
        visible={scorersSheetVisible}
        match={currentMatch}
        isCreator={isCreator}
        respondingUserId={respondingUserId}
        onClose={() => setScorersSheetVisible(false)}
        onRespondRequest={handleRespondScorerRequest}
      />

      {/* Report / Block Host Sheet */}
      <ReportModal
        visible={reportModalVisible}
        onClose={() => setReportModalVisible(false)}
        targetType="match"
        targetId={currentMatch?.matchId || matchId}
        targetUserId={creatorId || undefined}
        targetUserName={currentMatch?.createdByUserId?.name || 'match host'}
        onSubmitted={(res) => {
          setReportModalVisible(false);
          if (res?.blocked) {
            handleGoBack();
          }
        }}
      />

      {/* Player Picker Bottom Sheet */}
      <Modal
        visible={!!replacingPlayer}
        animationType="slide"
        transparent
        onRequestClose={closePlayerPicker}
        accessibilityViewIsModal
      >
        <KeyboardAvoidingView
          style={[styles.modalOverlay, { backgroundColor: colors.overlay }]}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <TouchableOpacity
            style={{ flex: 1 }}
            activeOpacity={1}
            onPress={closePlayerPicker}
            accessibilityRole="button"
            accessibilityLabel="Dismiss player picker"
          />
          <View style={[styles.modalContent, { backgroundColor: colors.sheetBg }]}>
            <View style={styles.grabberRow}>
              <View style={[styles.grabber, { backgroundColor: colors.border }]} />
            </View>
            <View style={[styles.modalHeader, { borderBottomColor: colors.hairline }]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>
                  {showSquadReplace
                    ? 'Replace Squad Player'
                    : `Select ${
                        replacingPlayer?.role === 'striker'
                          ? 'Striker'
                          : replacingPlayer?.role === 'nonStriker'
                            ? 'Non-Striker'
                            : 'Bowler'
                      }`}
                </Text>
                <Text style={[styles.modalTeamLabel, { color: colors.textSecondary }]}>
                  {getTeamNameForRole(replacingPlayer?.role)}
                </Text>
              </View>
              <TouchableOpacity
                onPress={closePlayerPicker}
                accessibilityRole="button"
                accessibilityLabel="Close player picker"
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Ionicons name="close" size={24} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            {canScore && currentMatch?.status !== 'completed' && (
              <View style={[styles.replaceToggleBar, { borderBottomColor: colors.hairline }]}>
                <TouchableOpacity
                  style={[styles.replaceToggleBtn, { backgroundColor: colors.chipBg }]}
                  onPress={() => {
                    if (showSquadReplace) {
                      setShowSquadReplace(false);
                    } else {
                      handleOpenSquadReplace();
                    }
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={
                    showSquadReplace ? 'Back to squad list' : 'Replace squad player'
                  }
                >
                  <Ionicons
                    name={showSquadReplace ? 'arrow-back-outline' : 'swap-horizontal-outline'}
                    size={16}
                    color={linkColor}
                  />
                  <Text style={[styles.replaceToggleText, { color: linkColor }]}>
                    {showSquadReplace ? 'Back to squad' : 'Replace squad player'}
                  </Text>
                </TouchableOpacity>
              </View>
            )}

            {showSquadReplace ? (
              <ScrollView
                style={{ flex: 1 }}
                contentContainerStyle={styles.replacePaneContent}
                keyboardShouldPersistTaps="handled"
              >
                <Text style={[styles.replaceSectionLabel, { color: colors.textSecondary }]}>
                  Squad player to replace
                </Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.replaceTargetRow}
                >
                  {getPlayersForRole(replacingPlayer?.role).map((p, idx) => {
                    const selected =
                      replaceTarget &&
                      getPlayerId(replaceTarget) === getPlayerId(p) &&
                      replaceTarget.nameSnapshot === p.nameSnapshot;
                    return (
                      <TouchableOpacity
                        key={`${getPlayerId(p)}-${idx}`}
                        style={[
                          styles.replaceTargetChip,
                          {
                            backgroundColor: selected ? colors.chipActiveBg : colors.chipBg,
                            borderColor: selected ? colors.chipActiveBg : colors.hairline,
                          },
                        ]}
                        onPress={() => setReplaceTarget(p)}
                        accessibilityRole="button"
                        accessibilityLabel={`Select ${p.nameSnapshot || 'player'} to replace`}
                        accessibilityState={{ selected: Boolean(selected) }}
                      >
                        <Text
                          style={[
                            styles.replaceTargetChipText,
                            { color: selected ? colors.chipActiveText : colors.textPrimary },
                          ]}
                        >
                          {p.nameSnapshot || 'Unknown'}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>

                <Text style={[styles.replaceSectionLabel, { color: colors.textSecondary }]}>
                  Search registered player
                </Text>
                <View
                  style={[
                    styles.replaceInputRow,
                    { backgroundColor: colors.chipBg, borderColor: colors.hairline },
                  ]}
                >
                  <Ionicons name="search-outline" size={18} color={colors.textSecondary} />
                  <TextInput
                    style={[styles.replaceInput, { color: colors.textPrimary }]}
                    value={replaceSearchQuery}
                    onChangeText={handleReplaceSearchChange}
                    placeholder="Search player name..."
                    placeholderTextColor={colors.textTertiary}
                    autoCorrect={false}
                    accessibilityLabel="Search registered player"
                  />
                  {searchingPlayers ? (
                    <ActivityIndicator size="small" color={linkColor} />
                  ) : replaceSearchQuery.length > 0 ? (
                    <TouchableOpacity
                      onPress={() => handleReplaceSearchChange('')}
                      accessibilityRole="button"
                      accessibilityLabel="Clear search"
                    >
                      <Ionicons name="close-circle" size={18} color={colors.textSecondary} />
                    </TouchableOpacity>
                  ) : null}
                </View>

                {replaceSearchError ? (
                  <Text style={[styles.replaceHelperText, { color: dangerTextColor }]}>
                    {replaceSearchError}
                  </Text>
                ) : null}

                {replaceSearchResults.map((p, idx) => {
                  const displayName = (
                    p.displayName ||
                    p.userId?.name ||
                    p.name ||
                    'Player'
                  ).trim();
                  const userObjId = p.userId?._id || p.userId || p._id;
                  const isInviting = invitingUserId === String(userObjId);
                  return (
                    <View
                      key={p._id || String(userObjId) || String(idx)}
                      style={[styles.replaceResultRow, { borderBottomColor: colors.hairline }]}
                    >
                      <Avatar uri={p.userId?.avatar} name={displayName} size={36} />
                      <View style={{ flex: 1 }}>
                        <Text
                          style={[styles.playerName, { color: colors.textPrimary }]}
                          numberOfLines={1}
                        >
                          {displayName}
                        </Text>
                        <Text
                          style={{ color: colors.textSecondary, fontSize: 12 }}
                          numberOfLines={1}
                        >
                          {toHandle(p.userId?.name || displayName)}
                        </Text>
                      </View>
                      <TouchableOpacity
                        style={[styles.inlineSecondaryBtn, { borderColor: colors.hairline }]}
                        onPress={() => handleInvitePlayerFromPicker(p)}
                        disabled={isInviting || replacingSquad}
                        accessibilityRole="button"
                        accessibilityLabel={`Invite ${displayName}`}
                      >
                        {isInviting ? (
                          <ActivityIndicator size="small" color={linkColor} />
                        ) : (
                          <Text style={[styles.inlineSecondaryBtnText, { color: colors.textPrimary }]}>
                            Invite
                          </Text>
                        )}
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[
                          styles.inlinePrimaryBtn,
                          { backgroundColor: colors.primary },
                          (!replaceTarget || replacingSquad) && { opacity: 0.5 },
                        ]}
                        onPress={() =>
                          handleConfirmSquadReplace({
                            newPlayerId: p._id || null,
                            newName: displayName,
                          })
                        }
                        disabled={!replaceTarget || replacingSquad}
                        accessibilityRole="button"
                        accessibilityLabel={`Replace with ${displayName}`}
                      >
                        <Text style={styles.inlinePrimaryBtnText}>Replace</Text>
                      </TouchableOpacity>
                    </View>
                  );
                })}

                {!searchingPlayers &&
                  replaceSearchQuery.trim().length >= 2 &&
                  replaceSearchResults.length === 0 &&
                  !replaceSearchError && (
                    <Text style={[styles.replaceHelperText, { color: colors.textSecondary }]}>
                      No registered players found. You can add a guest player below.
                    </Text>
                  )}

                <View style={[styles.replaceDivider, { backgroundColor: colors.hairline }]} />

                <Text style={[styles.replaceSectionLabel, { color: colors.textSecondary }]}>
                  Or replace with guest player
                </Text>
                <View style={styles.guestReplaceRow}>
                  <TextInput
                    style={[
                      styles.guestInput,
                      {
                        backgroundColor: colors.chipBg,
                        borderColor: colors.hairline,
                        color: colors.textPrimary,
                      },
                    ]}
                    value={replaceGuestName}
                    onChangeText={setReplaceGuestName}
                    placeholder="Guest player name"
                    placeholderTextColor={colors.textTertiary}
                    maxLength={40}
                    accessibilityLabel="Enter guest player name"
                  />
                  <TouchableOpacity
                    style={[
                      styles.guestSubmitBtn,
                      { backgroundColor: colors.primary },
                      (!replaceTarget || !replaceGuestName.trim() || replacingSquad) && {
                        opacity: 0.5,
                      },
                    ]}
                    onPress={() =>
                      handleConfirmSquadReplace({
                        newPlayerId: null,
                        newName: replaceGuestName,
                      })
                    }
                    disabled={!replaceTarget || !replaceGuestName.trim() || replacingSquad}
                    accessibilityRole="button"
                    accessibilityLabel="Replace with guest player"
                  >
                    {replacingSquad ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <Text style={styles.inlinePrimaryBtnText}>Replace</Text>
                    )}
                  </TouchableOpacity>
                </View>
              </ScrollView>
            ) : (
              <FlatList
                data={getPlayersForRole(replacingPlayer?.role)}
                keyExtractor={(item, index) => `${getPlayerId(item)}-${index}`}
                renderItem={({ item }) => {
                  const pid = getPlayerId(item);
                  const isCurrent = isCurrentPlayer(item, replacingPlayer?.role);
                  const onField = isOnField(item);
                  const stats = currentMatch?.scorecard?.batting?.[pid];
                  const isOut =
                    (replacingPlayer?.role === 'striker' || replacingPlayer?.role === 'nonStriker') &&
                    stats?.status &&
                    stats.status !== 'not out' &&
                    stats.status !== 'yet to bat';
                  const isDisabled = isCurrent || isOut || onField;
                  const bowlStats = currentMatch?.scorecard?.bowling?.[pid];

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
                      accessibilityRole="button"
                      accessibilityLabel={`Select ${item.nameSnapshot || 'Unknown'}`}
                      accessibilityState={{ disabled: isDisabled, selected: isCurrent }}
                    >
                      <Avatar uri={item.playerId?.userId?.avatar} name={item.nameSnapshot || '?'} size={40} />
                      <View style={{ flex: 1 }}>
                        <Text
                          style={[
                            styles.playerName,
                            { color: isCurrent ? linkColor : colors.textPrimary },
                            isOut && { textDecorationLine: 'line-through', color: colors.textTertiary },
                          ]}
                        >
                          {item.nameSnapshot || 'Unknown'}
                        </Text>
                        {isCurrent && (
                          <Text style={{ color: linkColor, fontSize: 12, fontWeight: '600' }}>
                            Active {replacingPlayer?.role}
                          </Text>
                        )}
                        {!isCurrent && onField && !isOut && (
                          <Text style={{ color: colors.textSecondary, fontSize: 12 }}>On field</Text>
                        )}
                        {isOut && (
                          <Text style={{ color: dangerTextColor, fontSize: 12 }}>{stats.status}</Text>
                        )}
                        {replacingPlayer?.role === 'bowler' && bowlStats && bowlStats.balls > 0 && (
                          <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
                            {formatOvers(bowlStats.balls)} • {bowlStats.wickets}W / {bowlStats.runs}R
                          </Text>
                        )}
                      </View>
                      {isCurrent ? (
                        <Ionicons name="checkmark-circle" size={20} color={linkColor} />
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
            )}
          </View>
        </KeyboardAvoidingView>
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
              <TouchableOpacity
                onPress={() => setExtraBallModal({ visible: false, type: null })}
                accessibilityRole="button"
                accessibilityLabel="Close extra ball options"
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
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
                        <Text style={[styles.extraRunText, { color: linkColor }]}>{r}</Text>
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
                style={[styles.extraWicketBtn, { backgroundColor: badgeDangerBg }]}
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
                <Text style={[styles.modalTitle, { color: dangerTextColor }]}>Wicket Details</Text>
                <Text style={[styles.modalTeamLabel, { color: colors.textSecondary }]}>
                  {wicketModal.step === 1
                    ? 'Select dismissal type'
                    : wicketModal.step === 2
                      ? 'Select fielder'
                      : 'Select out player'}
                </Text>
              </View>
              <TouchableOpacity
                onPress={resetWicketModal}
                accessibilityRole="button"
                accessibilityLabel="Close wicket details"
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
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
                    Striker: {currentMatch?.current?.strikerName}
                  </Text>
                </TouchableOpacity>
                {currentMatch?.current?.nonStrikerId ? (
                  <TouchableOpacity
                    style={[styles.outOptionBtn, { backgroundColor: colors.chipBg }]}
                    onPress={() => handleOutPlayerSelect('nonStriker')}
                  >
                    <Text style={[styles.playerName, { color: colors.textPrimary }]}>
                      Non-Striker: {currentMatch?.current?.nonStrikerName}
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
    scroll: {
      flex: 1,
    },

    // Reels Stream
    reelsScreen: {
      flex: 1,
      backgroundColor: '#000000',
    },
    reelsTopBarWrap: {
      position: 'absolute',
      left: 0,
      right: 0,
      zIndex: 10,
      alignItems: 'center',
    },
    reelsTopBar: {
      width: '100%',
      maxWidth: 460,
      paddingHorizontal: 16,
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
    reelsCenterPadded: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 20,
    },
    reelsErrorCard: {
      width: '100%',
      maxWidth: 400,
      borderRadius: 16,
      borderWidth: StyleSheet.hairlineWidth,
      overflow: 'hidden',
    },
    reelsEmptyWrap: {
      width: '100%',
      maxWidth: 460,
      alignSelf: 'center',
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 32,
    },
    reelSlide: {
      width: '100%',
      maxWidth: 460,
      alignSelf: 'center',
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
      width: '100%',
      maxWidth: 680,
      alignSelf: 'center',
      height: '72%',
      borderTopLeftRadius: 16,
      borderTopRightRadius: 16,
      paddingBottom: Math.max(insets.bottom, 16),
    },
    replaceToggleBar: {
      paddingHorizontal: 16,
      paddingVertical: 10,
      borderBottomWidth: StyleSheet.hairlineWidth,
    },
    replaceToggleBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      height: 38,
      borderRadius: 8,
    },
    replaceToggleText: {
      fontSize: 13.5,
      fontWeight: '600',
    },
    replacePaneContent: {
      paddingHorizontal: 16,
      paddingTop: 14,
      paddingBottom: 24,
      gap: 10,
    },
    replaceSectionLabel: {
      fontSize: 12.5,
      fontWeight: '600',
      marginTop: 4,
    },
    replaceTargetRow: {
      gap: 8,
      paddingVertical: 4,
    },
    replaceTargetChip: {
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 16,
      borderWidth: StyleSheet.hairlineWidth,
    },
    replaceTargetChipText: {
      fontSize: 13,
      fontWeight: '600',
    },
    replaceInputRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 12,
      height: 42,
      borderRadius: 10,
      borderWidth: StyleSheet.hairlineWidth,
    },
    replaceInput: {
      flex: 1,
      fontSize: 14,
      height: 40,
    },
    replaceHelperText: {
      fontSize: 12.5,
      lineHeight: 18,
    },
    replaceResultRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingVertical: 10,
      borderBottomWidth: StyleSheet.hairlineWidth,
    },
    inlineSecondaryBtn: {
      height: 32,
      minWidth: 58,
      paddingHorizontal: 10,
      borderRadius: 7,
      borderWidth: StyleSheet.hairlineWidth,
      alignItems: 'center',
      justifyContent: 'center',
    },
    inlineSecondaryBtnText: {
      fontSize: 12.5,
      fontWeight: '600',
    },
    inlinePrimaryBtn: {
      height: 32,
      minWidth: 66,
      paddingHorizontal: 12,
      borderRadius: 7,
      alignItems: 'center',
      justifyContent: 'center',
    },
    inlinePrimaryBtnText: {
      color: '#FFFFFF',
      fontSize: 12.5,
      fontWeight: '700',
    },
    replaceDivider: {
      height: StyleSheet.hairlineWidth,
      marginVertical: 8,
    },
    guestReplaceRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    guestInput: {
      flex: 1,
      height: 42,
      paddingHorizontal: 12,
      borderRadius: 10,
      borderWidth: StyleSheet.hairlineWidth,
      fontSize: 14,
    },
    guestSubmitBtn: {
      height: 42,
      minWidth: 84,
      paddingHorizontal: 14,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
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
