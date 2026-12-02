
const mongoose = require('mongoose');

const conductCriterionSchema = new mongoose.Schema({
    category: {
        type: String,
        required: true,
        trim: true
    },
    criterion: {
        type: String,
        required: true,
        trim: true
    },
    maxScore: {
        type: Number,
        required: true,
        min: 0
    },
    score: {
        type: Number,
        required: true,
        min: 0
    },
    note: {
        type: String,
        default: '',
        trim: true
    }
});

const conductScoreSchema = new mongoose.Schema({
    studentId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Student',
        required: true
    },
    semesterId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Semester',
        required: true
    },
    criteria: {
        type: [conductCriterionSchema],
        default: []
    },
    totalScore: {
        type: Number,
        min: 0,
        default: 0
    },
    classification: {
        type: String,
        default: ''
    },
    status: {
        type: String,
        enum: ['Draft', 'Submitted', 'Approved', 'Rejected'],
        default: 'Draft'
    },
    generalComment: {
        type: String,
        default: '',
        trim: true
    }
}, {
    timestamps: true,
    collection: 'conduct_scores'
});

conductScoreSchema.index(
    { studentId: 1, semesterId: 1 },
    { unique: true }
);

module.exports = mongoose.model('ConductScore', conductScoreSchema);
