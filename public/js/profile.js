
const token = localStorage.getItem('token');

if (!token) {
    window.location.replace('/login.html');
}

function setText(id, value) {
    const element = document.getElementById(id);

    if (element) {
        element.textContent = value || '--';
    }
}

function formatDate(value) {
    if (!value) return '--';

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return '--';

    return date.toLocaleDateString('vi-VN');
}

function showError(message) {
    const errorMessage = document.getElementById('errorMessage');

    if (errorMessage) {
        errorMessage.textContent = message;
        errorMessage.classList.remove('hidden');
    }
}

async function loadProfile() {
    try {
        const response = await fetch('/api/students/me', {
            method: 'GET',
            headers: {
                Authorization: `Bearer ${token}`
            }
        });

        const result = await response.json();

        if (response.status === 401) {
            localStorage.removeItem('token');
            localStorage.removeItem('user');
            window.location.replace('/login.html');
            return;
        }

        if (!response.ok || !result.success) {
            throw new Error(result.message || 'Không thể tải thông tin sinh viên');
        }

        const student = result.data;
        const studentClass = student.classId || {};

        setText('headerName', student.fullName);
        setText('fullName', student.fullName);
        setText('studentCode', `Mã sinh viên: ${student.studentCode}`);
        setText('className', `Lớp: ${studentClass.className}`);
        setText('academicYear', student.academicYear);

        setText('infoStudentCode', student.studentCode);
        setText('infoFullName', student.fullName);
        setText('dateOfBirth', formatDate(student.dateOfBirth));
        setText('gender', student.gender);

        setText('email', student.email);
        setText('phone', student.phone);
        setText('address', student.address);

        setText('classCode', studentClass.classCode);
        setText('classNameDetail', studentClass.className);
        setText('academicYearDetail', student.academicYear);
        setText('statusDetail', student.status);

        const statusNames = {
            Active: 'Đang học',
            Inactive: 'Ngừng học',
            Graduated: 'Đã tốt nghiệp'
        };

        setText('studentStatus', statusNames[student.status] || student.status);

        const avatar = document.getElementById('avatar');
        const avatarText = document.getElementById('avatarText');

        if (student.avatar && avatar && avatarText) {
            avatar.style.backgroundImage = `url("${student.avatar}")`;
            avatar.style.backgroundSize = 'cover';
            avatar.style.backgroundPosition = 'center';
            avatarText.textContent = '';
        } else if (avatarText) {
            const initials = (student.fullName || '')
                .split(' ')
                .filter(Boolean)
                .slice(-2)
                .map(word => word.charAt(0))
                .join('')
                .toUpperCase();

            setText('avatarText', initials || 'SV');
        }

    } catch (error) {
        console.error('Lỗi tải thông tin sinh viên:', error);
        showError(error.message);
    }
}

const logoutButton = document.getElementById('logoutButton');

if (logoutButton) {
    logoutButton.addEventListener('click', () => {
        const confirmed = confirm('Bạn có chắc chắn muốn đăng xuất không?');

        if (!confirmed) return;

        localStorage.removeItem('token');
        localStorage.removeItem('user');

        window.location.replace('/login.html');
    });
}

const changePasswordButton = document.getElementById('changePasswordButton');
const changePasswordModal = document.getElementById('changePasswordModal');
const changePasswordForm = document.getElementById('changePasswordForm');
const passwordMessage = document.getElementById('passwordMessage');
const submitPasswordButton = document.getElementById('submitPasswordButton');

function showPasswordMessage(message, type) {
    if (!passwordMessage) return;

    passwordMessage.textContent = message;
    passwordMessage.className = `password-message ${type}`;
}

function clearPasswordForm() {
    if (changePasswordForm) {
        changePasswordForm.reset();
    }

    if (passwordMessage) {
        passwordMessage.textContent = '';
        passwordMessage.className = 'password-message hidden';
    }

    if (submitPasswordButton) {
        submitPasswordButton.disabled = false;
        submitPasswordButton.textContent = 'Cập nhật mật khẩu';
    }
}

function openPasswordModal() {
    if (!changePasswordModal) return;

    clearPasswordForm();
    changePasswordModal.classList.remove('hidden');
    document.body.style.overflow = 'hidden';

    document.getElementById('currentPassword')?.focus();
}

function closePasswordModal() {
    if (!changePasswordModal) return;

    changePasswordModal.classList.add('hidden');
    document.body.style.overflow = '';
    clearPasswordForm();
}

if (changePasswordButton) {
    changePasswordButton.addEventListener('click', openPasswordModal);
}

document.getElementById('closePasswordModal')?.addEventListener(
    'click',
    closePasswordModal
);

document.getElementById('cancelPasswordButton')?.addEventListener(
    'click',
    closePasswordModal
);

document.getElementById('cancelPasswordButtonBottom')?.addEventListener(
    'click',
    closePasswordModal
);

document.addEventListener('keydown', (event) => {
    if (
        event.key === 'Escape' &&
        changePasswordModal &&
        !changePasswordModal.classList.contains('hidden')
    ) {
        closePasswordModal();
    }
});

if (changePasswordForm) {
    changePasswordForm.addEventListener('submit', async (event) => {
        event.preventDefault();

        const currentPassword = document.getElementById('currentPassword').value;
        const newPassword = document.getElementById('newPassword').value;
        const confirmPassword = document.getElementById('confirmPassword').value;

        if (!currentPassword || !newPassword || !confirmPassword) {
            showPasswordMessage('Vui lòng nhập đầy đủ thông tin.', 'error');
            return;
        }

        if (newPassword.length < 8) {
            showPasswordMessage('Mật khẩu mới phải có ít nhất 8 ký tự.', 'error');
            return;
        }

        if (newPassword !== confirmPassword) {
            showPasswordMessage('Mật khẩu xác nhận không khớp.', 'error');
            return;
        }

        if (currentPassword === newPassword) {
            showPasswordMessage('Mật khẩu mới phải khác mật khẩu hiện tại.', 'error');
            return;
        }

        try {
            submitPasswordButton.disabled = true;
            submitPasswordButton.textContent = 'Đang cập nhật...';

            const response = await fetch('/api/auth/change-password', {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`
                },
                body: JSON.stringify({
                    currentPassword,
                    newPassword,
                    confirmPassword
                })
            });

            const result = await response.json();

            if (response.status === 401) {
                localStorage.removeItem('token');
                localStorage.removeItem('user');
                window.location.replace('/login.html');
                return;
            }

            if (!response.ok || !result.success) {
                throw new Error(result.message || 'Không thể đổi mật khẩu.');
            }

            showPasswordMessage(
                'Đổi mật khẩu thành công! Vui lòng đăng nhập lại bằng mật khẩu mới.',
                'success'
            );

            submitPasswordButton.textContent = 'Đã cập nhật';

            setTimeout(() => {
                localStorage.removeItem('token');
                localStorage.removeItem('user');
                window.location.replace('/login.html');
            }, 1800);

        } catch (error) {
            showPasswordMessage(error.message, 'error');
            submitPasswordButton.disabled = false;
            submitPasswordButton.textContent = 'Cập nhật mật khẩu';
        }
    });
}

if (token) {
    loadProfile();
}
