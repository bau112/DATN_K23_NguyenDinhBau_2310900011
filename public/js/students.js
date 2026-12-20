
const token = localStorage.getItem('token');

let currentPage = 1;
const pageSize = 10;
let totalPages = 1;
let editingStudentId = null;

window.currentUserRole = null;

const tableBody = document.getElementById('studentTableBody');
const keywordInput = document.getElementById('keyword');
const statusFilter = document.getElementById('statusFilter');
const messageBox = document.getElementById('message');

const studentModal = document.getElementById('studentModal');
const studentForm = document.getElementById('studentForm');
const classSelect = document.getElementById('classId');
const formMessage = document.getElementById('formMessage');
const addStudentButton = document.getElementById('addStudentButton');

const accountSection = document.getElementById('accountSection');
const usernameInput = document.getElementById('username');
const passwordInput = document.getElementById('password');

function showMessage(message) {
    if (messageBox) messageBox.textContent = message;
}

function escapeHTML(value) {
    return String(value ?? '').replace(/[&<>"']/g, character => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;'
    })[character]);
}

function formatDate(value) {
    if (!value) return '—';

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return '—';

    return date.toLocaleDateString('vi-VN');
}

function getDateInputValue(value) {
    if (!value) return '';

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return '';

    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');

    return `${year}-${month}-${day}`;
}

function getStatus(status) {
    const statuses = {
        Active: ['Đang học', 'active'],
        Inactive: ['Ngừng học', 'inactive'],
        Graduated: ['Đã tốt nghiệp', 'graduated']
    };

    return statuses[status] || [status || 'Không xác định', ''];
}

function isAdmin() {
    return window.currentUserRole === 'Admin';
}

async function checkPermission() {
    if (!token) {
        window.location.replace('/login.html');
        return false;
    }

    try {
        const response = await fetch('/api/auth/me', {
            headers: {
                Authorization: `Bearer ${token}`
            }
        });

        const result = await response.json();

        if (!response.ok || !result.success) {
            window.location.replace('/login.html');
            return false;
        }

        const user = result.data;

        if (!user || !['Admin', 'Teacher'].includes(user.role)) {
            alert('Bạn không có quyền truy cập trang quản lý sinh viên');
            window.location.replace('/dashboard.html');
            return false;
        }

        window.currentUserRole = user.role;

        if (addStudentButton) {
            addStudentButton.style.display = isAdmin() ? '' : 'none';
        }

        const userNameElement = document.getElementById('userName');

        if (userNameElement) {
            userNameElement.textContent = user.fullName || user.username || 'Người dùng';
        }

        return true;
    } catch (error) {
        console.error('Lỗi khi kiểm tra quyền truy cập:', error);
        showMessage('Không thể xác thực tài khoản. Vui lòng tải lại trang.');
        return false;
    }
}

