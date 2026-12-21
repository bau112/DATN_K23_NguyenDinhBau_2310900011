
const mongoose = require('mongoose');

const Feedback = require('../models/Feedback');
const Student = require('../models/Student');

const allowedCategories = [
    'Training',
    'Lecturer',
    'Facilities',
    'Tuition',
    'StudentAffairs',
    'Other'
];

const allowedStatuses = [
    'Pending',
    'Processing',
    'Responded',
    'Closed'
];

const getStudentId = req => (
    req.user?.studentId?._id ||
    req.user?.studentId ||
    null
);

const getUserId = req => (
    req.user?._id ||
    req.user?.id ||
    null
);

const populateFeedback = query => query
    .populate({
        path: 'studentId',
        select: 'studentCode fullName classId email'
    })
    .populate({
        path: 'responses.responderId',
        select: 'fullName username role'
    });

const getMyFeedbacks = async (req, res) => {
    try {
        const studentId = getStudentId(req);

        if (
            !studentId ||
            !mongoose.Types.ObjectId.isValid(studentId)
        ) {
            return res.status(400).json({
                success: false,
                message: 'Tài khoản chưa được liên kết với hồ sơ sinh viên.'
            });
        }

        const page = Math.max(
            1,
            Number.parseInt(req.query.page, 10) || 1
        );

        const limit = Math.min(
            100,
            Math.max(1, Number.parseInt(req.query.limit, 10) || 10)
        );

        const filter = { studentId };

        if (req.query.category) {
            if (!allowedCategories.includes(req.query.category)) {
                return res.status(400).json({
                    success: false,
                    message: 'Loại phản hồi không hợp lệ.'
                });
            }

            filter.category = req.query.category;
        }

        if (req.query.status) {
            if (!allowedStatuses.includes(req.query.status)) {
                return res.status(400).json({
                    success: false,
                    message: 'Trạng thái phản hồi không hợp lệ.'
                });
            }

            filter.status = req.query.status;
        }

        const [data, total] = await Promise.all([
            populateFeedback(
                Feedback.find(filter)
                    .sort({ createdAt: -1 })
                    .skip((page - 1) * limit)
                    .limit(limit)
            ),
            Feedback.countDocuments(filter)
        ]);

        return res.status(200).json({
            success: true,
            message: 'Lấy danh sách phản hồi thành công.',
            data,
            feedbacks: data,
            total,
            currentPage: page,
            pageSize: limit,
            totalPages: Math.max(1, Math.ceil(total / limit))
        });
    } catch (error) {
        console.error('Lỗi lấy phản hồi sinh viên:', error);

        return res.status(500).json({
            success: false,
            message: 'Không thể lấy danh sách phản hồi.',
            error: error.message
        });
    }
};

