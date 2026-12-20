
const User = require('../models/User');
const PasswordReset = require('../models/PasswordReset');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const nodemailer = require('nodemailer');

const OTP_EXPIRES_IN = 5 * 60 * 1000;
const RESET_TOKEN_EXPIRES_IN = 10 * 60 * 1000;
const RESEND_COOLDOWN = 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;

const getHash = (value) => {
    const secret = process.env.OTP_SECRET;

    if (!secret) {
        throw new Error('Thiếu cấu hình OTP_SECRET trong file .env');
    }

    return crypto
        .createHmac('sha256', secret)
        .update(value)
        .digest('hex');
};

const compareHash = (value, storedHash) => {
    if (!value || !storedHash) return false;

    const valueBuffer = Buffer.from(value, 'hex');
    const storedBuffer = Buffer.from(storedHash, 'hex');

    if (valueBuffer.length !== storedBuffer.length) {
        return false;
    }

    return crypto.timingSafeEqual(valueBuffer, storedBuffer);
};



const createEmailTransporter = () => {
    const emailUser = String(process.env.EMAIL_USER || '').trim();
    const emailPassword = String(process.env.EMAIL_APP_PASSWORD || '')
        .replace(/\s+/g, '');

    if (!emailUser || !emailPassword) {
        throw new Error('Thiếu thông tin Gmail SMTP trong file .env');
    }

    return nodemailer.createTransport({
        host: 'smtp.gmail.com',
        port: 587,
        secure: false,
        auth: {
            user: emailUser,
            pass: emailPassword
        }
    });
};



const sendOtpEmail = async (email, otp) => {
    const transporter = createEmailTransporter();

    await transporter.sendMail({
        from: process.env.EMAIL_FROM || process.env.EMAIL_USER,
        to: email,
        subject: 'Mã xác nhận khôi phục mật khẩu - NTU',
        text: `Mã OTP khôi phục mật khẩu của bạn là: ${otp}. Mã có hiệu lực trong 5 phút. Không chia sẻ mã này với bất kỳ ai.`,
        html: `
            <div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;color:#263445">
                <div style="background:#172638;padding:24px;text-align:center;color:white">
                    <h2 style="margin:0">ĐẠI HỌC NGUYỄN TRÃI</h2>
                    <p style="margin:8px 0 0">Hệ thống quản lý điểm sinh viên</p>
                </div>
                <div style="padding:28px;border:1px solid #e8edf2">
                    <h3>Yêu cầu khôi phục mật khẩu</h3>
                    <p>Bạn vừa yêu cầu đặt lại mật khẩu tài khoản.</p>
                    <p>Mã xác nhận OTP của bạn:</p>
                    <div style="font-size:32px;font-weight:bold;letter-spacing:8px;color:#315f91;text-align:center;padding:20px">
                        ${otp}
                    </div>
                    <p>Mã có hiệu lực trong <strong>5 phút</strong>.</p>
                    <p>Nếu bạn không thực hiện yêu cầu này, hãy bỏ qua email.</p>
                    <p style="color:#7b8794;font-size:13px">Vui lòng không chia sẻ mã OTP với bất kỳ ai.</p>
                </div>
            </div>
        `
    });
};

const register = async (req, res) => {
    try {
        const { username, email, password, fullName } = req.body;

        if (!username || !email || !password || !fullName) {
            return res.status(400).json({
                success: false,
                message: 'Vui lòng nhập đầy đủ thông tin'
            });
        }

        if (password.length < 8) {
            return res.status(400).json({
                success: false,
                message: 'Mật khẩu phải có ít nhất 8 ký tự'
            });
        }

        const normalizedEmail = email.trim().toLowerCase();

        const existingUser = await User.findOne({
            $or: [
                { username: username.trim() },
                { email: normalizedEmail }
            ]
        });

        if (existingUser) {
            return res.status(400).json({
                success: false,
                message: 'Tên đăng nhập hoặc email đã tồn tại'
            });
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        const user = await User.create({
            username: username.trim(),
            email: normalizedEmail,
            password: hashedPassword,
            fullName: fullName.trim(),
            role: 'Student',
            status: 'Active'
        });

        return res.status(201).json({
            success: true,
            message: 'Đăng ký tài khoản thành công',
            data: {
                id: user._id,
                username: user.username,
                email: user.email,
                fullName: user.fullName,
                role: user.role
            }
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: 'Lỗi máy chủ',
            error: error.message
        });
    }
};


const login = async (req, res) => {
    try {
        const { username, password } = req.body;

        if (!username || !password) {
            return res.status(400).json({
                success: false,
                message: 'Vui lòng nhập tên đăng nhập và mật khẩu'
            });
        }

        const account = String(username).trim();

        const user = await User.findOne({
            $or: [
                { username: account },
                { email: account.toLowerCase() }
            ]
        }).select('+password');

        if (!user) {
            return res.status(401).json({
                success: false,
                message: 'Tài khoản hoặc mật khẩu không chính xác'
            });
        }

        if (user.status !== 'Active') {
            return res.status(403).json({
                success: false,
                message: 'Tài khoản đã bị khóa hoặc ngừng hoạt động'
            });
        }

        const isMatch = await bcrypt.compare(password, user.password);

        if (!isMatch) {
            return res.status(401).json({
                success: false,
                message: 'Tài khoản hoặc mật khẩu không chính xác'
            });
        }

        const token = jwt.sign(
            {
                userId: user._id,
                role: user.role
            },
            process.env.JWT_SECRET,
            {
                expiresIn: '1d'
            }
        );

        return res.json({
            success: true,
            message: 'Đăng nhập thành công',
            token,
            data: {
                id: user._id,
                username: user.username,
                email: user.email,
                fullName: user.fullName,
                role: user.role,
                studentId: user.studentId
            }
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: 'Lỗi máy chủ',
            error: error.message
        });
    }
};


const getMe = async (req, res) => {
    try {
        const user = await User.findById(req.user._id)
            .select('-password');

        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'Không tìm thấy tài khoản'
            });
        }

        return res.json({
            success: true,
            data: user
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: 'Lỗi máy chủ',
            error: error.message
        });
    }
};

