
const express = require('express');
const router = express.Router();

const conductScoreController = require('../controllers/conductScoreController');
const { protect, authorize } = require('../middleware/authMiddleware');

router.get(
    '/my-scores',
    protect,
    authorize('Student'),
    conductScoreController.getMyConductScores
);

router.get(
    '/',
    protect,
    authorize('Admin'),
    conductScoreController.getConductScores
);

router.get(
    '/:id',
    protect,
    authorize('Admin'),
    conductScoreController.getConductScoreById
);

router.post(
    '/',
    protect,
    authorize('Admin'),
    conductScoreController.createConductScore
);

router.put(
    '/:id',
    protect,
    authorize('Admin'),
    conductScoreController.updateConductScore
);

router.patch(
    '/:id/status',
    protect,
    authorize('Admin'),
    conductScoreController.updateConductScoreStatus
);

router.delete(
    '/:id',
    protect,
    authorize('Admin'),
    conductScoreController.deleteConductScore
);

module.exports = router;
