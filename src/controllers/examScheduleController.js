
const mongoose = require('mongoose');

const ExamSchedule = require('../models/ExamSchedule');
const CourseOffering = require('../models/CourseOffering');
const Enrollment = require('../models/Enrollment');

const allowedPeriods = ['Midterm', 'Final', 'Retake', 'Other'];
const allowedTypes = ['Written', 'Practical', 'Oral', 'Online'];
const allowedStatuses = ['Scheduled', 'Completed', 'Cancelled'];

const populateExamSchedule = query => query
    .populate({
        path: 'courseOfferingId',
        populate: [
            {
                path: 'subjectId',
                select: 'subjectCode subjectName credits'
            },
            {
                path: 'semesterId',
                select: 'semesterCode semesterName academicYear'
            },
            {
                path: 'classId',
                select: 'classCode className'
            },
            {
                path: 'teacherId',
                select: 'username fullName email'
            }
        ]
    });

const escapeRegex = value => String(value || '').replace(
    /[.*+?^${}()|[\]\\]/g,
    '\\$&'
);

const getStudentId = req => (
    req.user?.studentId?._id ||
    req.user?.studentId ||
    null
);

const getDateRange = examDate => {
    const date = new Date(examDate);

    if (Number.isNaN(date.getTime())) {
        return null;
    }

    const start = new Date(Date.UTC(
        date.getUTCFullYear(),
        date.getUTCMonth(),
        date.getUTCDate()
    ));

    const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);

    return { start, end };
};

const validateExamData = ({
    examDate,
    startTime,
    endTime,
    room,
    examPeriod,
    examType
}) => {
    if (
        !examDate ||
        !startTime ||
        !endTime ||
        !String(room || '').trim()
    ) {
        return 'Vui lòng nhập đầy đủ ngày thi, giờ thi và phòng thi.';
    }

    if (Number.isNaN(new Date(examDate).getTime())) {
        return 'Ngày thi không hợp lệ.';
    }

    const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;

    if (
        !timePattern.test(startTime) ||
        !timePattern.test(endTime)
    ) {
        return 'Giờ thi phải có định dạng HH:mm.';
    }

    if (startTime >= endTime) {
        return 'Giờ kết thúc phải sau giờ bắt đầu.';
    }

    if (!allowedPeriods.includes(examPeriod)) {
        return 'Đợt thi không hợp lệ.';
    }

    if (!allowedTypes.includes(examType)) {
        return 'Hình thức thi không hợp lệ.';
    }

    return null;
};

const hasExamConflict = async ({
    courseOfferingId,
    examDate,
    startTime,
    endTime,
    room,
    excludeId
}) => {
    const dateRange = getDateRange(examDate);

    if (!dateRange) {
        return 'Ngày thi không hợp lệ.';
    }

    const commonFilter = {
        examDate: {
            $gte: dateRange.start,
            $lt: dateRange.end
        },
        status: { $ne: 'Cancelled' },
        startTime: { $lt: endTime },
        endTime: { $gt: startTime }
    };

    if (excludeId) {
        commonFilter._id = { $ne: excludeId };
    }

    const [courseConflict, roomConflict] = await Promise.all([
        ExamSchedule.exists({
            ...commonFilter,
            courseOfferingId
        }),

        ExamSchedule.exists({
            ...commonFilter,
            room: {
                $regex: `^${escapeRegex(room)}$`,
                $options: 'i'
            }
        })
    ]);

    if (courseConflict) {
        return 'Lớp học phần đã có lịch thi trùng thời gian.';
    }

    if (roomConflict) {
        return 'Phòng thi đã có lịch thi trùng thời gian.';
    }

    return null;
};