const getAdminFeedbacks = async (req, res) => {
    try {
        const page = Math.max(
            1,
            Number.parseInt(req.query.page, 10) || 1
        );

        const limit = Math.min(
            100,
            Math.max(1, Number.parseInt(req.query.limit, 10) || 10)
        );

        const filter = {};

        if (req.query.category) {
            if (!allowedCategories.includes(req.query.category)) {
                return res.status(400).json({
                    success: false,
                    message: 'Loại phản hồi không hợp lệ.'
                });
            }

            filter.category = req.query.category;
        }

        if (req.query.status) {
            if (!allowedStatuses.includes(req.query.status)) {
                return res.status(400).json({
                    success: false,
                    message: 'Trạng thái phản hồi không hợp lệ.'
                });
            }

            filter.status = req.query.status;
        }

        const keyword = String(req.query.search || '').trim();

        if (keyword) {
            const escapedKeyword = keyword.replace(
                /[.*+?^${}()|[\]\\]/g,
                '\\$&'
            );

            const regex = new RegExp(escapedKeyword, 'i');

            const matchedStudents = await Student.find({
                $or: [
                    { studentCode: regex },
                    { fullName: regex }
                ]
            }).select('_id');

            filter.$or = [
                { title: regex },
                { content: regex },
                {
                    studentId: {
                        $in: matchedStudents.map(student => student._id)
                    }
                }
            ];
        }

        const [data, total, statusCounts] = await Promise.all([
            populateFeedback(
                Feedback.find(filter)
                    .sort({ createdAt: -1 })
                    .skip((page - 1) * limit)
                    .limit(limit)
            ),
            Feedback.countDocuments(filter),
            Feedback.aggregate([
                { $match: keyword ? filter : {
                    ...(req.query.category
                        ? { category: req.query.category }
                        : {})
                } },
                {
                    $group: {
                        _id: '$status',
                        count: { $sum: 1 }
                    }
                }
            ])
        ]);

        const summary = {
            totalCount: await Feedback.countDocuments(
                req.query.category
                    ? { category: req.query.category }
                    : {}
            ),
            pendingCount: 0,
            processingCount: 0,
            respondedCount: 0,
            closedCount: 0
        };

        statusCounts.forEach(item => {
            if (item._id === 'Pending') {
                summary.pendingCount = item.count;
            }

            if (item._id === 'Processing') {
                summary.processingCount = item.count;
            }

            if (item._id === 'Responded') {
                summary.respondedCount = item.count;
            }

            if (item._id === 'Closed') {
                summary.closedCount = item.count;
            }
        });

        return res.status(200).json({
            success: true,
            message: 'Lấy danh sách phản hồi nhà trường thành công.',
            data,
            feedbacks: data,
            total,
            currentPage: page,
            pageSize: limit,
            totalPages: Math.max(1, Math.ceil(total / limit)),
            summary
        });
    } catch (error) {
        console.error('Lỗi lấy danh sách phản hồi Admin:', error);

        return res.status(500).json({
            success: false,
            message: 'Không thể lấy danh sách phản hồi.',
            error: error.message
        });
    }
};

const createFeedback = async (req, res) => {
    try {
        const studentId = getStudentId(req);

        if (
            !studentId ||
            !mongoose.Types.ObjectId.isValid(studentId)
        ) {
            return res.status(400).json({
                success: false,
                message: 'Tài khoản chưa được liên kết với hồ sơ sinh viên.'
            });
        }

        const {
            category,
            title,
            content
        } = req.body;

        if (!allowedCategories.includes(category)) {
            return res.status(400).json({
                success: false,
                message: 'Vui lòng chọn loại phản hồi hợp lệ.'
            });
        }

        if (!title || !String(title).trim()) {
            return res.status(400).json({
                success: false,
                message: 'Vui lòng nhập tiêu đề phản hồi.'
            });
        }

        if (String(title).trim().length > 200) {
            return res.status(400).json({
                success: false,
                message: 'Tiêu đề không được vượt quá 200 ký tự.'
            });
        }

        if (!content || !String(content).trim()) {
            return res.status(400).json({
                success: false,
                message: 'Vui lòng nhập nội dung phản hồi.'
            });
        }

        if (String(content).trim().length > 5000) {
            return res.status(400).json({
                success: false,
                message: 'Nội dung không được vượt quá 5000 ký tự.'
            });
        }

        const feedback = await Feedback.create({
            studentId,
            category,
            title: String(title).trim(),
            content: String(content).trim(),
            status: 'Pending',
            responses: []
        });

        const data = await populateFeedback(
            Feedback.findById(feedback._id)
        );

        return res.status(201).json({
            success: true,
            message: 'Gửi phản hồi đến nhà trường thành công.',
            data
        });
    } catch (error) {
        console.error('Lỗi tạo phản hồi:', error);

        return res.status(500).json({
            success: false,
            message: 'Không thể gửi phản hồi.',
            error: error.message
        });
    }
};

const getFeedbackById = async (req, res) => {
    try {
        const { id } = req.params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                success: false,
                message: 'Mã phản hồi không hợp lệ.'
            });
        }

        const filter = { _id: id };

        if (req.user?.role === 'Student') {
            const studentId = getStudentId(req);

            if (
                !studentId ||
                !mongoose.Types.ObjectId.isValid(studentId)
            ) {
                return res.status(400).json({
                    success: false,
                    message: 'Tài khoản chưa được liên kết với hồ sơ sinh viên.'
                });
            }

            filter.studentId = studentId;
        } else if (req.user?.role !== 'Admin') {
            return res.status(403).json({
                success: false,
                message: 'Bạn không có quyền xem phản hồi này.'
            });
        }

        const data = await populateFeedback(
            Feedback.findOne(filter)
        );

        if (!data) {
            return res.status(404).json({
                success: false,
                message: 'Không tìm thấy phản hồi hoặc bạn không có quyền truy cập.'
            });
        }

        return res.status(200).json({
            success: true,
            message: 'Lấy chi tiết phản hồi thành công.',
            data
        });
    } catch (error) {
        console.error('Lỗi lấy chi tiết phản hồi:', error);

        return res.status(500).json({
            success: false,
            message: 'Không thể lấy chi tiết phản hồi.',
            error: error.message
        });
    }
};

