
const express = require('express');
const router = express.Router();

const {
    register,
    login,
    getMe,
    changePassword,
    forgotPassword,
    verifyResetOtp,
    resetPassword
} = require('../controllers/authController');

const { protect, authorize } = require('../middleware/authMiddleware');

router.post('/register', register);
router.post('/login', login);

router.post('/forgot-password', forgotPassword);
router.post('/verify-reset-otp', verifyResetOtp);
router.post('/reset-password', resetPassword);

router.get('/me', protect, getMe);
router.put('/change-password', protect, changePassword);

router.get('/admin-test', protect, authorize('Admin'), (req, res) => {
    res.json({
        success: true,
        message: 'Bạn có quyền Admin'
    });
});

router.get('/teacher-test', protect, authorize('Teacher'), (req, res) => {
    res.json({
        success: true,
        message: 'Bạn có quyền Teacher'
    });
});

module.exports = router;
