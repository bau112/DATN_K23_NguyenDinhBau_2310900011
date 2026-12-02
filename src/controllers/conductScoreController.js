
const mongoose = require('mongoose');

const Student = require('../models/Student');
const Semester = require('../models/Semester');
const ConductScore = require('../models/ConductScore');

const populateConductScore = (query) => {
    return query
        .populate('studentId', 'studentCode fullName email classId')
        .populate('semesterId', 'semesterCode semesterName academicYear');
};

const calculateConductScore = (criteria) => {
    if (!Array.isArray(criteria) || criteria.length === 0) {
        throw new Error('Vui lòng nhập danh sách tiêu chí điểm rèn luyện');
    }

    let maxTotal = 0;
    let totalScore = 0;

    for (const item of criteria) {
        const maxScore = Number(item.maxScore);
        const score = Number(item.score);

        if (
            !item.category ||
            !item.criterion ||
            !Number.isFinite(maxScore) ||
            !Number.isFinite(score) ||
            maxScore <= 0 ||
            score < 0 ||
            score > maxScore
        ) {
            throw new Error('Thông tin hoặc điểm của tiêu chí không hợp lệ');
        }

        maxTotal += maxScore;
        totalScore += score;
    }

    if (Math.abs(maxTotal - 100) > 0.01) {
        throw new Error('Tổng điểm tối đa của các tiêu chí phải bằng 100');
    }

    totalScore = Number(totalScore.toFixed(1));

    let classification;

    if (totalScore >= 90) {
        classification = 'Xuất sắc';
    } else if (totalScore >= 80) {
        classification = 'Tốt';
    } else if (totalScore >= 65) {
        classification = 'Khá';
    } else if (totalScore >= 50) {
        classification = 'Trung bình';
    } else if (totalScore >= 35) {
        classification = 'Yếu';
    } else {
        classification = 'Kém';
    }

    return { totalScore, classification };
};

const validateReferences = async (studentId, semesterId) => {
    if (
        !mongoose.Types.ObjectId.isValid(studentId) ||
        !mongoose.Types.ObjectId.isValid(semesterId)
    ) {
        throw new Error('Mã sinh viên hoặc mã học kỳ không hợp lệ');
    }

    const [student, semester] = await Promise.all([
        Student.findById(studentId),
        Semester.findById(semesterId)
    ]);

    if (!student) {
        throw new Error('Không tìm thấy sinh viên');
    }

    if (!semester) {
        throw new Error('Không tìm thấy học kỳ');
    }

    return { student, semester };
};

const getMyConductScores = async (req, res) => {
    try {
        if (!req.user.studentId) {
            return res.status(404).json({
                success: false,
                message: 'Tài khoản chưa được liên kết với hồ sơ sinh viên'
            });
        }

        const student = await Student.findById(req.user.studentId);

        if (!student) {
            return res.status(404).json({
                success: false,
                message: 'Không tìm thấy hồ sơ sinh viên'
            });
        }

        const conductScores = await populateConductScore(
            ConductScore.find({
                studentId: student._id,
                status: 'Approved'
            }).sort({ createdAt: -1 })
        );

        return res.status(200).json({
            success: true,
            total: conductScores.length,
            student: {
                _id: student._id,
                studentCode: student.studentCode,
                fullName: student.fullName
            },
            data: conductScores
        });
    } catch (error) {
        console.error('Get my conduct scores error:', error);

        return res.status(500).json({
            success: false,
            message: 'Không thể lấy kết quả điểm rèn luyện',
            error: error.message
        });
    }
};

const getConductScores = async (req, res) => {
    try {
        const {
            studentId,
            semesterId,
            status,
            page = 1,
            limit = 10
        } = req.query;

        const filter = {};

        if (studentId) {
            if (!mongoose.Types.ObjectId.isValid(studentId)) {
                return res.status(400).json({
                    success: false,
                    message: 'Mã sinh viên không hợp lệ'
                });
            }

            filter.studentId = studentId;
        }

        if (semesterId) {
            if (!mongoose.Types.ObjectId.isValid(semesterId)) {
                return res.status(400).json({
                    success: false,
                    message: 'Mã học kỳ không hợp lệ'
                });
            }

            filter.semesterId = semesterId;
        }

        if (status) {
            if (!['Draft', 'Submitted', 'Approved', 'Rejected'].includes(status)) {
                return res.status(400).json({
                    success: false,
                    message: 'Trạng thái không hợp lệ'
                });
            }

            filter.status = status;
        }

        const currentPage = Math.max(1, Number(page) || 1);
        const pageSize = Math.min(100, Math.max(1, Number(limit) || 10));

        const [conductScores, total] = await Promise.all([
            populateConductScore(
                ConductScore.find(filter)
                    .sort({ createdAt: -1 })
                    .skip((currentPage - 1) * pageSize)
                    .limit(pageSize)
            ),
            ConductScore.countDocuments(filter)
        ]);

        return res.status(200).json({
            success: true,
            total,
            currentPage,
            totalPages: Math.ceil(total / pageSize),
            data: conductScores
        });
    } catch (error) {
        console.error('Get conduct scores error:', error);

        return res.status(500).json({
            success: false,
            message: 'Không thể lấy danh sách điểm rèn luyện',
            error: error.message
        });
    }
};

