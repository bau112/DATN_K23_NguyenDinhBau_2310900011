
const mongoose = require('mongoose');

const tuitionRateSchema = new mongoose.Schema({
    semesterId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Semester',
        required: true,
        unique: true
    },
    unitPrice: {
        type: Number,
        required: true,
        min: 1
    },
    note: {
        type: String,
        trim: true,
        default: ''
    },
    updatedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    }
}, {
    timestamps: true,
    collection: 'tuitionRates'
});

module.exports = mongoose.models.TuitionRate ||
    mongoose.model('TuitionRate', tuitionRateSchema);
