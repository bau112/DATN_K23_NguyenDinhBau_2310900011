
const express = require('express');
const router = express.Router();

const academicWarningController = require('../controllers/academicWarningController');
const { protect, authorize } = require('../middleware/authMiddleware');

router.get(
    '/my-warnings',
    protect,
    authorize('Student'),
    academicWarningController.getMyWarnings
);

router.get(
    '/',
    protect,
    authorize('Admin'),
    academicWarningController.getAdminWarnings
);

router.post(
    '/',
    protect,
    authorize('Admin'),
    academicWarningController.createWarning
);

router.put(
    '/:id',
    protect,
    authorize('Admin'),
    academicWarningController.updateWarning
);

router.delete(
    '/:id',
    protect,
    authorize('Admin'),
    academicWarningController.deleteWarning
);

module.exports = router;
