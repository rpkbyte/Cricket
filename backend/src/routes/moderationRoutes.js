const express = require('express');
const moderationController = require('../controllers/moderationController');
const { protect } = require('../middleware/auth');

const router = express.Router();

router.use(protect);

// User reporting & blocking
router.post('/reports', moderationController.createReport);
router.get('/blocks', moderationController.getBlocks);
router.post('/blocks/:userId', moderationController.blockUser);
router.delete('/blocks/:userId', moderationController.unblockUser);

// Private account follow requests
router.get('/follow-requests', moderationController.getFollowRequests);
router.patch('/follow-requests/:requestId', moderationController.respondFollowRequest);

// Moderator / Admin report review endpoints
router.get('/admin/reports', moderationController.getAdminReports);
router.patch('/admin/reports/:reportId', moderationController.resolveReport);

module.exports = router;
