const { sendResponse } = require('../utils/response');
const catchAsync = require('../utils/catchAsync');
const socialService = require('../services/socialService');
const userService = require('../services/userService');

const toggleLike = catchAsync(async (req, res) => {
  const io = req.app.get('io');
  const result = await socialService.toggleLike(req.params.matchId, req.user, io);
  res.status(200).json(sendResponse(true, result.liked ? 'Match liked' : 'Match unliked', result));
});

const toggleBookmark = catchAsync(async (req, res) => {
  const result = await socialService.toggleBookmark(req.params.matchId, req.user._id);
  res.status(200).json(sendResponse(true, result.bookmarked ? 'Match saved' : 'Match removed from saved', result));
});

const getComments = catchAsync(async (req, res) => {
  const result = await socialService.getComments(req.params.matchId, req.user?._id || null, {
    page: req.query.page,
    limit: req.query.limit,
  });
  res.status(200).json(sendResponse(true, 'Comments fetched successfully', result));
});

const addComment = catchAsync(async (req, res) => {
  const io = req.app.get('io');
  const result = await socialService.addComment(req.params.matchId, req.user, req.body?.text, io);
  res.status(201).json(sendResponse(true, 'Comment added successfully', result));
});

const deleteComment = catchAsync(async (req, res) => {
  const io = req.app.get('io');
  const result = await socialService.deleteComment(req.params.matchId, req.params.commentId, req.user._id, io);
  res.status(200).json(sendResponse(true, 'Comment deleted successfully', result));
});

const getMyBookmarks = catchAsync(async (req, res) => {
  const matches = await socialService.getBookmarkedMatches(req.user._id);
  res.status(200).json(sendResponse(true, 'Saved matches fetched successfully', matches));
});

const getUserProfileById = catchAsync(async (req, res) => {
  const data = await userService.getFullProfile(req.params.userId, req.user?._id || null);
  res.status(200).json(sendResponse(true, 'Profile fetched successfully', data));
});

const toggleFollow = catchAsync(async (req, res) => {
  const result = await socialService.toggleFollow(req.user, req.params.userId);
  res.status(200).json(sendResponse(true, result.following ? 'Followed user' : 'Unfollowed user', result));
});

const getFollowers = catchAsync(async (req, res) => {
  const users = await socialService.getFollowList(req.params.userId, 'followers', req.user?._id || null);
  res.status(200).json(sendResponse(true, 'Followers fetched successfully', users));
});

const getFollowing = catchAsync(async (req, res) => {
  const users = await socialService.getFollowList(req.params.userId, 'following', req.user?._id || null);
  res.status(200).json(sendResponse(true, 'Following fetched successfully', users));
});

module.exports = {
  toggleLike,
  toggleBookmark,
  getComments,
  addComment,
  deleteComment,
  getMyBookmarks,
  getUserProfileById,
  toggleFollow,
  getFollowers,
  getFollowing,
};
