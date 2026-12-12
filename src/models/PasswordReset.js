
const mongoose = require('mongoose');

const passwordResetSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
        unique: true
    },
    email: {
        type: String,
        required: true,
        lowercase: true,
        trim: true
    },
    otpHash: {
        type: String,
        default: null
    },
    otpExpiresAt: {
        type: Date,
        default: null
    },
    attempts: {
        type: Number,
        default: 0
    },
    lastSentAt: {
        type: Date,
        default: null
    },
    resetTokenHash: {
        type: String,
        default: null
    },
    resetTokenExpiresAt: {
        type: Date,
        default: null
    },
    cleanupAt: {
        type: Date,
        required: true
    }
}, {
    timestamps: true,
    collection: 'password_resets'
});

passwordResetSchema.index(
    { cleanupAt: 1 },
    { expireAfterSeconds: 0 }
);

module.exports = mongoose.model('PasswordReset', passwordResetSchema);
