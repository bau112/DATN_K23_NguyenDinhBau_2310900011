
const mongoose = require('mongoose');

const Attendance = require('../models/Attendance');
const Student = require('../models/Student');
const CourseOffering = require('../models/CourseOffering');

const checkTeacherCourse = async (req, courseOfferingId) => {
    if (req.user.role !== 'Teacher') return true;

    if (!mongoose.Types.ObjectId.isValid(courseOfferingId)) {
        return false;
    }

    return Boolean(await CourseOffering.exists({
        _id: courseOfferingId,
        teacherId: req.user._id
    }));
};

const getAttendances = async (req, res) => {
    try {
        const {
            studentId,
            courseOfferingId,
            attendanceStatus,
            recognitionStatus,
            sessionNumber,
            page = 1,
            limit = 10
        } = req.query;

        const filter = {};

        if (studentId) filter.studentId = studentId;
        if (attendanceStatus) filter.attendanceStatus = attendanceStatus;
        if (recognitionStatus) filter.recognitionStatus = recognitionStatus;

        if (sessionNumber) {
            const number = Number(sessionNumber);

            if (!Number.isFinite(number) || number < 1) {
                return res.status(400).json({
                    success: false,
                    message: 'So buoi hoc khong hop le'
                });
            }

            filter.sessionNumber = number;
        }

        if (req.user.role === 'Teacher') {
            const teacherCourses = await CourseOffering.find({
                teacherId: req.user._id
            }).distinct('_id');

            if (
                courseOfferingId &&
                !teacherCourses.some(
                    id => id.toString() === courseOfferingId
                )
            ) {
                return res.status(403).json({
                    success: false,
                    message: 'Ban khong duoc phan cong giang day hoc phan nay'
                });
            }

            filter.courseOfferingId = courseOfferingId
                ? courseOfferingId
                : { $in: teacherCourses };
        } else if (courseOfferingId) {
            filter.courseOfferingId = courseOfferingId;
        }

        const currentPage = Math.max(1, Number(page) || 1);
        const pageSize = Math.max(1, Math.min(100, Number(limit) || 10));

        const total = await Attendance.countDocuments(filter);

        const data = await Attendance.find(filter)
            .populate('studentId', 'studentCode fullName')
            .populate({
                path: 'courseOfferingId',
                select: 'courseCode subjectId semesterId classId teacherId',
                populate: [
                    { path: 'subjectId', select: 'subjectCode subjectName' },
                    { path: 'semesterId', select: 'semesterCode semesterName academicYear' },
                    { path: 'classId', select: 'classCode className' },
                    { path: 'teacherId', select: 'fullName username' }
                ]
            })
            .sort({ sessionDate: -1, sessionNumber: 1 })
            .skip((currentPage - 1) * pageSize)
            .limit(pageSize);

        return res.status(200).json({
            success: true,
            total,
            currentPage,
            totalPages: Math.ceil(total / pageSize),
            data
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

const getMyAttendance = async (req, res) => {
    try {
        if (!req.user.studentId) {
            return res.status(404).json({
                success: false,
                message: 'Tai khoan chua duoc lien ket voi ho so sinh vien'
            });
        }

        const student = await Student.findById(req.user.studentId);

        if (!student) {
            return res.status(404).json({
                success: false,
                message: 'Khong tim thay ho so sinh vien'
            });
        }

        const currentPage = Math.max(1, Number(req.query.page) || 1);
        const pageSize = Math.max(1, Math.min(100, Number(req.query.limit) || 10));

        const filter = {
            studentId: student._id
        };

        if (req.query.attendanceStatus) {
            filter.attendanceStatus = req.query.attendanceStatus;
        }

        const total = await Attendance.countDocuments(filter);

        const data = await Attendance.find(filter)
            .populate({
                path: 'courseOfferingId',
                select: 'courseCode subjectId semesterId classId',
                populate: [
                    { path: 'subjectId', select: 'subjectCode subjectName credits' },
                    { path: 'semesterId', select: 'semesterCode semesterName academicYear' },
                    { path: 'classId', select: 'classCode className' }
                ]
            })
            .sort({ sessionDate: -1, sessionNumber: 1 })
            .skip((currentPage - 1) * pageSize)
            .limit(pageSize);

        return res.status(200).json({
            success: true,
            total,
            currentPage,
            totalPages: Math.ceil(total / pageSize),
            data
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

const getAttendanceById = async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({
                success: false,
                message: 'Ma diem danh khong hop le'
            });
        }

        const attendance = await Attendance.findById(req.params.id)
            .populate('studentId', 'studentCode fullName')
            .populate({
                path: 'courseOfferingId',
                populate: [
                    { path: 'subjectId' },
                    { path: 'semesterId' },
                    { path: 'classId' },
                    { path: 'teacherId', select: 'fullName username' }
                ]
            });

        if (!attendance) {
            return res.status(404).json({
                success: false,
                message: 'Khong tim thay ban ghi diem danh'
            });
        }

        if (!await checkTeacherCourse(req, attendance.courseOfferingId?._id)) {
            return res.status(403).json({
                success: false,
                message: 'Ban khong duoc phan cong giang day hoc phan nay'
            });
        }

        return res.status(200).json({
            success: true,
            data: attendance
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

const createAttendance = async (req, res) => {
    try {
        const {
            studentId,
            courseOfferingId,
            sessionDate,
            sessionNumber,
            checkInTime,
            recognitionStatus,
            attendanceStatus,
            method
        } = req.body;

        if (!studentId || !courseOfferingId || !sessionDate || !sessionNumber) {
            return res.status(400).json({
                success: false,
                message: 'Vui long nhap day du thong tin diem danh'
            });
        }

        if (
            !mongoose.Types.ObjectId.isValid(studentId) ||
            !mongoose.Types.ObjectId.isValid(courseOfferingId)
        ) {
            return res.status(400).json({
                success: false,
                message: 'Ma sinh vien hoac hoc phan khong hop le'
            });
        }

        if (
            !Number.isInteger(Number(sessionNumber)) ||
            Number(sessionNumber) < 1 ||
            Number.isNaN(new Date(sessionDate).getTime())
        ) {
            return res.status(400).json({
                success: false,
                message: 'Ngay hoc hoac so buoi hoc khong hop le'
            });
        }

        if (!await checkTeacherCourse(req, courseOfferingId)) {
            return res.status(403).json({
                success: false,
                message: 'Ban khong duoc phan cong giang day hoc phan nay'
            });
        }

        const student = await Student.findById(studentId);

        if (!student || student.status !== 'Active') {
            return res.status(404).json({
                success: false,
                message: 'Sinh vien khong ton tai hoac khong hoat dong'
            });
        }

        const courseOffering = await CourseOffering.findById(courseOfferingId);

        if (!courseOffering) {
            return res.status(404).json({
                success: false,
                message: 'Khong tim thay hoc phan'
            });
        }

        const duplicate = await Attendance.findOne({
            studentId,
            courseOfferingId,
            sessionNumber: Number(sessionNumber)
        });

        if (duplicate) {
            return res.status(409).json({
                success: false,
                message: 'Sinh vien da co ban ghi diem danh cho buoi hoc nay'
            });
        }

        const attendance = await Attendance.create({
            studentId,
            courseOfferingId,
            sessionDate,
            sessionNumber: Number(sessionNumber),
            checkInTime: checkInTime || null,
            recognitionStatus,
            attendanceStatus,
            method
        });

        const data = await Attendance.findById(attendance._id)
            .populate('studentId', 'studentCode fullName')
            .populate('courseOfferingId', 'courseCode');

        return res.status(201).json({
            success: true,
            message: 'Tao ban ghi diem danh thanh cong',
            data
        });
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({
                success: false,
                message: 'Ban ghi diem danh da ton tai'
            });
        }

        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

const updateAttendance = async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({
                success: false,
                message: 'Ma diem danh khong hop le'
            });
        }

        const attendance = await Attendance.findById(req.params.id);

        if (!attendance) {
            return res.status(404).json({
                success: false,
                message: 'Khong tim thay ban ghi diem danh'
            });
        }

        if (!await checkTeacherCourse(req, attendance.courseOfferingId)) {
            return res.status(403).json({
                success: false,
                message: 'Ban khong duoc phan cong giang day hoc phan nay'
            });
        }

        const allowedFields = [
            'sessionDate',
            'sessionNumber',
            'checkInTime',
            'recognitionStatus',
            'attendanceStatus',
            'method'
        ];

        allowedFields.forEach(field => {
            if (req.body[field] !== undefined) {
                attendance[field] = req.body[field];
            }
        });

        if (
            !Number.isInteger(Number(attendance.sessionNumber)) ||
            Number(attendance.sessionNumber) < 1 ||
            Number.isNaN(new Date(attendance.sessionDate).getTime())
        ) {
            return res.status(400).json({
                success: false,
                message: 'Ngay hoc hoac so buoi hoc khong hop le'
            });
        }

        await attendance.save();

        const data = await Attendance.findById(attendance._id)
            .populate('studentId', 'studentCode fullName')
            .populate('courseOfferingId', 'courseCode');

        return res.status(200).json({
            success: true,
            message: 'Cap nhat diem danh thanh cong',
            data
        });
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({
                success: false,
                message: 'Ban ghi diem danh da ton tai'
            });
        }

        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

const reviewPartialAttendance = async (req, res) => {
    try {
        const { id } = req.params;
        const { attendanceStatus } = req.body;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                success: false,
                message: 'Ma diem danh khong hop le'
            });
        }

        if (!['Present', 'Absent'].includes(attendanceStatus)) {
            return res.status(400).json({
                success: false,
                message: 'Ket qua duyet chi duoc la Present hoac Absent'
            });
        }

        const attendance = await Attendance.findById(id);

        if (!attendance) {
            return res.status(404).json({
                success: false,
                message: 'Khong tim thay ban ghi diem danh'
            });
        }

        if (!await checkTeacherCourse(req, attendance.courseOfferingId)) {
            return res.status(403).json({
                success: false,
                message: 'Ban khong duoc phan cong giang day hoc phan nay'
            });
        }

        if (attendance.attendanceStatus !== 'Partial') {
            return res.status(400).json({
                success: false,
                message: 'Chi duoc duyet ban ghi diem danh co trang thai Partial'
            });
        }

        attendance.attendanceStatus = attendanceStatus;
        attendance.method = 'Manual';

        await attendance.save();

        const data = await Attendance.findById(attendance._id)
            .populate('studentId', 'studentCode fullName')
            .populate({
                path: 'courseOfferingId',
                select: 'courseCode subjectId semesterId classId teacherId',
                populate: [
                    { path: 'subjectId', select: 'subjectCode subjectName' },
                    { path: 'semesterId', select: 'semesterCode semesterName academicYear' },
                    { path: 'classId', select: 'classCode className' },
                    { path: 'teacherId', select: 'fullName username' }
                ]
            });

        return res.status(200).json({
            success: true,
            message: attendanceStatus === 'Present'
                ? 'Da xac nhan sinh vien co mat'
                : 'Da xac nhan sinh vien vang mat',
            data
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

const deleteAttendance = async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({
                success: false,
                message: 'Ma diem danh khong hop le'
            });
        }

        const attendance = await Attendance.findById(req.params.id);

        if (!attendance) {
            return res.status(404).json({
                success: false,
                message: 'Khong tim thay ban ghi diem danh'
            });
        }

        if (!await checkTeacherCourse(req, attendance.courseOfferingId)) {
            return res.status(403).json({
                success: false,
                message: 'Ban khong duoc phan cong giang day hoc phan nay'
            });
        }

        await attendance.deleteOne();

        return res.status(200).json({
            success: true,
            message: 'Xoa ban ghi diem danh thanh cong'
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

module.exports = {
    getAttendances,
    getMyAttendance,
    getAttendanceById,
    createAttendance,
    updateAttendance,
    reviewPartialAttendance,
    deleteAttendance
};
