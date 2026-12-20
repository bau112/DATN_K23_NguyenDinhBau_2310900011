
(function () {
    'use strict';

    const API = '/api';
    const token = localStorage.getItem('token');

    let currentPage = 1;
    const pageSize = 10;
    let totalPages = 1;
    let students = [];
    let warningRecords = [];

    const $ = id => document.getElementById(id);

    const elements = {
        createButton: $('createWarningButton'),
        message: $('warningMessage'),

        totalCount: $('totalWarningCount'),
        legalCount: $('legalViolationCount'),
        schoolRuleCount: $('schoolRuleViolationCount'),
        overdueCount: $('overdueTuitionCount'),

        search: $('warningSearch'),
        typeFilter: $('warningTypeFilter'),
        statusFilter: $('warningStatusFilter'),
        searchButton: $('searchWarningButton'),

        tableBody: $('warningTableBody'),
        paginationInfo: $('warningPaginationInfo'),
        previousButton: $('previousWarningPage'),
        nextButton: $('nextWarningPage'),

        modal: $('warningModal'),
        modalTitle: $('warningModalTitle'),
        modalOverlay: $('warningModalOverlay'),
        closeModal: $('closeWarningModal'),
        cancelButton: $('cancelWarningButton'),

        form: $('warningForm'),
        warningId: $('warningId'),
        student: $('warningStudent'),
        type: $('warningType'),
        title: $('warningTitle'),
        incidentDate: $('warningIncidentDate'),
        severity: $('warningSeverity'),
        description: $('warningDescription'),
        actionTaken: $('warningActionTaken'),
        statusGroup: $('warningStatusGroup'),
        status: $('warningStatus')
    };

    function escapeHTML(value) {
        return String(value ?? '').replace(/[&<>"']/g, char => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#039;'
        })[char]);
    }

    function getId(value) {
        if (!value) return '';

        if (typeof value === 'string') {
            return value;
        }

        return String(value._id || value.id || '');
    }

    function getArray(result, keys = []) {
        if (Array.isArray(result)) return result;

        if (Array.isArray(result?.data)) {
            return result.data;
        }

        for (const key of keys) {
            if (Array.isArray(result?.[key])) {
                return result[key];
            }

            if (Array.isArray(result?.data?.[key])) {
                return result.data[key];
            }
        }

        return [];
    }

    function formatDate(value) {
        if (!value) return '—';

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) {
            return '—';
        }

        return date.toLocaleDateString('vi-VN');
    }

    function formatDateInput(value) {
        if (!value) return '';

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) {
            return '';
        }

        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');

        return `${year}-${month}-${day}`;
    }

    async function apiRequest(url, options = {}) {
        if (!token) {
            window.location.href = '/login.html';
            throw new Error('Phiên đăng nhập đã hết hạn.');
        }

        const response = await fetch(url, {
            ...options,
            cache: 'no-store',
            headers: {
                Authorization: `Bearer ${token}`,
                ...(options.body ? {
                    'Content-Type': 'application/json'
                } : {}),
                ...options.headers
            }
        });

        let result;

        try {
            result = await response.json();
        } catch {
            throw new Error('Máy chủ trả về dữ liệu không hợp lệ.');
        }

        if (!response.ok || result.success === false) {
            throw new Error(
                result.message || 'Không thể thực hiện yêu cầu.'
            );
        }

        return result;
    }

    function showMessage(message, type = 'info') {
        elements.message.textContent = message;
        elements.message.className = `message ${type}`;
        elements.message.style.display = 'block';
    }

    function clearMessage() {
        elements.message.textContent = '';
        elements.message.className = 'message';
        elements.message.style.display = 'none';
    }

    function typeLabel(type) {
        return ({
            LegalViolation: 'Vi phạm pháp luật',
            SchoolRuleViolation: 'Vi phạm nội quy nhà trường',
            OverdueTuition: 'Quá hạn đóng học phí'
        })[type] || 'Không xác định';
    }

    function severityLabel(severity) {
        return ({
            Low: 'Nhẹ',
            Medium: 'Trung bình',
            High: 'Nghiêm trọng'
        })[severity] || '—';
    }

    function statusLabel(status) {
        return ({
            Active: 'Đang xử lý',
            Resolved: 'Đã xử lý',
            Cancelled: 'Đã hủy'
        })[status] || status || 'Không xác định';
    }

    function typeHTML(type) {
        const styles = {
            LegalViolation: 'danger',
            SchoolRuleViolation: 'warning',
            OverdueTuition: 'overdue'
        };

        return `
            <span class="warning-type-badge ${styles[type] || 'neutral'}">
                ${escapeHTML(typeLabel(type))}
            </span>
        `;
    }

    function severityHTML(severity) {
        const styles = {
            Low: 'low',
            Medium: 'medium',
            High: 'high'
        };

        return `
            <span class="severity-badge ${styles[severity] || 'neutral'}">
                ${escapeHTML(severityLabel(severity))}
            </span>
        `;
    }

    function statusHTML(status) {
        const styles = {
            Active: 'active',
            Resolved: 'resolved',
            Cancelled: 'cancelled'
        };

        return `
            <span class="warning-status-badge ${styles[status] || 'neutral'}">
                ${escapeHTML(statusLabel(status))}
            </span>
        `;
    }

    async function loadStudents() {
        const result = await apiRequest(
            `${API}/students?limit=1000`
        );

        students = getArray(result, ['students', 'items']);

        elements.student.innerHTML =
            '<option value="">Chọn sinh viên</option>' +
            students.map(student => {
                const id = getId(student);

                return `
                    <option value="${escapeHTML(id)}">
                        ${escapeHTML(student.studentCode || '')} -
                        ${escapeHTML(student.fullName || '')}
                    </option>
                `;
            }).join('');
    }

    function renderStatistics(summary = {}) {
        elements.totalCount.textContent =
            Number(summary.totalCount || 0).toLocaleString('vi-VN');

        elements.legalCount.textContent =
            Number(summary.legalViolationCount || 0).toLocaleString('vi-VN');

        elements.schoolRuleCount.textContent =
            Number(summary.schoolRuleViolationCount || 0).toLocaleString('vi-VN');

        elements.overdueCount.textContent =
            Number(summary.overdueTuitionCount || 0).toLocaleString('vi-VN');
    }

    async function loadWarnings() {
        elements.tableBody.innerHTML = `
            <tr>
                <td colspan="9" class="empty-cell">
                    Đang tải dữ liệu...
                </td>
            </tr>
        `;

        const params = new URLSearchParams({
            page: String(currentPage),
            limit: String(pageSize)
        });

        if (elements.search.value.trim()) {
            params.set('search', elements.search.value.trim());
        }

        if (elements.typeFilter.value) {
            params.set('type', elements.typeFilter.value);
        }

        if (elements.statusFilter.value) {
            params.set('status', elements.statusFilter.value);
        }

        try {
            const result = await apiRequest(
                `${API}/academic-warnings?${params.toString()}`
            );

            warningRecords = getArray(
                result,
                ['warnings', 'items']
            );

            totalPages = Math.max(
                1,
                Number(result.totalPages || 1)
            );

            renderStatistics(result.summary || {});
            renderWarningTable(warningRecords);

            elements.paginationInfo.textContent =
                `Trang ${currentPage} / ${totalPages}`;

            elements.previousButton.disabled = currentPage <= 1;
            elements.nextButton.disabled = currentPage >= totalPages;

            return result;
        } catch (error) {
            elements.tableBody.innerHTML = `
                <tr>
                    <td colspan="9" class="empty-cell">
                        ${escapeHTML(error.message)}
                    </td>
                </tr>
            `;

            showMessage(error.message, 'error');
            throw error;
        }
    }

    function renderWarningTable(warnings) {
        if (!warnings.length) {
            elements.tableBody.innerHTML = `
                <tr>
                    <td colspan="9" class="empty-cell">
                        Chưa có dữ liệu cảnh báo học vụ.
                    </td>
                </tr>
            `;

            return;
        }

        elements.tableBody.innerHTML = warnings.map((warning, index) => {
            const student = warning.studentId || {};
            const automatic = warning.isAutomatic
                || warning.type === 'OverdueTuition';

            const description = warning.description || '—';
            const title = warning.title || '';

            const content = title
                ? `<strong>${escapeHTML(title)}</strong><div>${escapeHTML(description)}</div>`
                : escapeHTML(description);

            let actions;

            if (automatic) {
                actions = `
                    <span class="automatic-label">
                        Tự động
                    </span>
                `;
            } else {
                actions = `
                    <div class="warning-actions">
                        <button
                            type="button"
                            class="edit-warning-button"
                            data-edit-id="${escapeHTML(getId(warning))}">
                            Sửa
                        </button>

                        ${warning.status !== 'Cancelled' ? `
                            <button
                                type="button"
                                class="cancel-warning-button"
                                data-cancel-id="${escapeHTML(getId(warning))}">
                                Hủy
                            </button>
                        ` : ''}
                    </div>
                `;
            }

            return `
                <tr>
                    <td>${(currentPage - 1) * pageSize + index + 1}</td>
                    <td>${escapeHTML(student.studentCode || '—')}</td>
                    <td>${escapeHTML(student.fullName || '—')}</td>
                    <td>${typeHTML(warning.type)}</td>
                    <td class="warning-content-cell">${content}</td>
                    <td>${formatDate(warning.incidentDate)}</td>
                    <td>${severityHTML(warning.severity)}</td>
                    <td>${statusHTML(warning.status)}</td>
                    <td>${actions}</td>
                </tr>
            `;
        }).join('');
    }

    function resetForm() {
        elements.form.reset();
        elements.warningId.value = '';
        elements.severity.value = 'Medium';
        elements.status.value = 'Active';
        elements.statusGroup.hidden = true;
        elements.modalTitle.textContent = 'Tạo cảnh báo học vụ';

        const submitButton = elements.form.querySelector(
            '[type="submit"]'
        );

        submitButton.disabled = false;
        submitButton.textContent = 'Lưu cảnh báo';
    }

    function openCreateModal() {
        clearMessage();
        resetForm();

        elements.modal.hidden = false;
    }

    function openEditModal(warning) {
        if (!warning || warning.isAutomatic || warning.type === 'OverdueTuition') {
            return;
        }

        clearMessage();
        resetForm();

        elements.modalTitle.textContent = 'Cập nhật cảnh báo học vụ';

        elements.warningId.value = getId(warning);
        elements.student.value = getId(warning.studentId);
        elements.type.value = warning.type || '';
        elements.title.value = warning.title || '';
        elements.incidentDate.value = formatDateInput(warning.incidentDate);
        elements.severity.value = warning.severity || 'Medium';
        elements.description.value = warning.description || '';
        elements.actionTaken.value = warning.actionTaken || '';
        elements.status.value = warning.status || 'Active';

        elements.statusGroup.hidden = false;
        elements.modal.hidden = false;
    }

    function closeModal() {
        elements.modal.hidden = true;
        resetForm();
    }

    async function saveWarning(event) {
        event.preventDefault();
        clearMessage();

        const id = elements.warningId.value;

        const payload = {
            studentId: elements.student.value,
            type: elements.type.value,
            title: elements.title.value.trim(),
            incidentDate: elements.incidentDate.value,
            severity: elements.severity.value,
            description: elements.description.value.trim(),
            actionTaken: elements.actionTaken.value.trim()
        };

        if (!payload.studentId || !payload.type || !payload.title ||
            !payload.incidentDate || !payload.description) {
            showMessage(
                'Vui lòng nhập đầy đủ các thông tin bắt buộc.',
                'error'
            );

            return;
        }

        if (id) {
            payload.status = elements.status.value;
        }

        const submitButton = elements.form.querySelector(
            '[type="submit"]'
        );

        const originalText = submitButton.textContent;

        submitButton.disabled = true;
        submitButton.textContent = 'Đang lưu...';

        try {
            const result = await apiRequest(
                id
                    ? `${API}/academic-warnings/${encodeURIComponent(id)}`
                    : `${API}/academic-warnings`,
                {
                    method: id ? 'PUT' : 'POST',
                    body: JSON.stringify(payload)
                }
            );

            closeModal();

            currentPage = 1;

            await loadWarnings();

            showMessage(
                result.message || (
                    id
                        ? 'Cập nhật cảnh báo thành công.'
                        : 'Tạo cảnh báo thành công.'
                ),
                'success'
            );
        } catch (error) {
            showMessage(error.message, 'error');

            submitButton.disabled = false;
            submitButton.textContent = originalText;
        }
    }

    async function cancelWarning(id) {
        const warning = warningRecords.find(
            item => getId(item) === id
        );

        if (!warning || warning.isAutomatic) {
            return;
        }

        const student = warning.studentId || {};

        const confirmed = window.confirm(
            `Bạn có chắc chắn muốn hủy cảnh báo của sinh viên ${student.fullName || ''} không?`
        );

        if (!confirmed) return;

        try {
            const result = await apiRequest(
                `${API}/academic-warnings/${encodeURIComponent(id)}`,
                {
                    method: 'DELETE'
                }
            );

            if (warningRecords.length === 1 && currentPage > 1) {
                currentPage--;
            }

            await loadWarnings();

            showMessage(
                result.message || 'Đã hủy cảnh báo thành công.',
                'success'
            );
        } catch (error) {
            showMessage(error.message, 'error');
        }
    }

    function bindEvents() {
        elements.createButton.addEventListener(
            'click',
            openCreateModal
        );

        elements.closeModal.addEventListener(
            'click',
            closeModal
        );

        elements.cancelButton.addEventListener(
            'click',
            closeModal
        );

        elements.modalOverlay.addEventListener(
            'click',
            closeModal
        );

        elements.form.addEventListener(
            'submit',
            saveWarning
        );

        elements.searchButton.addEventListener('click', () => {
            currentPage = 1;
            loadWarnings();
        });

        elements.search.addEventListener('keydown', event => {
            if (event.key === 'Enter') {
                event.preventDefault();
                currentPage = 1;
                loadWarnings();
            }
        });

        elements.typeFilter.addEventListener('change', () => {
            currentPage = 1;
            loadWarnings();
        });

        elements.statusFilter.addEventListener('change', () => {
            currentPage = 1;
            loadWarnings();
        });

        elements.previousButton.addEventListener('click', () => {
            if (currentPage > 1) {
                currentPage--;
                loadWarnings();
            }
        });

        elements.nextButton.addEventListener('click', () => {
            if (currentPage < totalPages) {
                currentPage++;
                loadWarnings();
            }
        });

        elements.tableBody.addEventListener('click', event => {
            const editButton = event.target.closest('[data-edit-id]');

            if (editButton) {
                const warning = warningRecords.find(
                    item => getId(item) === editButton.dataset.editId
                );

                if (warning) {
                    openEditModal(warning);
                }

                return;
            }

            const cancelButton = event.target.closest('[data-cancel-id]');

            if (cancelButton) {
                cancelWarning(cancelButton.dataset.cancelId);
            }
        });

        document.addEventListener('keydown', event => {
            if (event.key === 'Escape' && !elements.modal.hidden) {
                closeModal();
            }
        });
    }

    async function init() {
        if (!token) {
            window.location.href = '/login.html';
            return;
        }

        const missing = Object.entries(elements)
            .filter(([, element]) => !element)
            .map(([name]) => name);

        if (missing.length) {
            console.error('Thiếu phần tử HTML:', missing);
            return;
        }

        bindEvents();

        try {
            await Promise.all([
                loadStudents(),
                loadWarnings()
            ]);
        } catch (error) {
            showMessage(error.message, 'error');
            console.error(
                'Lỗi khởi tạo trang quản lý cảnh báo:',
                error
            );
        }
    }

    init();
})();
