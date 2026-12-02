
const express = require('express');
const router = express.Router();

const {
    getCurriculum,
    getCurriculumBySemester
} = require('../controllers/curriculumController');

const { protect, authorize } = require('../middleware/authMiddleware');

router.get(
    '/',
    protect,
    authorize('Admin', 'Teacher', 'Student'),
    getCurriculum
);

router.get(
    '/semester/:semesterNumber',
    protect,
    authorize('Admin', 'Teacher', 'Student'),
    getCurriculumBySemester
);

module.exports = router;
