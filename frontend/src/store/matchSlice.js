import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { matchApi } from '~/services/api';

/**
 * Match slice — manages live match state
 */
const initialState = {
  // Current match info
  currentMatch: null,

  // Live score data
  score: {
    teamA: {
      name: '',
      shortName: '',
      runs: 0,
      wickets: 0,
      overs: 0,
      balls: 0,
    },
    teamB: {
      name: '',
      shortName: '',
      runs: 0,
      wickets: 0,
      overs: 0,
      balls: 0,
    },
  },

  // Current innings (1 or 2)
  currentInnings: 1,

  // Batting team id ('teamA' | 'teamB')
  battingTeam: 'teamA',

  // Ball-by-ball log for current over
  currentOver: [],

  // Match status ('upcoming' | 'live' | 'completed')
  status: 'upcoming',

  // Target (set after 1st innings)
  target: null,

  // Loading & fetch error states for async actions
  isLoading: false,
  fetchStatus: 'idle',
  error: null,
};

// ─── Async Thunks ─────────────────────────────────────────────────────────────
export const createMatchThunk = createAsyncThunk('match/create', async (matchData, { rejectWithValue }) => {
  try {
    const res = await matchApi.createMatch(matchData);
    return res.data;
  } catch (err) {
    return rejectWithValue(err?.message || 'Failed to create match');
  }
});

export const fetchMatchThunk = createAsyncThunk('match/fetch', async (matchId, { rejectWithValue }) => {
  try {
    const res = await matchApi.getMatch(matchId);
    return res.data;
  } catch (err) {
    return rejectWithValue({
      status: err?.status ?? null,
      message: err?.message || 'Failed to fetch match',
    });
  }
});

export const startMatchThunk = createAsyncThunk('match/start', async (matchId, { rejectWithValue }) => {
  try {
    const res = await matchApi.startMatch(matchId);
    return res.data;
  } catch (err) {
    return rejectWithValue(err?.message || 'Failed to start match');
  }
});

export const addBallThunk = createAsyncThunk('match/addBall', async ({ matchId, payload }, { rejectWithValue }) => {
  try {
    const res = await matchApi.addBall(matchId, payload);
    return res.data;
  } catch (err) {
    return rejectWithValue(err?.message || 'Failed to add ball');
  }
});

export const undoBallThunk = createAsyncThunk('match/undoBall', async (matchId, { rejectWithValue }) => {
  try {
    const res = await matchApi.undoBall(matchId);
    return res.data;
  } catch (err) {
    return rejectWithValue(err?.message || 'Failed to undo ball');
  }
});

export const replacePlayerThunk = createAsyncThunk('match/replacePlayer', async ({ matchId, payload }, { rejectWithValue }) => {
  try {
    const res = await matchApi.replacePlayer(matchId, payload);
    return res.data;
  } catch (err) {
    return rejectWithValue(err?.message || 'Failed to replace player');
  }
});

export const requestScorerThunk = createAsyncThunk('match/requestScorer', async (matchId, { rejectWithValue }) => {
  try {
    const res = await matchApi.requestScorer(matchId);
    return res.data;
  } catch (err) {
    return rejectWithValue(err?.message || 'Failed to send scorer request');
  }
});

export const scorerResponseThunk = createAsyncThunk('match/scorerResponse', async ({ matchId, payload }, { rejectWithValue }) => {
  try {
    const res = await matchApi.respondScorerRequest(matchId, payload);
    return res.data;
  } catch (err) {
    return rejectWithValue(err?.message || 'Failed to respond to scorer request');
  }
});

export const setCurrentPlayersThunk = createAsyncThunk('match/setCurrentPlayers', async ({ matchId, payload }, { rejectWithValue }) => {
  try {
    const res = await matchApi.setCurrentPlayers(matchId, payload);
    return res.data;
  } catch (err) {
    return rejectWithValue(err?.message || 'Failed to update player');
  }
});

export const startSecondInningsThunk = createAsyncThunk('match/startSecondInnings', async (matchId, { rejectWithValue }) => {
  try {
    const res = await matchApi.startSecondInnings(matchId);
    return res.data;
  } catch (err) {
    return rejectWithValue(err?.message || 'Failed to start second innings');
  }
});

export const takeBreakThunk = createAsyncThunk('match/takeBreak', async (matchId, { rejectWithValue }) => {
  try {
    const res = await matchApi.takeBreak(matchId);
    return res.data;
  } catch (err) {
    return rejectWithValue(err?.message || 'Failed to toggle break');
  }
});

