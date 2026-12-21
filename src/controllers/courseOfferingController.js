
const CourseOffering = require('../models/CourseOffering');
const Subject = require('../models/Subject');
const Semester = require('../models/Semester');
const Class = require('../models/Class');
const User = require('../models/User');
const Enrollment = require('../models/Enrollment');
const Curriculum = require('../models/Curriculum');
const Grade = require('../models/Grade');
const Attendance = require('../models/Attendance');

const populateCourseOffering = query => query
    .populate('subjectId', 'subjectCode subjectName credits')
    .populate('semesterId', 'semesterCode semesterName academicYear')
    .populate('classId', 'classCode className')
    .populate('teacherId', 'username fullName email');

const getTeachers = async (req, res) => {
    try {
        const teachers = await User.find({
            role: 'Teacher',
            status: 'Active'
        })
            .select('username fullName email')
            .sort({ fullName: 1 });

        return res.status(200).json({
            success: true,
            total: teachers.length,
            data: teachers
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

const getCourseOfferings = async (req, res) => {
    try {
        const {
            keyword,
            semesterId,
            classId,
            teacherId,
            status,
            page = 1,
            limit = 10
        } = req.query;

        const filter = {};

        if (keyword) {
            filter.courseCode = {
                $regex: keyword,
                $options: 'i'
            };
        }

        if (semesterId) filter.semesterId = semesterId;
        if (classId) filter.classId = classId;
        if (status) filter.status = status;

        if (req.user.role === 'Teacher') {
            filter.teacherId = req.user._id;
        } else if (teacherId) {
            filter.teacherId = teacherId;
        }

        const currentPage = Math.max(1, Number(page) || 1);
        const pageSize = Math.min(100, Math.max(1, Number(limit) || 10));

        const total = await CourseOffering.countDocuments(filter);

        const courseOfferings = await populateCourseOffering(
            CourseOffering.find(filter)
                .sort({ createdAt: -1 })
                .skip((currentPage - 1) * pageSize)
                .limit(pageSize)
        );

        return res.status(200).json({
            success: true,
            total,
            currentPage,
            totalPages: Math.ceil(total / pageSize),
            data: courseOfferings
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

const getCourseOfferingById = async (req, res) => {
    try {
        const filter = { _id: req.params.id };

        if (req.user.role === 'Teacher') {
            filter.teacherId = req.user._id;
        }

        const courseOffering = await populateCourseOffering(
            CourseOffering.findOne(filter)
        );

        if (!courseOffering) {
            return res.status(404).json({
                success: false,
                message: 'Không tìm thấy học phần'
            });
        }

        return res.status(200).json({
            success: true,
            data: courseOffering
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

const timeToMinutes = time => {
    const [hours, minutes] = time.split(':').map(Number);
    return hours * 60 + minutes;
};

const validateSchedule = schedule => {
    if (!Array.isArray(schedule) || schedule.length === 0) {
        return 'Vui lòng thêm ít nhất một buổi học';
    }

    for (const item of schedule) {
        if (
            !Number.isInteger(Number(item.dayOfWeek)) ||
            Number(item.dayOfWeek) < 2 ||
            Number(item.dayOfWeek) > 8 ||
            !Number.isInteger(Number(item.startPeriod)) ||
            !Number.isInteger(Number(item.endPeriod)) ||
            Number(item.startPeriod) < 1 ||
            Number(item.endPeriod) < Number(item.startPeriod) ||
            !String(item.room || '').trim()
        ) {
            return 'Thông tin thứ, tiết học hoặc phòng học không hợp lệ';
        }

        const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;

        if (
            !timePattern.test(String(item.startTime || '')) ||
            !timePattern.test(String(item.endTime || ''))
        ) {
            return 'Vui lòng nhập đầy đủ giờ bắt đầu và giờ kết thúc theo định dạng HH:mm';
        }

        if (
            timeToMinutes(item.startTime) >=
            timeToMinutes(item.endTime)
        ) {
            return 'Giờ kết thúc phải sau giờ bắt đầu';
        }
    }

    return null;
};

const schedulesOverlap = (first, second) => {
    return (first || []).some(a =>
        (second || []).some(b =>
            Number(a.dayOfWeek) === Number(b.dayOfWeek) &&
            Number(a.startPeriod) <= Number(b.endPeriod) &&
            Number(b.startPeriod) <= Number(a.endPeriod)
        )
    );
};

const generateCourseCode = async (subject, semester, classData) => {
    const base = [
        subject.subjectCode,
        semester.semesterCode,
        classData.classCode
    ].map(value =>
        String(value || '')
            .trim()
            .toUpperCase()
            .replace(/[^A-Z0-9_-]/g, '')
    ).join('_');

    let courseCode = base;
    let index = 1;

    while (await CourseOffering.exists({ courseCode })) {
        courseCode = `${base}_${String(index).padStart(2, '0')}`;
        index++;
    }

    return courseCode;
};

const validateOfferingReferences = async ({
    subjectId,
    semesterId,
    classId,
    teacherId
}) => {
    const [subject, semester, classData, teacher] = await Promise.all([
        Subject.findOne({
            _id: subjectId,
            status: 'Active'
        }),
        Semester.findById(semesterId),
        Class.findById(classId),
        User.findOne({
            _id: teacherId,
            role: 'Teacher',
            status: 'Active'
        })
    ]);

    if (!subject) {
        return { error: 'Môn học không tồn tại hoặc đã ngừng hoạt động' };
    }

    if (!semester) {
        return { error: 'Học kỳ không tồn tại' };
    }

    if (!classData) {
        return { error: 'Lớp sinh viên không tồn tại' };
    }

    if (!teacher) {
        return { error: 'Giảng viên không tồn tại hoặc đã ngừng hoạt động' };
    }

    const belongsToCurriculum = await Curriculum.exists({
        status: 'Active',
        $or: [
            { 'courses.subjectId': subject._id },
            { 'courses.courseCode': subject.subjectCode }
        ]
    });

    if (!belongsToCurriculum) {
        return {
            error: 'Môn học chưa được liên kết với chương trình đào tạo'
        };
    }

    return {
        subject,
        semester,
        classData,
        teacher
    };
};

const checkScheduleConflicts = async ({
    schedule,
    classId,
    teacherId,
    semesterId,
    excludeId
}) => {
    if (!schedule || schedule.length === 0) {
        return null;
    }

    const filter = {
        semesterId,
        status: { $ne: 'Completed' }
    };

    if (excludeId) {
        filter._id = { $ne: excludeId };
    }

    const offerings = await CourseOffering.find(filter)
        .select('classId teacherId schedule');

    for (const offering of offerings) {
        if (!schedulesOverlap(schedule, offering.schedule)) {
            continue;
        }

        if (offering.teacherId.toString() === teacherId.toString()) {
            return 'Giảng viên đã có lịch dạy trùng trong học kỳ này';
        }

        if (offering.classId.toString() === classId.toString()) {
            return 'Lớp sinh viên đã có lịch học trùng trong học kỳ này';
        }
    }

    return null;
};

const createCourseOffering = async (req, res) => {
    try {
        const {
            subjectId,
            semesterId,
            classId,
            teacherId,
            schedule = [],
            maxStudents = 50
        } = req.body;

        if (!subjectId || !semesterId || !classId || !teacherId) {
            return res.status(400).json({
                success: false,
                message: 'Vui lòng chọn học kỳ, môn học, lớp sinh viên và giảng viên'
            });
        }

        const creditLimit = Number(maxStudents);

        if (!Number.isInteger(creditLimit) || creditLimit < 1) {
            return res.status(400).json({
                success: false,
                message: 'Sĩ số tối đa phải là số nguyên lớn hơn 0'
            });
        }

        const scheduleError = validateSchedule(schedule);

        if (scheduleError) {
            return res.status(400).json({
                success: false,
                message: scheduleError
            });
        }

        const references = await validateOfferingReferences({
            subjectId,
            semesterId,
            classId,
            teacherId
        });

        if (references.error) {
            return res.status(400).json({
                success: false,
                message: references.error
            });
        }

        const conflict = await checkScheduleConflicts({
            schedule,
            classId,
            teacherId,
            semesterId
        });

        if (conflict) {
            return res.status(409).json({
                success: false,
                message: conflict
            });
        }

        const courseCode = await generateCourseCode(
            references.subject,
            references.semester,
            references.classData
        );

        const courseOffering = await CourseOffering.create({
            courseCode,
            subjectId,
            semesterId,
            classId,
            teacherId,
            schedule,
            maxStudents: creditLimit
        });

        const populatedCourse = await populateCourseOffering(
            CourseOffering.findById(courseOffering._id)
        );

        return res.status(201).json({
            success: true,
            message: 'Mở lớp học phần thành công',
            data: populatedCourse
        });
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({
                success: false,
                message: 'Mã lớp học phần bị trùng, vui lòng thử lại'
            });
        }

        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

const updateCourseOffering = async (req, res) => {
    try {
        const courseOffering = await CourseOffering.findById(req.params.id);

        if (!courseOffering) {
            return res.status(404).json({
                success: false,
                message: 'Không tìm thấy học phần'
            });
        }

        const allowedFields = [
            'subjectId',
            'semesterId',
            'classId',
            'teacherId',
            'schedule',
            'maxStudents',
            'status'
        ];

        const updateData = {};

        for (const field of allowedFields) {
            if (req.body[field] !== undefined) {
                updateData[field] = req.body[field];
            }
        }

        const references = await validateOfferingReferences({
            subjectId: updateData.subjectId || courseOffering.subjectId,
            semesterId: updateData.semesterId || courseOffering.semesterId,
            classId: updateData.classId || courseOffering.classId,
            teacherId: updateData.teacherId || courseOffering.teacherId
        });

        if (references.error) {
            return res.status(400).json({
                success: false,
                message: references.error
            });
        }

        const nextSchedule = updateData.schedule || courseOffering.schedule;
        const scheduleError = validateSchedule(nextSchedule);

        if (scheduleError) {
            return res.status(400).json({
                success: false,
                message: scheduleError
            });
        }

        if (updateData.maxStudents !== undefined) {
            updateData.maxStudents = Number(updateData.maxStudents);

            if (
                !Number.isInteger(updateData.maxStudents) ||
                updateData.maxStudents < 1
            ) {
                return res.status(400).json({
                    success: false,
                    message: 'Sĩ số tối đa phải là số nguyên lớn hơn 0'
                });
            }

            const enrollmentCount = await Enrollment.countDocuments({
                courseOfferingId: courseOffering._id,
                status: { $ne: 'Cancelled' }
            });

            if (updateData.maxStudents < enrollmentCount) {
                return res.status(400).json({
                    success: false,
                    message: 'Sĩ số tối đa không được nhỏ hơn số sinh viên đã đăng ký'
                });
            }
        }

        const conflict = await checkScheduleConflicts({
            schedule: nextSchedule,
            classId: updateData.classId || courseOffering.classId,
            teacherId: updateData.teacherId || courseOffering.teacherId,
            semesterId: updateData.semesterId || courseOffering.semesterId,
            excludeId: courseOffering._id
        });

        if (conflict) {
            return res.status(409).json({
                success: false,
                message: conflict
            });
        }

        Object.assign(courseOffering, updateData);
        await courseOffering.save();

        const updatedCourse = await populateCourseOffering(
            CourseOffering.findById(courseOffering._id)
        );

        return res.status(200).json({
            success: true,
            message: 'Cập nhật học phần thành công',
            data: updatedCourse
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

const deleteCourseOffering = async (req, res) => {
    try {
        const courseOffering = await CourseOffering.findById(req.params.id);

        if (!courseOffering) {
            return res.status(404).json({
                success: false,
                message: 'Không tìm thấy học phần'
            });
        }

        const courseOfferingId = courseOffering._id;

        const enrollmentResult = await Enrollment.deleteMany({
            courseOfferingId
        });

        const gradeResult = await Grade.deleteMany({
            courseOfferingId
        });

        const attendanceResult = await Attendance.deleteMany({
            courseOfferingId
        });

        await CourseOffering.deleteOne({
            _id: courseOfferingId
        });

        return res.status(200).json({
            success: true,
            message: 'Đã xóa học phần và toàn bộ dữ liệu liên quan thành công',
            deletedData: {
                enrollments: enrollmentResult.deletedCount,
                grades: gradeResult.deletedCount,
                attendances: attendanceResult.deletedCount,
                courseOffering: 1
            }
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

module.exports = {
    getTeachers,
    getCourseOfferings,
    getCourseOfferingById,
    createCourseOffering,
    updateCourseOffering,
    deleteCourseOffering
};
