
const fs = require('fs/promises');
const path = require('path');
const { randomUUID } = require('crypto');
const sharp = require('sharp');

const Student = require('../models/Student');
const FaceProfile = require('../models/faceProfile');

const {
    extractFaceEmbedding
} = require('../services/faceRecognitionService');

const STORAGE_DIRECTORY = path.resolve(
    __dirname,
    '../../storage/face-profiles'
);

const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

const ALLOWED_FORMATS = [
    'jpeg',
    'png',
    'webp'
];

function getStudentId(req) {
    return req.user?.studentId || null;
}

function getStoredImagePath(relativePath) {
    if (!relativePath) return null;

    const absolutePath = path.resolve(
        __dirname,
        '../../',
        relativePath
    );

    const storageRoot = STORAGE_DIRECTORY + path.sep;

    if (!absolutePath.startsWith(storageRoot)) {
        return null;
    }

    return absolutePath;
}

async function removeStoredImage(relativePath) {
    const absolutePath = getStoredImagePath(relativePath);

    if (!absolutePath) return;

    try {
        await fs.unlink(absolutePath);
    } catch (error) {
        if (error.code !== 'ENOENT') {
            console.error(
                'Không thể xóa ảnh khuôn mặt cũ:',
                error.message
            );
        }
    }
}

function sendError(res, status, message) {
    return res.status(status).json({
        success: false,
        message
    });
}

const getMyFaceProfile = async (req, res) => {
    try {
        const studentId = getStudentId(req);

        if (!studentId) {
            return sendError(
                res,
                404,
                'Tài khoản chưa được liên kết với hồ sơ sinh viên.'
            );
        }

        const profile = await FaceProfile.findOne({
            studentId
        }).select(
            'status modelVersion consentGiven consentAt consentVersion createdAt updatedAt'
        );

        if (!profile) {
            return res.status(200).json({
                success: true,
                message: 'Sinh viên chưa đăng ký khuôn mặt.',
                data: {
                    registered: false,
                    status: null,
                    consentGiven: false
                }
            });
        }

        return res.status(200).json({
            success: true,
            message: 'Lấy thông tin khuôn mặt thành công.',
            data: {
                registered: true,
                status: profile.status,
                modelVersion: profile.modelVersion,
                consentGiven: profile.consentGiven,
                consentAt: profile.consentAt,
                consentVersion: profile.consentVersion,
                createdAt: profile.createdAt,
                updatedAt: profile.updatedAt
            }
        });
    } catch (error) {
        console.error(
            'Lỗi lấy FaceProfile:',
            error.message
        );

        return sendError(
            res,
            500,
            'Không thể tải thông tin đăng ký khuôn mặt.'
        );
    }
};

const registerFaceProfile = async (req, res) => {
    let newImagePath = null;

    try {
        const studentId = getStudentId(req);

        if (!studentId) {
            return sendError(
                res,
                404,
                'Tài khoản chưa được liên kết với hồ sơ sinh viên.'
            );
        }

        const consentGiven =
            req.body?.consentGiven === true ||
            req.body?.consentGiven === 'true';

        if (!consentGiven) {
            return sendError(
                res,
                400,
                'Bạn cần đồng ý với thông báo sử dụng dữ liệu khuôn mặt trước khi đăng ký.'
            );
        }

        if (!req.file || !req.file.buffer) {
            return sendError(
                res,
                400,
                'Vui lòng chụp và gửi ảnh khuôn mặt.'
            );
        }

        if (req.file.size > MAX_IMAGE_SIZE) {
            return sendError(
                res,
                413,
                'Ảnh không được vượt quá 5 MB.'
            );
        }

        const studentExists = await Student.exists({
            _id: studentId
        });

        if (!studentExists) {
            return sendError(
                res,
                404,
                'Không tìm thấy hồ sơ sinh viên.'
            );
        }

        const metadata = await sharp(req.file.buffer, {
            limitInputPixels: 25000000
        }).metadata();

        if (!ALLOWED_FORMATS.includes(metadata.format)) {
            return sendError(
                res,
                400,
                'Chỉ chấp nhận ảnh JPG, PNG hoặc WEBP.'
            );
        }

        if (
            !metadata.width ||
            !metadata.height ||
            metadata.width < 160 ||
            metadata.height < 160
        ) {
            return sendError(
                res,
                400,
                'Ảnh quá nhỏ. Vui lòng chụp lại khuôn mặt rõ nét.'
            );
        }

        const recognition = await extractFaceEmbedding(
            req.file.buffer
        );

        const imageFileName =
            `${studentId}-${randomUUID()}.jpg`;

        await fs.mkdir(
            STORAGE_DIRECTORY,
            { recursive: true }
        );

        const imageAbsolutePath = path.join(
            STORAGE_DIRECTORY,
            imageFileName
        );

        await sharp(req.file.buffer, {
            limitInputPixels: 25000000
        })
            .rotate()
            .resize(1280, 1280, {
                fit: 'inside',
                withoutEnlargement: true
            })
            .jpeg({
                quality: 90
            })
            .toFile(imageAbsolutePath);

        newImagePath = path.posix.join(
            'storage',
            'face-profiles',
            imageFileName
        );

        let profile = await FaceProfile.findOne({
            studentId
        });

        const oldImagePath = profile?.imagePath;

        if (!profile) {
            profile = new FaceProfile({
                studentId
            });
        }

        profile.imagePath = newImagePath;
        profile.faceEmbedding = recognition.embedding;
        profile.modelVersion = recognition.modelVersion;
        profile.consentGiven = true;
        profile.consentAt = new Date();
        profile.consentVersion = 'v1';
        profile.status = 'Active';

        await profile.save();

        if (
            oldImagePath &&
            oldImagePath !== newImagePath
        ) {
            await removeStoredImage(oldImagePath);
        }

        newImagePath = null;

        return res.status(200).json({
            success: true,
            message: 'Đăng ký khuôn mặt thành công.',
            data: {
                registered: true,
                status: profile.status,
                modelVersion: profile.modelVersion,
                confidence: recognition.confidence,
                embeddingDimensions: recognition.embedding.length,
                consentGiven: profile.consentGiven,
                consentAt: profile.consentAt,
                updatedAt: profile.updatedAt
            }
        });
    } catch (error) {
        if (newImagePath) {
            await removeStoredImage(newImagePath);
        }

        console.error(
            'Lỗi đăng ký khuôn mặt:',
            error.message
        );

        if (error.code === 11000) {
            return sendError(
                res,
                409,
                'Hồ sơ khuôn mặt đã tồn tại. Vui lòng thử đăng ký lại.'
            );
        }

        return sendError(
            res,
            500,
            error.message || 'Không thể đăng ký khuôn mặt.'
        );
    }
};

module.exports = {
    getMyFaceProfile,
    registerFaceProfile
};
