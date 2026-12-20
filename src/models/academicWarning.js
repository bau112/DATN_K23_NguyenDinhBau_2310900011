
const mongoose = require('mongoose');

const academicWarningSchema = new mongoose.Schema({
    studentId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Student',
        required: [true, 'Vui lòng chọn sinh viên']
    },

    type: {
        type: String,
        enum: ['LegalViolation', 'SchoolRuleViolation'],
        required: [true, 'Vui lòng chọn loại vi phạm']
    },

    title: {
        type: String,
        required: [true, 'Vui lòng nhập tiêu đề cảnh báo'],
        trim: true,
        maxlength: 200
    },

    description: {
        type: String,
        required: [true, 'Vui lòng nhập nội dung vi phạm'],
        trim: true
    },

    incidentDate: {
        type: Date,
        required: [true, 'Vui lòng chọn ngày vi phạm']
    },

    severity: {
        type: String,
        enum: ['Low', 'Medium', 'High'],
        default: 'Medium'
    },

    actionTaken: {
        type: String,
        trim: true,
        default: ''
    },

    status: {
        type: String,
        enum: ['Active', 'Resolved', 'Cancelled'],
        default: 'Active'
    },

    createdBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },

    resolvedAt: {
        type: Date,
        default: null
    }
}, {
    timestamps: true,
    collection: 'academicwarnings'
});

academicWarningSchema.index({ studentId: 1, status: 1 });
academicWarningSchema.index({ type: 1, incidentDate: -1 });

module.exports = mongoose.models.AcademicWarning
    || mongoose.model('AcademicWarning', academicWarningSchema);
