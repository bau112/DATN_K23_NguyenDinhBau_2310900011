
const mongoose = require('mongoose');

const AcademicWarning = require('../models/AcademicWarning');
const Tuition = require('../models/Tuition');

const WARNING_TYPES = [
    'LegalViolation',
    'SchoolRuleViolation'
];

const WARNING_STATUSES = [
    'Active',
    'Resolved',
    'Cancelled'
];

const WARNING_SEVERITIES = [
    'Low',
    'Medium',
    'High'
];

function getUserId(req) {
    return req.user?._id || req.user?.id || null;
}

function getStudentId(req) {
    return req.user?.studentId?._id
        || req.user?.studentId
        || null;
}

function formatManualWarning(warning) {
    const item = warning.toObject
        ? warning.toObject()
        : warning;

    return {
        ...item,
        warningId: String(item._id),
        sourceType: 'AcademicWarning',
        isAutomatic: false
    };
}

function formatOverdueTuition(tuition) {
    const student = tuition.studentId || {};
    const semester = tuition.semesterId || {};

    return {
        _id: `tuition-${String(tuition._id)}`,
        warningId: `tuition-${String(tuition._id)}`,
        type: 'OverdueTuition',
        title: 'Quá hạn đóng học phí',
        description: `Sinh viên còn nợ ${Number(tuition.remainingAmount || 0).toLocaleString('vi-VN')} VNĐ tiền học phí${tuition.tuitionCode ? ` (${tuition.tuitionCode})` : ''}.`,
        incidentDate: tuition.dueDate,
        dueDate: tuition.dueDate,
        severity: 'High',
        status: 'Active',
        studentId: student,
        tuitionId: tuition._id,
        tuitionCode: tuition.tuitionCode || '',
        semesterId: semester,
        totalAmount: tuition.totalAmount || 0,
        paidAmount: tuition.paidAmount || 0,
        remainingAmount: tuition.remainingAmount || 0,
        sourceType: 'Tuition',
        isAutomatic: true,
        createdAt: tuition.createdAt,
        updatedAt: tuition.updatedAt
    };
}

function validateDate(value) {
    const date = new Date(value);

    if (!value || Number.isNaN(date.getTime())) {
        return null;
    }

    return date;
}

async function collectWarnings(options = {}) {
    const now = new Date();

    const manualWarnings = await AcademicWarning.find()
        .populate('studentId', 'studentCode fullName classId')
        .populate('createdBy', 'fullName username')
        .sort({ incidentDate: -1, createdAt: -1 })
        .lean();

    const overdueTuitions = await Tuition.find({
        remainingAmount: { $gt: 0 },
        dueDate: { $ne: null, $lt: now }
    })
        .populate('studentId', 'studentCode fullName classId')
        .populate('semesterId', 'semesterName semesterCode academicYear')
        .sort({ dueDate: 1 })
        .lean();

    let warnings = [
        ...manualWarnings.map(formatManualWarning),
        ...overdueTuitions.map(formatOverdueTuition)
    ];

    if (options.studentId) {
        const studentId = String(options.studentId);

        warnings = warnings.filter(warning => {
            const id = warning.studentId?._id || warning.studentId;
            return String(id) === studentId;
        });
    }

    if (options.type) {
        warnings = warnings.filter(
            warning => warning.type === options.type
        );
    }

    if (options.status) {
        warnings = warnings.filter(
            warning => warning.status === options.status
        );
    }

    if (options.search) {
        const keyword = options.search.toLocaleLowerCase('vi');

        warnings = warnings.filter(warning => {
            const student = warning.studentId || {};

            const searchable = [
                student.studentCode,
                student.fullName,
                warning.title,
                warning.description,
                warning.tuitionCode
            ].join(' ').toLocaleLowerCase('vi');

            return searchable.includes(keyword);
        });
    }

    warnings.sort((a, b) => {
        return new Date(b.incidentDate || b.createdAt || 0)
            - new Date(a.incidentDate || a.createdAt || 0);
    });

    return warnings;
}