const getExamSchedules = async (req, res) => {
    try {
        const {
            keyword,
            semesterId,
            examPeriod,
            status
        } = req.query;

        const page = Math.max(
            1,
            Number.parseInt(req.query.page, 10) || 1
        );

        const limit = Math.min(
            1000,
            Math.max(1, Number.parseInt(req.query.limit, 10) || 10)
        );

        const filter = {};

        if (status) {
            if (!allowedStatuses.includes(status)) {
                return res.status(400).json({
                    success: false,
                    message: 'Trạng thái lịch thi không hợp lệ.'
                });
            }

            filter.status = status;
        }

        if (examPeriod) {
            if (!allowedPeriods.includes(examPeriod)) {
                return res.status(400).json({
                    success: false,
                    message: 'Đợt thi không hợp lệ.'
                });
            }

            filter.examPeriod = examPeriod;
        }

        if (semesterId) {
            if (!mongoose.Types.ObjectId.isValid(semesterId)) {
                return res.status(400).json({
                    success: false,
                    message: 'Học kỳ không hợp lệ.'
                });
            }

            const offerings = await CourseOffering.find({
                semesterId
            }).select('_id');

            filter.courseOfferingId = {
                $in: offerings.map(item => item._id)
            };
        }

        let schedules = await populateExamSchedule(
            ExamSchedule.find(filter).sort({
                examDate: 1,
                startTime: 1
            })
        );

        if (keyword && keyword.trim()) {
            const search = keyword.trim().toLowerCase();

            schedules = schedules.filter(item => {
                const course = item.courseOfferingId;

                if (!course) return false;

                return [
                    course.courseCode,
                    course.subjectId?.subjectCode,
                    course.subjectId?.subjectName,
                    course.classId?.classCode,
                    course.classId?.className,
                    course.teacherId?.fullName,
                    course.teacherId?.username,
                    course.semesterId?.semesterName,
                    item.room,
                    item.notes
                ].some(value =>
                    String(value || '').toLowerCase().includes(search)
                );
            });
        }

        const total = schedules.length;
        const totalPages = Math.max(1, Math.ceil(total / limit));

        const data = schedules.slice(
            (page - 1) * limit,
            page * limit
        );

        return res.status(200).json({
            success: true,
            message: 'Lấy danh sách lịch thi thành công.',
            total,
            currentPage: page,
            pageSize: limit,
            totalPages,
            data
        });
    } catch (error) {
        console.error('Lỗi lấy danh sách lịch thi:', error);

        return res.status(500).json({
            success: false,
            message: 'Không thể lấy danh sách lịch thi.',
            error: error.message
        });
    }
};

const getMyExamSchedules = async (req, res) => {
    try {
        const studentId = getStudentId(req);

        if (
            req.user?.role !== 'Student' ||
            !studentId ||
            !mongoose.Types.ObjectId.isValid(studentId)
        ) {
            return res.status(400).json({
                success: false,
                message: 'Tài khoản chưa được liên kết với hồ sơ sinh viên.'
            });
        }

        const {
            semesterId,
            status,
            examPeriod
        } = req.query;

        const enrollmentFilter = {
            studentId,
            status: { $in: ['Enrolled', 'Completed'] }
        };

        const enrollments = await Enrollment.find(enrollmentFilter)
            .select('courseOfferingId');

        const courseOfferingIds = enrollments.map(
            item => item.courseOfferingId
        );

        const offeringFilter = {
            _id: { $in: courseOfferingIds }
        };

        if (semesterId) {
            if (!mongoose.Types.ObjectId.isValid(semesterId)) {
                return res.status(400).json({
                    success: false,
                    message: 'Học kỳ không hợp lệ.'
                });
            }

            offeringFilter.semesterId = semesterId;
        }

        const offerings = await CourseOffering.find(offeringFilter)
            .select('_id');

        const filter = {
            courseOfferingId: {
                $in: offerings.map(item => item._id)
            }
        };

        if (status) {
            if (!allowedStatuses.includes(status)) {
                return res.status(400).json({
                    success: false,
                    message: 'Trạng thái lịch thi không hợp lệ.'
                });
            }

            filter.status = status;
        }

        if (examPeriod) {
            if (!allowedPeriods.includes(examPeriod)) {
                return res.status(400).json({
                    success: false,
                    message: 'Đợt thi không hợp lệ.'
                });
            }

            filter.examPeriod = examPeriod;
        }

        const data = await populateExamSchedule(
            ExamSchedule.find(filter).sort({
                examDate: 1,
                startTime: 1
            })
        );

        return res.status(200).json({
            success: true,
            message: 'Lấy lịch thi sinh viên thành công.',
            total: data.length,
            data
        });
    } catch (error) {
        console.error('Lỗi lấy lịch thi sinh viên:', error);

        return res.status(500).json({
            success: false,
            message: 'Không thể lấy lịch thi sinh viên.',
            error: error.message
        });
    }
};

