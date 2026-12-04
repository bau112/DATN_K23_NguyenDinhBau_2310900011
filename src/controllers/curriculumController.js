const Curriculum = require('../models/Curriculum');
const Subject = require('../models/Subject');

const getSubjectMap = async (courses) => {
    const subjectIds = courses
        .map(course => course.subjectId)
        .filter(Boolean);

    const subjectCodes = courses
        .map(course => course.courseCode)
        .filter(Boolean);

    const conditions = [];

    if (subjectIds.length > 0) {
        conditions.push({
            _id: { $in: subjectIds }
        });
    }

    if (subjectCodes.length > 0) {
        conditions.push({
            subjectCode: {
                $in: subjectCodes.map(code => code.trim().toUpperCase())
            }
        });
    }

    if (conditions.length === 0) {
        return new Map();
    }

    const subjects = await Subject.find({
        $or: conditions
    }).select('subjectCode subjectName credits status');

    const subjectMap = new Map();

    subjects.forEach(subject => {
        subjectMap.set(
            subject.subjectCode.toUpperCase(),
            subject
        );
    });

    return subjectMap;
};

const formatCourses = async (courses) => {
    const subjectMap = await getSubjectMap(courses);

    return courses.map(course => {
        const item = course.toObject();

        let subject = null;

        if (item.subjectId && item.subjectId.subjectCode) {
            subject = item.subjectId;
        }

        if (!subject && item.subjectId) {
            subject = [...subjectMap.values()].find(
                current => current._id.toString() === item.subjectId.toString()
            );
        }

        if (!subject && item.courseCode) {
            subject = subjectMap.get(
                item.courseCode.trim().toUpperCase()
            );
        }

        if (subject) {
            item.subjectId = subject._id.toString();
            item.courseCode = subject.subjectCode;
            item.courseName = subject.subjectName;
            item.credits = subject.credits;
            item.subjectStatus = subject.status;
        } else {
            item.subjectId = item.subjectId
                ? item.subjectId.toString()
                : null;

            item.subjectStatus = null;
        }

        return item;
    });
};

const getCurriculum = async (req, res) => {
    try {
        const { keyword, semesterNumber, courseType } = req.query;

        const curriculum = await Curriculum.findOne({
            status: 'Active'
        });

        if (!curriculum) {
            return res.status(404).json({
                success: false,
                message: 'Không tìm thấy chương trình đào tạo đang hoạt động'
            });
        }

        let courses = await formatCourses(curriculum.courses);

        if (semesterNumber) {
            const semester = Number(semesterNumber);

            courses = courses.filter(
                course => course.semesterNumber === semester
            );
        }

        if (keyword) {
            const search = keyword.trim().toLowerCase();

            courses = courses.filter(course =>
                String(course.courseCode || '').toLowerCase().includes(search) ||
                String(course.courseName || '').toLowerCase().includes(search)
            );
        }

        if (courseType === 'required') {
            courses = courses.filter(course => course.isRequired);
        }

        if (courseType === 'elective') {
            courses = courses.filter(course => course.isElective);
        }

        const totalCredits = courses.reduce(
            (total, course) => total + Number(course.credits || 0),
            0
        );

        return res.status(200).json({
            success: true,
            data: {
                program: {
                    programCode: curriculum.programCode,
                    programName: curriculum.programName,
                    majorType: curriculum.majorType,
                    academicSystem: curriculum.academicSystem,
                    cohort: curriculum.cohort,
                    major: curriculum.major
                },
                statistics: {
                    totalCourses: courses.length,
                    totalCredits
                },
                electiveGroups: curriculum.electiveGroups,
                courses
            }
        });
    } catch (error) {
        console.error('Lỗi lấy chương trình đào tạo:', error);

        return res.status(500).json({
            success: false,
            message: 'Lỗi máy chủ khi lấy chương trình đào tạo',
            error: error.message
        });
    }
};

const getCurriculumBySemester = async (req, res) => {
    try {
        const semesterNumber = Number(req.params.semesterNumber);

        if (
            !Number.isInteger(semesterNumber) ||
            semesterNumber < 1 ||
            semesterNumber > 7
        ) {
            return res.status(400).json({
                success: false,
                message: 'Học kỳ phải nằm trong khoảng từ 1 đến 7'
            });
        }

        const curriculum = await Curriculum.findOne({
            status: 'Active'
        });

        if (!curriculum) {
            return res.status(404).json({
                success: false,
                message: 'Không tìm thấy chương trình đào tạo đang hoạt động'
            });
        }

        const semesterCourses = curriculum.courses.filter(
            course => course.semesterNumber === semesterNumber
        );

        const courses = await formatCourses(semesterCourses);

        const totalCredits = courses.reduce(
            (total, course) => total + Number(course.credits || 0),
            0
        );

        return res.status(200).json({
            success: true,
            semesterNumber,
            total: courses.length,
            totalCredits,
            data: courses
        });
    } catch (error) {
        console.error('Lỗi lấy chương trình đào tạo theo học kỳ:', error);

        return res.status(500).json({
            success: false,
            message: 'Lỗi máy chủ khi lấy chương trình đào tạo theo học kỳ',
            error: error.message
        });
    }
};

module.exports = {
    getCurriculum,
    getCurriculumBySemester
};