const getAdminWarnings = async (req, res) => {
    try {
        const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
        const limit = Math.min(
            100,
            Math.max(1, Number.parseInt(req.query.limit, 10) || 10)
        );

        const { type, status, search } = req.query;

        const warnings = await collectWarnings({
            type,
            status,
            search
        });

        const total = warnings.length;
        const totalPages = Math.max(1, Math.ceil(total / limit));
        const startIndex = (page - 1) * limit;
        const paginatedWarnings = warnings.slice(
            startIndex,
            startIndex + limit
        );

        const summary = {
            totalCount: total,
            legalViolationCount: warnings.filter(
                warning => warning.type === 'LegalViolation'
            ).length,
            schoolRuleViolationCount: warnings.filter(
                warning => warning.type === 'SchoolRuleViolation'
            ).length,
            overdueTuitionCount: warnings.filter(
                warning => warning.type === 'OverdueTuition'
            ).length,
            activeCount: warnings.filter(
                warning => warning.status === 'Active'
            ).length,
            resolvedCount: warnings.filter(
                warning => warning.status === 'Resolved'
            ).length,
            cancelledCount: warnings.filter(
                warning => warning.status === 'Cancelled'
            ).length
        };

        return res.status(200).json({
            success: true,
            message: 'Lấy danh sách cảnh báo học vụ thành công.',
            data: paginatedWarnings,
            warnings: paginatedWarnings,
            total,
            totalPages,
            currentPage: page,
            pageSize: limit,
            summary
        });
    } catch (error) {
        console.error('Lỗi lấy danh sách cảnh báo học vụ:', error);

        return res.status(500).json({
            success: false,
            message: 'Không thể lấy danh sách cảnh báo học vụ.',
            error: error.message
        });
    }
};

const getMyWarnings = async (req, res) => {
    try {
        const studentId = getStudentId(req);

        if (!studentId || !mongoose.Types.ObjectId.isValid(studentId)) {
            return res.status(400).json({
                success: false,
                message: 'Tài khoản chưa được liên kết với hồ sơ sinh viên.'
            });
        }

        const warnings = await collectWarnings({
            studentId
        });

        return res.status(200).json({
            success: true,
            message: 'Lấy cảnh báo học vụ của sinh viên thành công.',
            data: warnings,
            warnings,
            total: warnings.length,
            summary: {
                totalCount: warnings.length,
                legalViolationCount: warnings.filter(
                    warning => warning.type === 'LegalViolation'
                ).length,
                schoolRuleViolationCount: warnings.filter(
                    warning => warning.type === 'SchoolRuleViolation'
                ).length,
                overdueTuitionCount: warnings.filter(
                    warning => warning.type === 'OverdueTuition'
                ).length
            }
        });
    } catch (error) {
        console.error('Lỗi lấy cảnh báo học vụ sinh viên:', error);

        return res.status(500).json({
            success: false,
            message: 'Không thể lấy cảnh báo học vụ.'
        });
    }
};

const createWarning = async (req, res) => {
    try {
        const {
            studentId,
            type,
            title,
            description,
            incidentDate,
            severity = 'Medium',
            actionTaken = ''
        } = req.body;

        const createdBy = getUserId(req);

        if (!createdBy) {
            return res.status(401).json({
                success: false,
                message: 'Không xác định được tài khoản thực hiện.'
            });
        }

        if (!mongoose.Types.ObjectId.isValid(studentId)) {
            return res.status(400).json({
                success: false,
                message: 'Mã sinh viên không hợp lệ.'
            });
        }

        if (!WARNING_TYPES.includes(type)) {
            return res.status(400).json({
                success: false,
                message: 'Loại cảnh báo không hợp lệ.'
            });
        }

        if (!title || !String(title).trim()) {
            return res.status(400).json({
                success: false,
                message: 'Vui lòng nhập tiêu đề cảnh báo.'
            });
        }

        if (!description || !String(description).trim()) {
            return res.status(400).json({
                success: false,
                message: 'Vui lòng nhập nội dung vi phạm.'
            });
        }

        const parsedIncidentDate = validateDate(incidentDate);

        if (!parsedIncidentDate) {
            return res.status(400).json({
                success: false,
                message: 'Ngày vi phạm không hợp lệ.'
            });
        }

        if (!WARNING_SEVERITIES.includes(severity)) {
            return res.status(400).json({
                success: false,
                message: 'Mức độ vi phạm không hợp lệ.'
            });
        }

        const warning = await AcademicWarning.create({
            studentId,
            type,
            title: String(title).trim(),
            description: String(description).trim(),
            incidentDate: parsedIncidentDate,
            severity,
            actionTaken: String(actionTaken || '').trim(),
            status: 'Active',
            createdBy
        });

        await warning.populate([
            {
                path: 'studentId',
                select: 'studentCode fullName classId'
            },
            {
                path: 'createdBy',
                select: 'fullName username'
            }
        ]);

        return res.status(201).json({
            success: true,
            message: 'Tạo cảnh báo học vụ thành công.',
            data: formatManualWarning(warning),
            warning: formatManualWarning(warning)
        });
    } catch (error) {
        console.error('Lỗi tạo cảnh báo học vụ:', error);

        return res.status(500).json({
            success: false,
            message: 'Không thể tạo cảnh báo học vụ.',
            error: error.message
        });
    }
};