const MATCH_SYNC_FULFILLED_TYPES = new Set([
  createMatchThunk.fulfilled.type,
  fetchMatchThunk.fulfilled.type,
  startMatchThunk.fulfilled.type,
  addBallThunk.fulfilled.type,
  undoBallThunk.fulfilled.type,
  replacePlayerThunk.fulfilled.type,
  scorerResponseThunk.fulfilled.type,
  setCurrentPlayersThunk.fulfilled.type,
  startSecondInningsThunk.fulfilled.type,
  takeBreakThunk.fulfilled.type,
]);

/**
 * Format a single ball entry into its display pill label (e.g. '4', 'W', '2WD', '1NB', '1B', '2LB').
 */
const formatBallLabel = (ball) => {
  if (!ball) return '';
  if (ball.wicket) return 'W';
  const totalRuns = (ball.runs || 0) + (ball.extraRuns || 0);
  if (ball.extra === 'wide') return totalRuns > 0 ? `${totalRuns}WD` : 'WD';
  if (ball.extra === 'noBall') return totalRuns > 0 ? `${totalRuns}NB` : 'NB';
  if (ball.extra === 'bye') return totalRuns > 0 ? `${totalRuns}B` : 'B';
  if (ball.extra === 'legBye') return totalRuns > 0 ? `${totalRuns}LB` : 'LB';
  return String(totalRuns);
};

/**
 * Resolve active batting team index (0 or 1) from match metadata, falling back to toss + innings.
 */
const resolveBattingTeamIndex = (matchData) => {
  if (matchData.battingTeamIndex === 0 || matchData.battingTeamIndex === 1) {
    return matchData.battingTeamIndex;
  }
  if (matchData.battingTeam === 'teamA' || matchData.battingTeam === 0) return 0;
  if (matchData.battingTeam === 'teamB' || matchData.battingTeam === 1) return 1;
  if (typeof matchData.battingTeam === 'string' && Array.isArray(matchData.teams)) {
    const idx = matchData.teams.findIndex((t) => t?.name === matchData.battingTeam);
    if (idx === 0 || idx === 1) return idx;
  }

  const innings = matchData.innings || 1;
  let firstBattingIdx = 0;
  const tossWinner = matchData.toss?.winner;
  const tossDecision = matchData.toss?.decision;
  if (tossWinner && tossDecision && Array.isArray(matchData.teams) && matchData.teams.length >= 2) {
    const isWinnerBatting = tossDecision === 'bat';
    if (matchData.teams[0]?.name === tossWinner) {
      firstBattingIdx = isWinnerBatting ? 0 : 1;
    } else if (matchData.teams[1]?.name === tossWinner) {
      firstBattingIdx = isWinnerBatting ? 1 : 0;
    }
  }

  return innings === 2 ? (firstBattingIdx === 0 ? 1 : 0) : firstBattingIdx;
};

/**
 * Synchronize match slice state from a backend match document (API response or Socket.IO payload).
 */
const syncMatchState = (state, matchData) => {
  if (!matchData?.matchId) return;

  state.currentMatch = matchData;
  state.error = null;
  if (state.currentMatch.current) {
    state.currentMatch.current.freeHit = Boolean(matchData.current?.freeHit);
  }

  const innings = matchData.innings || 1;
  const battingIdx = resolveBattingTeamIndex(matchData);
  const battingKey = battingIdx === 1 ? 'teamB' : 'teamA';
  const bowlingKey = battingIdx === 1 ? 'teamA' : 'teamB';

  state.battingTeam = battingKey;
  state.currentInnings = innings;
  state.status = matchData.status || 'waiting';
  state.target = matchData.target ?? null;

  if (Array.isArray(matchData.teams)) {
    if (matchData.teams[0]) {
      state.score.teamA.name = matchData.teams[0].name || '';
      if (matchData.teams[0].shortName !== undefined) {
        state.score.teamA.shortName = matchData.teams[0].shortName || '';
      }
    }
    if (matchData.teams[1]) {
      state.score.teamB.name = matchData.teams[1].name || '';
      if (matchData.teams[1].shortName !== undefined) {
        state.score.teamB.shortName = matchData.teams[1].shortName || '';
      }
    }
  }

  if (matchData.score) {
    state.score[battingKey].runs = matchData.score.runs || 0;
    state.score[battingKey].wickets = matchData.score.wickets || 0;
    state.score[battingKey].balls = matchData.score.balls || 0;
    state.score[battingKey].overs = matchData.score.overs || 0;
  } else {
    state.score[battingKey].runs = 0;
    state.score[battingKey].wickets = 0;
    state.score[battingKey].balls = 0;
    state.score[battingKey].overs = 0;
  }

  const pastInningsList = Array.isArray(matchData.pastInnings) ? matchData.pastInnings : [];
  const firstInnings = pastInningsList.find((p) => p.innings === 1) || pastInningsList[0];
  if (innings === 2 && firstInnings) {
    state.score[bowlingKey].runs = firstInnings.runs || 0;
    state.score[bowlingKey].wickets = firstInnings.wickets || 0;
    state.score[bowlingKey].balls = firstInnings.balls || 0;
    state.score[bowlingKey].overs = firstInnings.overs || 0;
  } else {
    state.score[bowlingKey].runs = 0;
    state.score[bowlingKey].wickets = 0;
    state.score[bowlingKey].balls = 0;
    state.score[bowlingKey].overs = 0;
  }

  if (Array.isArray(matchData.currentOver)) {
    state.currentOver = matchData.currentOver;
  } else if (Array.isArray(matchData.balls)) {
    const inningsBalls = matchData.balls.filter((b) => (b.innings || 1) === innings);
    if (inningsBalls.length === 0) {
      state.currentOver = [];
    } else {
      const lastBall = inningsBalls[inningsBalls.length - 1];
      const overJustCompleted =
        matchData.score?.balls === 0 &&
        (typeof matchData.score?.overs !== 'number' || lastBall.over !== matchData.score.overs);
      if (overJustCompleted) {
        state.currentOver = [];
      } else {
        const currentOverNumber = lastBall.over;
        state.currentOver = inningsBalls
          .filter((b) => b.over === currentOverNumber)
          .map(formatBallLabel);
      }
    }
  } else {
    state.currentOver = [];
  }
};

