const AppError = require('../utils/AppError');

// ─── Pure Engine ──────────────────────────────────────────────────────────────

/**
 * Compute match state from raw ball events (pure function, no side effects).
 * Derives: totalRuns, wickets, legalBalls, totalOvers format, CRR, RRR.
 *
 * @param {Array}  balls       - Array of ball event objects
 * @param {number} totalOvers  - Match length in overs (e.g. 20 for T20)
 * @param {number} maxPlayers  - Players per team (e.g. 11)
 * @param {number|null} target - Run target set by first innings (null for 1st innings)
 * @returns {Object}           - Computed match state snapshot
 */
function computeMatchState(balls = [], totalOvers = 20, maxPlayers = 11, target = null) {
  let totalRuns = 0;
  let wickets = 0;
  let legalBalls = 0; // balls that count toward overs

  for (const ball of balls) {
    const isLegal = ball.extra !== 'wide' && ball.extra !== 'noBall';

    // Run accumulation
    if (ball.extra === 'wide' || ball.extra === 'noBall') {
      totalRuns += 1 + (ball.runs || 0) + (ball.extraRuns || 0); // 1 penalty + batted runs
    } else {
      totalRuns += (ball.runs || 0) + (ball.extraRuns || 0);
    }

    if (ball.wicket) wickets += 1;
    if (isLegal) legalBalls += 1;
  }

  // Overs in standard cricket format (e.g. 12.3 = 12 complete overs + 3 balls)
  const completedOvers = Math.floor(legalBalls / 6);
  const remainingBallsInOver = legalBalls % 6;
  const oversFormatted = completedOvers + remainingBallsInOver / 10; // e.g. 12.3

  // CRR = runs / overs bowled (in decimal overs)
  const oversAsDecimal = completedOvers + remainingBallsInOver / 6;
  const crr = oversAsDecimal > 0
    ? parseFloat((totalRuns / oversAsDecimal).toFixed(2))
    : 0;

  // RRR = runs needed / overs remaining (only meaningful when a target exists)
  const totalMatchBalls = totalOvers * 6;
  const ballsRemaining = Math.max(0, totalMatchBalls - legalBalls);
  const oversRemaining = ballsRemaining / 6;

  let rrr = null;
  if (target !== null && ballsRemaining > 0) {
    const runsNeeded = target - totalRuns;
    rrr = runsNeeded <= 0
      ? 0
      : parseFloat((runsNeeded / oversRemaining).toFixed(2));
  }

  return {
    totalRuns,
    wickets,
    legalBalls,
    overs: oversFormatted,           // e.g. 12.3
    oversAsDecimal,                   // e.g. 12.5
    ballsRemaining,
    oversRemaining: parseFloat(oversRemaining.toFixed(1)),
    crr,
    rrr,
    target,
  };
}

const VALID_EXTRAS = [null, undefined, 'wide', 'noBall', 'bye', 'legBye'];
const VALID_WICKET_TYPES = ['bowled', 'caught', 'lbw', 'runOut', 'stumped', 'hitWicket', 'retired'];

/**
 * Format a ball record into its short display token for `currentOver`.
 */
function formatBallDisplay(ball) {
  const totalBallRuns = (ball.runs || 0) + (ball.extraRuns || 0);
  if (ball.wicket) return 'W';
  if (ball.extra === 'wide') return totalBallRuns > 0 ? `${totalBallRuns}WD` : 'WD';
  if (ball.extra === 'noBall') return totalBallRuns > 0 ? `${totalBallRuns}NB` : 'NB';
  return String(totalBallRuns);
}

/**
 * Determine batting and bowling teams for the current innings using toss and innings number.
 *
 * @param {Object} match - Match document or plain match object
 * @returns {Object} { battingTeam, bowlingTeam, battingTeamIndex, bowlingTeamIndex }
 */
function getInningsTeams(match) {
  const teams = match?.teams || [];
  if (teams.length < 2) {
    return {
      battingTeam: teams[0] || null,
      bowlingTeam: teams[1] || null,
      battingTeamIndex: 0,
      bowlingTeamIndex: 1,
    };
  }

  let firstBattingIndex = 0;
  if (match.toss && match.toss.winner && match.toss.decision) {
    const isWinnerBatting = match.toss.decision === 'bat';
    if (teams[0].name === match.toss.winner) {
      firstBattingIndex = isWinnerBatting ? 0 : 1;
    } else if (teams[1].name === match.toss.winner) {
      firstBattingIndex = isWinnerBatting ? 1 : 0;
    }
  }

  const battingTeamIndex = match.innings === 2 ? (firstBattingIndex === 0 ? 1 : 0) : firstBattingIndex;
  const bowlingTeamIndex = battingTeamIndex === 0 ? 1 : 0;

  return {
    battingTeam: teams[battingTeamIndex],
    bowlingTeam: teams[bowlingTeamIndex],
    battingTeamIndex,
    bowlingTeamIndex,
  };
}

