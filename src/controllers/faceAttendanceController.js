
const mongoose = require('mongoose');

const Attendance = require('../models/Attendance');
const Student = require('../models/Student');
const CourseOffering = require('../models/CourseOffering');
const Semester = require('../models/Semester');
const Enrollment = require('../models/Enrollment');
const FaceProfile = require('../models/faceProfile');

const {
    extractFaceEmbedding,
    cosineSimilarity,
    DEFAULT_SIMILARITY_THRESHOLD
} = require('../services/faceRecognitionService');

const TIME_ZONE = 'Asia/Ho_Chi_Minh';

const getVietnamDateTime = () => {
    const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: TIME_ZONE,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23'
    }).formatToParts(new Date());

    const result = {};

    for (const part of parts) {
        if (part.type !== 'literal') {
            result[part.type] = part.value;
        }
    }

    return {
        date: `${result.year}-${result.month}-${result.day}`,
        minutes: Number(result.hour) * 60 + Number(result.minute),
        timestamp: new Date()
    };
};

const getVietnamDateString = date => {
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: TIME_ZONE,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    }).formatToParts(date);

    const result = {};

    for (const part of parts) {
        if (part.type !== 'literal') {
            result[part.type] = part.value;
        }
    }

    return `${result.year}-${result.month}-${result.day}`;
};

const parseSessionDate = value => {
    const dateString = String(value || '').trim();

    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateString)) {
        return null;
    }

    const [year, month, day] = dateString.split('-').map(Number);

    const checkDate = new Date(Date.UTC(year, month - 1, day));

    if (
        checkDate.getUTCFullYear() !== year ||
        checkDate.getUTCMonth() + 1 !== month ||
        checkDate.getUTCDate() !== day
    ) {
        return null;
    }

    return new Date(`${dateString}T00:00:00+07:00`);
};

const getVietnamDayOfWeek = dateString => {
    const [year, month, day] = dateString.split('-').map(Number);

    const dayIndex = new Date(
        Date.UTC(year, month - 1, day)
    ).getUTCDay();

    return dayIndex === 0 ? 8 : dayIndex + 1;
};

const timeToMinutes = time => {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(String(time || ''))) {
        return null;
    }

    const [hours, minutes] = time.split(':').map(Number);

    return hours * 60 + minutes;
};

const checkTeacherCourse = async (req, courseOfferingId) => {
    if (req.user.role !== 'Teacher') return true;

    return Boolean(
        await CourseOffering.exists({
            _id: courseOfferingId,
            teacherId: req.user._id
        })
    );
};

const getSessionNumber = (semesterStartDate, sessionDate, schedules) => {
    const startDate = getVietnamDateString(semesterStartDate);

    if (sessionDate < startDate) {
        return null;
    }

    const scheduledDays = [
        ...new Set(
            schedules.map(item => Number(item.dayOfWeek))
        )
    ];

    if (scheduledDays.length === 0) {
        return null;
    }

    const currentDate = new Date(`${startDate}T00:00:00Z`);
    const targetDate = new Date(`${sessionDate}T00:00:00Z`);

    let sessionNumber = 0;

    while (currentDate <= targetDate) {
        const dayIndex = currentDate.getUTCDay();
        const dayOfWeek = dayIndex === 0 ? 8 : dayIndex + 1;

        if (scheduledDays.includes(dayOfWeek)) {
            sessionNumber++;
        }

        currentDate.setUTCDate(
            currentDate.getUTCDate() + 1
        );
    }

    return sessionNumber;
};

