
(function () {
    'use strict';

    const API_URL = '/api/teachers';
    const PAGE_LIMIT = 10;

    const elements = {
        keywordInput: document.getElementById('keywordInput'),
        statusFilter: document.getElementById('statusFilter'),
        searchButton: document.getElementById('searchButton'),
        resetButton: document.getElementById('resetButton'),
        addTeacherButton: document.getElementById('addTeacherButton'),
        teacherTableBody: document.getElementById('teacherTableBody'),
        totalText: document.getElementById('totalText'),
        previousButton: document.getElementById('previousButton'),
        nextButton: document.getElementById('nextButton'),
        pageInfo: document.getElementById('pageInfo'),
        message: document.getElementById('message'),
        totalTeachers: document.getElementById('totalTeachers'),
        activeTeachers: document.getElementById('activeTeachers'),
        inactiveTeachers: document.getElementById('inactiveTeachers'),

        modal: document.getElementById('teacherModal'),
        modalTitle: document.getElementById('modalTitle'),
        teacherForm: document.getElementById('teacherForm'),
        teacherId: document.getElementById('teacherId'),
        fullName: document.getElementById('fullName'),
        username: document.getElementById('username'),
        email: document.getElementById('email'),
        password: document.getElementById('password'),
        passwordHint: document.getElementById('passwordHint'),
        teacherStatus: document.getElementById('teacherStatus'),
        statusGroup: document.getElementById('statusGroup'),
        formMessage: document.getElementById('formMessage'),
        saveTeacherButton: document.getElementById('saveTeacherButton'),
        cancelButton: document.getElementById('cancelButton'),
        closeModalButton: document.getElementById('closeModalButton')
    };

    let currentPage = 1;
    let totalPages = 1;
    let totalTeachers = 0;
    let isEditing = false;

    function getToken() {
        return localStorage.getItem('token');
    }

    function escapeHTML(value) {
        return String(value ?? '').replace(/[&<>"']/g, function (char) {
            const entities = {
                '&': '&amp;',
                '<': '&lt;',
                '>': '&gt;',
                '"': '&quot;',
                "'": '&#39;'
            };

            return entities[char];
        });
    }

    async function apiRequest(url, options = {}) {
        const token = getToken();

        if (!token) {
            window.location.href = '/login.html';
            throw new Error('Phiên đăng nhập không tồn tại.');
        }

        const headers = {
            Authorization: `Bearer ${token}`,
            ...options.headers
        };

        if (options.body) {
            headers['Content-Type'] = 'application/json';
        }

        const response = await fetch(url, {
            ...options,
            headers
        });

        let result;

        try {
            result = await response.json();
        } catch (error) {
            result = {};
        }

        if (response.status === 401) {
            localStorage.removeItem('token');
            localStorage.removeItem('user');
            window.location.href = '/login.html';
            throw new Error('Phiên đăng nhập đã hết hạn.');
        }

        if (response.status === 403) {
            throw new Error('Bạn không có quyền quản lý giảng viên.');
        }

        if (!response.ok || result.success === false) {
            throw new Error(result.message || 'Có lỗi xảy ra khi xử lý dữ liệu.');
        }

        return result;
    }

    function showMessage(message, type = 'success') {
        elements.message.textContent = message;
        elements.message.className = `message ${type}`;

        window.clearTimeout(showMessage.timer);

        showMessage.timer = window.setTimeout(function () {
            elements.message.textContent = '';
            elements.message.className = 'message';
        }, 4000);
    }

    function showFormMessage(message, type = 'error') {
        elements.formMessage.textContent = message;
        elements.formMessage.className = `form-message ${type}`;
    }

    function clearFormMessage() {
        elements.formMessage.textContent = '';
        elements.formMessage.className = 'form-message';
    }

    function setLoading(isLoading) {
        elements.saveTeacherButton.disabled = isLoading;
        elements.saveTeacherButton.textContent = isLoading
            ? 'Đang lưu...'
            : 'Lưu thông tin';
    }

    function renderStatus(status) {
        if (status === 'Active') {
            return '<span class="status active">Đang hoạt động</span>';
        }

        if (status === 'Locked') {
            return '<span class="status locked">Đã khóa</span>';
        }

        return '<span class="status inactive">Ngừng hoạt động</span>';
    }

    function renderActions(teacher) {
        const id = escapeHTML(teacher._id);
        const isActive = teacher.status === 'Active';

        return `
            <div class="action-group">
                <button
                    type="button"
                    class="action-button edit"
                    data-action="edit"
                    data-id="${id}"
                    title="Chỉnh sửa"
                    aria-label="Chỉnh sửa giảng viên"
                >✎</button>

                <button
                    type="button"
                    class="action-button toggle"
                    data-action="toggle"
                    data-id="${id}"
                    title="${isActive ? 'Khóa tài khoản' : 'Mở khóa tài khoản'}"
                    aria-label="${isActive ? 'Khóa' : 'Mở khóa'} tài khoản"
                >${isActive ? '⊘' : '✓'}</button>

                <button
                    type="button"
                    class="action-button delete"
                    data-action="delete"
                    data-id="${id}"
                    title="Xóa giảng viên"
                    aria-label="Xóa giảng viên"
                >⌫</button>
            </div>
        `;
    }

    function renderTeachers(teachers) {
        if (!teachers || teachers.length === 0) {
            elements.teacherTableBody.innerHTML = `
                <tr>
                    <td colspan="7" class="empty-cell">
                        Không tìm thấy giảng viên phù hợp.
                    </td>
                </tr>
            `;
            return;
        }

        elements.teacherTableBody.innerHTML = teachers.map(function (teacher, index) {
            const fullName = escapeHTML(teacher.fullName);
            const username = escapeHTML(teacher.username);
            const email = escapeHTML(teacher.email);
            const courseCount = Number(teacher.assignedCourseCount) || 0;
            const order = (currentPage - 1) * PAGE_LIMIT + index + 1;

            return `
                <tr>
                    <td class="col-index">${order}</td>
                    <td>
                        <span class="teacher-name">${fullName}</span>
                    </td>
                    <td>${username}</td>
                    <td>
                        <span class="teacher-email">${email}</span>
                    </td>
                    <td>
                        <span class="course-count">${courseCount}</span>
                    </td>
                    <td>${renderStatus(teacher.status)}</td>
                    <td class="col-action">
                        ${renderActions(teacher)}
                    </td>
                </tr>
            `;
        }).join('');
    }

    function updatePagination() {
        elements.totalText.textContent = `Tổng số: ${totalTeachers} giảng viên`;
        elements.pageInfo.textContent = `Trang ${currentPage} / ${totalPages}`;
        elements.previousButton.disabled = currentPage <= 1;
        elements.nextButton.disabled = currentPage >= totalPages;
    }

    async function loadStatistics() {
        try {
            const result = await apiRequest(`${API_URL}?page=1&limit=100`);

            const teachers = result.data || [];

            const active = teachers.filter(function (teacher) {
                return teacher.status === 'Active';
            }).length;

            elements.totalTeachers.textContent = result.total || 0;
            elements.activeTeachers.textContent = active;
            elements.inactiveTeachers.textContent = teachers.filter(function (teacher) {
                return teacher.status !== 'Active';
            }).length;
        } catch (error) {
            console.error('Lỗi tải thống kê:', error);
        }
    }

    async function loadTeachers() {
        elements.teacherTableBody.innerHTML = `
            <tr>
                <td colspan="7" class="loading-cell">Đang tải dữ liệu...</td>
            </tr>
        `;

        try {
            const params = new URLSearchParams({
                page: currentPage,
                limit: PAGE_LIMIT
            });

            const keyword = elements.keywordInput.value.trim();
            const status = elements.statusFilter.value;

            if (keyword) {
                params.append('keyword', keyword);
            }

            if (status) {
                params.append('status', status);
            }

            const result = await apiRequest(`${API_URL}?${params.toString()}`);

            totalTeachers = result.total || 0;
            totalPages = Math.max(1, result.totalPages || 1);
            currentPage = result.currentPage || 1;

            renderTeachers(result.data || []);
            updatePagination();

            await loadStatistics();
        } catch (error) {
            elements.teacherTableBody.innerHTML = `
                <tr>
                    <td colspan="7" class="empty-cell">
                        ${escapeHTML(error.message)}
                    </td>
                </tr>
            `;

            showMessage(error.message, 'error');
        }
    }

    function openModal(teacher = null) {
        elements.teacherForm.reset();
        clearFormMessage();

        if (teacher) {
            isEditing = true;

            elements.modalTitle.textContent = 'Cập nhật giảng viên';
            elements.teacherId.value = teacher._id;
            elements.fullName.value = teacher.fullName || '';
            elements.username.value = teacher.username || '';
            elements.email.value = teacher.email || '';
            elements.password.value = '';
            elements.password.required = false;
            elements.passwordHint.textContent = 'Để trống nếu không muốn thay đổi mật khẩu.';
            elements.teacherStatus.value = teacher.status || 'Active';
            elements.statusGroup.hidden = false;
        } else {
            isEditing = false;

            elements.modalTitle.textContent = 'Thêm giảng viên';
            elements.teacherId.value = '';
            elements.password.required = true;
            elements.passwordHint.textContent = 'Bắt buộc khi tạo tài khoản mới.';
            elements.statusGroup.hidden = true;
        }

        elements.modal.classList.add('show');
        elements.fullName.focus();
    }

    function closeModal() {
        elements.modal.classList.remove('show');
        elements.teacherForm.reset();
        clearFormMessage();
    }

    async function getTeacherById(id) {
        const result = await apiRequest(`${API_URL}?page=1&limit=100`);

        const teacher = (result.data || []).find(function (item) {
            return item._id === id;
        });

        if (!teacher) {
            throw new Error('Không tìm thấy thông tin giảng viên.');
        }

        return teacher;
    }

    async function handleSubmit(event) {
        event.preventDefault();
        clearFormMessage();

        const teacherId = elements.teacherId.value;

        const payload = {
            fullName: elements.fullName.value.trim(),
            username: elements.username.value.trim(),
            email: elements.email.value.trim(),
            status: elements.teacherStatus.value
        };

        if (elements.password.value) {
            payload.password = elements.password.value;
        }

        if (!isEditing) {
            if (!payload.password) {
                showFormMessage('Vui lòng nhập mật khẩu.');
                return;
            }

            if (payload.password.length < 8) {
                showFormMessage('Mật khẩu phải có ít nhất 8 ký tự.');
                return;
            }
        } else if (payload.password && payload.password.length < 8) {
            showFormMessage('Mật khẩu mới phải có ít nhất 8 ký tự.');
            return;
        }

        setLoading(true);

        try {
            if (isEditing) {
                await apiRequest(`${API_URL}/${teacherId}`, {
                    method: 'PUT',
                    body: JSON.stringify(payload)
                });

                showMessage('Cập nhật thông tin giảng viên thành công.');
            } else {
                await apiRequest(API_URL, {
                    method: 'POST',
                    body: JSON.stringify(payload)
                });

                showMessage('Thêm giảng viên thành công.');
            }

            closeModal();
            currentPage = 1;
            await loadTeachers();
        } catch (error) {
            showFormMessage(error.message);
        } finally {
            setLoading(false);
        }
    }

    async function handleTableAction(event) {
        const button = event.target.closest('button[data-action]');

        if (!button) {
            return;
        }

        const action = button.dataset.action;
        const id = button.dataset.id;

        try {
            const teacher = await getTeacherById(id);

            if (action === 'edit') {
                openModal(teacher);
                return;
            }

            if (action === 'toggle') {
                const newStatus = teacher.status === 'Active'
                    ? 'Locked'
                    : 'Active';

                const actionText = newStatus === 'Locked'
                    ? 'khóa'
                    : 'mở khóa';

                if (!confirm(`Bạn có chắc chắn muốn ${actionText} tài khoản của ${teacher.fullName}?`)) {
                    return;
                }

                await apiRequest(`${API_URL}/${id}/status`, {
                    method: 'PATCH',
                    body: JSON.stringify({ status: newStatus })
                });

                showMessage(`Đã ${actionText} tài khoản giảng viên thành công.`);
                await loadTeachers();
                return;
            }

            if (action === 'delete') {
                if (!confirm(`Bạn có chắc chắn muốn xóa giảng viên ${teacher.fullName}? Thao tác này không thể hoàn tác.`)) {
                    return;
                }

                await apiRequest(`${API_URL}/${id}`, {
                    method: 'DELETE'
                });

                showMessage('Xóa giảng viên thành công.');

                if (currentPage > 1 && elements.teacherTableBody.children.length === 1) {
                    currentPage--;
                }

                await loadTeachers();
            }
        } catch (error) {
            showMessage(error.message, 'error');
        }
    }

    function handleSearch() {
        currentPage = 1;
        loadTeachers();
    }

    function handleReset() {
        elements.keywordInput.value = '';
        elements.statusFilter.value = '';
        currentPage = 1;
        loadTeachers();
    }

    function bindEvents() {
        elements.searchButton.addEventListener('click', handleSearch);
        elements.resetButton.addEventListener('click', handleReset);
        elements.addTeacherButton.addEventListener('click', function () {
            openModal();
        });

        elements.teacherForm.addEventListener('submit', handleSubmit);
        elements.teacherTableBody.addEventListener('click', handleTableAction);

        elements.previousButton.addEventListener('click', function () {
            if (currentPage > 1) {
                currentPage--;
                loadTeachers();
            }
        });

        elements.nextButton.addEventListener('click', function () {
            if (currentPage < totalPages) {
                currentPage++;
                loadTeachers();
            }
        });

        elements.cancelButton.addEventListener('click', closeModal);
        elements.closeModalButton.addEventListener('click', closeModal);

        elements.modal.addEventListener('click', function (event) {
            if (event.target === elements.modal) {
                closeModal();
            }
        });

        elements.keywordInput.addEventListener('keydown', function (event) {
            if (event.key === 'Enter') {
                handleSearch();
            }
        });

        elements.statusFilter.addEventListener('change', handleSearch);
    }

    function initialize() {
        if (!getToken()) {
            window.location.href = '/login.html';
            return;
        }

        bindEvents();
        loadTeachers();
    }

    initialize();
})();
