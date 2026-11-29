
const User = require('../models/User');
const CourseOffering = require('../models/CourseOffering');
const bcrypt = require('bcrypt');

const getTeachers = async (req, res) => {
    try {
        const { keyword, status, page = 1, limit = 10 } = req.query;

        const filter = { role: 'Teacher' };

        if (keyword) {
            filter.$or = [
                { fullName: { $regex: keyword, $options: 'i' } },
                { username: { $regex: keyword, $options: 'i' } },
                { email: { $regex: keyword, $options: 'i' } }
            ];
        }

        if (status) {
            filter.status = status;
        }

        const currentPage = Math.max(1, Number(page) || 1);
        const pageSize = Math.min(100, Math.max(1, Number(limit) || 10));

        const total = await User.countDocuments(filter);

        const teachers = await User.find(filter)
            .select('-password')
            .sort({ createdAt: -1 })
            .skip((currentPage - 1) * pageSize)
            .limit(pageSize)
            .lean();

        const data = await Promise.all(
            teachers.map(async (teacher) => {
                const assignedCourseCount = await CourseOffering.countDocuments({
                    teacherId: teacher._id
                });

                return {
                    ...teacher,
                    assignedCourseCount
                };
            })
        );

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

const createTeacher = async (req, res) => {
    try {
        const { username, email, password, fullName } = req.body;

        if (!username || !email || !password || !fullName) {
            return res.status(400).json({
                success: false,
                message: 'Vui lòng nhập đầy đủ thông tin giảng viên'
            });
        }

        if (password.length < 8) {
            return res.status(400).json({
                success: false,
                message: 'Mật khẩu phải có ít nhất 8 ký tự'
            });
        }

        const normalizedUsername = username.trim();
        const normalizedEmail = email.trim().toLowerCase();

        const existingUser = await User.findOne({
            $or: [
                { username: normalizedUsername },
                { email: normalizedEmail }
            ]
        });

        if (existingUser) {
            return res.status(409).json({
                success: false,
                message: 'Tên đăng nhập hoặc email đã tồn tại'
            });
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        const teacher = await User.create({
            username: normalizedUsername,
            email: normalizedEmail,
            password: hashedPassword,
            fullName: fullName.trim(),
            role: 'Teacher',
            status: 'Active'
        });

        return res.status(201).json({
            success: true,
            message: 'Thêm giảng viên thành công',
            data: {
                _id: teacher._id,
                username: teacher.username,
                email: teacher.email,
                fullName: teacher.fullName,
                role: teacher.role,
                status: teacher.status
            }
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

const updateTeacher = async (req, res) => {
    try {
        const { username, email, fullName, password, status } = req.body;

        const teacher = await User.findOne({
            _id: req.params.id,
            role: 'Teacher'
        }).select('+password');

        if (!teacher) {
            return res.status(404).json({
                success: false,
                message: 'Không tìm thấy giảng viên'
            });
        }

        if (!username || !email || !fullName) {
            return res.status(400).json({
                success: false,
                message: 'Vui lòng nhập đầy đủ họ tên, tên đăng nhập và email'
            });
        }

        const normalizedUsername = username.trim();
        const normalizedEmail = email.trim().toLowerCase();

        const duplicate = await User.findOne({
            _id: { $ne: teacher._id },
            $or: [
                { username: normalizedUsername },
                { email: normalizedEmail }
            ]
        });

        if (duplicate) {
            return res.status(409).json({
                success: false,
                message: 'Tên đăng nhập hoặc email đã được sử dụng'
            });
        }

        teacher.username = normalizedUsername;
        teacher.email = normalizedEmail;
        teacher.fullName = fullName.trim();

        if (status && ['Active', 'Inactive', 'Locked'].includes(status)) {
            teacher.status = status;
        }

        if (password) {
            if (password.length < 8) {
                return res.status(400).json({
                    success: false,
                    message: 'Mật khẩu mới phải có ít nhất 8 ký tự'
                });
            }

            teacher.password = await bcrypt.hash(password, 10);
        }

        await teacher.save();

        return res.status(200).json({
            success: true,
            message: 'Cập nhật giảng viên thành công',
            data: {
                _id: teacher._id,
                username: teacher.username,
                email: teacher.email,
                fullName: teacher.fullName,
                role: teacher.role,
                status: teacher.status
            }
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

const updateTeacherStatus = async (req, res) => {
    try {
        const { status } = req.body;

        if (!['Active', 'Inactive', 'Locked'].includes(status)) {
            return res.status(400).json({
                success: false,
                message: 'Trạng thái tài khoản không hợp lệ'
            });
        }

        const teacher = await User.findOneAndUpdate(
            {
                _id: req.params.id,
                role: 'Teacher'
            },
            { status },
            { new: true, runValidators: true }
        ).select('-password');

        if (!teacher) {
            return res.status(404).json({
                success: false,
                message: 'Không tìm thấy giảng viên'
            });
        }

        return res.status(200).json({
            success: true,
            message: 'Cập nhật trạng thái tài khoản thành công',
            data: teacher
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

const deleteTeacher = async (req, res) => {
    try {
        const teacher = await User.findOne({
            _id: req.params.id,
            role: 'Teacher'
        });

        if (!teacher) {
            return res.status(404).json({
                success: false,
                message: 'Không tìm thấy giảng viên'
            });
        }

        const assignedCourse = await CourseOffering.exists({
            teacherId: teacher._id
        });

        if (assignedCourse) {
            return res.status(400).json({
                success: false,
                message: 'Không thể xóa giảng viên đang được phân công học phần. Vui lòng điều chỉnh phân công trước.'
            });
        }

        await teacher.deleteOne();

        return res.status(200).json({
            success: true,
            message: 'Xóa giảng viên thành công'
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
    createTeacher,
    updateTeacher,
    updateTeacherStatus,
    deleteTeacher
};
