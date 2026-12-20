
const mongoose = require('mongoose');

const examScheduleSchema = new mongoose.Schema({
    courseOfferingId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'CourseOffering',
        required: true
    },
    examPeriod: {
        type: String,
        enum: ['Midterm', 'Final', 'Retake', 'Other'],
        default: 'Other',
        required: true
    },
    examDate: {
        type: Date,
        required: true
    },
    startTime: {
        type: String,
        required: true,
        trim: true
    },
    endTime: {
        type: String,
        required: true,
        trim: true
    },
    room: {
        type: String,
        required: true,
        trim: true
    },
    examType: {
        type: String,
        enum: ['Written', 'Practical', 'Oral', 'Online'],
        default: 'Written'
    },
    notes: {
        type: String,
        trim: true,
        default: ''
    },
    status: {
        type: String,
        enum: ['Scheduled', 'Completed', 'Cancelled'],
        default: 'Scheduled'
    }
}, {
    timestamps: true,
    collection: 'examSchedules'
});

examScheduleSchema.index({
    courseOfferingId: 1,
    examDate: 1
});

examScheduleSchema.index({
    examPeriod: 1,
    status: 1
});

module.exports = mongoose.models.ExamSchedule
    || mongoose.model('ExamSchedule', examScheduleSchema);
