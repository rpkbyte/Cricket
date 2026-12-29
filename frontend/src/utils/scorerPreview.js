/**
 * Local Scorer Sandbox helpers so users can preview the full Scorer Center UI
 * (deliveries, extras, wickets, player picker, breaks, 2nd innings, and scorer approvals)
 * right in the browser without mutating server matches.
 */

const getRosterPlayerId = (player) => {
  if (!player) return '';
  return (player.playerId?._id || player.playerId)?.toString() || player.nameSnapshot || '';
};

const getRosterPlayerName = (player) => {
  if (!player) return 'Player';
  return player.playerId?.displayName || player.nameSnapshot || 'Player';
};

const buildPlayerMap = (teams = []) => {
  const map = new Map();
  teams.forEach((team) => {
    (team.players || []).forEach((p) => {
      const id = getRosterPlayerId(p);
      if (id) map.set(id, getRosterPlayerName(p));
    });
  });
  return map;
};

const resolveBattingTeamIdx = (match) => {
  if (typeof match?.battingTeamIndex === 'number') return match.battingTeamIndex;
  const teams = match?.teams || [];
  let firstIdx = 0;
  if (match?.toss?.winner && match?.toss?.decision && teams.length >= 2) {
    const winnerBats = match.toss.decision === 'bat';
    if (teams[1].name === match.toss.winner) firstIdx = winnerBats ? 1 : 0;
    else firstIdx = winnerBats ? 0 : 1;
  }
  return (match?.innings || 1) === 2 ? (firstIdx === 0 ? 1 : 0) : firstIdx;
};

const recomputeComputed = (match) => {
  const legalBalls = (match.score?.overs || 0) * 6 + (match.score?.balls || 0);
  const runs = match.score?.runs || 0;
  const oversDec = legalBalls / 6;
  const crr = oversDec > 0 ? parseFloat((runs / oversDec).toFixed(2)) : 0;
  const totalBalls = (match.overs || 20) * 6;
  const ballsRemaining = Math.max(0, totalBalls - legalBalls);
  let rrr = null;
  if (match.target != null && ballsRemaining > 0) {
    const needed = match.target - runs;
    rrr = needed <= 0 ? 0 : parseFloat((needed / (ballsRemaining / 6)).toFixed(2));
  }
  return {
    totalRuns: runs,
    wickets: match.score?.wickets || 0,
    legalBalls,
    crr,
    rrr,
    target: match.target ?? null,
  };
};

export function createPreviewMatch(baseMatch) {
  const cloned = baseMatch
    ? JSON.parse(JSON.stringify(baseMatch))
    : {
        matchId: 'PREVIEW-LIVE',
        status: 'live',
        format: 'T20',
        overs: 20,
        maxPlayers: 11,
        innings: 1,
        teams: [
          {
            name: 'Mumbai Mavericks',
            players: [
              { nameSnapshot: 'Rohit Sharma' },
              { nameSnapshot: 'Suryakumar Yadav' },
              { nameSnapshot: 'Tilak Varma' },
              { nameSnapshot: 'Hardik Pandya' },
            ],
          },
          {
            name: 'Chennai Chargers',
            players: [
              { nameSnapshot: 'Jasprit Bumrah' },
              { nameSnapshot: 'Ravindra Jadeja' },
              { nameSnapshot: 'MS Dhoni' },
              { nameSnapshot: 'Ruturaj Gaikwad' },
            ],
          },
        ],
        score: { runs: 42, wickets: 1, overs: 4, balls: 2 },
        currentOver: ['4', '1'],
      };

  const teams = cloned.teams || [];
  const battingIdx = resolveBattingTeamIdx(cloned);
  const bowlingIdx = battingIdx === 0 ? 1 : 0;
  const batPlayers = teams[battingIdx]?.players || [];
  const bowlPlayers = teams[bowlingIdx]?.players || [];

  cloned.battingTeamIndex = battingIdx;
  cloned.battingTeam = battingIdx === 1 ? 'teamB' : 'teamA';
  cloned.current = cloned.current || {};
  if (!cloned.current.strikerId && batPlayers[0]) {
    cloned.current.strikerId = getRosterPlayerId(batPlayers[0]);
  }
  if (!cloned.current.nonStrikerId && batPlayers[1]) {
    cloned.current.nonStrikerId = getRosterPlayerId(batPlayers[1]);
  }
  if (!cloned.current.bowlerId && bowlPlayers[0]) {
    cloned.current.bowlerId = getRosterPlayerId(bowlPlayers[0]);
  }

  const pMap = buildPlayerMap(teams);
  cloned.current.strikerName = pMap.get(cloned.current.strikerId) || 'Striker';
  cloned.current.nonStrikerName = pMap.get(cloned.current.nonStrikerId) || 'Non-Striker';
  cloned.current.bowlerName = pMap.get(cloned.current.bowlerId) || 'Bowler';

  cloned.score = cloned.score || { runs: 0, wickets: 0, overs: 0, balls: 0 };
  cloned.currentOver = Array.isArray(cloned.currentOver) ? [...cloned.currentOver] : [];
  cloned.balls = Array.isArray(cloned.balls) ? [...cloned.balls] : [];
  cloned.scorecard = cloned.scorecard || { batting: {}, bowling: {}, extras: { total: 0 } };
  cloned.scorers = Array.isArray(cloned.scorers) ? [...cloned.scorers] : [];

  const existingPending = (cloned.scorerRequests || []).filter((r) => r.status === 'pending');
  if (existingPending.length === 0) {
    cloned.scorerRequests = [
      ...(cloned.scorerRequests || []),
      {
        userId: { _id: 'preview-req-virat', name: 'Virat Kohli', avatar: null },
        status: 'pending',
      },
    ];
  }

  cloned.computed = recomputeComputed(cloned);
  return cloned;
}

