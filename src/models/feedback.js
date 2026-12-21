
const mongoose = require('mongoose');

const feedbackResponseSchema = new mongoose.Schema({
    responderId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },

    message: {
        type: String,
        required: [true, 'Vui lòng nhập nội dung phản hồi'],
        trim: true
    },

    createdAt: {
        type: Date,
        default: Date.now
    }
}, {
    _id: true
});

const feedbackSchema = new mongoose.Schema({
    studentId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Student',
        required: [true, 'Không xác định được sinh viên gửi phản hồi']
    },

    category: {
        type: String,
        enum: [
            'Training',
            'Lecturer',
            'Facilities',
            'Tuition',
            'StudentAffairs',
            'Other'
        ],
        required: [true, 'Vui lòng chọn loại phản hồi']
    },

    title: {
        type: String,
        required: [true, 'Vui lòng nhập tiêu đề'],
        trim: true,
        maxlength: 200
    },

    content: {
        type: String,
        required: [true, 'Vui lòng nhập nội dung phản hồi'],
        trim: true,
        maxlength: 5000
    },

    status: {
        type: String,
        enum: [
            'Pending',
            'Processing',
            'Responded',
            'Closed'
        ],
        default: 'Pending'
    },

    responses: {
        type: [feedbackResponseSchema],
        default: []
    },

    respondedAt: {
        type: Date,
        default: null
    },

    closedAt: {
        type: Date,
        default: null
    }
}, {
    timestamps: true,
    collection: 'feedbacks'
});

feedbackSchema.index({
    studentId: 1,
    createdAt: -1
});

feedbackSchema.index({
    status: 1,
    category: 1,
    createdAt: -1
});

module.exports = mongoose.models.Feedback
    || mongoose.model('Feedback', feedbackSchema);