const getExamScheduleById = async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({
                success: false,
                message: 'Mã lịch thi không hợp lệ.'
            });
        }

        const data = await populateExamSchedule(
            ExamSchedule.findById(req.params.id)
        );

        if (!data) {
            return res.status(404).json({
                success: false,
                message: 'Không tìm thấy lịch thi.'
            });
        }

        return res.status(200).json({
            success: true,
            data
        });
    } catch (error) {
        console.error('Lỗi lấy chi tiết lịch thi:', error);

        return res.status(500).json({
            success: false,
            message: 'Không thể lấy chi tiết lịch thi.',
            error: error.message
        });
    }
};

const createExamSchedule = async (req, res) => {
    try {
        const {
            courseOfferingId,
            examPeriod = 'Other',
            examDate,
            startTime,
            endTime,
            room,
            examType = 'Written',
            notes = ''
        } = req.body;

        if (
            !courseOfferingId ||
            !mongoose.Types.ObjectId.isValid(courseOfferingId)
        ) {
            return res.status(400).json({
                success: false,
                message: 'Vui lòng chọn lớp học phần hợp lệ.'
            });
        }

        const courseOffering = await CourseOffering.findById(
            courseOfferingId
        );

        if (!courseOffering) {
            return res.status(404).json({
                success: false,
                message: 'Lớp học phần không tồn tại.'
            });
        }

        const validationError = validateExamData({
            examDate,
            startTime,
            endTime,
            room,
            examPeriod,
            examType
        });

        if (validationError) {
            return res.status(400).json({
                success: false,
                message: validationError
            });
        }

        const conflict = await hasExamConflict({
            courseOfferingId,
            examDate,
            startTime,
            endTime,
            room: String(room).trim()
        });

        if (conflict) {
            return res.status(409).json({
                success: false,
                message: conflict
            });
        }

        const examSchedule = await ExamSchedule.create({
            courseOfferingId,
            examPeriod,
            examDate,
            startTime,
            endTime,
            room: String(room).trim(),
            examType,
            notes: String(notes || '').trim(),
            status: 'Scheduled'
        });

        const data = await populateExamSchedule(
            ExamSchedule.findById(examSchedule._id)
        );

        return res.status(201).json({
            success: true,
            message: 'Tạo lịch thi thành công.',
            data
        });
    } catch (error) {
        console.error('Lỗi tạo lịch thi:', error);

        return res.status(500).json({
            success: false,
            message: 'Không thể tạo lịch thi.',
            error: error.message
        });
    }
};