async function loadStudents() {
    try {
        showMessage('');

        if (tableBody) {
            tableBody.innerHTML = `
                <tr><td colspan="10" class="empty">Đang tải dữ liệu...</td></tr>
            `;
        }

        const params = new URLSearchParams({
            page: currentPage,
            limit: pageSize
        });

        const keyword = keywordInput?.value.trim() || '';
        const status = statusFilter?.value || '';

        if (keyword) params.append('keyword', keyword);
        if (status) params.append('status', status);

        const response = await fetch(`/api/students?${params}`, {
            headers: {
                Authorization: `Bearer ${token}`
            }
        });

        const result = await response.json();

        if (!response.ok || !result.success) {
            throw new Error(result.message || 'Không thể tải danh sách sinh viên');
        }

        const students = result.data || [];
        totalPages = Math.max(1, result.totalPages || 1);

        const totalText = document.getElementById('totalText');
        const pageInfo = document.getElementById('pageInfo');
        const previousButton = document.getElementById('previousButton');
        const nextButton = document.getElementById('nextButton');

        if (totalText) {
            totalText.textContent = `Tổng cộng ${result.total || 0} sinh viên`;
        }

        if (pageInfo) {
            pageInfo.textContent = `Trang ${result.currentPage || currentPage} / ${totalPages}`;
        }

        if (previousButton) previousButton.disabled = currentPage <= 1;
        if (nextButton) nextButton.disabled = currentPage >= totalPages;

        if (students.length === 0) {
            if (tableBody) {
                tableBody.innerHTML = `
                    <tr><td colspan="10" class="empty">Không tìm thấy sinh viên</td></tr>
                `;
            }
            return;
        }

        if (!tableBody) return;

        tableBody.innerHTML = students.map((student, index) => {
            const [statusText, statusClass] = getStatus(student.status);

            const className = student.classId
                ? `${student.classId.classCode || ''} - ${student.classId.className || ''}`
                : 'Chưa có lớp';

            const username = student.account?.username || 'Chưa có tài khoản';

            const actionButtons = isAdmin()
                ? `
                    <button class="edit-button" data-id="${escapeHTML(student._id)}" type="button">Sửa</button>
                    <button class="delete-button" data-id="${escapeHTML(student._id)}" type="button">Xóa</button>
                `
                : '—';

            return `
                <tr>
                    <td>${(currentPage - 1) * pageSize + index + 1}</td>
                    <td>${escapeHTML(student.studentCode)}</td>
                    <td>${escapeHTML(student.fullName)}</td>
                    <td>${escapeHTML(student.email || '—')}</td>
                    <td>${escapeHTML(username)}</td>
                    <td>${escapeHTML(className)}</td>
                    <td>${escapeHTML(student.gender || '—')}</td>
                    <td>
                        <span class="status ${statusClass}">
                            ${escapeHTML(statusText)}
                        </span>
                    </td>
                    <td>${formatDate(student.dateOfBirth)}</td>
                    <td>${actionButtons}</td>
                </tr>
            `;
        }).join('');
    } catch (error) {
        if (tableBody) {
            tableBody.innerHTML = `
                <tr><td colspan="10" class="empty">Không thể tải dữ liệu</td></tr>
            `;
        }

        showMessage(error.message);
        console.error('Lỗi tải danh sách sinh viên:', error);
    }
}

async function loadClasses(selectedClassId = '') {
    if (!isAdmin() || !classSelect) return;

    try {
        classSelect.innerHTML = '<option value="">Đang tải danh sách lớp...</option>';

        const response = await fetch('/api/classes?limit=100&page=1&status=Active', {
            headers: {
                Authorization: `Bearer ${token}`
            }
        });

        const result = await response.json();

        if (!response.ok || !result.success) {
            throw new Error(result.message || 'Không thể tải danh sách lớp');
        }

        const classes = result.data || [];

        classSelect.innerHTML = '<option value="">-- Chọn lớp học --</option>';

        classes.forEach(item => {
            const option = document.createElement('option');

            option.value = item._id;
            option.textContent = `${item.classCode} - ${item.className}`;
            option.dataset.academicYear = item.academicYear || '';

            classSelect.appendChild(option);
        });

        if (selectedClassId) {
            classSelect.value = selectedClassId;
        }

        if (classes.length === 0) {
            classSelect.innerHTML = '<option value="">Chưa có lớp đang hoạt động</option>';
        }
    } catch (error) {
        classSelect.innerHTML = '<option value="">Không tải được danh sách lớp</option>';

        if (formMessage) formMessage.textContent = error.message;

        console.error('Lỗi tải danh sách lớp:', error);
    }
}

function openModal() {
    if (!isAdmin() || !studentModal || !studentForm) return;

    editingStudentId = null;
    studentForm.reset();

    const modalTitle = document.getElementById('modalTitle');
    const studentCodeInput = document.getElementById('studentCode');
    const saveButton = document.getElementById('saveStudentButton');

    if (modalTitle) modalTitle.textContent = 'Thêm sinh viên';
    if (studentCodeInput) studentCodeInput.disabled = false;
    if (saveButton) saveButton.textContent = 'Lưu sinh viên';

    if (accountSection) accountSection.style.display = '';

    if (usernameInput) {
        usernameInput.required = true;
        usernameInput.disabled = false;
    }

    if (passwordInput) {
        passwordInput.required = true;
        passwordInput.disabled = false;
    }

    if (formMessage) formMessage.textContent = '';

    studentModal.classList.add('show');

    loadClasses();
}