const getAttendanceWindow = (schedule, currentMinutes) => {
    const startMinutes = timeToMinutes(schedule.startTime);
    const endMinutes = timeToMinutes(schedule.endTime);

    if (
        startMinutes === null ||
        endMinutes === null ||
        endMinutes <= startMinutes
    ) {
        return {
            error: 'Lịch học chưa được cấu hình giờ bắt đầu và giờ kết thúc hợp lệ.'
        };
    }

    if (endMinutes - startMinutes <= 30) {
        return {
            error: 'Thời lượng buổi học phải lớn hơn 30 phút để áp dụng hai khung giờ điểm danh.'
        };
    }

    if (
        currentMinutes >= startMinutes &&
        currentMinutes < startMinutes + 15
    ) {
        return {
            phase: 'Start',
            label: 'Điểm danh 15 phút đầu giờ'
        };
    }

    if (
        currentMinutes >= endMinutes - 15 &&
        currentMinutes < endMinutes
    ) {
        return {
            phase: 'End',
            label: 'Điểm danh 15 phút cuối giờ'
        };
    }

    return {
        error: 'Hiện không nằm trong khung giờ điểm danh. Hệ thống chỉ mở điểm danh trong 15 phút đầu và 15 phút cuối buổi học.',
        startTime: schedule.startTime,
        endTime: schedule.endTime
    };
};