export function applyPreviewStartMatch(match) {
  const next = JSON.parse(JSON.stringify(match));
  const battingIdx = resolveBattingTeamIdx(next);
  const bowlingIdx = battingIdx === 0 ? 1 : 0;
  const batPlayers = next.teams?.[battingIdx]?.players || [];
  const bowlPlayers = next.teams?.[bowlingIdx]?.players || [];
  next.status = 'live';
  next.current = {
    strikerId: getRosterPlayerId(batPlayers[0]),
    nonStrikerId: getRosterPlayerId(batPlayers[1]),
    bowlerId: getRosterPlayerId(bowlPlayers[0]),
    strikerName: getRosterPlayerName(batPlayers[0]),
    nonStrikerName: getRosterPlayerName(batPlayers[1]),
    bowlerName: getRosterPlayerName(bowlPlayers[0]),
    freeHit: false,
  };
  next.computed = recomputeComputed(next);
  return next;
}

export function applyPreviewToggleBreak(match) {
  const next = JSON.parse(JSON.stringify(match));
  if (next.status === 'live') next.status = 'break';
  else if (next.status === 'break') next.status = 'live';
  return next;
}

export function applyPreviewStartSecondInnings(match) {
  const next = JSON.parse(JSON.stringify(match));
  const prevBattingIdx = resolveBattingTeamIdx(next);
  next.pastInnings = [
    ...(next.pastInnings || []),
    {
      innings: next.innings || 1,
      runs: next.score?.runs || 0,
      wickets: next.score?.wickets || 0,
      overs: next.score?.overs || 0,
      balls: next.score?.balls || 0,
    },
  ];
  next.target = next.target || (next.score?.runs || 0) + 1;
  next.innings = 2;
  next.status = 'live';
  next.score = { runs: 0, wickets: 0, overs: 0, balls: 0 };
  next.currentOver = [];
  const battingIdx = prevBattingIdx === 0 ? 1 : 0;
  const bowlingIdx = battingIdx === 0 ? 1 : 0;
  next.battingTeamIndex = battingIdx;
  next.battingTeam = battingIdx === 1 ? 'teamB' : 'teamA';
  const batPlayers = next.teams?.[battingIdx]?.players || [];
  const bowlPlayers = next.teams?.[bowlingIdx]?.players || [];
  next.current = {
    strikerId: getRosterPlayerId(batPlayers[0]),
    nonStrikerId: getRosterPlayerId(batPlayers[1]),
    bowlerId: getRosterPlayerId(bowlPlayers[0]),
    strikerName: getRosterPlayerName(batPlayers[0]),
    nonStrikerName: getRosterPlayerName(batPlayers[1]),
    bowlerName: getRosterPlayerName(bowlPlayers[0]),
    freeHit: false,
  };
  next.computed = recomputeComputed(next);
  return next;
}

export function applyPreviewSetPlayer(match, { role, playerId }) {
  const next = JSON.parse(JSON.stringify(match));
  const pMap = buildPlayerMap(next.teams);
  const name = pMap.get(playerId) || playerId;
  next.current = next.current || {};
  if (role === 'striker') {
    next.current.strikerId = playerId;
    next.current.strikerName = name;
  } else if (role === 'nonStriker') {
    next.current.nonStrikerId = playerId;
    next.current.nonStrikerName = name;
  } else if (role === 'bowler') {
    next.current.bowlerId = playerId;
    next.current.bowlerName = name;
  }
  return next;
}

export function applyPreviewRespondScorer(match, { userId, status }) {
  const next = JSON.parse(JSON.stringify(match));
  next.scorerRequests = (next.scorerRequests || []).map((req) => {
    const uid = (req.userId?._id || req.userId)?.toString();
    if (uid === userId && req.status === 'pending') {
      if (status === 'accepted') {
        const exists = (next.scorers || []).some((s) => (s?._id || s)?.toString() === uid);
        if (!exists) {
          next.scorers = [...(next.scorers || []), req.userId];
        }
      }
      return { ...req, status };
    }
    return req;
  });
  return next;
}

