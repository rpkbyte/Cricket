const { sendResponse } = require('../utils/response');
const catchAsync = require('../utils/catchAsync');
const userService = require('../services/userService');

/**
 * @desc    Get current authenticated user's profile
 * @route   GET /api/v1/users/me
 * @access  Private
 */
const getMe = catchAsync(async (req, res) => {
  const profile = await userService.getFullProfile(req.user._id, req.user._id);
  res.status(200).json(sendResponse(true, 'Profile fetched successfully', profile));
});

/**
 * @desc    Update current authenticated user's profile
 * @route   PATCH /api/v1/users/me
 * @access  Private
 */
const updateMe = catchAsync(async (req, res) => {
  const user = await userService.updateProfile(req.user._id, req.body);
  res.status(200).json(sendResponse(true, 'Profile updated successfully', user));
});

/**
 * @desc    Upload or update current user's avatar (supports up to 512kb JSON body / 400KB base64 image)
 * @route   POST /api/v1/users/me/avatar
 * @access  Private
 */
const uploadAvatar = catchAsync(async (req, res) => {
  if (!req.body || req.body.avatar === undefined) {
    return res.status(400).json(sendResponse(false, 'avatar field is required'));
  }
  const result = await userService.updateProfile(req.user._id, { avatar: req.body.avatar });
  res.status(200).json(sendResponse(true, 'Avatar updated successfully', result));
});

/**
 * @desc    Update current user's privacy setting
 * @route   PATCH /api/v1/users/me/privacy
 * @access  Private
 */
const updatePrivacy = catchAsync(async (req, res) => {
  const result = await userService.updatePrivacy(req.user._id, req.body?.isPrivate);
  res.status(200).json(sendResponse(true, 'Privacy settings updated successfully', result));
});

/**
 * @desc    Deactivate and anonymize current user's account
 * @route   DELETE /api/v1/users/me
 * @access  Private
 */
const deleteMe = catchAsync(async (req, res) => {
  await userService.deleteAccount(req.user._id);
  res.status(200).json(sendResponse(true, 'Account deleted successfully'));
});

/**
 * @desc    Get dashboard aggregation data
 * @route   GET /api/v1/users/me/dashboard
 * @access  Private
 */
const getDashboard = catchAsync(async (req, res) => {
  const data = await userService.getDashboardData(req.user._id);
  res.status(200).json(sendResponse(true, 'Dashboard data fetched successfully', data));
});

module.exports = {
  getMe,
  getDashboard,
  updateMe,
  uploadAvatar,
  updatePrivacy,
  deleteMe,
};