const changePassword = async (req, res) => {
    try {
        const { currentPassword, newPassword, confirmPassword } = req.body;

        if (!currentPassword || !newPassword || !confirmPassword) {
            return res.status(400).json({
                success: false,
                message: 'Vui lòng nhập đầy đủ thông tin'
            });
        }

        if (newPassword.length < 8) {
            return res.status(400).json({
                success: false,
                message: 'Mật khẩu mới phải có ít nhất 8 ký tự'
            });
        }

        if (newPassword !== confirmPassword) {
            return res.status(400).json({
                success: false,
                message: 'Mật khẩu xác nhận không khớp'
            });
        }

        const user = await User.findById(req.user._id)
            .select('+password');

        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'Không tìm thấy tài khoản'
            });
        }

        const isMatch = await bcrypt.compare(
            currentPassword,
            user.password
        );

        if (!isMatch) {
            return res.status(400).json({
                success: false,
                message: 'Mật khẩu hiện tại không chính xác'
            });
        }

        user.password = await bcrypt.hash(newPassword, 10);
        await user.save();

        return res.json({
            success: true,
            message: 'Đổi mật khẩu thành công'
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: 'Lỗi máy chủ',
            error: error.message
        });
    }
};


const forgotPassword = async (req, res) => {
    let stage = 'Bắt đầu xử lý';

    try {
        console.log('[FORGOT PASSWORD] Nhận yêu cầu gửi OTP');

        const email = String(req.body.email || '')
            .trim()
            .toLowerCase();

        const genericResponse = {
            success: true,
            message: 'Nếu email thuộc tài khoản đang hoạt động, mã OTP sẽ được gửi đến hộp thư của bạn.'
        };

        if (!email) {
            return res.status(400).json({
                success: false,
                message: 'Vui lòng nhập email'
            });
        }

        stage = 'Tìm tài khoản trong MongoDB';

        const user = await User.findOne({
            email,
            status: 'Active'
        });

        if (!user) {
            console.log('[FORGOT PASSWORD] Không tìm thấy tài khoản phù hợp');
            return res.json(genericResponse);
        }

        console.log('[FORGOT PASSWORD] Đã tìm thấy tài khoản');

        stage = 'Tìm bản ghi PasswordReset';

        let resetRecord = await PasswordReset.findOne({
            userId: user._id
        });

        const now = new Date();

        if (
            resetRecord &&
            resetRecord.lastSentAt &&
            now.getTime() - resetRecord.lastSentAt.getTime() < RESEND_COOLDOWN
        ) {
            return res.json(genericResponse);
        }

        stage = 'Tạo mã OTP và mã hóa';

        const otp = crypto.randomInt(100000, 1000000).toString();
        const otpHash = getHash(otp);

        if (!resetRecord) {
            resetRecord = new PasswordReset({
                userId: user._id,
                email: user.email
            });
        }

        resetRecord.email = user.email;
        resetRecord.otpHash = otpHash;
        resetRecord.otpExpiresAt = new Date(now.getTime() + OTP_EXPIRES_IN);
        resetRecord.attempts = 0;
        resetRecord.lastSentAt = now;
        resetRecord.resetTokenHash = null;
        resetRecord.resetTokenExpiresAt = null;
        resetRecord.cleanupAt = new Date(now.getTime() + 15 * 60 * 1000);

        stage = 'Lưu bản ghi OTP vào MongoDB';

        await resetRecord.save();

        console.log('[FORGOT PASSWORD] Đã lưu OTP vào MongoDB');

        stage = 'Gửi email qua Gmail SMTP';

        await sendOtpEmail(user.email, otp);

        console.log('[FORGOT PASSWORD] Gửi email thành công');

        return res.json(genericResponse);

    } catch (error) {
        console.error('========== FORGOT PASSWORD ERROR ==========');
        console.error('Giai đoạn lỗi:', stage);
        console.error('Tên lỗi:', error.name);
        console.error('Mã lỗi:', error.code);
        console.error('Thông báo:', error.message);
        console.error('Stack:', error.stack);
        console.error('============================================');

        return res.status(500).json({
            success: false,
            message: 'Không thể gửi mã OTP lúc này. Vui lòng thử lại sau.'
        });
    }
};


