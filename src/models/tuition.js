
const mongoose = require('mongoose');

const tuitionItemSchema = new mongoose.Schema({
    enrollmentId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Enrollment',
        required: true
    },
    courseOfferingId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'CourseOffering',
        required: true
    },
    subjectId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Subject',
        required: true
    },
    subjectCode: {
        type: String,
        required: true,
        trim: true
    },
    subjectName: {
        type: String,
        required: true,
        trim: true
    },
    credits: {
        type: Number,
        required: true,
        min: 1
    },
    unitPrice: {
        type: Number,
        required: true,
        min: 0
    },
    amount: {
        type: Number,
        required: true,
        min: 0
    }
}, {
    _id: true
});

const paymentSchema = new mongoose.Schema({
    amount: {
        type: Number,
        required: true,
        min: 1
    },
    paymentDate: {
        type: Date,
        default: Date.now
    },
    method: {
        type: String,
        enum: ['Cash', 'BankTransfer', 'Other'],
        default: 'BankTransfer'
    },
    reference: {
        type: String,
        trim: true,
        default: ''
    },
    note: {
        type: String,
        trim: true,
        default: ''
    },
    recordedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    }
}, {
    timestamps: true
});

const tuitionSchema = new mongoose.Schema({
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
    tuitionCode: {
        type: String,
        trim: true,
        uppercase: true,
        required: true,
        unique: true
    },
    academicYear: {
        type: String,
        required: true,
        trim: true
    },
    semesterName: {
        type: String,
        required: true,
        trim: true
    },
    dueDate: {
        type: Date,
        default: null
    },
    unitPrice: {
        type: Number,
        required: true,
        min: 0
    },
    totalCredits: {
        type: Number,
        required: true,
        min: 0,
        default: 0
    },
    items: {
        type: [tuitionItemSchema],
        default: []
    },
    totalAmount: {
        type: Number,
        required: true,
        min: 0,
        default: 0
    },
    paidAmount: {
        type: Number,
        min: 0,
        default: 0
    },
    remainingAmount: {
        type: Number,
        min: 0,
        default: 0
    },
    status: {
        type: String,
        enum: ['Unpaid', 'PartiallyPaid', 'Paid'],
        default: 'Unpaid'
    },
    payments: {
        type: [paymentSchema],
        default: []
    },
    note: {
        type: String,
        trim: true,
        default: ''
    }
}, {
    timestamps: true,
    collection: 'tuitions'
});

tuitionSchema.index(
    { studentId: 1, semesterId: 1 },
    { unique: true }
);

tuitionSchema.pre('validate', function () {
    this.totalCredits = (this.items || []).reduce(
        (sum, item) => sum + Number(item.credits || 0),
        0
    );

    this.totalAmount = (this.items || []).reduce(
        (sum, item) => sum + Number(item.amount || 0),
        0
    );

    this.paidAmount = (this.payments || []).reduce(
        (sum, payment) => sum + Number(payment.amount || 0),
        0
    );

    this.remainingAmount = Math.max(
        0,
        this.totalAmount - this.paidAmount
    );

    if (this.paidAmount <= 0) {
        this.status = 'Unpaid';
    } else if (this.paidAmount >= this.totalAmount) {
        this.status = 'Paid';
    } else {
        this.status = 'PartiallyPaid';
    }
});

module.exports = mongoose.models.Tuition ||
    mongoose.model('Tuition', tuitionSchema);
