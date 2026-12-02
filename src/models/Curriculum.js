
const mongoose = require('mongoose');

const curriculumCourseSchema = new mongoose.Schema({
    courseCode: {
        type: String,
        required: true,
        trim: true
    },
    courseName: {
        type: String,
        required: true,
        trim: true
    },
    knowledgeBlock: {
        type: String,
        default: ''
    },
    semesterNumber: {
        type: Number,
        required: true,
        min: 1,
        max: 7
    },
    credits: {
        type: Number,
        required: true,
        min: 0
    },
    periods: {
        type: Number,
        default: 0,
        min: 0
    },
    prerequisite: {
        type: String,
        default: ''
    },
    isRequired: {
        type: Boolean,
        default: false
    },
    isElective: {
        type: Boolean,
        default: false
    },
    electiveGroup: {
        type: Number,
        default: null
    },
    note: {
        type: String,
        default: ''
    },
    syllabusUrl: {
        type: String,
        default: ''
    }
}, { _id: true });

const electiveGroupSchema = new mongoose.Schema({
    groupNumber: {
        type: Number,
        required: true
    },
    totalOptions: {
        type: Number,
        required: true
    },
    requiredSelections: {
        type: Number,
        required: true
    }
}, { _id: false });

const curriculumSchema = new mongoose.Schema({
    programCode: {
        type: String,
        required: true,
        unique: true,
        trim: true,
        uppercase: true
    },
    programName: {
        type: String,
        default: 'Chương trình đào tạo khung'
    },
    majorType: {
        type: String,
        default: 'Chuyên Ngành Chính'
    },
    academicSystem: {
        type: String,
        default: 'Đại học chính quy'
    },
    cohort: {
        type: String,
        required: true,
        trim: true
    },
    major: {
        type: String,
        required: true,
        trim: true
    },
    courses: {
        type: [curriculumCourseSchema],
        default: []
    },
    electiveGroups: {
        type: [electiveGroupSchema],
        default: []
    },
    status: {
        type: String,
        enum: ['Active', 'Inactive'],
        default: 'Active'
    }
}, {
    timestamps: true,
    collection: 'curriculums'
});

module.exports = mongoose.model('Curriculum', curriculumSchema);
