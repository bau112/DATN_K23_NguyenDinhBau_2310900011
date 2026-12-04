
const Subject = require('../models/Subject');
const CourseOffering = require('../models/CourseOffering');
const Curriculum = require('../models/Curriculum');

const getSubjects = async (req, res) => {
    try {
        const {
            keyword = '',
            status = '',
            page = 1,
            limit = 10
        } = req.query;

        const currentPage = Math.max(1, Number.parseInt(page, 10) || 1);
        const pageLimit = Math.min(
            100,
            Math.max(1, Number.parseInt(limit, 10) || 10)
        );

        const filter = {};

        if (keyword.trim()) {
            const search = keyword.trim();

            filter.$or = [
                { subjectCode: { $regex: search, $options: 'i' } },
                { subjectName: { $regex: search, $options: 'i' } }
            ];
        }

        if (status && status !== 'All') {
            filter.status = status;
        }

        const total = await Subject.countDocuments(filter);

        const subjects = await Subject.find(filter)
            .sort({ createdAt: -1 })
            .skip((currentPage - 1) * pageLimit)
            .limit(pageLimit);

        return res.status(200).json({
            success: true,
            total,
            currentPage,
            totalPages: Math.ceil(total / pageLimit),
            data: subjects
        });
    } catch (error) {
        console.error('Lỗi lấy danh sách môn học:', error);

        return res.status(500).json({
            success: false,
            message: 'Không thể lấy danh sách môn học',
            error: error.message
        });
    }
};

const getSubjectById = async (req, res) => {
    try {
        const { id } = req.params;

        if (!/^[0-9a-fA-F]{24}$/.test(id)) {
            return res.status(400).json({
                success: false,
                message: 'ID môn học không hợp lệ'
            });
        }

        const subject = await Subject.findById(id);

        if (!subject) {
            return res.status(404).json({
                success: false,
                message: 'Không tìm thấy môn học'
            });
        }

        return res.status(200).json({
            success: true,
            data: subject
        });
    } catch (error) {
        console.error('Lỗi lấy thông tin môn học:', error);

        return res.status(500).json({
            success: false,
            message: 'Không thể lấy thông tin môn học',
            error: error.message
        });
    }
};

const createSubject = async (req, res) => {
    try {
        const {
            subjectCode,
            subjectName,
            credits,
            description = '',
            status = 'Active'
        } = req.body;

        if (
            !subjectCode ||
            !subjectName ||
            credits === undefined ||
            credits === null ||
            credits === ''
        ) {
            return res.status(400).json({
                success: false,
                message: 'Vui lòng nhập đầy đủ mã môn, tên môn và số tín chỉ'
            });
        }

        const normalizedCode = String(subjectCode).trim().toUpperCase();
        const normalizedName = String(subjectName).trim();
        const creditValue = Number(credits);

        if (!normalizedCode || !normalizedName) {
            return res.status(400).json({
                success: false,
                message: 'Mã môn và tên môn không được để trống'
            });
        }

        if (
            !Number.isInteger(creditValue) ||
            creditValue < 1 ||
            creditValue > 20
        ) {
            return res.status(400).json({
                success: false,
                message: 'Số tín chỉ phải là số nguyên từ 1 đến 20'
            });
        }

        if (!['Active', 'Inactive'].includes(status)) {
            return res.status(400).json({
                success: false,
                message: 'Trạng thái môn học không hợp lệ'
            });
        }

        const existingSubject = await Subject.findOne({
            subjectCode: normalizedCode
        });

        if (existingSubject) {
            return res.status(409).json({
                success: false,
                message: 'Mã môn học đã tồn tại'
            });
        }

        const subject = await Subject.create({
            subjectCode: normalizedCode,
            subjectName: normalizedName,
            credits: creditValue,
            description: String(description).trim(),
            status
        });

        return res.status(201).json({
            success: true,
            message: 'Thêm môn học thành công',
            data: subject
        });
    } catch (error) {
        console.error('Lỗi thêm môn học:', error);

        if (error.code === 11000) {
            return res.status(409).json({
                success: false,
                message: 'Mã môn học đã tồn tại'
            });
        }

        return res.status(500).json({
            success: false,
            message: 'Không thể thêm môn học',
            error: error.message
        });
    }
};