const getConductScoreById = async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({
                success: false,
                message: 'Mã điểm rèn luyện không hợp lệ'
            });
        }

        const conductScore = await populateConductScore(
            ConductScore.findById(req.params.id)
        );

        if (!conductScore) {
            return res.status(404).json({
                success: false,
                message: 'Không tìm thấy kết quả điểm rèn luyện'
            });
        }

        return res.status(200).json({
            success: true,
            data: conductScore
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

const createConductScore = async (req, res) => {
    try {
        const {
            studentId,
            semesterId,
            criteria,
            generalComment = ''
        } = req.body;

        if (!studentId || !semesterId || !Array.isArray(criteria)) {
            return res.status(400).json({
                success: false,
                message: 'Vui lòng cung cấp sinh viên, học kỳ và danh sách tiêu chí'
            });
        }

        await validateReferences(studentId, semesterId);

        const existing = await ConductScore.findOne({
            studentId,
            semesterId
        });

        if (existing) {
            return res.status(409).json({
                success: false,
                message: 'Sinh viên đã có kết quả điểm rèn luyện trong học kỳ này'
            });
        }

        const calculated = calculateConductScore(criteria);

        const conductScore = await ConductScore.create({
            studentId,
            semesterId,
            criteria,
            ...calculated,
            generalComment,
            status: 'Draft'
        });

        const populated = await populateConductScore(
            ConductScore.findById(conductScore._id)
        );

        return res.status(201).json({
            success: true,
            message: 'Tạo kết quả điểm rèn luyện thành công',
            data: populated
        });
    } catch (error) {
        return res.status(400).json({
            success: false,
            message: error.message
        });
    }
};

const updateConductScore = async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({
                success: false,
                message: 'Mã điểm rèn luyện không hợp lệ'
            });
        }

        const conductScore = await ConductScore.findById(req.params.id);

        if (!conductScore) {
            return res.status(404).json({
                success: false,
                message: 'Không tìm thấy kết quả điểm rèn luyện'
            });
        }

        if (conductScore.status === 'Approved') {
            return res.status(400).json({
                success: false,
                message: 'Kết quả đã được duyệt, không thể chỉnh sửa'
            });
        }

        const studentId = req.body.studentId || conductScore.studentId;
        const semesterId = req.body.semesterId || conductScore.semesterId;
        const criteria = req.body.criteria !== undefined
            ? req.body.criteria
            : conductScore.criteria;

        await validateReferences(studentId, semesterId);

        const duplicate = await ConductScore.findOne({
            _id: { $ne: conductScore._id },
            studentId,
            semesterId
        });

        if (duplicate) {
            return res.status(409).json({
                success: false,
                message: 'Sinh viên đã có kết quả điểm rèn luyện trong học kỳ này'
            });
        }

        const calculated = calculateConductScore(criteria);

        conductScore.studentId = studentId;
        conductScore.semesterId = semesterId;
        conductScore.criteria = criteria;
        conductScore.totalScore = calculated.totalScore;
        conductScore.classification = calculated.classification;

        if (req.body.generalComment !== undefined) {
            conductScore.generalComment = req.body.generalComment;
        }

        conductScore.status = 'Draft';

        await conductScore.save();

        const populated = await populateConductScore(
            ConductScore.findById(conductScore._id)
        );

        return res.status(200).json({
            success: true,
            message: 'Cập nhật điểm rèn luyện thành công',
            data: populated
        });
    } catch (error) {
        return res.status(400).json({
            success: false,
            message: error.message
        });
    }
};

const updateConductScoreStatus = async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({
                success: false,
                message: 'Mã điểm rèn luyện không hợp lệ'
            });
        }

        const { status, generalComment } = req.body;

        if (!['Draft', 'Submitted', 'Approved', 'Rejected'].includes(status)) {
            return res.status(400).json({
                success: false,
                message: 'Trạng thái điểm rèn luyện không hợp lệ'
            });
        }

        const conductScore = await ConductScore.findById(req.params.id);

        if (!conductScore) {
            return res.status(404).json({
                success: false,
                message: 'Không tìm thấy kết quả điểm rèn luyện'
            });
        }

        if (conductScore.status === 'Approved' && status !== 'Approved') {
            return res.status(400).json({
                success: false,
                message: 'Kết quả đã duyệt không thể thay đổi trạng thái'
            });
        }

        conductScore.status = status;

        if (generalComment !== undefined) {
            conductScore.generalComment = generalComment;
        }

        await conductScore.save();

        const populated = await populateConductScore(
            ConductScore.findById(conductScore._id)
        );

        return res.status(200).json({
            success: true,
            message: 'Cập nhật trạng thái điểm rèn luyện thành công',
            data: populated
        });
    } catch (error) {
        return res.status(400).json({
            success: false,
            message: error.message
        });
    }
};

const deleteConductScore = async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({
                success: false,
                message: 'Mã điểm rèn luyện không hợp lệ'
            });
        }

        const conductScore = await ConductScore.findByIdAndDelete(req.params.id);

        if (!conductScore) {
            return res.status(404).json({
                success: false,
                message: 'Không tìm thấy kết quả điểm rèn luyện'
            });
        }

        return res.status(200).json({
            success: true,
            message: 'Xóa kết quả điểm rèn luyện thành công'
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

module.exports = {
    getMyConductScores,
    getConductScores,
    getConductScoreById,
    createConductScore,
    updateConductScore,
    updateConductScoreStatus,
    deleteConductScore
};
