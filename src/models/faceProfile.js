
const mongoose = require('mongoose');

const faceProfileSchema = new mongoose.Schema({
    studentId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Student',
        required: true,
        unique: true
    },

    imagePath: {
        type: String,
        required: true,
        trim: true
    },

    faceEmbedding: {
        type: [Number],
        required: true,
        select: false,
        validate: {
            validator: function (value) {
                return (
                    Array.isArray(value) &&
                    value.length === 128 &&
                    value.every(number => Number.isFinite(number))
                );
            },
            message: 'Vector khuôn mặt phải có đúng 128 giá trị số hợp lệ.'
        }
    },

    modelVersion: {
        type: String,
        default: 'yunet-sface-v1',
        trim: true
    },

    consentGiven: {
        type: Boolean,
        required: true,
        default: false
    },

    consentAt: {
        type: Date,
        required: function () {
            return this.consentGiven === true;
        }
    },

    consentVersion: {
        type: String,
        required: true,
        default: 'v1',
        trim: true
    },

    status: {
        type: String,
        enum: ['Pending', 'Active', 'Inactive'],
        default: 'Pending',
        validate: {
            validator: function (value) {
                return value !== 'Active' || this.consentGiven === true;
            },
            message: 'Không thể kích hoạt hồ sơ khi sinh viên chưa đồng ý đăng ký khuôn mặt.'
        }
    }
}, {
    timestamps: true,
    collection: 'faceProfiles'
});

module.exports = mongoose.model(
    'FaceProfile',
    faceProfileSchema
);