const matchSlice = createSlice({
  name: 'match',
  initialState,
  reducers: {
    // Set full match data (from API)
    setMatch: (state, action) => {
      state.currentMatch = action.payload;
    },

    // Handle updates from socket
    setMatchFromSocket: (state, action) => {
      syncMatchState(state, action.payload);
    },

    // Reset full match state
    resetMatch: () => initialState,
  },
  extraReducers: (builder) => {
    // Track fetchMatchThunk status specifically for restricted/error screens
    builder
      .addCase(fetchMatchThunk.pending, (state) => {
        state.fetchStatus = 'loading';
      })
      .addCase(fetchMatchThunk.fulfilled, (state) => {
        state.fetchStatus = 'succeeded';
      })
      .addCase(fetchMatchThunk.rejected, (state) => {
        state.fetchStatus = 'failed';
      })
      // Shared pending/rejected/fulfilled states for match operations
      .addMatcher(
        (action) => action.type.startsWith('match/') && action.type.endsWith('/pending'),
        (state) => {
          state.isLoading = true;
          state.error = null;
        }
      )
      .addMatcher(
        (action) => action.type.startsWith('match/') && action.type.endsWith('/rejected'),
        (state, action) => {
          state.isLoading = false;
          state.error = action.payload;
        }
      )
      .addMatcher(
        (action) => action.type.startsWith('match/') && action.type.endsWith('/fulfilled'),
        (state, action) => {
          state.isLoading = false;
          if (!MATCH_SYNC_FULFILLED_TYPES.has(action.type)) return;
          // Support accessing standard res.data (if interceptor wrapped)
          const matchData = action.payload?.data || action.payload;
          syncMatchState(state, matchData);
        }
      );
  },
});

export const {
  setMatch,
  setMatchFromSocket,
  resetMatch,
} = matchSlice.actions;

// ─── Selectors ────────────────────────────────────────────────────────────────
export const selectCurrentMatch = (state) => state.match.currentMatch;
export const selectScore = (state) => state.match.score;
export const selectBattingTeam = (state) => state.match.battingTeam;
export const selectCurrentOver = (state) => state.match.currentOver;
export const selectMatchStatus = (state) => state.match.status;
export const selectTarget = (state) => state.match.target;
export const selectIsLoading = (state) => state.match.isLoading;
export const selectMatchError = (state) => state.match.error;
export const selectMatchFetchStatus = (state) => state.match.fetchStatus;

// Rate selectors — derived from the backend engine snapshot (currentMatch.computed)
/** Current Run Rate — runs per over scored so far */
export const selectCRR = (state) => state.match.currentMatch?.computed?.crr ?? null;
/** Required Run Rate — runs per over needed to win (2nd innings only, null in 1st) */
export const selectRRR = (state) => state.match.currentMatch?.computed?.rrr ?? null;
/** Full computed engine snapshot */
export const selectComputed = (state) => state.match.currentMatch?.computed ?? null;

export default matchSlice.reducer;
