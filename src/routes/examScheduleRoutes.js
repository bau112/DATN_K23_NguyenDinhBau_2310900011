
const express = require('express');
const router = express.Router();

const examScheduleController = require('../controllers/examScheduleController');
const { protect, authorize } = require('../middleware/authMiddleware');

router.get(
    '/my-exams',
    protect,
    authorize('Student'),
    examScheduleController.getMyExamSchedules
);

router.get(
    '/',
    protect,
    authorize('Admin'),
    examScheduleController.getExamSchedules
);

router.get(
    '/:id',
    protect,
    authorize('Admin'),
    examScheduleController.getExamScheduleById
);

router.post(
    '/',
    protect,
    authorize('Admin'),
    examScheduleController.createExamSchedule
);

router.put(
    '/:id',
    protect,
    authorize('Admin'),
    examScheduleController.updateExamSchedule
);

router.delete(
    '/:id',
    protect,
    authorize('Admin'),
    examScheduleController.deleteExamSchedule
);

module.exports = router;