// ─── Service ──────────────────────────────────────────────────────────────────

/**
 * Service to handle match logic
 */
const matchService = {
  // Expose pure engine so controllers/tests can use it directly
  computeMatchState,
  getInningsTeams,
  /**
   * Process a new ball event
   * @param {Object} match Mongoose Match document
   * @param {Object} ballData Data for the new ball
   * @returns {Object} updated match object
   */
  processBall: (match, ballData) => {
    // 1. Validate match
    if (!match || match.status !== 'live') {
      throw new AppError('Match is not live or does not exist', 400);
    }

    const {
      runs = 0,
      extra = null,
      extraRuns = 0,
      wicket = false,
      wicketType = null,
      fielderId = null,
      outPlayerId = null,
      strikerId,
      bowlerId
    } = ballData || {};

    if (!Number.isInteger(runs) || runs < 0 || !Number.isInteger(extraRuns) || extraRuns < 0) {
      throw new AppError('Invalid runs or extraRuns value', 400);
    }

    if (!VALID_EXTRAS.includes(extra)) {
      throw new AppError('Invalid extra type', 400);
    }

    if (!match.current) match.current = {};
    if (!match.score) match.score = { runs: 0, wickets: 0, overs: 0, balls: 0 };
    if (!match.balls) match.balls = [];

    // Capture IDs before potential modifications
    const currentStrikerId = strikerId || match.current.strikerId;
    const currentNonStrikerId = match.current.nonStrikerId || null;
    const currentBowlerId = bowlerId || match.current.bowlerId;

    if (!currentStrikerId || !currentBowlerId) {
      throw new AppError('Striker or Bowler ID missing', 400);
    }

    if (wicket) {
      if (wicketType !== null && wicketType !== undefined && !VALID_WICKET_TYPES.includes(wicketType)) {
        throw new AppError('Invalid wicket type', 400);
      }

      if (match.current.freeHit && !['runOut', 'retired'].includes(wicketType)) {
        throw new AppError('Batter cannot be out ' + (wicketType || 'that way') + ' on a Free Hit', 400);
      }

      if (extra === 'wide' && !['stumped', 'runOut', 'hitWicket', 'retired'].includes(wicketType)) {
        throw new AppError('Batter cannot be out ' + (wicketType || 'that way') + ' on a Wide', 400);
      }

      // Cricket Rule: On a No-Ball, a batter can only be out Run Out, Retired, or Obstructing the Field.
      // We block standard bowler wickets (Caught, Bowled, etc.) on No-Balls.
      const isBowlerWicket = ['bowled', 'caught', 'lbw', 'stumped', 'hitWicket'].includes(wicketType);
      if (extra === 'noBall' && isBowlerWicket) {
        throw new AppError('Batter cannot be out ' + wicketType + ' on a No-Ball', 400);
      }
    }

    const isLegalDelivery = extra !== 'wide' && extra !== 'noBall';

    // 2. Update score
    if (extra === 'wide' || extra === 'noBall') {
      // 1 penalty run + any additional runs (e.g., wide + 4 byes)
      match.score.runs += 1 + runs + extraRuns;
    } else {
      // Normal runs or byes/leg-byes
      match.score.runs += runs + extraRuns;
    }

    // Check if second team chased the target
    if (match.innings === 2 && match.target && match.score.runs >= match.target) {
      match.status = 'completed';
    }

    // 3. Handle wicket
    const recordedOutPlayerId = wicket ? (outPlayerId || currentStrikerId) : null;
    if (wicket) {
      match.score.wickets += 1;
      // Striker is out unless a specific outPlayerId is provided (e.g. non-striker run out)
      if (match.current.strikerId && String(match.current.strikerId) === String(recordedOutPlayerId)) {
        match.current.strikerId = null;
      } else if (match.current.nonStrikerId && String(match.current.nonStrikerId) === String(recordedOutPlayerId)) {
        match.current.nonStrikerId = null;
      }

      const { battingTeam } = getInningsTeams(match);
      const rawTeamSize = battingTeam?.players?.length;
      const teamSize = (typeof rawTeamSize === 'number' && rawTeamSize > 0)
        ? rawTeamSize
        : (match.maxPlayers || 11);
      const allOutThreshold = teamSize <= 1 ? 1 : Math.min(teamSize, match.maxPlayers || 11) - 1;

      if (match.score.wickets >= allOutThreshold) {
        if (match.innings === 1) {
          if (match.status !== 'completed') {
            match.status = 'break';
            match.target = match.score.runs + 1;
          }
        } else {
          match.status = 'completed';
        }
      }
    }

    // 4. Update balls & overs
    const recordedBallIndex = match.score.balls; // current legal balls (0-5)

    if (isLegalDelivery) {
      match.score.balls += 1;
    }

    const currentOver = match.score.overs;

    let overCompleted = false;
    if (match.score.balls === 6) {
      match.score.overs += 1;
      match.score.balls = 0;
      overCompleted = true;

      // Check if match completed by overs
      if (match.score.overs >= (match.overs || 20)) {
        if (match.innings === 1) {
          if (match.status !== 'completed') {
            match.status = 'break';
            match.target = match.score.runs + 1;
          }
        } else {
          match.status = 'completed';
        }
      }
    }

    // 5. Handle strike rotation
    if (!wicket || (wicket && wicketType === 'runOut')) {
      let rotateStrike = false;
      // Normal runs rotate strike if odd
      if (runs % 2 !== 0) {
        rotateStrike = true;
      }

      if (overCompleted) {
        rotateStrike = !rotateStrike;
      }

      if (rotateStrike && match.current.nonStrikerId) {
        const tempId = match.current.strikerId;
        match.current.strikerId = match.current.nonStrikerId;
        match.current.nonStrikerId = tempId;
      }
    } else {
      // If over completes on a wicket, the non-striker becomes the striker for the next over
      if (overCompleted && match.current.nonStrikerId) {
        match.current.strikerId = match.current.nonStrikerId;
        match.current.nonStrikerId = null;
      }
    }

    // 6. Increment lastEventId and push ball record
    match.lastEventId = (match.lastEventId || 0) + 1;

    const ballRecord = {
      over: currentOver,
      ball: recordedBallIndex,
      strikerId: currentStrikerId,
      nonStrikerId: currentNonStrikerId,
      bowlerId: currentBowlerId,
      runs,
      extra,
      extraRuns,
      wicket,
      wicketType,
      fielderId,
      outPlayerId: recordedOutPlayerId,
      ts: Date.now(),
      innings: match.innings || 1,
      eventId: match.lastEventId,
    };

    match.balls.push(ballRecord);

    // 7. Update currentOver array for real-time display
    if (!match.currentOver) {
      match.currentOver = [];
    }

    match.currentOver.push(formatBallDisplay(ballRecord));

    if (overCompleted) {
      match.currentOver = [];
    }

    // 8. Handle Free Hit logic
    // A free hit is awarded after a no-ball. It remains a free hit if the next ball is also a no-ball or wide.
    if (extra === 'noBall') {
      match.current.freeHit = true;
    } else if (isLegalDelivery) {
      match.current.freeHit = false;
    }
    // If it's a wide, freeHit remains true if it was already true

    return match;
  },

  /**
   * Undo the last ball of the current innings when match is live or in break and not finalized.
   * Recomputes score, currentOver, target, freeHit, status, and restores striker/nonStriker/bowler IDs.
   * @param {Object} match Mongoose Match document
   * @returns {Object} updated match object
   */
  undoLastBall: (match) => {
    if (!match) {
      throw new AppError('Match not found', 404);
    }
    if (match.finalizedAt) {
      throw new AppError('Cannot undo ball in a finalized match', 400);
    }
    if (!['live', 'break'].includes(match.status)) {
      throw new AppError('Can only undo balls while match is live or in innings break', 400);
    }
    if (!Array.isArray(match.balls) || match.balls.length === 0) {
      throw new AppError('No balls to undo', 400);
    }

    const currentInnings = match.innings || 1;
    const lastBall = match.balls[match.balls.length - 1];
    if ((lastBall.innings || 1) !== currentInnings) {
      throw new AppError('No balls in the current innings to undo', 400);
    }

    const poppedBall = match.balls.pop();
    const remainingInningsBalls = match.balls.filter((b) => (b.innings || 1) === currentInnings);

    const computed = computeMatchState(
      remainingInningsBalls,
      match.overs || 20,
      match.maxPlayers || 11,
      currentInnings === 2 ? (match.target ?? null) : null
    );

    const completedOvers = Math.floor(computed.legalBalls / 6);
    const ballsInOver = computed.legalBalls % 6;

    match.score = {
      runs: computed.totalRuns,
      wickets: computed.wickets,
      overs: completedOvers,
      balls: ballsInOver,
    };

    match.currentOver = remainingInningsBalls
      .filter((b) => b.over === completedOvers)
      .map(formatBallDisplay);

    let freeHit = false;
    for (const b of remainingInningsBalls) {
      if (b.extra === 'noBall') {
        freeHit = true;
      } else if (b.extra !== 'wide') {
        freeHit = false;
      }
    }

    if (!match.current) match.current = {};
    match.current.strikerId = poppedBall.strikerId;
    match.current.nonStrikerId = poppedBall.nonStrikerId ?? null;
    match.current.bowlerId = poppedBall.bowlerId;
    match.current.freeHit = freeHit;

    const { battingTeam } = getInningsTeams(match);
    const rawTeamSize = battingTeam?.players?.length;
    const teamSize =
      typeof rawTeamSize === 'number' && rawTeamSize > 0 ? rawTeamSize : (match.maxPlayers || 11);
    const allOutThreshold = teamSize <= 1 ? 1 : Math.min(teamSize, match.maxPlayers || 11) - 1;

    if (currentInnings === 1) {
      const isInnings1Done =
        completedOvers >= (match.overs || 20) || computed.wickets >= allOutThreshold;
      if (!isInnings1Done) {
        match.target = null;
        match.status = 'live';
      }
    } else {
      const isChaseWon = Boolean(match.target && computed.totalRuns >= match.target);
      const isInnings2Done =
        isChaseWon ||
        completedOvers >= (match.overs || 20) ||
        computed.wickets >= allOutThreshold;
      if (!isInnings2Done) {
        match.status = 'live';
      }
    }

    return match;
  },

  /**
   * Compute roles for a user in a match
   * @param {Object} match - Match document
   * @param {string} userId - User ID
   * @param {string} playerProfileId - Player Profile ID
   * @returns {string[]} Array of roles
   */
  computeUserRoles: (match, userId, playerProfileId) => {
    const roles = [];
    if (!match || !userId) return roles;

    const userIdStr = userId.toString();
    const creatorId = match.createdByUserId && (match.createdByUserId._id || match.createdByUserId).toString();
    if (creatorId === userIdStr) {
      roles.push('creator');
    }

    if (match.scorers && match.scorers.some(id => id && (id._id || id).toString() === userIdStr)) {
      roles.push('scorer');
    }

    const profileIdStr = playerProfileId?.toString();
    const isPlayer = profileIdStr && match.teams && match.teams.some(team =>
      team.players && team.players.some(p =>
        p.playerId && (p.playerId._id || p.playerId).toString() === profileIdStr
      )
    );

    if (isPlayer) {
      roles.push('player');
    }

    return roles;
  },

  /**
   * Finalize match: calculate stats and update profiles
   * @param {Object} match Mongoose Match document
   */
  finalizeMatch: async (match) => {
    // Task 2: Idempotency check
    if (match.status !== 'completed' || match.finalizedAt) return;

    const PlayerProfile = require('../models/PlayerProfile');
    const Performance = require('../models/Performance');
    const activityService = require('./activityService');
    const notificationService = require('../modules/notification/notification.service');

    const playerSet = new Set();
    (match.teams || []).forEach(team => {
      (team.players || []).forEach(p => {
        if (p.playerId) {
          playerSet.add((p.playerId._id || p.playerId).toString());
        }
      });
    });
    const players = Array.from(playerSet);

    for (const playerId of players) {
      // Calculate performance from balls array
      const battingBalls = match.balls.filter(b => b.strikerId && b.strikerId.toString() === playerId && b.extra !== 'wide');
      const runs = battingBalls.reduce((sum, b) => (
        b.extra !== 'bye' && b.extra !== 'legBye' ? sum + (b.runs || 0) : sum
      ), 0);
      const balls = battingBalls.length;
      const fours = battingBalls.filter(b => b.extra !== 'bye' && b.extra !== 'legBye' && b.runs === 4).length;
      const sixes = battingBalls.filter(b => b.extra !== 'bye' && b.extra !== 'legBye' && b.runs === 6).length;

      const bowlingBalls = match.balls.filter(b => b.bowlerId && b.bowlerId.toString() === playerId);
      const wickets = bowlingBalls.filter(
        b => b.wicket && b.wicketType !== 'runOut' && b.wicketType !== 'retired'
      ).length;
      const runsGiven = bowlingBalls.reduce((sum, b) => {
        const isExtraConceded = b.extra === 'wide' || b.extra === 'noBall';
        const penalty = isExtraConceded ? 1 : 0;
        // Bowler only charged for runs if not byes/leg-byes (unless it's a wide/no-ball)
        if (b.extra !== 'bye' && b.extra !== 'legBye') {
          return sum + penalty + (b.runs || 0) + (b.extraRuns || 0);
        }
        return sum + penalty; // Should only happen if wide/no-ball had byes (already handled)
      }, 0);
      const legalBowledBalls = bowlingBalls.filter(b => b.extra !== 'wide' && b.extra !== 'noBall').length;
      const overs = Math.floor(legalBowledBalls / 6) + (legalBowledBalls % 6) / 10;

      // 1. Create Performance (Source of Truth)
      await Performance.findOneAndUpdate(
        { matchId: match._id, playerId },
        {
          batting: { runs, balls, fours, sixes },
          bowling: { wickets, runsGiven, overs }
        },
        { upsert: true, new: true }
      );

      // 2. Update PlayerProfile stats (Cache)
      const profile = await PlayerProfile.findById(playerId);
      if (profile) {
        profile.stats.totalRuns += runs;
        profile.stats.totalWickets += wickets;
        profile.stats.matchesPlayed += 1;

        // Task 5: Achievements Generation
        if (runs >= 100) {
          profile.achievements.push({
            title: 'Century!',
            description: `Scored ${runs} runs in match ${match.matchId}`,
            matchId: match._id
          });
        } else if (runs >= 50) {
          profile.achievements.push({
            title: 'Half Century!',
            description: `Scored ${runs} runs in match ${match.matchId}`,
            matchId: match._id
          });
        }

        if (wickets >= 5) {
          profile.achievements.push({
            title: 'Five-wicket Haul!',
            description: `Took ${wickets} wickets in match ${match.matchId}`,
            matchId: match._id
          });
        }

        await profile.save();

        // 3. Create Activity
        await activityService.createActivity(profile.userId, 'match_played', match._id, { runs, wickets });
        if (runs >= 50) {
          await activityService.createActivity(profile.userId, 'fifty', match._id, { runs });
        }
        if (wickets >= 3) {
          await activityService.createActivity(profile.userId, 'wicket', match._id, { wickets });
        }

        // 4. Create Notification
        await notificationService.sendNotification({
          userId: profile.userId,
          type: 'info',
          title: 'Match Finalized',
          message: `Match ${match.matchId} has been finalized. Your stats: ${runs} runs, ${wickets} wickets.`,
          matchId: match._id,
          meta: { matchId: match.matchId, runs, wickets }
        });
      }
    }

    // Update Creator stats
    const creatorProfile = await PlayerProfile.findOne({ userId: match.createdByUserId });
    if (creatorProfile) {
      creatorProfile.stats.matchesCreated += 1;
      await creatorProfile.save();
      await activityService.createActivity(match.createdByUserId, 'match_created', match._id);
    }

    // Update Scorers stats
    if (match.scorers && match.scorers.length > 0) {
      for (const scorerId of match.scorers) {
        const scorerProfile = await PlayerProfile.findOne({ userId: scorerId });
        if (scorerProfile) {
          scorerProfile.stats.matchesScored += 1;
          await scorerProfile.save();
        }
      }
    }

    // 5. Set finalizedAt
    match.finalizedAt = new Date();
    await match.save();
  },

  /**
   * Recompute player stats from all Performance records
   * Task 3: Stats Source of Truth Fallback
   */
  recomputePlayerStats: async (playerProfileId) => {
    const Performance = require('../models/Performance');
    const PlayerProfile = require('../models/PlayerProfile');

    const performances = await Performance.find({ playerId: playerProfileId });

    const stats = {
      totalRuns: 0,
      totalWickets: 0,
      matchesPlayed: performances.length,
      matchesCreated: 0,
      matchesScored: 0
    };

    performances.forEach(p => {
      stats.totalRuns += p.batting.runs || 0;
      stats.totalWickets += p.bowling.wickets || 0;
    });

    const profile = await PlayerProfile.findById(playerProfileId);
    if (profile) {
      // Preserve created/scored counts as they aren't in Performance
      stats.matchesCreated = profile.stats.matchesCreated;
      stats.matchesScored = profile.stats.matchesScored;

      profile.stats = stats;
      await profile.save();
    }

    return stats;
  },

  /**
   * Get match history for a user
   * @param {string} userId - User ID
   * @param {string} playerProfileId - Player Profile ID
   */
  getMatchHistory: async (userId, playerProfileId) => {
    const Match = require('../models/Match');
    const orConditions = [
      { createdByUserId: userId },
      { scorers: userId },
    ];
    if (playerProfileId) {
      orConditions.push({ 'teams.players.playerId': playerProfileId });
    }
    return await Match.find({ $or: orConditions })
      .populate('createdByUserId', 'name avatar')
      .sort({ createdAt: -1 });
  },

  /**
   * Calculate detailed scorecard from balls array
   */
  calculateScorecard: (match) => {
    const scorecard = {
      batting: {}, // playerId -> { runs, balls, sixes, fours, status, dismissedBy, fielder }
      bowling: {}, // playerId -> { runs, balls, wickets, maidens, dots }
      extras: { wide: 0, noBall: 0, bye: 0, legBye: 0, total: 0 }
    };

    if (!match.balls) return scorecard;

    const overGroups = new Map();

    match.balls.forEach(ball => {
      const { strikerId, bowlerId, extra, wicket, wicketType, fielderId, outPlayerId } = ball;
      const runs = ball.runs || 0;
      const extraRuns = ball.extraRuns || 0;

      // 1. Batting Stats
      if (strikerId) {
        if (!scorecard.batting[strikerId]) {
          scorecard.batting[strikerId] = { runs: 0, balls: 0, sixes: 0, fours: 0, status: 'not out' };
        }

        const isLegal = extra !== 'wide';
        const isBatRun = extra !== 'bye' && extra !== 'legBye';
        if (isLegal) {
          scorecard.batting[strikerId].balls += 1;
          if (isBatRun) {
            scorecard.batting[strikerId].runs += runs;
            if (runs === 4) scorecard.batting[strikerId].fours += 1;
            if (runs === 6) scorecard.batting[strikerId].sixes += 1;
          }
        }
      }

      if (wicket) {
        const dismissedId = outPlayerId || strikerId;
        if (dismissedId) {
          if (!scorecard.batting[dismissedId]) {
            scorecard.batting[dismissedId] = { runs: 0, balls: 0, sixes: 0, fours: 0, status: 'not out' };
          }
          scorecard.batting[dismissedId].status = wicketType || 'out';
          scorecard.batting[dismissedId].dismissedBy = bowlerId;
          scorecard.batting[dismissedId].fielder = fielderId;
        }
      }

      // 2. Bowling Stats
      const isExtraConceded = extra === 'wide' || extra === 'noBall';
      const penalty = isExtraConceded ? 1 : 0;

      if (bowlerId) {
        if (!scorecard.bowling[bowlerId]) {
          scorecard.bowling[bowlerId] = { runs: 0, balls: 0, wickets: 0, maidens: 0, dots: 0, wides: 0, noBalls: 0 };
        }

        const isBowlerLegal = extra !== 'wide' && extra !== 'noBall';
        if (isBowlerLegal) {
          scorecard.bowling[bowlerId].balls += 1;
        }

        if (extra === 'wide') scorecard.bowling[bowlerId].wides += 1;
        if (extra === 'noBall') scorecard.bowling[bowlerId].noBalls += 1;

        // Runs conceded by bowler (wide and no-ball runs count, but byes/leg-byes don't)
        const runsConcededThisBall = (extra !== 'bye' && extra !== 'legBye')
          ? (penalty + runs + extraRuns)
          : 0;
        scorecard.bowling[bowlerId].runs += runsConcededThisBall;

        if (wicket && wicketType !== 'runOut' && wicketType !== 'retired') {
          scorecard.bowling[bowlerId].wickets += 1;
        }

        if (runs === 0 && !isExtraConceded) {
          scorecard.bowling[bowlerId].dots += 1;
        }

        // Track over group for maiden calculation
        const overKey = `${ball.innings || 1}:${ball.over}:${bowlerId}`;
        if (!overGroups.has(overKey)) {
          overGroups.set(overKey, { bowlerId, legalBalls: 0, runsConceded: 0 });
        }
        const overEntry = overGroups.get(overKey);
        if (isBowlerLegal) {
          overEntry.legalBalls += 1;
        }
        overEntry.runsConceded += runsConcededThisBall;
      }

      // 3. Extras
      if (extra) {
        if (extra === 'wide') {
          scorecard.extras.wide += 1 + runs + extraRuns;
        } else if (extra === 'noBall') {
          scorecard.extras.noBall += 1 + extraRuns; // 1 penalty + byes. Batted 'runs' are already on batter.
        } else {
          scorecard.extras[extra] = (scorecard.extras[extra] || 0) + (runs + extraRuns);
        }
        scorecard.extras.total = scorecard.extras.wide + scorecard.extras.noBall + scorecard.extras.bye + scorecard.extras.legBye;
      }
    });

    overGroups.forEach(({ bowlerId, legalBalls, runsConceded }) => {
      if (legalBalls === 6 && runsConceded === 0 && scorecard.bowling[bowlerId]) {
        scorecard.bowling[bowlerId].maidens += 1;
      }
    });

    return scorecard;
  },

  /**
   * Enrich match object with human-readable names for current players.
   * Also attaches `computed` snapshot from the pure engine (CRR, RRR, etc.).
   */
  enrichMatchWithNames: (match) => {
    const matchObj = match.toObject
      ? match.toObject()
      : { ...match, current: match.current ? { ...match.current } : match.current };
    const playerMap = new Map();

    // Create a map of all players in both teams (handles both populated and unpopulated playerId)
    (match.teams || []).forEach(team => {
      (team.players || []).forEach(p => {
        const pid = (p.playerId?._id || p.playerId)?.toString() || p.nameSnapshot;
        const displayName = p.playerId?.displayName || p.nameSnapshot;
        if (pid) {
          playerMap.set(pid, displayName);
        }
      });
    });

    if (matchObj.current) {
      matchObj.current.strikerName = playerMap.get(matchObj.current.strikerId?.toString()) || 'Striker';
      matchObj.current.nonStrikerName = playerMap.get(matchObj.current.nonStrikerId?.toString()) || 'Non-Striker';
      matchObj.current.bowlerName = playerMap.get(matchObj.current.bowlerId?.toString()) || 'Bowler';
    }

    const { battingTeamIndex } = getInningsTeams(match);
    matchObj.battingTeamIndex = battingTeamIndex;
    matchObj.battingTeam = battingTeamIndex === 1 ? 'teamB' : 'teamA';
    matchObj.currentOver = Array.isArray(matchObj.currentOver) ? matchObj.currentOver : [];

    matchObj.scorecard = matchService.calculateScorecard(match);

    // Map scorecard IDs to names for easier display while preserving keys
    const enrichedBatting = {};
    Object.keys(matchObj.scorecard.batting).forEach(id => {
      const bStats = matchObj.scorecard.batting[id];
      const name = playerMap.get(id) || id;
      const dismissedByName = playerMap.get(bStats.dismissedBy) || bStats.dismissedBy;
      const fielderName = playerMap.get(bStats.fielder) || bStats.fielder;

      enrichedBatting[id] = {
        ...bStats,
        name,
        dismissedByName,
        fielderName
      };
    });
    matchObj.scorecard.batting = enrichedBatting;

    const enrichedBowling = {};
    Object.keys(matchObj.scorecard.bowling).forEach(id => {
      enrichedBowling[id] = {
        ...matchObj.scorecard.bowling[id],
        name: playerMap.get(id) || id,
      };
    });
    matchObj.scorecard.bowling = enrichedBowling;

    // ── Attach computed engine snapshot (CRR / RRR) ──
    // target is only relevant in 2nd innings — read from match if stored, else null
    const target = matchObj.target ?? null;
    const currentInningsBalls = (match.balls || []).filter(b => (b.innings || 1) === (match.innings || 1));
    matchObj.computed = computeMatchState(
      currentInningsBalls,
      match.overs || 20,
      match.maxPlayers || 11,
      target
    );

    return matchObj;
  }
};

module.exports = matchService;
