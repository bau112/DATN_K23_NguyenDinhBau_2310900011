
const express = require('express');
const router = express.Router();

const feedbackController = require('../controllers/feedbackController');
const { protect, authorize } = require('../middleware/authMiddleware');

// Sinh viên xem danh sách phản hồi của mình
router.get(
    '/my-feedbacks',
    protect,
    authorize('Student'),
    feedbackController.getMyFeedbacks
);

// Admin xem toàn bộ phản hồi
router.get(
    '/',
    protect,
    authorize('Admin'),
    feedbackController.getAdminFeedbacks
);

// Sinh viên gửi phản hồi
router.post(
    '/',
    protect,
    authorize('Student'),
    feedbackController.createFeedback
);

// Admin và sinh viên xem chi tiết phản hồi
router.get(
    '/:id',
    protect,
    feedbackController.getFeedbackById
);

// Admin trả lời phản hồi
router.post(
    '/:id/replies',
    protect,
    authorize('Admin'),
    feedbackController.replyFeedback
);

// Admin cập nhật trạng thái phản hồi
router.patch(
    '/:id/status',
    protect,
    authorize('Admin'),
    feedbackController.updateFeedbackStatus
);

module.exports = router;
