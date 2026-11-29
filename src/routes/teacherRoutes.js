
const express = require('express');
const router = express.Router();

const {
    getTeachers,
    createTeacher,
    updateTeacher,
    updateTeacherStatus,
    deleteTeacher
} = require('../controllers/teacherController');

const { protect, authorize } = require('../middleware/authMiddleware');

router.use(protect, authorize('Admin'));

router.get('/', getTeachers);
router.post('/', createTeacher);
router.put('/:id', updateTeacher);
router.patch('/:id/status', updateTeacherStatus);
router.delete('/:id', deleteTeacher);

module.exports = router;