const updateWarning = async (req, res) => {
    try {
        const { id } = req.params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                success: false,
                message: 'Mã cảnh báo không hợp lệ.'
            });
        }

        const warning = await AcademicWarning.findById(id);

        if (!warning) {
            return res.status(404).json({
                success: false,
                message: 'Không tìm thấy cảnh báo học vụ.'
            });
        }

        const {
            studentId,
            type,
            title,
            description,
            incidentDate,
            severity,
            actionTaken,
            status
        } = req.body;

        if (studentId !== undefined) {
            if (!mongoose.Types.ObjectId.isValid(studentId)) {
                return res.status(400).json({
                    success: false,
                    message: 'Mã sinh viên không hợp lệ.'
                });
            }

            warning.studentId = studentId;
        }

        if (type !== undefined) {
            if (!WARNING_TYPES.includes(type)) {
                return res.status(400).json({
                    success: false,
                    message: 'Loại cảnh báo không hợp lệ.'
                });
            }

            warning.type = type;
        }

        if (title !== undefined) {
            if (!String(title).trim()) {
                return res.status(400).json({
                    success: false,
                    message: 'Tiêu đề cảnh báo không được để trống.'
                });
            }

            warning.title = String(title).trim();
        }

        if (description !== undefined) {
            if (!String(description).trim()) {
                return res.status(400).json({
                    success: false,
                    message: 'Nội dung vi phạm không được để trống.'
                });
            }

            warning.description = String(description).trim();
        }

        if (incidentDate !== undefined) {
            const parsedIncidentDate = validateDate(incidentDate);

            if (!parsedIncidentDate) {
                return res.status(400).json({
                    success: false,
                    message: 'Ngày vi phạm không hợp lệ.'
                });
            }

            warning.incidentDate = parsedIncidentDate;
        }

        if (severity !== undefined) {
            if (!WARNING_SEVERITIES.includes(severity)) {
                return res.status(400).json({
                    success: false,
                    message: 'Mức độ vi phạm không hợp lệ.'
                });
            }

            warning.severity = severity;
        }

        if (actionTaken !== undefined) {
            warning.actionTaken = String(actionTaken || '').trim();
        }

        if (status !== undefined) {
            if (!WARNING_STATUSES.includes(status)) {
                return res.status(400).json({
                    success: false,
                    message: 'Trạng thái cảnh báo không hợp lệ.'
                });
            }

            warning.status = status;
            warning.resolvedAt = status === 'Resolved'
                ? new Date()
                : null;
        }

        await warning.save();

        await warning.populate([
            {
                path: 'studentId',
                select: 'studentCode fullName classId'
            },
            {
                path: 'createdBy',
                select: 'fullName username'
            }
        ]);

        return res.status(200).json({
            success: true,
            message: 'Cập nhật cảnh báo học vụ thành công.',
            data: formatManualWarning(warning),
            warning: formatManualWarning(warning)
        });
    } catch (error) {
        console.error('Lỗi cập nhật cảnh báo học vụ:', error);

        return res.status(500).json({
            success: false,
            message: 'Không thể cập nhật cảnh báo học vụ.',
            error: error.message
        });
    }
};

const deleteWarning = async (req, res) => {
    try {
        const { id } = req.params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                success: false,
                message: 'Mã cảnh báo không hợp lệ.'
            });
        }

        const warning = await AcademicWarning.findById(id);

        if (!warning) {
            return res.status(404).json({
                success: false,
                message: 'Không tìm thấy cảnh báo học vụ.'
            });
        }

        warning.status = 'Cancelled';
        warning.resolvedAt = null;

        await warning.save();

        return res.status(200).json({
            success: true,
            message: 'Đã hủy cảnh báo học vụ thành công.'
        });
    } catch (error) {
        console.error('Lỗi hủy cảnh báo học vụ:', error);

        return res.status(500).json({
            success: false,
            message: 'Không thể hủy cảnh báo học vụ.',
            error: error.message
        });
    }
};

module.exports = {
    getAdminWarnings,
    getMyWarnings,
    createWarning,
    updateWarning,
    deleteWarning
};
