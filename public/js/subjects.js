(function () {
    'use strict';

    const API_URL = '/api/subjects';
    const PAGE_LIMIT = 10;

    const elements = {
        keywordInput: document.getElementById('keywordInput'),
        statusFilter: document.getElementById('statusFilter'),
        searchButton: document.getElementById('searchButton'),
        resetButton: document.getElementById('resetButton'),
        addSubjectButton: document.getElementById('addSubjectButton'),
        subjectTableBody: document.getElementById('subjectTableBody'),
        totalText: document.getElementById('totalText'),
        previousButton: document.getElementById('previousButton'),
        nextButton: document.getElementById('nextButton'),
        pageInfo: document.getElementById('pageInfo'),
        message: document.getElementById('message'),

        modal: document.getElementById('subjectModal'),
        modalTitle: document.getElementById('modalTitle'),
        subjectForm: document.getElementById('subjectForm'),
        subjectId: document.getElementById('subjectId'),
        subjectCode: document.getElementById('subjectCode'),
        subjectName: document.getElementById('subjectName'),
        credits: document.getElementById('credits'),
        subjectStatus: document.getElementById('subjectStatus'),
        description: document.getElementById('description'),
        formMessage: document.getElementById('formMessage'),
        saveSubjectButton: document.getElementById('saveSubjectButton'),
        cancelButton: document.getElementById('cancelButton'),
        closeModalButton: document.getElementById('closeModalButton')
    };

    let currentPage = 1;
    let totalPages = 1;
    let totalSubjects = 0;
    let isEditing = false;
    let canManage = true;

    function getToken() {
        return localStorage.getItem('token');
    }

    function getCurrentUser() {
        try {
            const user = JSON.parse(localStorage.getItem('user') || '{}');
            return user.user || user.data || user;
        } catch (error) {
            return {};
        }
    }

    function getUserRole() {
        const user = getCurrentUser();
        return user.role || '';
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
        elements.saveSubjectButton.disabled = isLoading;
        elements.saveSubjectButton.textContent = isLoading
            ? 'Đang lưu...'
            : 'Lưu thông tin';
    }

    function updatePermission() {
        canManage = getUserRole() !== 'Teacher';

        elements.addSubjectButton.style.display = canManage ? '' : 'none';
    }

    function renderStatus(status) {
        if (status === 'Active') {
            return '<span class="status active">Đang hoạt động</span>';
        }

        return '<span class="status inactive">Ngừng hoạt động</span>';
    }

    function renderActions(subject) {
        if (!canManage) {
            return '<span style="color:#9aa4af;font-size:11px;">Không có quyền</span>';
        }

        const id = escapeHTML(subject._id);

        return `
            <div class="action-group">
                <button
                    type="button"
                    class="action-button edit"
                    data-action="edit"
                    data-id="${id}"
                    title="Chỉnh sửa"
                    aria-label="Chỉnh sửa môn học"
                >✎</button>

                <button
                    type="button"
                    class="action-button delete"
                    data-action="delete"
                    data-id="${id}"
                    title="Xóa"
                    aria-label="Xóa môn học"
                >⌫</button>
            </div>
        `;
    }

    function renderSubjects(subjects) {
        if (!Array.isArray(subjects) || subjects.length === 0) {
            elements.subjectTableBody.innerHTML = `
                <tr>
                    <td colspan="7" class="empty-cell">
                        Không tìm thấy môn học phù hợp.
                    </td>
                </tr>
            `;
            return;
        }

        elements.subjectTableBody.innerHTML = subjects.map(function (subject, index) {
            const rowNumber = (currentPage - 1) * PAGE_LIMIT + index + 1;

            return `
                <tr>
                    <td>${rowNumber}</td>

                    <td>
                        <span class="subject-code">
                            ${escapeHTML(subject.subjectCode)}
                        </span>
                    </td>

                    <td>
                        <span class="subject-name">
                            ${escapeHTML(subject.subjectName)}
                        </span>
                    </td>

                    <td style="text-align:center;">
                        <span class="credit-value">
                            ${escapeHTML(subject.credits)}
                        </span>
                    </td>

                    <td>
                        <div class="description-cell">
                            ${escapeHTML(subject.description || 'Chưa có mô tả')}
                        </div>
                    </td>

                    <td>
                        ${renderStatus(subject.status)}
                    </td>

                    <td>
                        ${renderActions(subject)}
                    </td>
                </tr>
            `;
        }).join('');
    }

    async function loadSubjects() {
        elements.subjectTableBody.innerHTML = `
            <tr>
                <td colspan="7" class="loading-cell">
                    Đang tải dữ liệu...
                </td>
            </tr>
        `;

        const params = new URLSearchParams({
            page: currentPage,
            limit: PAGE_LIMIT
        });

        const keyword = elements.keywordInput.value.trim();
        const status = elements.statusFilter.value;

        if (keyword) {
            params.set('keyword', keyword);
        }

        if (status) {
            params.set('status', status);
        }

        try {
            const result = await apiRequest(`${API_URL}?${params.toString()}`);

            const subjects = result.data || [];

            totalSubjects = Number(result.total || 0);
            currentPage = Number(result.currentPage || currentPage);
            totalPages = Math.max(1, Number(result.totalPages || 1));

            renderSubjects(subjects);

            elements.totalText.textContent =
                `Tổng số: ${totalSubjects} môn học`;

            elements.pageInfo.textContent =
                `Trang ${currentPage} / ${totalPages}`;

            elements.previousButton.disabled = currentPage <= 1;
            elements.nextButton.disabled = currentPage >= totalPages;
        } catch (error) {
            elements.subjectTableBody.innerHTML = `
                <tr>
                    <td colspan="7" class="empty-cell">
                        ${escapeHTML(error.message)}
                    </td>
                </tr>
            `;

            showMessage(error.message, 'error');
        }
    }

    function openModal(subject = null) {
        elements.subjectForm.reset();
        clearFormMessage();

        isEditing = Boolean(subject);

        if (subject) {
            elements.modalTitle.textContent = 'Cập nhật môn học';
            elements.subjectId.value = subject._id || '';
            elements.subjectCode.value = subject.subjectCode || '';
            elements.subjectName.value = subject.subjectName || '';
            elements.credits.value = subject.credits || '';
            elements.subjectStatus.value = subject.status || 'Active';
            elements.description.value = subject.description || '';

            elements.subjectCode.readOnly = true;
        } else {
            elements.modalTitle.textContent = 'Thêm môn học';
            elements.subjectId.value = '';
            elements.subjectStatus.value = 'Active';
            elements.subjectCode.readOnly = false;
        }

        elements.modal.classList.add('show');
        document.body.style.overflow = 'hidden';

        window.setTimeout(function () {
            elements.subjectCode.focus();
        }, 100);
    }

    function closeModal() {
        elements.modal.classList.remove('show');
        document.body.style.overflow = '';
        elements.subjectForm.reset();
        clearFormMessage();
        isEditing = false;
    }

    async function getSubjectById(id) {
        return apiRequest(`${API_URL}/${encodeURIComponent(id)}`);
    }

    async function handleEdit(id) {
        try {
            const result = await getSubjectById(id);
            const subject = result.data;

            if (!subject) {
                throw new Error('Không tìm thấy thông tin môn học.');
            }

            openModal(subject);
        } catch (error) {
            showMessage(error.message, 'error');
        }
    }

    async function handleDelete(id) {
        const confirmed = window.confirm(
            'Bạn có chắc chắn muốn xóa môn học này không?\n\nLưu ý: Không thể xóa môn học đang được sử dụng trong học phần.'
        );

        if (!confirmed) {
            return;
        }

        try {
            const result = await apiRequest(
                `${API_URL}/${encodeURIComponent(id)}`,
                {
                    method: 'DELETE'
                }
            );

            showMessage(result.message || 'Xóa môn học thành công.');

            if (currentPage > 1 && elements.subjectTableBody.children.length === 1) {
                currentPage--;
            }

            await loadSubjects();
        } catch (error) {
            showMessage(error.message, 'error');
        }
    }

    async function handleSubmit(event) {
        event.preventDefault();
        clearFormMessage();

        const subjectCode = elements.subjectCode.value.trim().toUpperCase();
        const subjectName = elements.subjectName.value.trim();
        const credits = Number(elements.credits.value);
        const description = elements.description.value.trim();
        const status = elements.subjectStatus.value;

        if (!subjectCode || !subjectName) {
            showFormMessage('Vui lòng nhập đầy đủ mã và tên môn học.');
            return;
        }

        if (!Number.isInteger(credits) || credits < 1 || credits > 20) {
            showFormMessage('Số tín chỉ phải là số nguyên từ 1 đến 20.');
            return;
        }

        const subjectData = {
            subjectCode,
            subjectName,
            credits,
            description
        };

        if (isEditing) {
            subjectData.status = status;
        }

        setLoading(true);

        try {
            let result;

            if (isEditing) {
                const id = elements.subjectId.value;

                result = await apiRequest(
                    `${API_URL}/${encodeURIComponent(id)}`,
                    {
                        method: 'PUT',
                        body: JSON.stringify(subjectData)
                    }
                );
            } else {
                result = await apiRequest(API_URL, {
                    method: 'POST',
                    body: JSON.stringify(subjectData)
                });
            }

                        const wasEditing = isEditing;

            closeModal();

            currentPage = wasEditing ? currentPage : 1;

            showMessage(
                result.message || (
                    wasEditing
                        ? 'Cập nhật môn học thành công.'
                        : 'Thêm môn học thành công.'
                )
            );
            
            await loadSubjects();
        } catch (error) {
            showFormMessage(error.message);
        } finally {
            setLoading(false);
        }
    }

    function handleTableAction(event) {
        const button = event.target.closest('button[data-action]');

        if (!button) {
            return;
        }

        const id = button.dataset.id;
        const action = button.dataset.action;

        if (!id) {
            return;
        }

        if (action === 'edit') {
            handleEdit(id);
        }

        if (action === 'delete') {
            handleDelete(id);
        }
    }

    function setupEvents() {
        elements.searchButton.addEventListener('click', function () {
            currentPage = 1;
            loadSubjects();
        });

        elements.keywordInput.addEventListener('keydown', function (event) {
            if (event.key === 'Enter') {
                currentPage = 1;
                loadSubjects();
            }
        });

        elements.statusFilter.addEventListener('change', function () {
            currentPage = 1;
            loadSubjects();
        });

        elements.resetButton.addEventListener('click', function () {
            elements.keywordInput.value = '';
            elements.statusFilter.value = '';
            currentPage = 1;
            loadSubjects();
        });

        elements.addSubjectButton.addEventListener('click', function () {
            openModal();
        });

        elements.cancelButton.addEventListener('click', closeModal);
        elements.closeModalButton.addEventListener('click', closeModal);

        elements.modal.addEventListener('click', function (event) {
            if (event.target === elements.modal) {
                closeModal();
            }
        });

        document.addEventListener('keydown', function (event) {
            if (event.key === 'Escape' && elements.modal.classList.contains('show')) {
                closeModal();
            }
        });

        elements.subjectForm.addEventListener('submit', handleSubmit);

        elements.subjectTableBody.addEventListener('click', handleTableAction);

        elements.previousButton.addEventListener('click', function () {
            if (currentPage > 1) {
                currentPage--;
                loadSubjects();
            }
        });

        elements.nextButton.addEventListener('click', function () {
            if (currentPage < totalPages) {
                currentPage++;
                loadSubjects();
            }
        });
    }

    function initialize() {
        updatePermission();
        setupEvents();
        loadSubjects();
    }

    initialize();
})();