const updateExamSchedule = async (req, res) => {
    try {
        const { id } = req.params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                success: false,
                message: 'Mã lịch thi không hợp lệ.'
            });
        }

        const examSchedule = await ExamSchedule.findById(id);

        if (!examSchedule) {
            return res.status(404).json({
                success: false,
                message: 'Không tìm thấy lịch thi.'
            });
        }

        const allowedFields = [
            'courseOfferingId',
            'examPeriod',
            'examDate',
            'startTime',
            'endTime',
            'room',
            'examType',
            'notes',
            'status'
        ];

        const updateData = {};

        for (const field of allowedFields) {
            if (req.body[field] !== undefined) {
                updateData[field] = req.body[field];
            }
        }

        if (updateData.courseOfferingId) {
            if (!mongoose.Types.ObjectId.isValid(updateData.courseOfferingId)) {
                return res.status(400).json({
                    success: false,
                    message: 'Lớp học phần không hợp lệ.'
                });
            }
        }

        if (
            updateData.status !== undefined &&
            !allowedStatuses.includes(updateData.status)
        ) {
            return res.status(400).json({
                success: false,
                message: 'Trạng thái lịch thi không hợp lệ.'
            });
        }

        const nextCourseOfferingId =
            updateData.courseOfferingId || examSchedule.courseOfferingId;

        const courseOffering = await CourseOffering.findById(
            nextCourseOfferingId
        );

        if (!courseOffering) {
            return res.status(404).json({
                success: false,
                message: 'Lớp học phần không tồn tại.'
            });
        }

        const nextData = {
            courseOfferingId: nextCourseOfferingId,
            examDate: updateData.examDate ?? examSchedule.examDate,
            startTime: updateData.startTime ?? examSchedule.startTime,
            endTime: updateData.endTime ?? examSchedule.endTime,
            room: String(
                updateData.room ?? examSchedule.room
            ).trim(),
            examPeriod: updateData.examPeriod ?? examSchedule.examPeriod,
            examType: updateData.examType ?? examSchedule.examType,
            notes: String(
                updateData.notes ?? examSchedule.notes ?? ''
            ).trim(),
            status: updateData.status ?? examSchedule.status
        };

        const validationError = validateExamData(nextData);

        if (validationError) {
            return res.status(400).json({
                success: false,
                message: validationError
            });
        }

        if (updateData.courseOfferingId !== undefined) {
            updateData.courseOfferingId = nextCourseOfferingId;
        }

        if (updateData.room !== undefined) {
            updateData.room = nextData.room;
        }

        if (updateData.notes !== undefined) {
            updateData.notes = nextData.notes;
        }

        const scheduleChanged =
            String(nextData.courseOfferingId) !== String(examSchedule.courseOfferingId) ||
            new Date(nextData.examDate).getTime() !== new Date(examSchedule.examDate).getTime() ||
            nextData.startTime !== examSchedule.startTime ||
            nextData.endTime !== examSchedule.endTime ||
            nextData.room.toLowerCase() !== String(examSchedule.room).toLowerCase();

        const reactivating =
            examSchedule.status === 'Cancelled' &&
            nextData.status !== 'Cancelled';

        if (
            nextData.status !== 'Cancelled' &&
            (scheduleChanged || reactivating)
        ) {
            const conflict = await hasExamConflict({
                courseOfferingId: nextData.courseOfferingId,
                examDate: nextData.examDate,
                startTime: nextData.startTime,
                endTime: nextData.endTime,
                room: nextData.room,
                excludeId: examSchedule._id
            });

            if (conflict) {
                return res.status(409).json({
                    success: false,
                    message: conflict
                });
            }
        }

        Object.assign(examSchedule, updateData);

        await examSchedule.save();

        const data = await populateExamSchedule(
            ExamSchedule.findById(examSchedule._id)
        );

        return res.status(200).json({
            success: true,
            message: 'Cập nhật lịch thi thành công.',
            data
        });
    } catch (error) {
        console.error('Lỗi cập nhật lịch thi:', error);

        return res.status(500).json({
            success: false,
            message: 'Không thể cập nhật lịch thi.',
            error: error.message
        });
    }
};

const deleteExamSchedule = async (req, res) => {
    try {
        const { id } = req.params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                success: false,
                message: 'Mã lịch thi không hợp lệ.'
            });
        }

        const examSchedule = await ExamSchedule.findById(id);

        if (!examSchedule) {
            return res.status(404).json({
                success: false,
                message: 'Không tìm thấy lịch thi.'
            });
        }

        if (examSchedule.status === 'Cancelled') {
            return res.status(200).json({
                success: true,
                message: 'Lịch thi này đã được hủy trước đó.'
            });
        }

        examSchedule.status = 'Cancelled';

        await examSchedule.save();

        return res.status(200).json({
            success: true,
            message: 'Hủy lịch thi thành công. Dữ liệu lịch thi vẫn được lưu để tra cứu lịch sử.'
        });
    } catch (error) {
        console.error('Lỗi hủy lịch thi:', error);

        return res.status(500).json({
            success: false,
            message: 'Không thể hủy lịch thi.',
            error: error.message
        });
    }
};

module.exports = {
    getExamSchedules,
    getMyExamSchedules,
    getExamScheduleById,
    createExamSchedule,
    updateExamSchedule,
    deleteExamSchedule
};