export function applyPreviewBall(match, ballData) {
  const next = JSON.parse(JSON.stringify(match));
  const {
    runs = 0,
    extra = null,
    extraRuns = 0,
    wicket = false,
    wicketType = null,
    fielderId = null,
    outPlayerId = null,
  } = ballData || {};

  const pMap = buildPlayerMap(next.teams);
  const strikerId = next.current?.strikerId;
  const bowlerId = next.current?.bowlerId;
  const isLegal = extra !== 'wide' && extra !== 'noBall';

  if (extra === 'wide' || extra === 'noBall') {
    next.score.runs += 1 + runs + extraRuns;
  } else {
    next.score.runs += runs + extraRuns;
  }

  // Batting & bowling scorecard update
  next.scorecard = next.scorecard || { batting: {}, bowling: {} };
  if (strikerId) {
    const bat = next.scorecard.batting[strikerId] || {
      runs: 0,
      balls: 0,
      fours: 0,
      sixes: 0,
      status: 'not out',
    };
    if (extra !== 'wide') {
      bat.balls += 1;
      if (extra !== 'bye' && extra !== 'legBye') {
        bat.runs += runs;
        if (runs === 4) bat.fours += 1;
        if (runs === 6) bat.sixes += 1;
      }
    }
    next.scorecard.batting[strikerId] = bat;
  }

  if (bowlerId) {
    const bowl = next.scorecard.bowling[bowlerId] || {
      runs: 0,
      balls: 0,
      wickets: 0,
      maidens: 0,
      wides: 0,
      noBalls: 0,
    };
    if (isLegal) bowl.balls += 1;
    if (extra === 'wide') bowl.wides += 1;
    if (extra === 'noBall') bowl.noBalls += 1;
    if (extra !== 'bye' && extra !== 'legBye') {
      bowl.runs += (extra === 'wide' || extra === 'noBall' ? 1 : 0) + runs + extraRuns;
    }
    if (wicket && wicketType !== 'runOut' && wicketType !== 'retired') {
      bowl.wickets += 1;
    }
    next.scorecard.bowling[bowlerId] = bowl;
  }

  if (wicket) {
    next.score.wickets += 1;
    const outId = outPlayerId || strikerId;
    if (outId && next.scorecard.batting[outId]) {
      next.scorecard.batting[outId].status = wicketType || 'out';
      next.scorecard.batting[outId].dismissedByName = pMap.get(bowlerId) || bowlerId;
      next.scorecard.batting[outId].fielderName = pMap.get(fielderId) || fielderId;
    }
    if (String(next.current.strikerId) === String(outId)) {
      next.current.strikerId = null;
      next.current.strikerName = null;
    } else if (String(next.current.nonStrikerId) === String(outId)) {
      next.current.nonStrikerId = null;
      next.current.nonStrikerName = null;
    }
  }

  if (isLegal) {
    next.score.balls += 1;
  }

  let overCompleted = false;
  if (next.score.balls === 6) {
    next.score.overs += 1;
    next.score.balls = 0;
    overCompleted = true;
  }

  // Strike rotation
  if (!wicket || wicketType === 'runOut') {
    let rotate = runs % 2 !== 0;
    if (overCompleted) rotate = !rotate;
    if (rotate && next.current.nonStrikerId) {
      const tmpId = next.current.strikerId;
      const tmpName = next.current.strikerName;
      next.current.strikerId = next.current.nonStrikerId;
      next.current.strikerName = next.current.nonStrikerName;
      next.current.nonStrikerId = tmpId;
      next.current.nonStrikerName = tmpName;
    }
  } else if (overCompleted && next.current.nonStrikerId) {
    next.current.strikerId = next.current.nonStrikerId;
    next.current.strikerName = next.current.nonStrikerName;
    next.current.nonStrikerId = null;
    next.current.nonStrikerName = null;
  }

  const totalBallRuns = runs + extraRuns;
  let ballText = String(totalBallRuns);
  if (wicket) ballText = 'W';
  else if (extra === 'wide') ballText = totalBallRuns > 0 ? `${totalBallRuns}WD` : 'WD';
  else if (extra === 'noBall') ballText = totalBallRuns > 0 ? `${totalBallRuns}NB` : 'NB';

  next.currentOver = overCompleted ? [] : [...(next.currentOver || []), ballText];

  if (extra === 'noBall') next.current.freeHit = true;
  else if (isLegal) next.current.freeHit = false;

  next.balls = [...(next.balls || []), { runs, extra, extraRuns, wicket, wicketType }];

  // End-of-innings / match check
  const battingIdx = resolveBattingTeamIdx(next);
  const batCount = next.teams?.[battingIdx]?.players?.length || next.maxPlayers || 11;
  const rosterAllOut = batCount <= 1 ? 1 : Math.min(batCount, next.maxPlayers || 11) - 1;
  const allOutLimit = Math.max(rosterAllOut, 10);
  if (next.innings === 2 && next.target && next.score.runs >= next.target) {
    next.status = 'completed';
  } else if (
    (wicket && next.score.wickets >= allOutLimit) ||
    (isLegal && next.score.balls === 0 && next.score.overs >= (next.overs || 20))
  ) {
    if ((next.innings || 1) === 1) {
      next.status = 'break';
      next.target = next.score.runs + 1;
    } else {
      next.status = 'completed';
    }
  }

  next.computed = recomputeComputed(next);
  return next;
}
