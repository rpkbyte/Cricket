const { sendResponse } = require('../utils/response');
const catchAsync = require('../utils/catchAsync');
const activityService = require('../services/activityService');

/**
 * @desc    Get recent activity feed
 * @route   GET /api/v1/feed
 * @access  Public (optional auth for private match & block filtering)
 */
const getFeed = catchAsync(async (req, res) => {
  const activities = await activityService.getRecentActivities(20, req.user?._id || null);
  res.status(200).json(sendResponse(true, 'Feed fetched successfully', activities));
});

module.exports = {
  getFeed,
};