const verifyResetOtp = async (req, res) => {
    try {
        const email = String(req.body.email || '')
            .trim()
            .toLowerCase();

        const otp = String(req.body.otp || '').trim();

        if (!email || !/^\d{6}$/.test(otp)) {
            return res.status(400).json({
                success: false,
                message: 'Email hoặc mã OTP không hợp lệ'
            });
        }

        const resetRecord = await PasswordReset.findOne({ email });

        if (!resetRecord || !resetRecord.otpHash) {
            return res.status(400).json({
                success: false,
                message: 'Mã OTP không hợp lệ hoặc đã hết hạn'
            });
        }

        if (resetRecord.attempts >= MAX_OTP_ATTEMPTS) {
            await PasswordReset.deleteOne({ _id: resetRecord._id });

            return res.status(400).json({
                success: false,
                message: 'Bạn đã nhập sai OTP quá số lần cho phép. Vui lòng yêu cầu mã mới.'
            });
        }

        if (
            !resetRecord.otpExpiresAt ||
            resetRecord.otpExpiresAt.getTime() < Date.now()
        ) {
            await PasswordReset.deleteOne({ _id: resetRecord._id });

            return res.status(400).json({
                success: false,
                message: 'Mã OTP đã hết hạn. Vui lòng yêu cầu mã mới.'
            });
        }

        const submittedHash = getHash(otp);

        if (!compareHash(submittedHash, resetRecord.otpHash)) {
            resetRecord.attempts += 1;

            if (resetRecord.attempts >= MAX_OTP_ATTEMPTS) {
                await PasswordReset.deleteOne({
                    _id: resetRecord._id
                });

                return res.status(400).json({
                    success: false,
                    message: 'Bạn đã nhập sai OTP quá số lần cho phép. Vui lòng yêu cầu mã mới.'
                });
            }

            await resetRecord.save();

            return res.status(400).json({
                success: false,
                message: `Mã OTP không chính xác. Bạn còn ${MAX_OTP_ATTEMPTS - resetRecord.attempts} lần thử.`
            });
        }

        const resetToken = crypto.randomBytes(32).toString('hex');
        const now = new Date();

        resetRecord.otpHash = null;
        resetRecord.otpExpiresAt = null;
        resetRecord.resetTokenHash = getHash(resetToken);
        resetRecord.resetTokenExpiresAt = new Date(
            now.getTime() + RESET_TOKEN_EXPIRES_IN
        );
        resetRecord.cleanupAt = new Date(
            now.getTime() + RESET_TOKEN_EXPIRES_IN + 60 * 1000
        );

        await resetRecord.save();

        return res.json({
            success: true,
            message: 'Xác minh OTP thành công',
            resetToken
        });
    } catch (error) {
        console.error('Verify OTP error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'Không thể xác minh OTP lúc này'
        });
    }
};

const resetPassword = async (req, res) => {
    try {
        const { resetToken, newPassword, confirmPassword } = req.body;

        if (!resetToken || !newPassword || !confirmPassword) {
            return res.status(400).json({
                success: false,
                message: 'Vui lòng nhập đầy đủ thông tin'
            });
        }

        if (newPassword.length < 8) {
            return res.status(400).json({
                success: false,
                message: 'Mật khẩu mới phải có ít nhất 8 ký tự'
            });
        }

        if (newPassword !== confirmPassword) {
            return res.status(400).json({
                success: false,
                message: 'Mật khẩu xác nhận không khớp'
            });
        }

        const tokenHash = getHash(String(resetToken));

        const resetRecord = await PasswordReset.findOne({
            resetTokenHash: tokenHash
        });

        if (
            !resetRecord ||
            !resetRecord.resetTokenExpiresAt ||
            resetRecord.resetTokenExpiresAt.getTime() < Date.now()
        ) {
            return res.status(400).json({
                success: false,
                message: 'Phiên đặt lại mật khẩu không hợp lệ hoặc đã hết hạn. Vui lòng thực hiện lại.'
            });
        }

        const user = await User.findOne({
            _id: resetRecord.userId,
            status: 'Active'
        });

        if (!user) {
            await PasswordReset.deleteOne({
                _id: resetRecord._id
            });

            return res.status(400).json({
                success: false,
                message: 'Không thể đặt lại mật khẩu cho tài khoản này'
            });
        }

        user.password = await bcrypt.hash(newPassword, 10);
        await user.save();

        await PasswordReset.deleteOne({
            _id: resetRecord._id
        });

        return res.json({
            success: true,
            message: 'Đặt lại mật khẩu thành công. Bạn có thể đăng nhập bằng mật khẩu mới.'
        });
    } catch (error) {
        console.error('Reset password error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'Không thể đặt lại mật khẩu lúc này'
        });
    }
};

module.exports = {
    register,
    login,
    getMe,
    changePassword,
    forgotPassword,
    verifyResetOtp,
    resetPassword
};
