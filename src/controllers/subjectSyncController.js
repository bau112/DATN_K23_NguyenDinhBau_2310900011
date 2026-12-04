
const Curriculum = require('../models/Curriculum');
const Subject = require('../models/Subject');

const syncSubjectsFromCurriculum = async (req, res) => {
    try {
        const curriculum = await Curriculum.findOne({
            status: 'Active'
        });

        if (!curriculum) {
            return res.status(404).json({
                success: false,
                message: 'Không tìm thấy chương trình đào tạo đang hoạt động'
            });
        }

        const courses = curriculum.courses || [];

        if (courses.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'Chương trình đào tạo chưa có học phần để đồng bộ'
            });
        }

        const codes = [
            ...new Set(
                courses
                    .map(course => String(course.courseCode || '').trim().toUpperCase())
                    .filter(Boolean)
            )
        ];

        const existingSubjects = await Subject.find({
            subjectCode: { $in: codes }
        });

        const subjectMap = new Map();

        existingSubjects.forEach(subject => {
            subjectMap.set(subject.subjectCode.toUpperCase(), subject);
        });

        const result = {
            totalCourses: courses.length,
            created: 0,
            alreadyExists: 0,
            linked: 0,
            alreadyLinked: 0,
            skipped: []
        };

        let hasChanges = false;

        for (const course of courses) {
            const subjectCode = String(course.courseCode || '')
                .trim()
                .toUpperCase();

            const subjectName = String(course.courseName || '').trim();
            const credits = Number(course.credits);

            if (!subjectCode || !subjectName) {
                result.skipped.push({
                    courseCode: subjectCode,
                    reason: 'Thiếu mã môn hoặc tên môn học'
                });
                continue;
            }

            if (
                !Number.isInteger(credits) ||
                credits < 1 ||
                credits > 20
            ) {
                result.skipped.push({
                    courseCode: subjectCode,
                    reason: 'Số tín chỉ không hợp lệ (phải từ 1 đến 20)'
                });
                continue;
            }

            let subject = subjectMap.get(subjectCode);

            if (!subject && course.subjectId) {
                subject = await Subject.findById(course.subjectId);
            }

            if (!subject) {
                try {
                    subject = await Subject.create({
                        subjectCode,
                        subjectName,
                        credits,
                        description: `Được đồng bộ từ chương trình đào tạo ${curriculum.programCode}`,
                        status: 'Active'
                    });

                    subjectMap.set(subjectCode, subject);
                    result.created++;
                } catch (error) {
                    if (error.code !== 11000) {
                        throw error;
                    }

                    subject = await Subject.findOne({
                        subjectCode
                    });

                    if (!subject) {
                        throw error;
                    }

                    subjectMap.set(subjectCode, subject);
                    result.alreadyExists++;
                }
            } else {
                subjectMap.set(subjectCode, subject);
                result.alreadyExists++;
            }

            if (
                !course.subjectId ||
                course.subjectId.toString() !== subject._id.toString()
            ) {
                course.subjectId = subject._id;
                result.linked++;
                hasChanges = true;
            } else {
                result.alreadyLinked++;
            }
        }

        if (hasChanges) {
            curriculum.markModified('courses');
            await curriculum.save();
        }

        return res.status(200).json({
            success: true,
            message: 'Đồng bộ môn học hoàn tất',
            data: result
        });
    } catch (error) {
        console.error('Lỗi đồng bộ môn học:', error);

        return res.status(500).json({
            success: false,
            message: 'Không thể đồng bộ môn học từ chương trình đào tạo',
            error: error.message
        });
    }
};

module.exports = {
    syncSubjectsFromCurriculum
};
