
const API_URL = '/api/auth';

let resetEmail = '';
let resetToken = '';

function showMessage(message, type) {
    const messageBox = document.getElementById('authMessage');

    if (!messageBox) return;

    messageBox.textContent = message;
    messageBox.className = `auth-message ${type}`;
}

function showForgotPasswordMessage(message, type = 'info') {
    const messageBox = document.getElementById('forgotPasswordMessage');

    if (!messageBox) return;

    messageBox.textContent = message;
    messageBox.className = `forgot-password-message ${type}`;
}

async function postAuthRequest(endpoint, data) {
    const response = await fetch(`${API_URL}/${endpoint}`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify(data)
    });

    const result = await response.json();

    if (!response.ok || !result.success) {
        throw new Error(result.message || 'Đã xảy ra lỗi. Vui lòng thử lại.');
    }

    return result;
}

document.querySelectorAll('.toggle-password').forEach(button => {
    button.addEventListener('click', () => {
        const input = document.getElementById(button.dataset.target);

        if (!input) return;

        const isPassword = input.type === 'password';
        input.type = isPassword ? 'text' : 'password';
        button.textContent = isPassword ? 'Ẩn' : 'Hiện';
    });
});

const loginForm = document.getElementById('loginForm');

if (loginForm) {
    loginForm.addEventListener('submit', async event => {
        event.preventDefault();

        const username = document.getElementById('username').value.trim();
        const password = document.getElementById('password').value;
        const button = document.getElementById('loginButton');

        button.disabled = true;
        button.textContent = 'Đang đăng nhập...';

        try {
            const response = await fetch(`${API_URL}/login`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ username, password })
            });

            const result = await response.json();

            if (!response.ok || !result.success) {
                throw new Error(result.message || 'Đăng nhập thất bại');
            }

            localStorage.setItem('token', result.token);
            localStorage.setItem('user', JSON.stringify(result.data));

            showMessage('Đăng nhập thành công!', 'success');

            window.location.href = '/dashboard.html';
        } catch (error) {
            showMessage(error.message, 'error');
        } finally {
            button.disabled = false;
            button.textContent = 'Đăng nhập';
        }
    });
}

const registerForm = document.getElementById('registerForm');

if (registerForm) {
    registerForm.addEventListener('submit', async event => {
        event.preventDefault();

        const fullName = document.getElementById('fullName').value.trim();
        const username = document.getElementById('username').value.trim();
        const email = document.getElementById('email').value.trim();
        const password = document.getElementById('password').value;
        const confirmPassword = document.getElementById('confirmPassword').value;

        const button = document.getElementById('registerButton');

        if (password.length < 8) {
            showMessage('Mật khẩu phải có ít nhất 8 ký tự', 'error');
            return;
        }

        if (password !== confirmPassword) {
            showMessage('Mật khẩu xác nhận không khớp', 'error');
            return;
        }

        button.disabled = true;
        button.textContent = 'Đang tạo tài khoản...';

        try {
            const result = await postAuthRequest('register', {
                fullName,
                username,
                email,
                password
            });

            showMessage('Đăng ký thành công! Đang chuyển đến đăng nhập...', 'success');

            registerForm.reset();

            setTimeout(() => {
                window.location.href = '/login.html';
            }, 1500);

        } catch (error) {
            showMessage(error.message, 'error');
        } finally {
            button.disabled = false;
            button.textContent = 'Tạo tài khoản';
        }
    });
}

const forgotPasswordButton = document.getElementById('forgotPasswordButton');
const forgotPasswordModal = document.getElementById('forgotPasswordModal');

const forgotEmailStep = document.getElementById('forgotEmailStep');
const verifyOtpStep = document.getElementById('verifyOtpStep');
const resetPasswordStep = document.getElementById('resetPasswordStep');

const forgotPasswordForm = document.getElementById('forgotPasswordForm');
const verifyOtpForm = document.getElementById('verifyOtpForm');
const resetPasswordForm = document.getElementById('resetPasswordForm');

function showForgotPasswordStep(step) {
    if (forgotEmailStep) {
        forgotEmailStep.hidden = step !== 'email';
    }

    if (verifyOtpStep) {
        verifyOtpStep.hidden = step !== 'otp';
    }

    if (resetPasswordStep) {
        resetPasswordStep.hidden = step !== 'reset';
    }
}

function resetForgotPassword() {
    resetEmail = '';
    resetToken = '';

    forgotPasswordForm?.reset();
    verifyOtpForm?.reset();
    resetPasswordForm?.reset();

    showForgotPasswordStep('email');

    const sendButton = document.getElementById('sendOtpButton');
    const verifyButton = document.getElementById('verifyOtpButton');
    const resetButton = document.getElementById('resetPasswordButton');
    const resendButton = document.getElementById('resendOtpButton');

    if (sendButton) {
        sendButton.disabled = false;
        sendButton.textContent = 'Gửi mã xác minh';
    }

    if (verifyButton) {
        verifyButton.disabled = false;
        verifyButton.textContent = 'Xác minh mã';
    }

    if (resetButton) {
        resetButton.disabled = false;
        resetButton.textContent = 'Đặt lại mật khẩu';
    }

    if (resendButton) {
        resendButton.disabled = false;
    }

    const messageBox = document.getElementById('forgotPasswordMessage');

    if (messageBox) {
        messageBox.textContent = '';
        messageBox.className = 'forgot-password-message';
    }
}

function openForgotPassword() {
    if (!forgotPasswordModal) return;

    resetForgotPassword();

    forgotPasswordModal.hidden = false;
    forgotPasswordModal.classList.add('active');

    document.body.classList.add('modal-open');

    document.getElementById('forgotEmail')?.focus();
}

