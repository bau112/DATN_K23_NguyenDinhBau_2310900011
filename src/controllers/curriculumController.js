
const Curriculum = require('../models/Curriculum');

const getCurriculum = async (req, res) => {
    try {
        const { keyword, semesterNumber, courseType } = req.query;

        const curriculum = await Curriculum.findOne({
            status: 'Active'
        });

        if (!curriculum) {
            return res.status(404).json({
                success: false,
                message: 'Chua co chuong trinh dao tao'
            });
        }

        let courses = curriculum.courses;

        if (semesterNumber) {
            courses = courses.filter(course =>
                course.semesterNumber === Number(semesterNumber)
            );
        }

        if (keyword) {
            const search = keyword.trim().toLowerCase();

            courses = courses.filter(course =>
                course.courseCode.toLowerCase().includes(search) ||
                course.courseName.toLowerCase().includes(search)
            );
        }

        if (courseType === 'required') {
            courses = courses.filter(course => course.isRequired);
        }

        if (courseType === 'elective') {
            courses = courses.filter(course => course.isElective);
        }

        const totalCredits = courses.reduce(
            (total, course) => total + course.credits,
            0
        );

        res.status(200).json({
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
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

const getCurriculumBySemester = async (req, res) => {
    try {
        const semesterNumber = Number(req.params.semesterNumber);

        if (!Number.isInteger(semesterNumber) ||
            semesterNumber < 1 ||
            semesterNumber > 7) {
            return res.status(400).json({
                success: false,
                message: 'Hoc ky khong hop le'
            });
        }

        const curriculum = await Curriculum.findOne({
            status: 'Active'
        });

        if (!curriculum) {
            return res.status(404).json({
                success: false,
                message: 'Chua co chuong trinh dao tao'
            });
        }

        const courses = curriculum.courses.filter(
            course => course.semesterNumber === semesterNumber
        );

        res.status(200).json({
            success: true,
            semesterNumber,
            total: courses.length,
            totalCredits: courses.reduce(
                (total, course) => total + course.credits,
                0
            ),
            data: courses
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

module.exports = {
    getCurriculum,
    getCurriculumBySemester
};