const updateSubject = async (req, res) => {
    try {
        const { id } = req.params;

        if (!/^[0-9a-fA-F]{24}$/.test(id)) {
            return res.status(400).json({
                success: false,
                message: 'ID môn học không hợp lệ'
            });
        }

        const subject = await Subject.findById(id);

        if (!subject) {
            return res.status(404).json({
                success: false,
                message: 'Không tìm thấy môn học'
            });
        }

        const allowedFields = [
            'subjectCode',
            'subjectName',
            'credits',
            'description',
            'status'
        ];

        const updateData = {};

        allowedFields.forEach(field => {
            if (req.body[field] !== undefined) {
                updateData[field] = req.body[field];
            }
        });

        if (updateData.subjectCode !== undefined) {
            updateData.subjectCode = String(updateData.subjectCode)
                .trim()
                .toUpperCase();

            if (!updateData.subjectCode) {
                return res.status(400).json({
                    success: false,
                    message: 'Mã môn học không được để trống'
                });
            }

            const duplicate = await Subject.findOne({
                subjectCode: updateData.subjectCode,
                _id: { $ne: id }
            });

            if (duplicate) {
                return res.status(409).json({
                    success: false,
                    message: 'Mã môn học đã tồn tại'
                });
            }
        }

        if (updateData.subjectName !== undefined) {
            updateData.subjectName = String(updateData.subjectName).trim();

            if (!updateData.subjectName) {
                return res.status(400).json({
                    success: false,
                    message: 'Tên môn học không được để trống'
                });
            }
        }

        if (updateData.credits !== undefined) {
            updateData.credits = Number(updateData.credits);

            if (
                !Number.isInteger(updateData.credits) ||
                updateData.credits < 1 ||
                updateData.credits > 20
            ) {
                return res.status(400).json({
                    success: false,
                    message: 'Số tín chỉ phải là số nguyên từ 1 đến 20'
                });
            }
        }

        if (updateData.description !== undefined) {
            updateData.description = String(updateData.description).trim();
        }

        if (
            updateData.status !== undefined &&
            !['Active', 'Inactive'].includes(updateData.status)
        ) {
            return res.status(400).json({
                success: false,
                message: 'Trạng thái môn học không hợp lệ'
            });
        }

        const updatedSubject = await Subject.findByIdAndUpdate(
            id,
            updateData,
            {
                new: true,
                runValidators: true
            }
        );

        return res.status(200).json({
            success: true,
            message: 'Cập nhật môn học thành công',
            data: updatedSubject
        });
    } catch (error) {
        console.error('Lỗi cập nhật môn học:', error);

        if (error.code === 11000) {
            return res.status(409).json({
                success: false,
                message: 'Mã môn học đã tồn tại'
            });
        }

        return res.status(500).json({
            success: false,
            message: 'Không thể cập nhật môn học',
            error: error.message
        });
    }
};

const deleteSubject = async (req, res) => {
    try {
        const { id } = req.params;

        if (!/^[0-9a-fA-F]{24}$/.test(id)) {
            return res.status(400).json({
                success: false,
                message: 'ID môn học không hợp lệ'
            });
        }

        const subject = await Subject.findById(id);

        if (!subject) {
            return res.status(404).json({
                success: false,
                message: 'Không tìm thấy môn học'
            });
        }

        const [usedInCourseOffering, usedBySubjectId, usedByCourseCode] =
            await Promise.all([
                CourseOffering.exists({
                    subjectId: subject._id
                }),
                Curriculum.exists({
                    'courses.subjectId': subject._id
                }),
                Curriculum.exists({
                    'courses.courseCode': subject.subjectCode
                })
            ]);

        if (
            usedInCourseOffering ||
            usedBySubjectId ||
            usedByCourseCode
        ) {
            return res.status(400).json({
                success: false,
                message: 'Không thể xóa môn học vì đang được sử dụng trong Chương trình đào tạo hoặc Lớp học phần. Bạn có thể chuyển trạng thái môn học sang Ngừng hoạt động.'
            });
        }

        await Subject.findByIdAndDelete(id);

        return res.status(200).json({
            success: true,
            message: 'Xóa môn học thành công'
        });
    } catch (error) {
        console.error('Lỗi xóa môn học:', error);

        return res.status(500).json({
            success: false,
            message: 'Không thể xóa môn học',
            error: error.message
        });
    }
};

module.exports = {
    getSubjects,
    getSubjectById,
    createSubject,
    updateSubject,
    deleteSubject
};