function closeForgotPassword() {
    if (!forgotPasswordModal) return;

    forgotPasswordModal.classList.remove('active');
    forgotPasswordModal.hidden = true;

    document.body.classList.remove('modal-open');

    resetForgotPassword();
}

forgotPasswordButton?.addEventListener('click', openForgotPassword);

document.getElementById('closeForgotPassword')?.addEventListener(
    'click',
    closeForgotPassword
);

document.getElementById('forgotPasswordOverlay')?.addEventListener(
    'click',
    closeForgotPassword
);

document.getElementById('backToLoginButton')?.addEventListener(
    'click',
    closeForgotPassword
);

document.addEventListener('keydown', event => {
    if (
        event.key === 'Escape' &&
        forgotPasswordModal &&
        !forgotPasswordModal.hidden
    ) {
        closeForgotPassword();
    }
});

if (forgotPasswordForm) {
    forgotPasswordForm.addEventListener('submit', async event => {
        event.preventDefault();

        const email = document.getElementById('forgotEmail').value.trim();
        const button = document.getElementById('sendOtpButton');

        if (!email) {
            showForgotPasswordMessage('Vui lòng nhập địa chỉ email.', 'error');
            return;
        }

        button.disabled = true;
        button.textContent = 'Đang gửi mã...';

        try {
            await postAuthRequest('forgot-password', { email });

            resetEmail = email;

            showForgotPasswordStep('otp');
            showForgotPasswordMessage(
                'Nếu email thuộc tài khoản hợp lệ, mã xác minh sẽ được gửi đến hộp thư của bạn.',
                'success'
            );

            document.getElementById('otpCode')?.focus();

        } catch (error) {
            showForgotPasswordMessage(error.message, 'error');
        } finally {
            button.disabled = false;
            button.textContent = 'Gửi mã xác minh';
        }
    });
}

if (verifyOtpForm) {
    verifyOtpForm.addEventListener('submit', async event => {
        event.preventDefault();

        const otp = document.getElementById('otpCode').value.trim();
        const button = document.getElementById('verifyOtpButton');

        if (!/^\d{6}$/.test(otp)) {
            showForgotPasswordMessage('Mã OTP phải gồm 6 chữ số.', 'error');
            return;
        }

        button.disabled = true;
        button.textContent = 'Đang xác minh...';

        try {
            const result = await postAuthRequest('verify-reset-otp', {
                email: resetEmail,
                otp
            });

            if (!result.resetToken) {
                throw new Error('Không nhận được mã xác thực đặt lại mật khẩu.');
            }

            resetToken = result.resetToken;

            showForgotPasswordStep('reset');

            showForgotPasswordMessage(
                'Xác minh thành công. Bạn có thể đặt mật khẩu mới.',
                'success'
            );

            document.getElementById('resetNewPassword')?.focus();

        } catch (error) {
            showForgotPasswordMessage(error.message, 'error');
        } finally {
            button.disabled = false;
            button.textContent = 'Xác minh mã';
        }
    });
}

document.getElementById('resendOtpButton')?.addEventListener(
    'click',
    async event => {
        const button = event.currentTarget;

        if (!resetEmail) {
            showForgotPasswordStep('email');
            showForgotPasswordMessage(
                'Vui lòng nhập lại email để nhận mã OTP.',
                'info'
            );
            return;
        }

        button.disabled = true;
        button.textContent = 'Đang gửi lại...';

        try {
            await postAuthRequest('forgot-password', {
                email: resetEmail
            });

            resetToken = '';

            showForgotPasswordMessage(
                'Nếu email thuộc tài khoản hợp lệ, mã OTP mới sẽ được gửi đến hộp thư của bạn.',
                'success'
            );

        } catch (error) {
            showForgotPasswordMessage(error.message, 'error');
        } finally {
            button.disabled = false;
            button.textContent = 'Gửi lại mã OTP';
        }
    }
);

if (resetPasswordForm) {
    resetPasswordForm.addEventListener('submit', async event => {
        event.preventDefault();

        const newPassword = document.getElementById('resetNewPassword').value;
        const confirmPassword = document.getElementById('resetConfirmPassword').value;
        const button = document.getElementById('resetPasswordButton');

        if (newPassword.length < 8) {
            showForgotPasswordMessage(
                'Mật khẩu mới phải có ít nhất 8 ký tự.',
                'error'
            );
            return;
        }

        if (newPassword !== confirmPassword) {
            showForgotPasswordMessage(
                'Mật khẩu xác nhận không khớp.',
                'error'
            );
            return;
        }

        if (!resetToken) {
            showForgotPasswordMessage(
                'Phiên xác minh không hợp lệ. Vui lòng xác minh OTP lại.',
                'error'
            );
            return;
        }

        button.disabled = true;
        button.textContent = 'Đang cập nhật...';

        try {
            await postAuthRequest('reset-password', {
                resetToken,
                newPassword,
                confirmPassword
            });

            showForgotPasswordMessage(
                'Đặt lại mật khẩu thành công. Bạn có thể đăng nhập bằng mật khẩu mới.',
                'success'
            );

            resetPasswordForm.reset();
            resetToken = '';

            button.textContent = 'Đã cập nhật';

            setTimeout(() => {
                closeForgotPassword();
                document.getElementById('username').value = resetEmail;
                document.getElementById('password').focus();
                showMessage('Mật khẩu đã được cập nhật. Vui lòng đăng nhập lại.', 'success');
            }, 1800);

        } catch (error) {
            showForgotPasswordMessage(error.message, 'error');
            button.disabled = false;
            button.textContent = 'Đặt lại mật khẩu';
        }
    });
}
