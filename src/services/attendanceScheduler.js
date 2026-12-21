
const cron = require('node-cron');

const Attendance = require('../models/Attendance');
const Enrollment = require('../models/Enrollment');
const Student = require('../models/Student');
const CourseOffering = require('../models/CourseOffering');

const TIME_ZONE = 'Asia/Ho_Chi_Minh';

let isRunning = false;

const getVietnamDateTime = () => {
    const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: TIME_ZONE,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23'
    }).formatToParts(new Date());

    const values = {};

    for (const part of parts) {
        if (part.type !== 'literal') {
            values[part.type] = part.value;
        }
    }

    return {
        date: `${values.year}-${values.month}-${values.day}`,
        minutes: Number(values.hour) * 60 + Number(values.minute)
    };
};

const getDateString = date => {
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: TIME_ZONE,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    }).formatToParts(date);

    const values = {};

    for (const part of parts) {
        if (part.type !== 'literal') {
            values[part.type] = part.value;
        }
    }

    return `${values.year}-${values.month}-${values.day}`;
};

const parseDate = dateString => {
    const [year, month, day] = dateString.split('-').map(Number);

    return new Date(Date.UTC(year, month - 1, day));
};

const getDayOfWeek = dateString => {
    const day = parseDate(dateString).getUTCDay();

    return day === 0 ? 8 : day + 1;
};

const timeToMinutes = time => {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(String(time || ''))) {
        return null;
    }

    const [hours, minutes] = time.split(':').map(Number);

    return hours * 60 + minutes;
};

const sortSchedules = schedules => {
    return [...schedules].sort((a, b) => {
        const dayDifference =
            Number(a.dayOfWeek) - Number(b.dayOfWeek);

        if (dayDifference !== 0) {
            return dayDifference;
        }

        return (
            (timeToMinutes(a.startTime) ?? 0) -
            (timeToMinutes(b.startTime) ?? 0)
        );
    });
};

const getSessionNumber = (
    semesterStartDate,
    sessionDate,
    schedules,
    targetSchedule
) => {
    const semesterStart = getDateString(semesterStartDate);

    if (sessionDate < semesterStart) {
        return null;
    }

    const sortedSchedules = sortSchedules(schedules);

    let sessionNumber = 0;

    const currentDate = parseDate(semesterStart);
    const targetDate = parseDate(sessionDate);

    while (currentDate < targetDate) {
        const day = currentDate.getUTCDay();
        const dayOfWeek = day === 0 ? 8 : day + 1;

        sessionNumber += sortedSchedules.filter(
            item => Number(item.dayOfWeek) === dayOfWeek
        ).length;

        currentDate.setUTCDate(
            currentDate.getUTCDate() + 1
        );
    }

    const targetDayOfWeek = getDayOfWeek(sessionDate);

    const todaySchedules = sortedSchedules.filter(
        item => Number(item.dayOfWeek) === targetDayOfWeek
    );

    const targetIndex = todaySchedules.findIndex(
        item => item._id.toString() === targetSchedule._id.toString()
    );

    if (targetIndex === -1) {
        return null;
    }

    return sessionNumber + targetIndex + 1;
};

const createSessionDate = dateString => {
    return new Date(`${dateString}T00:00:00+07:00`);
};

