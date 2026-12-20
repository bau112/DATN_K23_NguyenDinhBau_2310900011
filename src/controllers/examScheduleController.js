
const mongoose = require('mongoose');
const ExamSchedule = require('../models/ExamSchedule');
const CourseOffering = require('../models/CourseOffering');
const Enrollment = require('../models/Enrollment');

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

const allowedPeriods = ['Midterm', 'Final', 'Retake', 'Other'];
const allowedTypes = ['Written', 'Practical', 'Oral', 'Online'];
const allowedStatuses = ['Scheduled', 'Completed', 'Cancelled'];

const validateExamData = ({
    examDate,
    startTime,
    endTime,
    room,
    examPeriod,
    examType
}) => {
    if (!examDate || !startTime || !endTime || !String(room || '').trim()) {
        return 'Vui lòng nhập đầy đủ ngày thi, giờ thi và phòng thi';
    }

    if (Number.isNaN(new Date(examDate).getTime())) {
        return 'Ngày thi không hợp lệ';
    }

    const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;

    if (!timePattern.test(startTime) || !timePattern.test(endTime)) {
        return 'Giờ thi phải có định dạng HH:mm';
    }

    if (startTime >= endTime) {
        return 'Giờ kết thúc phải sau giờ bắt đầu';
    }

    if (examPeriod && !allowedPeriods.includes(examPeriod)) {
        return 'Đợt thi không hợp lệ';
    }

    if (examType && !allowedTypes.includes(examType)) {
        return 'Hình thức thi không hợp lệ';
    }

    return null;
};

const hasExamConflict = async ({
    examDate,
    startTime,
    endTime,
    room,
    excludeId
}) => {
    const date = new Date(examDate);
    const startOfDay = new Date(date);
    startOfDay.setHours(0, 0, 0, 0);

    const endOfDay = new Date(date);
    endOfDay.setHours(23, 59, 59, 999);

    const filter = {
        examDate: {
            $gte: startOfDay,
            $lte: endOfDay
        },
        status: { $ne: 'Cancelled' },
        startTime: { $lt: endTime },
        endTime: { $gt: startTime },
        room: {
            $regex: `^${String(room).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`,
            $options: 'i'
        }
    };

    if (excludeId) {
        filter._id = { $ne: excludeId };
    }

    return ExamSchedule.exists(filter);
};

