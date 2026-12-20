
const express = require('express');
const router = express.Router();

const tuitionController = require('../controllers/tuitionController');
const { protect, authorize } = require('../middleware/authMiddleware');

router.get(
    '/my-tuitions',
    protect,
    authorize('Student'),
    tuitionController.getMyTuitions
);

router.get(
    '/rates',
    protect,
    authorize('Admin'),
    tuitionController.getTuitionRates
);

router.put(
    '/rates',
    protect,
    authorize('Admin'),
    tuitionController.setTuitionRate
);

router.post(
    '/generate',
    protect,
    authorize('Admin'),
    tuitionController.generateTuition
);

router.get(
    '/',
    protect,
    authorize('Admin'),
    tuitionController.getAdminTuitions
);

router.put(
    '/:id/due-date',
    protect,
    authorize('Admin'),
    tuitionController.updateTuitionDueDate
);

router.get(
    '/:id',
    protect,
    authorize('Admin'),
    tuitionController.getTuitionById
);

router.post(
    '/:id/payments',
    protect,
    authorize('Admin'),
    tuitionController.recordPayment
);

module.exports = router;