async function editStudent(id) {
    if (!isAdmin()) return;

    try {
        const response = await fetch(`/api/students/${id}`, {
            headers: {
                Authorization: `Bearer ${token}`
            }
        });

        const result = await response.json();

        if (!response.ok || !result.success) {
            throw new Error(result.message || 'Không thể lấy thông tin sinh viên');
        }

        const student = result.data;

        editingStudentId = id;

        studentForm.reset();

        if (formMessage) formMessage.textContent = '';

        document.getElementById('modalTitle').textContent = 'Cập nhật sinh viên';
        document.getElementById('studentCode').value = student.studentCode || '';
        document.getElementById('studentCode').disabled = true;
        document.getElementById('fullName').value = student.fullName || '';
        document.getElementById('dateOfBirth').value = getDateInputValue(student.dateOfBirth);
        document.getElementById('gender').value = student.gender || '';
        document.getElementById('email').value = student.email || '';
        document.getElementById('phone').value = student.phone || '';
        document.getElementById('academicYear').value = student.academicYear || '';
        document.getElementById('address').value = student.address || '';

        if (accountSection) accountSection.style.display = 'none';

        if (usernameInput) {
            usernameInput.required = false;
            usernameInput.disabled = true;
        }

        if (passwordInput) {
            passwordInput.required = false;
            passwordInput.disabled = true;
        }

        studentModal.classList.add('show');

        await loadClasses(student.classId?._id || student.classId || '');

        document.getElementById('saveStudentButton').textContent = 'Cập nhật sinh viên';
    } catch (error) {
        showMessage(error.message);
        console.error('Lỗi lấy thông tin sinh viên:', error);
    }
}

function closeModal() {
    if (!studentModal) return;

    studentModal.classList.remove('show');

    const studentCodeInput = document.getElementById('studentCode');

    if (studentCodeInput) studentCodeInput.disabled = false;

    if (accountSection) accountSection.style.display = '';

    if (usernameInput) {
        usernameInput.required = true;
        usernameInput.disabled = false;
    }

    if (passwordInput) {
        passwordInput.required = true;
        passwordInput.disabled = false;
    }

    editingStudentId = null;
}

async function deleteStudent(id) {
    if (!isAdmin()) return;

    const confirmed = confirm('Bạn có chắc chắn muốn xóa sinh viên này không?');

    if (!confirmed) return;

    try {
        const response = await fetch(`/api/students/${id}`, {
            method: 'DELETE',
            headers: {
                Authorization: `Bearer ${token}`
            }
        });

        const result = await response.json();

        if (!response.ok || !result.success) {
            throw new Error(result.message || 'Xóa sinh viên thất bại');
        }

        alert('Xóa sinh viên thành công');

        if (currentPage > 1 && tableBody && tableBody.querySelectorAll('tr').length === 1) {
            currentPage--;
        }

        await loadStudents();
    } catch (error) {
        showMessage(error.message);
        alert(error.message);
        console.error('Lỗi xóa sinh viên:', error);
    }
}

if (addStudentButton) {
    addStudentButton.addEventListener('click', openModal);
}

const closeModalButton = document.getElementById('closeModalButton');
const cancelButton = document.getElementById('cancelButton');

if (closeModalButton) {
    closeModalButton.addEventListener('click', closeModal);
}

if (cancelButton) {
    cancelButton.addEventListener('click', closeModal);
}

if (studentModal) {
    studentModal.addEventListener('click', event => {
        if (event.target === studentModal) closeModal();
    });
}

if (tableBody) {
    tableBody.addEventListener('click', event => {
        if (!isAdmin()) return;

        const editButton = event.target.closest('.edit-button');
        const deleteButton = event.target.closest('.delete-button');

        if (editButton) editStudent(editButton.dataset.id);
        if (deleteButton) deleteStudent(deleteButton.dataset.id);
    });
}

if (classSelect) {
    classSelect.addEventListener('change', () => {
        if (!isAdmin()) return;

        const selectedOption = classSelect.options[classSelect.selectedIndex];

        if (selectedOption?.dataset.academicYear) {
            document.getElementById('academicYear').value =
                selectedOption.dataset.academicYear;
        }
    });
}

