const express = require('express');
const {
  checkHealth,
  createMatch,
  getMatchById,
  startMatch,
  addBall,
  undoBall,
  getPublicMatches,
  invitePlayer,
  playerResponse,
  requestScorer,
  scorerResponse,
  replacePlayer,
  updateToss,
  deleteMatch,
  setCurrentPlayers,
  startSecondInnings,
  takeBreak,
} = require('../controllers/matchController');

const socialController = require('../controllers/socialController');

const { protect, optionalProtect } = require('../middleware/auth');
const { canScoreMatch, isMatchCreator } = require('../middleware/matchMiddleware');

const router = express.Router();

// Health check
router.get('/health', checkHealth);

// Match retrieval (Public, optional auth for roles / social / private access checks)
router.get('/public', optionalProtect, getPublicMatches);
router.get('/:matchId/comments', optionalProtect, socialController.getComments);
router.get('/:matchId', optionalProtect, getMatchById);

// Protected routes
router.use(protect);

// Match management
router.post('/create', createMatch);
router.patch('/:matchId/start', canScoreMatch, startMatch);
router.post('/:matchId/ball', canScoreMatch, addBall);
router.post('/:matchId/undo-ball', canScoreMatch, undoBall);

// Social actions
router.post('/:matchId/like', socialController.toggleLike);
router.post('/:matchId/bookmark', socialController.toggleBookmark);
router.post('/:matchId/comments', socialController.addComment);
router.delete('/:matchId/comments/:commentId', socialController.deleteComment);

// New Match Flows
router.post('/:id/invite-player', invitePlayer);
router.patch('/:id/player-response', playerResponse);
router.post('/:id/request-scorer', requestScorer);
router.patch('/:id/scorer-response', scorerResponse);
router.patch('/:id/replace-player', replacePlayer);
router.patch('/:matchId/toss', canScoreMatch, updateToss);
router.patch('/:matchId/set-players', canScoreMatch, setCurrentPlayers);
router.patch('/:matchId/start-second-innings', canScoreMatch, startSecondInnings);
router.patch('/:matchId/break', canScoreMatch, takeBreak);
router.delete('/:matchId', isMatchCreator, deleteMatch);

module.exports = router;