const finalizeOfferingAttendance = async (
    courseOffering,
    sessionDate,
    sessionNumber
) => {
    const enrollments = await Enrollment.find({
        courseOfferingId: courseOffering._id,
        status: 'Enrolled'
    }).select('studentId').lean();

    if (enrollments.length === 0) {
        return 0;
    }

    const enrolledStudentIds = enrollments.map(
        item => item.studentId
    );

    const activeStudents = await Student.find({
        _id: { $in: enrolledStudentIds },
        status: 'Active'
    }).select('_id').lean();

    if (activeStudents.length === 0) {
        return 0;
    }

    const studentIds = activeStudents.map(
        student => student._id
    );

    const existingAttendances = await Attendance.find({
        courseOfferingId: courseOffering._id,
        sessionNumber,
        studentId: { $in: studentIds }
    }).lean();

    const attendanceMap = new Map(
        existingAttendances.map(item => [
            item.studentId.toString(),
            item
        ])
    );

    const operations = [];

    for (const studentId of studentIds) {
        const existing = attendanceMap.get(
            studentId.toString()
        );

        if (existing && existing.method === 'Manual') {
            continue;
        }

        const startRecognized =
            existing?.startRecognitionStatus === 'Recognized';

        const endRecognized =
            existing?.endRecognitionStatus === 'Recognized';

        const attendanceStatus =
            startRecognized && endRecognized
                ? 'Present'
                : startRecognized || endRecognized
                    ? 'Partial'
                    : 'Absent';

        const recognitionStatus =
            startRecognized || endRecognized
                ? 'Recognized'
                : 'NotRecognized';

        const updateFields = {
            startRecognitionStatus: startRecognized
                ? 'Recognized'
                : 'NotRecognized',
            endRecognitionStatus: endRecognized
                ? 'Recognized'
                : 'NotRecognized',
            recognitionStatus,
            attendanceStatus,
            method: 'FaceRecognition'
        };

        if (existing) {
            operations.push({
                updateOne: {
                    filter: {
                        _id: existing._id,
                        method: { $ne: 'Manual' }
                    },
                    update: {
                        $set: updateFields
                    }
                }
            });
        } else {
            operations.push({
                updateOne: {
                    filter: {
                        studentId,
                        courseOfferingId: courseOffering._id,
                        sessionNumber
                    },
                    update: {
                        $setOnInsert: {
                            studentId,
                            courseOfferingId: courseOffering._id,
                            sessionDate: createSessionDate(sessionDate),
                            sessionNumber,
                            checkInTime: null,
                            startCheckInTime: null,
                            endCheckInTime: null,
                            ...updateFields
                        }
                    },
                    upsert: true
                }
            });
        }
    }

    if (operations.length === 0) {
        return 0;
    }

    const result = await Attendance.bulkWrite(
        operations,
        { ordered: false }
    );

    return (result.modifiedCount || 0) +
        (result.upsertedCount || 0);
};

const finalizeExpiredAttendanceSessions = async () => {
    if (isRunning) {
        return;
    }

    isRunning = true;

    try {
        const vietnamNow = getVietnamDateTime();
        const todayDayOfWeek = getDayOfWeek(vietnamNow.date);

        const courseOfferings = await CourseOffering.find({
            status: { $ne: 'Completed' }
        }).populate({
            path: 'semesterId',
            select: 'startDate endDate'
        });

        let finalizedCount = 0;

        for (const courseOffering of courseOfferings) {
            try {
                const semester = courseOffering.semesterId;

                if (
                    !semester ||
                    !semester.startDate ||
                    !semester.endDate
                ) {
                    continue;
                }

                const semesterStart = getDateString(
                    semester.startDate
                );

                const semesterEnd = getDateString(
                    semester.endDate
                );

                if (
                    vietnamNow.date < semesterStart ||
                    vietnamNow.date > semesterEnd
                ) {
                    continue;
                }

                const schedules = courseOffering.schedule || [];

                const todaySchedules = sortSchedules(
                    schedules.filter(
                        item =>
                            Number(item.dayOfWeek) === todayDayOfWeek
                    )
                );

                if (todaySchedules.length === 0) {
                    continue;
                }

                for (const schedule of todaySchedules) {
                    const endMinutes = timeToMinutes(
                        schedule.endTime
                    );

                    const startMinutes = timeToMinutes(
                        schedule.startTime
                    );

                    if (
                        startMinutes === null ||
                        endMinutes === null ||
                        endMinutes <= startMinutes
                    ) {
                        continue;
                    }

                    if (vietnamNow.minutes < endMinutes) {
                        continue;
                    }

                    const sessionNumber = getSessionNumber(
                        semester.startDate,
                        vietnamNow.date,
                        schedules,
                        schedule
                    );

                    if (!sessionNumber || sessionNumber < 1) {
                        continue;
                    }

                    const count = await finalizeOfferingAttendance(
                        courseOffering,
                        vietnamNow.date,
                        sessionNumber
                    );

                    finalizedCount += count;
                }

            } catch (error) {
                console.error(
                    `Lỗi chốt điểm danh học phần ${courseOffering.courseCode}:`,
                    error.message
                );
            }
        }

        if (finalizedCount > 0) {
            console.log(
                `Đã tự động chốt ${finalizedCount} bản ghi điểm danh.`
            );
        }

    } catch (error) {
        console.error(
            'Lỗi tác vụ tự động chốt điểm danh:',
            error
        );
    } finally {
        isRunning = false;
    }
};

const startAttendanceScheduler = () => {
    cron.schedule(
        '* * * * *',
        finalizeExpiredAttendanceSessions,
        {
            timezone: TIME_ZONE
        }
    );

    finalizeExpiredAttendanceSessions();

    console.log('Attendance scheduler started.');
};

module.exports = {
    startAttendanceScheduler,
    finalizeExpiredAttendanceSessions
};
