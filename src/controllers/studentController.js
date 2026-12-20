
const Student = require('../models/Student');
const Class = require('../models/Class');
const User = require('../models/User');
const bcrypt = require('bcrypt');

const getStudentAccountMap = async (studentIds) => {
    const users = await User.find({
        studentId: { $in: studentIds },
        role: 'Student'
    }).select('username studentId status');

    const accountMap = new Map();

    users.forEach(user => {
        accountMap.set(String(user.studentId), {
            username: user.username,
            status: user.status
        });
    });

    return accountMap;
};

const getStudents = async (req, res) => {
    try {
        const { keyword, classId, status, page = 1, limit = 10 } = req.query;
        const filter = {};

        if (keyword) {
            filter.$or = [
                { studentCode: { $regex: keyword, $options: 'i' } },
                { fullName: { $regex: keyword, $options: 'i' } }
            ];
        }

        if (classId) filter.classId = classId;
        if (status) filter.status = status;

        const currentPage = Math.max(1, Number(page) || 1);
        const pageSize = Math.min(100, Math.max(1, Number(limit) || 10));
        const total = await Student.countDocuments(filter);

        const students = await Student.find(filter)
            .populate('classId', 'classCode className')
            .sort({ createdAt: -1 })
            .skip((currentPage - 1) * pageSize)
            .limit(pageSize);

        const studentIds = students.map(student => student._id);
        const accountMap = await getStudentAccountMap(studentIds);

        const result = students.map(student => {
            const studentData = student.toObject();

            studentData.account = accountMap.get(String(student._id)) || null;

            return studentData;
        });

        return res.status(200).json({
            success: true,
            total,
            currentPage,
            totalPages: Math.ceil(total / pageSize),
            data: result
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

const getStudentById = async (req, res) => {
    try {
        const student = await Student.findById(req.params.id)
            .populate('classId', 'classCode className');

        if (!student) {
            return res.status(404).json({
                success: false,
                message: 'Không tìm thấy sinh viên'
            });
        }

        const accountMap = await getStudentAccountMap([student._id]);
        const studentData = student.toObject();

        studentData.account = accountMap.get(String(student._id)) || null;

        return res.status(200).json({
            success: true,
            data: studentData
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

const getMyStudentProfile = async (req, res) => {
    try {
        if (req.user.role !== 'Student') {
            return res.status(403).json({
                success: false,
                message: 'Không có quyền truy cập'
            });
        }

        const user = await User.findById(req.user._id);

        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'Không tìm thấy tài khoản'
            });
        }

        let student = null;

        if (user.studentId) {
            student = await Student.findById(user.studentId)
                .populate('classId', 'classCode className');
        } else {
            const matchedStudents = await Student.find({
                email: user.email.trim().toLowerCase()
            }).limit(2);

            if (matchedStudents.length > 1) {
                return res.status(409).json({
                    success: false,
                    message: 'Email trùng với nhiều hồ sơ sinh viên. Vui lòng liên hệ Admin.'
                });
            }

            if (matchedStudents.length === 1) {
                student = matchedStudents[0];

                const linkedUser = await User.findOne({
                    studentId: student._id,
                    _id: { $ne: user._id }
                });

                if (linkedUser) {
                    return res.status(409).json({
                        success: false,
                        message: 'Hồ sơ sinh viên đã được liên kết với tài khoản khác'
                    });
                }

                user.studentId = student._id;
                await user.save();

                student = await Student.findById(student._id)
                    .populate('classId', 'classCode className');
            }
        }

        if (!student) {
            return res.status(404).json({
                success: false,
                message: 'Chưa tìm thấy hồ sơ sinh viên liên kết với tài khoản. Vui lòng liên hệ Admin.'
            });
        }

        return res.status(200).json({
            success: true,
            message: 'Lấy thông tin cá nhân thành công',
            data: student
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

const createStudent = async (req, res) => {
    let createdStudentId = null;

    try {
        const {
            studentCode,
            fullName,
            dateOfBirth,
            gender,
            email,
            phone,
            address,
            classId,
            academicYear,
            username,
            password
        } = req.body;

        if (
            !studentCode ||
            !fullName ||
            !email ||
            !classId ||
            !username ||
            !password
        ) {
            return res.status(400).json({
                success: false,
                message: 'Vui lòng nhập mã sinh viên, họ tên, email, lớp, tên đăng nhập và mật khẩu'
            });
        }

        const normalizedStudentCode = studentCode.trim().toUpperCase();
        const normalizedFullName = fullName.trim();
        const normalizedEmail = email.trim().toLowerCase();
        const normalizedUsername = username.trim();

        if (normalizedUsername.length < 4) {
            return res.status(400).json({
                success: false,
                message: 'Tên đăng nhập phải có ít nhất 4 ký tự'
            });
        }

        if (password.length < 8) {
            return res.status(400).json({
                success: false,
                message: 'Mật khẩu phải có ít nhất 8 ký tự'
            });
        }

        const existingStudent = await Student.findOne({
            $or: [
                { studentCode: normalizedStudentCode },
                { email: normalizedEmail }
            ]
        });

        if (existingStudent) {
            return res.status(409).json({
                success: false,
                message: 'Mã sinh viên hoặc email đã tồn tại'
            });
        }

        const existingUser = await User.findOne({
            $or: [
                { username: normalizedUsername },
                { email: normalizedEmail }
            ]
        });

        if (existingUser) {
            return res.status(409).json({
                success: false,
                message: 'Tên đăng nhập hoặc email đã được sử dụng'
            });
        }

        const classExists = await Class.findById(classId);

        if (!classExists) {
            return res.status(400).json({
                success: false,
                message: 'Lớp sinh viên không tồn tại'
            });
        }

        const student = await Student.create({
            studentCode: normalizedStudentCode,
            fullName: normalizedFullName,
            dateOfBirth: dateOfBirth || undefined,
            gender: gender || undefined,
            email: normalizedEmail,
            phone: phone || '',
            address: address || '',
            classId,
            academicYear: academicYear || '',
            status: 'Active'
        });

        createdStudentId = student._id;

        const hashedPassword = await bcrypt.hash(password, 10);

        const user = await User.create({
            username: normalizedUsername,
            password: hashedPassword,
            email: normalizedEmail,
            fullName: normalizedFullName,
            role: 'Student',
            studentId: student._id,
            status: 'Active'
        });

        return res.status(201).json({
            success: true,
            message: 'Tạo hồ sơ và tài khoản sinh viên thành công',
            data: {
                student,
                account: {
                    id: user._id,
                    username: user.username,
                    role: user.role,
                    status: user.status
                }
            }
        });
    } catch (error) {
        if (createdStudentId) {
            await Student.findByIdAndDelete(createdStudentId).catch(() => {});
        }

        if (error.code === 11000) {
            return res.status(409).json({
                success: false,
                message: 'Mã sinh viên, email hoặc tên đăng nhập đã tồn tại'
            });
        }

        return res.status(500).json({
            success: false,
            message: error.message || 'Không thể tạo hồ sơ và tài khoản sinh viên'
        });
    }
};

const updateStudent = async (req, res) => {
    try {
        const student = await Student.findById(req.params.id);

        if (!student) {
            return res.status(404).json({
                success: false,
                message: 'Không tìm thấy sinh viên'
            });
        }

        const {
            fullName,
            dateOfBirth,
            gender,
            email,
            phone,
            address,
            classId,
            academicYear,
            status
        } = req.body;

        const normalizedEmail = email !== undefined
            ? String(email).trim().toLowerCase()
            : student.email;

        const linkedUser = await User.findOne({ studentId: student._id });

        if (email !== undefined) {
            const duplicateStudent = await Student.findOne({
                email: normalizedEmail,
                _id: { $ne: student._id }
            });

            const duplicateUser = await User.findOne({
                email: normalizedEmail,
                ...(linkedUser ? { _id: { $ne: linkedUser._id } } : {})
            });

            if (duplicateStudent || duplicateUser) {
                return res.status(409).json({
                    success: false,
                    message: 'Email đã được sử dụng bởi hồ sơ hoặc tài khoản khác'
                });
            }
        }

        if (classId !== undefined) {
            const classExists = await Class.findById(classId);

            if (!classExists) {
                return res.status(400).json({
                    success: false,
                    message: 'Lớp sinh viên không tồn tại'
                });
            }
        }

        const updateData = {};

        if (fullName !== undefined) updateData.fullName = String(fullName).trim();
        if (dateOfBirth !== undefined) updateData.dateOfBirth = dateOfBirth || null;
        if (gender !== undefined) updateData.gender = gender || undefined;
        if (email !== undefined) updateData.email = normalizedEmail;
        if (phone !== undefined) updateData.phone = phone;
        if (address !== undefined) updateData.address = address;
        if (classId !== undefined) updateData.classId = classId;
        if (academicYear !== undefined) updateData.academicYear = academicYear;
        if (status !== undefined) updateData.status = status;

        Object.assign(student, updateData);
        await student.save();

        if (linkedUser) {
            if (fullName !== undefined) linkedUser.fullName = String(fullName).trim();
            if (email !== undefined) linkedUser.email = normalizedEmail;

            if (status === 'Inactive' || status === 'Graduated') {
                linkedUser.status = 'Inactive';
            } else if (status === 'Active' && linkedUser.status === 'Inactive') {
                linkedUser.status = 'Active';
            }

            await linkedUser.save();
        }

        const updatedStudent = await Student.findById(student._id)
            .populate('classId', 'classCode className');

        const accountMap = await getStudentAccountMap([student._id]);
        const updatedData = updatedStudent.toObject();

        updatedData.account = accountMap.get(String(student._id)) || null;

        return res.status(200).json({
            success: true,
            message: 'Cập nhật sinh viên thành công',
            data: updatedData
        });
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({
                success: false,
                message: 'Email đã được sử dụng'
            });
        }

        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

const deleteStudent = async (req, res) => {
    try {
        const student = await Student.findById(req.params.id);

        if (!student) {
            return res.status(404).json({
                success: false,
                message: 'Không tìm thấy sinh viên'
            });
        }

        const linkedUser = await User.findOne({ studentId: student._id });

        if (linkedUser) {
            return res.status(409).json({
                success: false,
                message: 'Sinh viên đang có tài khoản đăng nhập. Vui lòng xử lý tài khoản trước khi xóa hồ sơ.'
            });
        }

        await student.deleteOne();

        return res.status(200).json({
            success: true,
            message: 'Xóa sinh viên thành công'
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

module.exports = {
    getStudents,
    getStudentById,
    getMyStudentProfile,
    createStudent,
    updateStudent,
    deleteStudent
};