const getExamSchedules = async (req, res) => {
    try {
        const {
            keyword,
            semesterId,
            examPeriod,
            status,
            page = 1,
            limit = 10
        } = req.query;

        const filter = {};

        if (status) {
            if (!allowedStatuses.includes(status)) {
                return res.status(400).json({
                    success: false,
                    message: 'Trạng thái lịch thi không hợp lệ'
                });
            }
            filter.status = status;
        }

        if (examPeriod) {
            if (!allowedPeriods.includes(examPeriod)) {
                return res.status(400).json({
                    success: false,
                    message: 'Đợt thi không hợp lệ'
                });
            }
            filter.examPeriod = examPeriod;
        }

        if (semesterId) {
            if (!mongoose.Types.ObjectId.isValid(semesterId)) {
                return res.status(400).json({
                    success: false,
                    message: 'Học kỳ không hợp lệ'
                });
            }

            const offerings = await CourseOffering.find({
                semesterId
            }).select('_id');

            filter.courseOfferingId = {
                $in: offerings.map(item => item._id)
            };
        }

        const currentPage = Math.max(1, Number(page) || 1);
        const pageSize = Math.min(100, Math.max(1, Number(limit) || 10));

        let schedules = await populateExamSchedule(
            ExamSchedule.find(filter).sort({
                examDate: 1,
                startTime: 1
            })
        );

        if (keyword) {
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
                    item.room
                ].some(value =>
                    String(value || '').toLowerCase().includes(search)
                );
            });
        }

        const total = schedules.length;
        const data = schedules.slice(
            (currentPage - 1) * pageSize,
            currentPage * pageSize
        );

        return res.status(200).json({
            success: true,
            total,
            currentPage,
            totalPages: Math.max(1, Math.ceil(total / pageSize)),
            data
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

const getMyExamSchedules = async (req, res) => {
    try {
        if (req.user.role !== 'Student' || !req.user.studentId) {
            return res.status(404).json({
                success: false,
                message: 'Tài khoản chưa được liên kết với hồ sơ sinh viên'
            });
        }

        const { semesterId, status, examPeriod } = req.query;

        const enrollmentFilter = {
            studentId: req.user.studentId,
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
                    message: 'Học kỳ không hợp lệ'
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
                    message: 'Trạng thái lịch thi không hợp lệ'
                });
            }
            filter.status = status;
        }

        if (examPeriod) {
            if (!allowedPeriods.includes(examPeriod)) {
                return res.status(400).json({
                    success: false,
                    message: 'Đợt thi không hợp lệ'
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
            total: data.length,
            data
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

const getExamScheduleById = async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({
                success: false,
                message: 'Mã lịch thi không hợp lệ'
            });
        }

        const data = await populateExamSchedule(
            ExamSchedule.findById(req.params.id)
        );

        if (!data) {
            return res.status(404).json({
                success: false,
                message: 'Không tìm thấy lịch thi'
            });
        }

        return res.status(200).json({
            success: true,
            data
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

const createExamSchedule = async (req, res) => {
    try {
        const {
            courseOfferingId,
            examPeriod,
            examDate,
            startTime,
            endTime,
            room,
            examType,
            notes
        } = req.body;

        if (!courseOfferingId ||
            !mongoose.Types.ObjectId.isValid(courseOfferingId)) {
            return res.status(400).json({
                success: false,
                message: 'Vui lòng chọn lớp học phần hợp lệ'
            });
        }

        const courseOffering = await CourseOffering.findById(courseOfferingId);

        if (!courseOffering) {
            return res.status(404).json({
                success: false,
                message: 'Lớp học phần không tồn tại'
            });
        }

        const validationError = validateExamData({
            examDate,
            startTime,
            endTime,
            room,
            examPeriod: examPeriod || 'Other',
            examType
        });

        if (validationError) {
            return res.status(400).json({
                success: false,
                message: validationError
            });
        }

        const conflict = await hasExamConflict({
            examDate,
            startTime,
            endTime,
            room
        });

        if (conflict) {
            return res.status(409).json({
                success: false,
                message: 'Phòng thi đã có lịch thi trùng thời gian'
            });
        }

        const examSchedule = await ExamSchedule.create({
            courseOfferingId,
            examPeriod: examPeriod || 'Other',
            examDate,
            startTime,
            endTime,
            room: String(room).trim(),
            examType: examType || 'Written',
            notes: String(notes || '').trim()
        });

        const data = await populateExamSchedule(
            ExamSchedule.findById(examSchedule._id)
        );

        return res.status(201).json({
            success: true,
            message: 'Tạo lịch thi thành công',
            data
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

const updateExamSchedule = async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({
                success: false,
                message: 'Mã lịch thi không hợp lệ'
            });
        }

        const examSchedule = await ExamSchedule.findById(req.params.id);

        if (!examSchedule) {
            return res.status(404).json({
                success: false,
                message: 'Không tìm thấy lịch thi'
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

        if (
            updateData.courseOfferingId &&
            !mongoose.Types.ObjectId.isValid(updateData.courseOfferingId)
        ) {
            return res.status(400).json({
                success: false,
                message: 'Lớp học phần không hợp lệ'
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
                message: 'Lớp học phần không tồn tại'
            });
        }

        const nextData = {
            examDate: updateData.examDate ?? examSchedule.examDate,
            startTime: updateData.startTime ?? examSchedule.startTime,
            endTime: updateData.endTime ?? examSchedule.endTime,
            room: updateData.room ?? examSchedule.room,
            examPeriod: updateData.examPeriod ?? examSchedule.examPeriod ?? 'Other',
            examType: updateData.examType ?? examSchedule.examType
        };

        const validationError = validateExamData(nextData);

        if (validationError) {
            return res.status(400).json({
                success: false,
                message: validationError
            });
        }

        if (
            updateData.status &&
            !allowedStatuses.includes(updateData.status)
        ) {
            return res.status(400).json({
                success: false,
                message: 'Trạng thái lịch thi không hợp lệ'
            });
        }

        if (
            nextData.examDate !== examSchedule.examDate ||
            nextData.startTime !== examSchedule.startTime ||
            nextData.endTime !== examSchedule.endTime ||
            nextData.room !== examSchedule.room
        ) {
            const conflict = await hasExamConflict({
                ...nextData,
                excludeId: examSchedule._id
            });

            if (conflict) {
                return res.status(409).json({
                    success: false,
                    message: 'Phòng thi đã có lịch thi trùng thời gian'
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
            message: 'Cập nhật lịch thi thành công',
            data
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

const deleteExamSchedule = async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({
                success: false,
                message: 'Mã lịch thi không hợp lệ'
            });
        }

        const examSchedule = await ExamSchedule.findByIdAndDelete(
            req.params.id
        );

        if (!examSchedule) {
            return res.status(404).json({
                success: false,
                message: 'Không tìm thấy lịch thi'
            });
        }

        return res.status(200).json({
            success: true,
            message: 'Xóa lịch thi thành công'
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message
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
