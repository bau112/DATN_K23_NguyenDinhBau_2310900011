
const express = require('express');
const multer = require('multer');

const router = express.Router();

const faceProfileController = require('../controllers/faceProfileController');
const { protect, authorize } = require('../middleware/authMiddleware');

const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: MAX_IMAGE_SIZE,
        files: 1
    },
    fileFilter: (req, file, callback) => {
        const allowedTypes = [
            'image/jpeg',
            'image/png',
            'image/webp'
        ];

        if (!allowedTypes.includes(file.mimetype)) {
            return callback(
                new Error('Chỉ chấp nhận ảnh JPG, PNG hoặc WEBP.')
            );
        }

        callback(null, true);
    }
});

const uploadFaceImage = (req, res, next) => {
    upload.single('faceImage')(req, res, error => {
        if (!error) {
            return next();
        }

        if (error instanceof multer.MulterError) {
            if (error.code === 'LIMIT_FILE_SIZE') {
                return res.status(413).json({
                    success: false,
                    message: 'Ảnh không được vượt quá 5 MB.'
                });
            }

            return res.status(400).json({
                success: false,
                message: error.message
            });
        }

        return res.status(400).json({
            success: false,
            message: error.message || 'Không thể tải ảnh lên.'
        });
    });
};

router.get(
    '/me',
    protect,
    authorize('Student'),
    faceProfileController.getMyFaceProfile
);

router.post(
    '/register',
    protect,
    authorize('Student'),
    uploadFaceImage,
    faceProfileController.registerFaceProfile
);

module.exports = router;
