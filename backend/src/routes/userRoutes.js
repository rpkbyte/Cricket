/**
 * @route   /api/v1/users
 * @desc    Routes for managing user profiles and preferences.
 */
const express = require('express');

const {
  getMe,
  updateMe,
  uploadAvatar,
  updatePrivacy,
  deleteMe,
  getDashboard,
} = require('../controllers/userController');
const { getMyMatches } = require('../controllers/matchController');
const socialController = require('../controllers/socialController');
const { registerFCMToken } = require('../modules/notification/notification.controller');
const { protect, optionalProtect } = require('../middleware/auth');

const router = express.Router();

// Protected user self-routes (declared before /:userId so /me never collides)
router.get('/me/dashboard', protect, getDashboard);
router.get('/me', protect, getMe);
router.patch('/me', protect, updateMe);
router.post('/me/avatar', protect, uploadAvatar);
router.patch('/me/privacy', protect, updatePrivacy);
router.delete('/me', protect, deleteMe);
router.get('/me/matches', protect, getMyMatches);
router.get('/me/bookmarks', protect, socialController.getMyBookmarks);
router.post('/register-fcm-token', protect, registerFCMToken);

// Public / optional-auth user social profile & follow routes
router.get('/:userId/profile', optionalProtect, socialController.getUserProfileById);
router.get('/:userId/followers', optionalProtect, socialController.getFollowers);
router.get('/:userId/following', optionalProtect, socialController.getFollowing);
router.post('/:userId/follow', protect, socialController.toggleFollow);

module.exports = router;
