
const mongoose = require('mongoose');

const courseOfferingSchema = new mongoose.Schema({
    courseCode: {
        type: String,
        required: true,
        unique: true,
        trim: true,
        uppercase: true
    },

    subjectId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Subject',
        required: true
    },

    semesterId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Semester',
        required: true
    },

    classId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Class',
        required: true
    },

    teacherId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },

    schedule: [{
        dayOfWeek: {
            type: Number,
            min: 2,
            max: 8,
            required: true
        },

        startPeriod: {
            type: Number,
            min: 1,
            required: true
        },

        endPeriod: {
            type: Number,
            min: 1,
            required: true
        },

        startTime: {
            type: String,
            trim: true,
            match: /^([01]\d|2[0-3]):[0-5]\d$/
        },

        endTime: {
            type: String,
            trim: true,
            match: /^([01]\d|2[0-3]):[0-5]\d$/
        },

        room: {
            type: String,
            trim: true,
            required: true
        }
    }],

    maxStudents: {
        type: Number,
        default: 50,
        min: 1
    },

    status: {
        type: String,
        enum: ['Open', 'Closed', 'Completed'],
        default: 'Open'
    }
}, {
    timestamps: true,
    collection: 'courseOfferings'
});

courseOfferingSchema.pre('validate', function () {
    for (const item of this.schedule) {
        if (item.startPeriod > item.endPeriod) {
            this.invalidate(
                'schedule',
                'Tiết bắt đầu không được lớn hơn tiết kết thúc.'
            );
        }

        if (item.startTime && item.endTime) {
            if (item.startTime >= item.endTime) {
                this.invalidate(
                    'schedule',
                    'Giờ kết thúc phải sau giờ bắt đầu.'
                );
            }
        }
    }
});

module.exports = mongoose.model(
    'CourseOffering',
    courseOfferingSchema
);