const recognizeFaceAttendance = async (req, res) => {
    try {
        const {
            courseOfferingId,
            sessionDate
        } = req.body;

        if (!courseOfferingId) {
            return res.status(400).json({
                success: false,
                message: 'Vui lòng cung cấp học phần cần điểm danh.'
            });
        }

        if (!mongoose.Types.ObjectId.isValid(courseOfferingId)) {
            return res.status(400).json({
                success: false,
                message: 'Mã học phần không hợp lệ.'
            });
        }

        if (!req.file || !req.file.buffer) {
            return res.status(400).json({
                success: false,
                message: 'Vui lòng gửi ảnh khuôn mặt từ camera.'
            });
        }

        if (!await checkTeacherCourse(req, courseOfferingId)) {
            return res.status(403).json({
                success: false,
                message: 'Bạn không được phân công giảng dạy học phần này.'
            });
        }

        const courseOffering = await CourseOffering.findById(
            courseOfferingId
        );

        if (!courseOffering) {
            return res.status(404).json({
                success: false,
                message: 'Không tìm thấy học phần.'
            });
        }

        const semester = await Semester.findById(
            courseOffering.semesterId
        );

        if (!semester) {
            return res.status(404).json({
                success: false,
                message: 'Không tìm thấy học kỳ của học phần.'
            });
        }

        const vietnamNow = getVietnamDateTime();
        const currentDate = vietnamNow.date;

        if (sessionDate && sessionDate !== currentDate) {
            return res.status(400).json({
                success: false,
                message: 'Ngày điểm danh phải là ngày hiện tại theo giờ Việt Nam.',
                serverDate: currentDate
            });
        }

        const semesterStartDate = getVietnamDateString(
            semester.startDate
        );

        const semesterEndDate = getVietnamDateString(
            semester.endDate
        );

        if (
            currentDate < semesterStartDate ||
            currentDate > semesterEndDate
        ) {
            return res.status(403).json({
                success: false,
                message: 'Ngày hiện tại không nằm trong thời gian học kỳ.'
            });
        }

        const schedules = courseOffering.schedule || [];

        const dayOfWeek = getVietnamDayOfWeek(currentDate);

        const todaySchedules = schedules.filter(
            item => Number(item.dayOfWeek) === dayOfWeek
        );

        if (todaySchedules.length === 0) {
            return res.status(403).json({
                success: false,
                message: 'Học phần không có lịch học vào ngày hôm nay.'
            });
        }

        let activeSchedule = null;
        let attendanceWindow = null;

        for (const schedule of todaySchedules) {
            const windowResult = getAttendanceWindow(
                schedule,
                vietnamNow.minutes
            );

            if (windowResult.phase) {
                activeSchedule = schedule;
                attendanceWindow = windowResult;
                break;
            }
        }

        if (!activeSchedule || !attendanceWindow) {
            return res.status(403).json({
                success: false,
                message: 'Hiện không nằm trong khung giờ điểm danh của học phần.',
                serverDate: currentDate,
                schedules: todaySchedules.map(item => ({
                    startTime: item.startTime,
                    endTime: item.endTime,
                    room: item.room
                }))
            });
        }

        const sessionNumber = getSessionNumber(
            semester.startDate,
            currentDate,
            schedules
        );

        if (!sessionNumber || sessionNumber < 1) {
            return res.status(400).json({
                success: false,
                message: 'Không thể xác định số buổi học từ lịch học kỳ.'
            });
        }

        const parsedSessionDate = parseSessionDate(currentDate);

        const enrollments = await Enrollment.find({
            courseOfferingId,
            status: 'Enrolled'
        }).select('studentId').lean();

        if (enrollments.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Học phần chưa có sinh viên đăng ký.'
            });
        }

        const enrollmentStudentIds = enrollments.map(
            enrollment => enrollment.studentId
        );

        const activeStudents = await Student.find({
            _id: {
                $in: enrollmentStudentIds
            },
            status: 'Active'
        }).select('_id studentCode fullName').lean();

        if (activeStudents.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Không có sinh viên đang hoạt động trong học phần.'
            });
        }

        const activeStudentIds = activeStudents.map(
            student => student._id
        );

        const faceProfiles = await FaceProfile.find({
            studentId: {
                $in: activeStudentIds
            },
            status: 'Active',
            consentGiven: true
        })
            .select('+faceEmbedding studentId modelVersion')
            .lean();

        if (faceProfiles.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Chưa có sinh viên nào trong học phần đăng ký khuôn mặt.'
            });
        }

        let recognition;

        try {
            recognition = await extractFaceEmbedding(
                req.file.buffer
            );
        } catch (error) {
            return res.status(422).json({
                success: false,
                message: error.message || 'Không thể nhận diện khuôn mặt.'
            });
        }

        const candidates = [];

        for (const profile of faceProfiles) {
            if (
                !Array.isArray(profile.faceEmbedding) ||
                profile.faceEmbedding.length !== 128 ||
                !profile.faceEmbedding.every(Number.isFinite)
            ) {
                continue;
            }

            const similarity = cosineSimilarity(
                recognition.embedding,
                profile.faceEmbedding
            );

            candidates.push({
                studentId: profile.studentId,
                similarity
            });
        }

        if (candidates.length === 0) {
            return res.status(422).json({
                success: false,
                message: 'Không có vector khuôn mặt hợp lệ để so sánh.'
            });
        }

        candidates.sort(
            (a, b) => b.similarity - a.similarity
        );

        const bestMatch = candidates[0];

        const formattedSimilarity = Number(
            bestMatch.similarity.toFixed(6)
        );

        if (
            bestMatch.similarity <
            DEFAULT_SIMILARITY_THRESHOLD
        ) {
            return res.status(200).json({
                success: true,
                recognized: false,
                message: 'Không tìm thấy sinh viên phù hợp với khuôn mặt này.',
                data: {
                    recognitionStatus: 'NotRecognized',
                    similarity: formattedSimilarity,
                    threshold: DEFAULT_SIMILARITY_THRESHOLD,
                    phase: attendanceWindow.phase,
                    sessionNumber
                }
            });
        }

        const student = activeStudents.find(
            item =>
                item._id.toString() ===
                bestMatch.studentId.toString()
        );

        if (!student) {
            return res.status(404).json({
                success: false,
                message: 'Không tìm thấy sinh viên được nhận diện.'
            });
        }

        let attendance = await Attendance.findOne({
            studentId: student._id,
            courseOfferingId,
            sessionNumber
        });

        if (attendance && attendance.method === 'Manual') {
            return res.status(409).json({
                success: false,
                recognized: true,
                duplicate: true,
                message: 'Sinh viên đã được giảng viên điểm danh thủ công. Hệ thống giữ nguyên kết quả này.',
                data: {
                    student: {
                        studentId: student._id,
                        studentCode: student.studentCode,
                        fullName: student.fullName
                    },
                    attendance
                }
            });
        }

        const now = vietnamNow.timestamp;

        if (attendanceWindow.phase === 'Start') {
            if (
                attendance &&
                attendance.startRecognitionStatus === 'Recognized'
            ) {
                return res.status(409).json({
                    success: true,
                    recognized: true,
                    duplicate: true,
                    message: 'Sinh viên đã được điểm danh trong 15 phút đầu giờ.',
                    data: {
                        phase: 'Start',
                        sessionNumber,
                        student: {
                            studentId: student._id,
                            studentCode: student.studentCode,
                            fullName: student.fullName
                        },
                        similarity: formattedSimilarity,
                        attendance
                    }
                });
            }

            if (!attendance) {
                attendance = new Attendance({
                    studentId: student._id,
                    courseOfferingId,
                    sessionDate: parsedSessionDate,
                    sessionNumber,
                    method: 'FaceRecognition'
                });
            }

            attendance.startCheckInTime = now;
            attendance.startRecognitionStatus = 'Recognized';
            attendance.checkInTime = now;
            attendance.recognitionStatus = 'Recognized';

            attendance.attendanceStatus =
                attendance.endRecognitionStatus === 'Recognized'
                    ? 'Present'
                    : 'Partial';

            attendance.method = 'FaceRecognition';

        } else {
            if (
                attendance &&
                attendance.endRecognitionStatus === 'Recognized'
            ) {
                return res.status(409).json({
                    success: true,
                    recognized: true,
                    duplicate: true,
                    message: 'Sinh viên đã được điểm danh trong 15 phút cuối giờ.',
                    data: {
                        phase: 'End',
                        sessionNumber,
                        student: {
                            studentId: student._id,
                            studentCode: student.studentCode,
                            fullName: student.fullName
                        },
                        similarity: formattedSimilarity,
                        attendance
                    }
                });
            }

            if (!attendance) {
                attendance = new Attendance({
                    studentId: student._id,
                    courseOfferingId,
                    sessionDate: parsedSessionDate,
                    sessionNumber,
                    startRecognitionStatus: 'NotRecognized',
                    method: 'FaceRecognition'
                });
            }

            if (attendance.startRecognitionStatus !== 'Recognized') {
                attendance.startRecognitionStatus = 'NotRecognized';
            }

            attendance.endCheckInTime = now;
            attendance.endRecognitionStatus = 'Recognized';
            attendance.recognitionStatus = 'Recognized';

            attendance.attendanceStatus =
                attendance.startRecognitionStatus === 'Recognized'
                    ? 'Present'
                    : 'Partial';

            attendance.method = 'FaceRecognition';
        }

        await attendance.save();

        return res.status(200).json({
            success: true,
            recognized: true,
            duplicate: false,
            message: attendanceWindow.phase === 'Start'
                ? 'Nhận diện thành công. Đã ghi nhận điểm danh 15 phút đầu giờ.'
                : 'Nhận diện thành công. Đã ghi nhận điểm danh 15 phút cuối giờ.',
            data: {
                phase: attendanceWindow.phase,
                phaseLabel: attendanceWindow.label,
                sessionNumber,
                student: {
                    studentId: student._id,
                    studentCode: student.studentCode,
                    fullName: student.fullName
                },
                similarity: formattedSimilarity,
                threshold: DEFAULT_SIMILARITY_THRESHOLD,
                recognitionConfidence: recognition.confidence,
                attendance: {
                    attendanceId: attendance._id,
                    sessionDate: attendance.sessionDate,
                    sessionNumber: attendance.sessionNumber,
                    startCheckInTime: attendance.startCheckInTime,
                    endCheckInTime: attendance.endCheckInTime,
                    startRecognitionStatus: attendance.startRecognitionStatus,
                    endRecognitionStatus: attendance.endRecognitionStatus,
                    attendanceStatus: attendance.attendanceStatus,
                    recognitionStatus: attendance.recognitionStatus,
                    method: attendance.method
                }
            }
        });

    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({
                success: false,
                recognized: true,
                duplicate: true,
                message: 'Bản ghi điểm danh của sinh viên trong buổi học này đã tồn tại.'
            });
        }

        console.error(
            'Lỗi điểm danh bằng khuôn mặt:',
            error
        );

        return res.status(500).json({
            success: false,
            message: 'Không thể thực hiện điểm danh bằng khuôn mặt.'
        });
    }
};

module.exports = {
    recognizeFaceAttendance
};
