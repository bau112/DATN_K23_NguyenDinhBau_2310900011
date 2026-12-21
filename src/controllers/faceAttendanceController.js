
const mongoose = require('mongoose');

const Attendance = require('../models/Attendance');
const Student = require('../models/Student');
const CourseOffering = require('../models/CourseOffering');
const Enrollment = require('../models/Enrollment');
const FaceProfile = require('../models/faceProfile');

const {
    extractFaceEmbedding,
    cosineSimilarity,
    DEFAULT_SIMILARITY_THRESHOLD
} = require('../services/faceRecognitionService');

const checkTeacherCourse = async (req, courseOfferingId) => {
    if (req.user.role !== 'Teacher') return true;

    return Boolean(
        await CourseOffering.exists({
            _id: courseOfferingId,
            teacherId: req.user._id
        })
    );
};

const recognizeFaceAttendance = async (req, res) => {
    try {
        const {
            courseOfferingId,
            sessionDate,
            sessionNumber
        } = req.body;

        if (
            !courseOfferingId ||
            !sessionDate ||
            sessionNumber === undefined
        ) {
            return res.status(400).json({
                success: false,
                message: 'Vui lòng cung cấp đầy đủ học phần, ngày học và buổi học.'
            });
        }

        if (
            !mongoose.Types.ObjectId.isValid(courseOfferingId)
        ) {
            return res.status(400).json({
                success: false,
                message: 'Mã học phần không hợp lệ.'
            });
        }

        const parsedSessionNumber = Number(sessionNumber);
        const parsedSessionDate = new Date(sessionDate);

        if (
            !Number.isInteger(parsedSessionNumber) ||
            parsedSessionNumber < 1 ||
            Number.isNaN(parsedSessionDate.getTime())
        ) {
            return res.status(400).json({
                success: false,
                message: 'Ngày học hoặc số buổi học không hợp lệ.'
            });
        }

        if (!req.file || !req.file.buffer) {
            return res.status(400).json({
                success: false,
                message: 'Vui lòng gửi ảnh khuôn mặt từ camera.'
            });
        }

        if (
            !await checkTeacherCourse(req, courseOfferingId)
        ) {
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
                    threshold: DEFAULT_SIMILARITY_THRESHOLD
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

        const duplicate = await Attendance.findOne({
            studentId: student._id,
            courseOfferingId,
            sessionNumber: parsedSessionNumber
        });

        if (duplicate) {
            return res.status(409).json({
                success: false,
                recognized: true,
                duplicate: true,
                message: 'Sinh viên đã được điểm danh trong buổi học này.',
                data: {
                    student: {
                        studentId: student._id,
                        studentCode: student.studentCode,
                        fullName: student.fullName
                    },
                    similarity: formattedSimilarity,
                    attendance: duplicate
                }
            });
        }

        const attendance = await Attendance.create({
            studentId: student._id,
            courseOfferingId,
            sessionDate: parsedSessionDate,
            sessionNumber: parsedSessionNumber,
            checkInTime: new Date(),
            recognitionStatus: 'Recognized',
            attendanceStatus: 'Present',
            method: 'FaceRecognition'
        });

        return res.status(201).json({
            success: true,
            recognized: true,
            duplicate: false,
            message: 'Nhận diện và điểm danh sinh viên thành công.',
            data: {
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
                    checkInTime: attendance.checkInTime,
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
                message: 'Sinh viên đã được điểm danh trong buổi học này.'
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
