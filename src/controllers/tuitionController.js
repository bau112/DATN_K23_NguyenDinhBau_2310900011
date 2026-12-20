
const mongoose = require('mongoose');

const Tuition = require('../models/Tuition');
const TuitionRate = require('../models/TuitionRate');
const Student = require('../models/Student');
const Semester = require('../models/Semester');
const Enrollment = require('../models/Enrollment');

const setTuitionRate = async (req, res) => {
    try {
        const { semesterId, unitPrice, note = '' } = req.body;

        if (!mongoose.Types.ObjectId.isValid(semesterId)) {
            return res.status(400).json({ success: false, message: 'Mã học kỳ không hợp lệ' });
        }

        const price = Number(unitPrice);

        if (!Number.isFinite(price) || price <= 0) {
            return res.status(400).json({ success: false, message: 'Đơn giá tín chỉ phải lớn hơn 0' });
        }

        const semester = await Semester.findById(semesterId);

        if (!semester) {
            return res.status(404).json({ success: false, message: 'Không tìm thấy học kỳ' });
        }

        const rate = await TuitionRate.findOneAndUpdate(
            { semesterId },
            {
                semesterId,
                unitPrice: price,
                note: String(note).trim(),
                updatedBy: req.user._id
            },
            {
                new: true,
                upsert: true,
                runValidators: true,
                setDefaultsOnInsert: true
            }
        ).populate('semesterId', 'semesterCode semesterName academicYear');

        res.status(200).json({
            success: true,
            message: 'Cập nhật đơn giá học phí thành công',
            data: rate
        });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

const getTuitionRates = async (req, res) => {
    try {
        const rates = await TuitionRate.find()
            .populate('semesterId', 'semesterCode semesterName academicYear status')
            .sort({ createdAt: -1 });

        res.status(200).json({
            success: true,
            total: rates.length,
            data: rates
        });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

const generateTuition = async (req, res) => {
    try {
        const { semesterId, studentId, dueDate } = req.body;

        if (!mongoose.Types.ObjectId.isValid(semesterId)) {
            return res.status(400).json({ success: false, message: 'Mã học kỳ không hợp lệ' });
        }

        if (studentId && !mongoose.Types.ObjectId.isValid(studentId)) {
            return res.status(400).json({ success: false, message: 'Mã sinh viên không hợp lệ' });
        }

        let parsedDueDate = null;

        if (dueDate !== undefined && dueDate !== null && dueDate !== '') {
            parsedDueDate = new Date(dueDate);

            if (Number.isNaN(parsedDueDate.getTime())) {
                return res.status(400).json({ success: false, message: 'Hạn thanh toán không hợp lệ' });
            }

            parsedDueDate.setHours(23, 59, 59, 999);
        }

        const semester = await Semester.findById(semesterId);

        if (!semester) {
            return res.status(404).json({ success: false, message: 'Không tìm thấy học kỳ' });
        }

        const rate = await TuitionRate.findOne({ semesterId });

        if (!rate) {
            return res.status(400).json({
                success: false,
                message: 'Học kỳ này chưa được thiết lập đơn giá tín chỉ'
            });
        }

        const studentFilter = { status: 'Active' };

        if (studentId) studentFilter._id = studentId;

        const students = await Student.find(studentFilter).sort({ studentCode: 1 });

        if (!students.length) {
            return res.status(404).json({
                success: false,
                message: 'Không tìm thấy sinh viên đang hoạt động'
            });
        }

        const created = [];
        const skipped = [];
        const failed = [];

        for (const student of students) {
            try {
                const existing = await Tuition.findOne({
                    studentId: student._id,
                    semesterId
                });

                if (existing) {
                    skipped.push({
                        studentCode: student.studentCode,
                        fullName: student.fullName,
                        reason: 'Đã có bảng học phí trong học kỳ này'
                    });
                    continue;
                }

                const enrollments = await Enrollment.find({
                    studentId: student._id,
                    status: { $in: ['Enrolled', 'Completed'] }
                }).populate({
                    path: 'courseOfferingId',
                    match: { semesterId },
                    populate: {
                        path: 'subjectId',
                        select: 'subjectCode subjectName credits'
                    }
                });

                const items = [];
                const processedOfferings = new Set();

                for (const enrollment of enrollments) {
                    const offering = enrollment.courseOfferingId;
                    const subject = offering?.subjectId;

                    if (!offering || !subject) continue;

                    const offeringId = String(offering._id);

                    if (processedOfferings.has(offeringId)) continue;

                    processedOfferings.add(offeringId);

                    const credits = Number(subject.credits || 0);

                    if (!Number.isFinite(credits) || credits <= 0) continue;

                    items.push({
                        enrollmentId: enrollment._id,
                        courseOfferingId: offering._id,
                        subjectId: subject._id,
                        subjectCode: subject.subjectCode,
                        subjectName: subject.subjectName,
                        credits,
                        unitPrice: Number(rate.unitPrice),
                        amount: credits * Number(rate.unitPrice)
                    });
                }

                if (!items.length) {
                    skipped.push({
                        studentCode: student.studentCode,
                        fullName: student.fullName,
                        reason: 'Không có học phần hợp lệ trong học kỳ'
                    });
                    continue;
                }

                const tuitionCode = `HP-${semester.semesterCode}-${student.studentCode}`
                    .toUpperCase()
                    .replace(/[^A-Z0-9-]/g, '');

                const tuition = await Tuition.create({
                    studentId: student._id,
                    semesterId: semester._id,
                    tuitionCode,
                    academicYear: semester.academicYear,
                    semesterName: semester.semesterName,
                    dueDate: parsedDueDate,
                    unitPrice: Number(rate.unitPrice),
                    items,
                    note: 'Học phí được tạo từ các học phần đã đăng ký'
                });

                created.push({
                    tuitionId: tuition._id,
                    tuitionCode: tuition.tuitionCode,
                    studentCode: student.studentCode,
                    fullName: student.fullName,
                    totalCredits: tuition.totalCredits,
                    totalAmount: tuition.totalAmount,
                    dueDate: tuition.dueDate
                });
            } catch (error) {
                if (error.code === 11000) {
                    skipped.push({
                        studentCode: student.studentCode,
                        fullName: student.fullName,
                        reason: 'Bảng học phí đã tồn tại'
                    });
                } else {
                    failed.push({
                        studentCode: student.studentCode,
                        fullName: student.fullName,
                        reason: error.message
                    });
                }
            }
        }

        res.status(201).json({
            success: true,
            message: 'Hoàn tất tạo bảng học phí',
            summary: {
                totalStudents: students.length,
                created: created.length,
                skipped: skipped.length,
                failed: failed.length
            },
            data: created,
            skipped,
            failed
        });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

const updateTuitionDueDate = async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({
                success: false,
                message: 'Mã bảng học phí không hợp lệ'
            });
        }

        const { dueDate } = req.body;

        let parsedDueDate = null;

        if (dueDate !== null && dueDate !== '') {
            if (dueDate === undefined) {
                return res.status(400).json({
                    success: false,
                    message: 'Vui lòng cung cấp hạn thanh toán'
                });
            }

            parsedDueDate = new Date(dueDate);

            if (Number.isNaN(parsedDueDate.getTime())) {
                return res.status(400).json({
                    success: false,
                    message: 'Hạn thanh toán không hợp lệ'
                });
            }

            parsedDueDate.setHours(23, 59, 59, 999);
        }

        const tuition = await Tuition.findById(req.params.id);

        if (!tuition) {
            return res.status(404).json({
                success: false,
                message: 'Không tìm thấy bảng học phí'
            });
        }

        tuition.dueDate = parsedDueDate;
        await tuition.save();

        res.status(200).json({
            success: true,
            message: parsedDueDate
                ? 'Cập nhật hạn thanh toán thành công'
                : 'Đã xóa hạn thanh toán',
            data: {
                _id: tuition._id,
                tuitionCode: tuition.tuitionCode,
                dueDate: tuition.dueDate
            }
        });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

const getAdminTuitions = async (req, res) => {
    try {
        const {
            studentId,
            semesterId,
            status,
            search,
            page = 1,
            limit = 10
        } = req.query;

        const filter = {};

        if (studentId) {
            if (!mongoose.Types.ObjectId.isValid(studentId)) {
                return res.status(400).json({ success: false, message: 'Mã sinh viên không hợp lệ' });
            }
            filter.studentId = studentId;
        }

        if (semesterId) {
            if (!mongoose.Types.ObjectId.isValid(semesterId)) {
                return res.status(400).json({ success: false, message: 'Mã học kỳ không hợp lệ' });
            }
            filter.semesterId = semesterId;
        }

        if (status) {
            if (!['Unpaid', 'PartiallyPaid', 'Paid'].includes(status)) {
                return res.status(400).json({ success: false, message: 'Trạng thái học phí không hợp lệ' });
            }
            filter.status = status;
        }

        if (search && String(search).trim()) {
            const keyword = String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

            const matchingStudents = await Student.find({
                $or: [
                    { studentCode: { $regex: keyword, $options: 'i' } },
                    { fullName: { $regex: keyword, $options: 'i' } }
                ]
            }).select('_id');

            filter.studentId = {
                $in: matchingStudents.map(student => student._id)
            };
        }

        const currentPage = Math.max(1, Number(page) || 1);
        const pageSize = Math.min(100, Math.max(1, Number(limit) || 10));

        const [total, tuitions] = await Promise.all([
            Tuition.countDocuments(filter),
            Tuition.find(filter)
                .populate('studentId', 'studentCode fullName classId')
                .populate('semesterId', 'semesterCode semesterName academicYear')
                .sort({ createdAt: -1 })
                .skip((currentPage - 1) * pageSize)
                .limit(pageSize)
        ]);

        const summaryResult = await Tuition.aggregate([
            { $match: filter },
            {
                $group: {
                    _id: null,
                    totalAmount: { $sum: '$totalAmount' },
                    paidAmount: { $sum: '$paidAmount' },
                    remainingAmount: { $sum: '$remainingAmount' }
                }
            }
        ]);

        const summary = summaryResult[0] || {
            totalAmount: 0,
            paidAmount: 0,
            remainingAmount: 0
        };

        res.status(200).json({
            success: true,
            total,
            currentPage,
            totalPages: Math.ceil(total / pageSize),
            summary: {
                totalCount: total,
                totalAmount: summary.totalAmount,
                paidAmount: summary.paidAmount,
                remainingAmount: summary.remainingAmount
            },
            data: tuitions
        });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

const getTuitionById = async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ success: false, message: 'Mã bảng học phí không hợp lệ' });
        }

        const tuition = await Tuition.findById(req.params.id)
            .populate('studentId', 'studentCode fullName email classId')
            .populate('semesterId', 'semesterCode semesterName academicYear')
            .populate('payments.recordedBy', 'fullName username');

        if (!tuition) {
            return res.status(404).json({ success: false, message: 'Không tìm thấy bảng học phí' });
        }

        res.status(200).json({ success: true, data: tuition });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

const recordPayment = async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ success: false, message: 'Mã bảng học phí không hợp lệ' });
        }

        const {
            amount,
            method = 'BankTransfer',
            reference = '',
            note = '',
            paymentDate
        } = req.body;

        const paymentAmount = Number(amount);

        if (!Number.isFinite(paymentAmount) || paymentAmount <= 0) {
            return res.status(400).json({ success: false, message: 'Số tiền thanh toán phải lớn hơn 0' });
        }

        if (!['Cash', 'BankTransfer', 'Other'].includes(method)) {
            return res.status(400).json({ success: false, message: 'Phương thức thanh toán không hợp lệ' });
        }

        const tuition = await Tuition.findById(req.params.id);

        if (!tuition) {
            return res.status(404).json({ success: false, message: 'Không tìm thấy bảng học phí' });
        }

        const remaining = tuition.totalAmount - tuition.paidAmount;

        if (paymentAmount > remaining) {
            return res.status(400).json({ success: false, message: 'Số tiền thanh toán vượt quá học phí còn lại' });
        }

        const payment = {
            amount: paymentAmount,
            method,
            reference: String(reference).trim(),
            note: String(note).trim(),
            recordedBy: req.user._id
        };

        if (paymentDate) {
            const date = new Date(paymentDate);

            if (Number.isNaN(date.getTime())) {
                return res.status(400).json({ success: false, message: 'Ngày thanh toán không hợp lệ' });
            }

            payment.paymentDate = date;
        }

        tuition.payments.push(payment);
        await tuition.save();

        const result = await Tuition.findById(tuition._id)
            .populate('studentId', 'studentCode fullName')
            .populate('semesterId', 'semesterCode semesterName academicYear')
            .populate('payments.recordedBy', 'fullName username');

        res.status(200).json({
            success: true,
            message: 'Ghi nhận thanh toán học phí thành công',
            data: result
        });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

const getMyTuitions = async (req, res) => {
    try {
        const studentId = req.user.studentId;

        if (!studentId) {
            return res.status(404).json({
                success: false,
                message: 'Tài khoản chưa được liên kết với hồ sơ sinh viên'
            });
        }

        const tuitions = await Tuition.find({ studentId })
            .populate('semesterId', 'semesterCode semesterName academicYear startDate endDate')
            .sort({ createdAt: -1 });

        const summary = tuitions.reduce((result, tuition) => {
            result.totalAmount += tuition.totalAmount;
            result.paidAmount += tuition.paidAmount;
            result.remainingAmount += tuition.remainingAmount;
            return result;
        }, {
            totalAmount: 0,
            paidAmount: 0,
            remainingAmount: 0
        });

        res.status(200).json({
            success: true,
            total: tuitions.length,
            summary,
            data: tuitions
        });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

module.exports = {
    setTuitionRate,
    getTuitionRates,
    generateTuition,
    updateTuitionDueDate,
    getAdminTuitions,
    getTuitionById,
    recordPayment,
    getMyTuitions
};