if (studentForm) {
    studentForm.addEventListener('submit', async event => {
        event.preventDefault();

        if (!isAdmin()) {
            if (formMessage) {
                formMessage.textContent = 'Bạn không có quyền thực hiện thao tác này';
            }
            return;
        }

        const wasEditing = Boolean(editingStudentId);

        const data = {
            fullName: document.getElementById('fullName').value.trim(),
            dateOfBirth: document.getElementById('dateOfBirth').value || undefined,
            gender: document.getElementById('gender').value || undefined,
            email: document.getElementById('email').value.trim(),
            phone: document.getElementById('phone').value.trim(),
            address: document.getElementById('address').value.trim(),
            classId: classSelect.value,
            academicYear: document.getElementById('academicYear').value.trim()
        };

        if (!wasEditing) {
            data.studentCode = document.getElementById('studentCode').value.trim();
            data.username = usernameInput?.value.trim() || '';
            data.password = passwordInput?.value || '';
        }

        if (
            (!wasEditing && (!data.studentCode || !data.username || !data.password)) ||
            !data.fullName ||
            !data.email ||
            !data.classId
        ) {
            if (formMessage) {
                formMessage.textContent = 'Vui lòng nhập đầy đủ các trường bắt buộc';
            }
            return;
        }

        if (!wasEditing && data.username.length < 4) {
            if (formMessage) {
                formMessage.textContent = 'Tên đăng nhập phải có ít nhất 4 ký tự';
            }
            return;
        }

        if (!wasEditing && data.password.length < 8) {
            if (formMessage) {
                formMessage.textContent = 'Mật khẩu phải có ít nhất 8 ký tự';
            }
            return;
        }

        const saveButton = document.getElementById('saveStudentButton');

        saveButton.disabled = true;
        saveButton.textContent = 'Đang lưu...';

        if (formMessage) formMessage.textContent = '';

        try {
            const url = wasEditing
                ? `/api/students/${editingStudentId}`
                : '/api/students';

            const response = await fetch(url, {
                method: wasEditing ? 'PUT' : 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`
                },
                body: JSON.stringify(data)
            });

            const result = await response.json();

            if (!response.ok || !result.success) {
                throw new Error(result.message || 'Lưu thông tin sinh viên thất bại');
            }

            if (wasEditing) {
                alert('Cập nhật sinh viên thành công');
            } else {
                const savedUsername = result.data?.account?.username || data.username;

                alert(
                    `Tạo sinh viên và tài khoản đăng nhập thành công.\n\n` +
                    `Tên đăng nhập: ${savedUsername}\n` +
                    `Mật khẩu: ${data.password}\n\n` +
                    `Vui lòng lưu lại thông tin và gửi cho sinh viên.`
                );
            }

            closeModal();
            currentPage = 1;

            await loadStudents();
        } catch (error) {
            if (formMessage) formMessage.textContent = error.message;
            console.error('Lỗi lưu sinh viên:', error);
        } finally {
            saveButton.disabled = false;
            saveButton.textContent = wasEditing
                ? 'Cập nhật sinh viên'
                : 'Lưu sinh viên';
        }
    });
}

const searchButton = document.getElementById('searchButton');
const resetButton = document.getElementById('resetButton');
const previousButton = document.getElementById('previousButton');
const nextButton = document.getElementById('nextButton');

if (searchButton) {
    searchButton.addEventListener('click', () => {
        currentPage = 1;
        loadStudents();
    });
}

if (keywordInput) {
    keywordInput.addEventListener('keydown', event => {
        if (event.key === 'Enter') {
            currentPage = 1;
            loadStudents();
        }
    });
}

if (statusFilter) {
    statusFilter.addEventListener('change', () => {
        currentPage = 1;
        loadStudents();
    });
}

if (resetButton) {
    resetButton.addEventListener('click', () => {
        if (keywordInput) keywordInput.value = '';
        if (statusFilter) statusFilter.value = '';

        currentPage = 1;
        loadStudents();
    });
}

if (previousButton) {
    previousButton.addEventListener('click', () => {
        if (currentPage > 1) {
            currentPage--;
            loadStudents();
        }
    });
}

if (nextButton) {
    nextButton.addEventListener('click', () => {
        if (currentPage < totalPages) {
            currentPage++;
            loadStudents();
        }
    });
}

const logoutButton = document.getElementById('logoutButton');

if (logoutButton) {
    logoutButton.addEventListener('click', () => {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        window.location.replace('/login.html');
    });
}

async function initializePage() {
    const permitted = await checkPermission();

    if (permitted) await loadStudents();
}

initializePage();
