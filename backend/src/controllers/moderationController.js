const { sendResponse } = require('../utils/response');
const catchAsync = require('../utils/catchAsync');
const moderationService = require('../services/moderationService');

const createReport = catchAsync(async (req, res) => {
  const report = await moderationService.createReport(req.user._id, req.body);
  res.status(201).json(sendResponse(true, 'Report submitted successfully', { report }));
});

const getBlocks = catchAsync(async (req, res) => {
  const blocks = await moderationService.getBlocks(req.user._id);
  res.status(200).json(sendResponse(true, 'Blocked users fetched successfully', blocks));
});

const blockUser = catchAsync(async (req, res) => {
  const result = await moderationService.blockUser(req.user._id, req.params.userId);
  res.status(200).json(sendResponse(true, 'User blocked successfully', result));
});

const unblockUser = catchAsync(async (req, res) => {
  const result = await moderationService.unblockUser(req.user._id, req.params.userId);
  res.status(200).json(sendResponse(true, 'User unblocked successfully', result));
});

const getFollowRequests = catchAsync(async (req, res) => {
  const requests = await moderationService.getFollowRequests(req.user._id);
  res.status(200).json(sendResponse(true, 'Follow requests fetched successfully', requests));
});

const respondFollowRequest = catchAsync(async (req, res) => {
  const action = req.body?.action ?? req.body?.status;
  const result = await moderationService.respondToFollowRequest(
    req.user,
    req.params.requestId,
    action
  );
  res.status(200).json(sendResponse(true, `Follow request ${action}`, result));
});

const getAdminReports = catchAsync(async (req, res) => {
  const result = await moderationService.getAdminReports(req.user, {
    status: req.query.status,
    targetType: req.query.targetType,
    page: req.query.page,
    limit: req.query.limit,
  });
  res.status(200).json(sendResponse(true, 'Reports fetched successfully', result));
});

const resolveReport = catchAsync(async (req, res) => {
  const result = await moderationService.resolveReport(req.user, req.params.reportId, req.body);
  res.status(200).json(sendResponse(true, 'Report updated successfully', result));
});

module.exports = {
  createReport,
  getBlocks,
  blockUser,
  unblockUser,
  getFollowRequests,
  respondFollowRequest,
  getAdminReports,
  resolveReport,
};