const replyFeedback = async (req, res) => {
    try {
        const { id } = req.params;
        const responderId = getUserId(req);

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                success: false,
                message: 'Mã phản hồi không hợp lệ.'
            });
        }

        if (
            !responderId ||
            !mongoose.Types.ObjectId.isValid(responderId)
        ) {
            return res.status(401).json({
                success: false,
                message: 'Không xác định được tài khoản trả lời.'
            });
        }

        const message = String(req.body.message || '').trim();

        if (!message) {
            return res.status(400).json({
                success: false,
                message: 'Vui lòng nhập nội dung trả lời.'
            });
        }

        if (message.length > 5000) {
            return res.status(400).json({
                success: false,
                message: 'Nội dung trả lời không được vượt quá 5000 ký tự.'
            });
        }

        const feedback = await Feedback.findById(id);

        if (!feedback) {
            return res.status(404).json({
                success: false,
                message: 'Không tìm thấy phản hồi.'
            });
        }

        if (feedback.status === 'Closed') {
            return res.status(400).json({
                success: false,
                message: 'Phản hồi đã đóng. Vui lòng mở lại trước khi trả lời.'
            });
        }

        feedback.responses.push({
            responderId,
            message,
            createdAt: new Date()
        });

        feedback.status = 'Responded';
        feedback.respondedAt = new Date();
        feedback.closedAt = null;

        await feedback.save();

        const data = await populateFeedback(
            Feedback.findById(feedback._id)
        );

        return res.status(200).json({
            success: true,
            message: 'Gửi câu trả lời thành công.',
            data
        });
    } catch (error) {
        console.error('Lỗi trả lời phản hồi:', error);

        return res.status(500).json({
            success: false,
            message: 'Không thể gửi câu trả lời.',
            error: error.message
        });
    }
};

const updateFeedbackStatus = async (req, res) => {
    try {
        const { id } = req.params;
        const { status } = req.body;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                success: false,
                message: 'Mã phản hồi không hợp lệ.'
            });
        }

        if (!allowedStatuses.includes(status)) {
            return res.status(400).json({
                success: false,
                message: 'Trạng thái phản hồi không hợp lệ.'
            });
        }

        const feedback = await Feedback.findById(id);

        if (!feedback) {
            return res.status(404).json({
                success: false,
                message: 'Không tìm thấy phản hồi.'
            });
        }

        if (
            status === 'Responded' &&
            feedback.responses.length === 0
        ) {
            return res.status(400).json({
                success: false,
                message: 'Cần gửi ít nhất một câu trả lời trước khi chuyển sang trạng thái Đã phản hồi.'
            });
        }

        feedback.status = status;

        if (status === 'Responded' && !feedback.respondedAt) {
            feedback.respondedAt = new Date();
        }

        if (status === 'Closed') {
            feedback.closedAt = new Date();
        } else {
            feedback.closedAt = null;
        }

        await feedback.save();

        const data = await populateFeedback(
            Feedback.findById(feedback._id)
        );

        return res.status(200).json({
            success: true,
            message: 'Cập nhật trạng thái phản hồi thành công.',
            data
        });
    } catch (error) {
        console.error('Lỗi cập nhật trạng thái phản hồi:', error);

        return res.status(500).json({
            success: false,
            message: 'Không thể cập nhật trạng thái phản hồi.',
            error: error.message
        });
    }
};

module.exports = {
    getMyFeedbacks,
    getAdminFeedbacks,
    createFeedback,
    getFeedbackById,
    replyFeedback,
    updateFeedbackStatus
};
