
const token = localStorage.getItem('token');

let currentPage = 1;
const pageSize = 10;
let totalPages = 1;
let editingClassId = null;
let currentUser = null;

const classTableBody = document.getElementById('classTableBody');
const classModal = document.getElementById('classModal');
const classForm = document.getElementById('classForm');
const message = document.getElementById('message');
const formMessage = document.getElementById('formMessage');

const classCodeInput = document.getElementById('classCode');
const classNameInput = document.getElementById('className');
const departmentInput = document.getElementById('department');
const academicYearInput = document.getElementById('academicYear');
const statusInput = document.getElementById('status');

function getElement(id) {
    return document.getElementById(id);
}

function setText(id, value) {
    const element = getElement(id);
    if (element) element.textContent = value;
}

function setDisabled(id, value) {
    const element = getElement(id);
    if (element) element.disabled = value;
}

function escapeHTML(value) {
    return String(value ?? '').replace(/[&<>"']/g, character => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    })[character]);
}

async function apiRequest(url, options = {}) {
    if (!token) {
        window.location.replace('/login.html');
        throw new Error('Bạn chưa đăng nhập');
    }

    const response = await fetch(url, {
        ...options,
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
            ...options.headers
        }
    });

    const data = await response.json();

    if (response.status === 401) {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        window.location.replace('/login.html');
        throw new Error('Phiên đăng nhập đã hết hạn');
    }

    if (!response.ok) {
        throw new Error(data.message || 'Có lỗi xảy ra');
    }

    return data;
}

function showMessage(text, type = 'error') {
    if (!message) {
        console.log(text);
        return;
    }

    message.textContent = text;
    message.className = type === 'success'
        ? 'message success'
        : 'message';
}

function clearMessage() {
    if (!message) return;

    message.textContent = '';
    message.className = 'message';
}

function showFormMessage(text, type = 'error') {
    if (!formMessage) return;

    formMessage.textContent = text;
    formMessage.className = type === 'success'
        ? 'form-message success'
        : 'form-message';
}

function checkRequiredElements() {
    const required = [
        classTableBody,
        classModal,
        classForm,
        classCodeInput,
        classNameInput,
        departmentInput,
        academicYearInput,
        statusInput,
        getElement('keywordInput'),
        getElement('statusFilter'),
        getElement('addClassButton'),
        getElement('searchButton'),
        getElement('resetButton'),
        getElement('previousButton'),
        getElement('nextButton'),
        getElement('closeModalButton'),
        getElement('cancelButton'),
        getElement('saveClassButton')
    ];

    const missing = required.some(element => !element);

    if (missing) {
        console.error(
            'Classes: Thiếu phần tử HTML cần thiết. Hãy kiểm tra ID trong classes.html.'
        );
        return false;
    }

    return true;
}

async function loadUser() {
    try {
        const result = await apiRequest('/api/auth/me');
        currentUser = result.user || result.data;

        if (!currentUser) {
            throw new Error('Không lấy được thông tin tài khoản');
        }

        const userNameElement = getElement('userName');

        if (userNameElement) {
            userNameElement.textContent =
                currentUser.fullName || currentUser.username || 'Người dùng';
        }

        const isAdmin = currentUser.role === 'Admin';
        const addButton = getElement('addClassButton');

        if (addButton) {
            addButton.style.display = isAdmin ? '' : 'none';
        }

        document.querySelectorAll('.edit-button, .delete-button')
            .forEach(button => {
                button.style.display = isAdmin ? '' : 'none';
            });

        await loadClasses();
    } catch (error) {
        console.error('Lỗi tải thông tin tài khoản:', error);
        showMessage(error.message);
    }
}

async function loadClasses() {
    if (!classTableBody) return;

    try {
        clearMessage();

        const keywordInput = getElement('keywordInput');
        const statusFilter = getElement('statusFilter');

        const keyword = keywordInput ? keywordInput.value.trim() : '';
        const status = statusFilter ? statusFilter.value : '';

        const params = new URLSearchParams({
            page: currentPage,
            limit: pageSize
        });

        if (keyword) params.append('keyword', keyword);
        if (status) params.append('status', status);

        const result = await apiRequest(`/api/classes?${params.toString()}`);

        const classes = result.data || [];
        totalPages = Math.max(1, result.totalPages || 1);

        renderClasses(classes);
        updatePagination(result.total || 0);
    } catch (error) {
        classTableBody.innerHTML = `
            <tr>
                <td colspan="8" class="empty">
                    ${escapeHTML(error.message)}
                </td>
            </tr>
        `;

        showMessage(error.message);
    }
}

function renderClasses(classes) {
    if (!classTableBody) return;

    if (!classes.length) {
        classTableBody.innerHTML = `
            <tr>
                <td colspan="8" class="empty">
                    Không có lớp học nào
                </td>
            </tr>
        `;
        return;
    }

    const isAdmin = currentUser && currentUser.role === 'Admin';

    classTableBody.innerHTML = classes.map((item, index) => {
        const advisor = item.advisorId
            ? item.advisorId.fullName ||
              item.advisorId.username ||
              'Chưa có thông tin'
            : 'Chưa phân công';

        const statusHTML = item.status === 'Active'
            ? '<span class="status status-active">Đang hoạt động</span>'
            : '<span class="status status-inactive">Ngừng hoạt động</span>';

        const actions = isAdmin
            ? `
                <button class="edit-button" data-id="${escapeHTML(item._id)}" type="button">
                    Sửa
                </button>
                <button class="delete-button" data-id="${escapeHTML(item._id)}" type="button">
                    Xóa
                </button>
            `
            : '<span>Không có quyền</span>';

        return `
            <tr>
                <td>${(currentPage - 1) * pageSize + index + 1}</td>
                <td>${escapeHTML(item.classCode)}</td>
                <td>${escapeHTML(item.className)}</td>
                <td>${escapeHTML(item.department)}</td>
                <td>${escapeHTML(item.academicYear)}</td>
                <td>${escapeHTML(advisor)}</td>
                <td>${statusHTML}</td>
                <td>${actions}</td>
            </tr>
        `;
    }).join('');
}

function updatePagination(total) {
    setText('totalText', `Tổng số: ${total} lớp học`);
    setText('pageInfo', `Trang ${currentPage} / ${totalPages}`);

    setDisabled('previousButton', currentPage <= 1);
    setDisabled('nextButton', currentPage >= totalPages);
}

function openModal() {
    if (!currentUser || currentUser.role !== 'Admin') {
        showMessage('Bạn không có quyền thực hiện chức năng này');
        return;
    }

    if (!classModal || !classForm) return;

    editingClassId = null;
    classForm.reset();

    classCodeInput.disabled = false;
    statusInput.value = 'Active';

    setText('modalTitle', 'Thêm lớp học');
    setText('saveClassButton', 'Thêm lớp học');

    showFormMessage('');
    classModal.classList.add('show');
}

function closeModal() {
    if (!classModal || !classForm) return;

    classModal.classList.remove('show');
    classForm.reset();
    editingClassId = null;

    if (classCodeInput) classCodeInput.disabled = false;

    showFormMessage('');
}

async function editClass(id) {
    try {
        const result = await apiRequest(`/api/classes/${id}`);
        const item = result.data;

        if (!item) {
            throw new Error('Không tìm thấy lớp học');
        }

        editingClassId = id;

        classCodeInput.value = item.classCode || '';
        classCodeInput.disabled = true;

        classNameInput.value = item.className || '';
        departmentInput.value = item.department || '';
        academicYearInput.value = item.academicYear || '';
        statusInput.value = item.status || 'Active';

        setText('modalTitle', 'Cập nhật lớp học');
        setText('saveClassButton', 'Lưu thay đổi');

        showFormMessage('');
        classModal.classList.add('show');
    } catch (error) {
        showMessage(error.message);
    }
}

async function deleteClass(id) {
    const confirmed = confirm(
        'Bạn có chắc chắn muốn xóa lớp học này không?'
    );

    if (!confirmed) return;

    try {
        const result = await apiRequest(`/api/classes/${id}`, {
            method: 'DELETE'
        });

        showMessage(
            result.message || 'Xóa lớp học thành công',
            'success'
        );

        if (
            classTableBody.querySelectorAll('tr').length === 1 &&
            currentPage > 1
        ) {
            currentPage--;
        }

        await loadClasses();
    } catch (error) {
        showMessage(error.message);
    }
}

async function saveClass(event) {
    event.preventDefault();

    if (!currentUser || currentUser.role !== 'Admin') {
        showFormMessage('Bạn không có quyền thực hiện chức năng này');
        return;
    }

    const classData = {
        classCode: classCodeInput.value.trim(),
        className: classNameInput.value.trim(),
        department: departmentInput.value.trim(),
        academicYear: academicYearInput.value.trim()
    };

    if (editingClassId) {
        classData.status = statusInput.value;
    }

    if (
        !classData.classCode ||
        !classData.className ||
        !classData.department ||
        !classData.academicYear
    ) {
        showFormMessage('Vui lòng nhập đầy đủ thông tin bắt buộc');
        return;
    }

    const saveButton = getElement('saveClassButton');

    try {
        if (saveButton) {
            saveButton.disabled = true;
            saveButton.textContent = 'Đang lưu...';
        }

        const isEditing = Boolean(editingClassId);

        const url = isEditing
            ? `/api/classes/${editingClassId}`
            : '/api/classes';

        const method = isEditing ? 'PUT' : 'POST';

        const result = await apiRequest(url, {
            method,
            body: JSON.stringify(classData)
        });

        closeModal();

        showMessage(
            result.message || (
                isEditing
                    ? 'Cập nhật lớp học thành công'
                    : 'Thêm lớp học thành công'
            ),
            'success'
        );

        currentPage = 1;
        await loadClasses();
    } catch (error) {
        showFormMessage(error.message);
    } finally {
        if (saveButton) {
            saveButton.disabled = false;
            setText(
                'saveClassButton',
                editingClassId ? 'Lưu thay đổi' : 'Thêm lớp học'
            );
        }
    }
}

function initializeEvents() {
    if (!checkRequiredElements()) return;

    classForm.addEventListener('submit', saveClass);

    getElement('addClassButton').addEventListener('click', openModal);

    getElement('closeModalButton').addEventListener('click', closeModal);
    getElement('cancelButton').addEventListener('click', closeModal);

    classModal.addEventListener('click', event => {
        if (event.target === classModal) {
            closeModal();
        }
    });

    classTableBody.addEventListener('click', event => {
        const editButton = event.target.closest('.edit-button');
        const deleteButton = event.target.closest('.delete-button');

        if (editButton) {
            editClass(editButton.dataset.id);
        }

        if (deleteButton) {
            deleteClass(deleteButton.dataset.id);
        }
    });

    getElement('searchButton').addEventListener('click', () => {
        currentPage = 1;
        loadClasses();
    });

    getElement('keywordInput').addEventListener('keydown', event => {
        if (event.key === 'Enter') {
            currentPage = 1;
            loadClasses();
        }
    });

    getElement('statusFilter').addEventListener('change', () => {
        currentPage = 1;
        loadClasses();
    });

    getElement('resetButton').addEventListener('click', () => {
        getElement('keywordInput').value = '';
        getElement('statusFilter').value = '';
        currentPage = 1;
        loadClasses();
    });

    getElement('previousButton').addEventListener('click', () => {
        if (currentPage > 1) {
            currentPage--;
            loadClasses();
        }
    });

    getElement('nextButton').addEventListener('click', () => {
        if (currentPage < totalPages) {
            currentPage++;
            loadClasses();
        }
    });

    const logoutButton = getElement('logoutButton');

    if (logoutButton) {
        logoutButton.addEventListener('click', () => {
            localStorage.removeItem('token');
            localStorage.removeItem('user');
            window.location.replace('/login.html');
        });
    }

    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && classModal.classList.contains('show')) {
            closeModal();
        }
    });
}

if (!token) {
    window.location.replace('/login.html');
} else {
    initializeEvents();
    loadUser();
}
