
(function () {
    'use strict';

    const API_URL = '/api/semesters';
    const PAGE_SIZE = 10;

    const elements = {
        message: document.getElementById('message'),
        totalSemesters: document.getElementById('totalSemesters'),
        ongoingSemesters: document.getElementById('ongoingSemesters'),
        upcomingSemesters: document.getElementById('upcomingSemesters'),
        completedSemesters: document.getElementById('completedSemesters'),
        keywordInput: document.getElementById('keywordInput'),
        academicYearFilter: document.getElementById('academicYearFilter'),
        statusFilter: document.getElementById('statusFilter'),
        searchButton: document.getElementById('searchButton'),
        resetButton: document.getElementById('resetButton'),
        addSemesterButton: document.getElementById('addSemesterButton'),
        semesterTableBody: document.getElementById('semesterTableBody'),
        totalText: document.getElementById('totalText'),
        previousButton: document.getElementById('previousButton'),
        nextButton: document.getElementById('nextButton'),
        pageInfo: document.getElementById('pageInfo'),
        modal: document.getElementById('semesterModal'),
        modalOverlay: document.getElementById('modalOverlay'),
        modalTitle: document.getElementById('modalTitle'),
        closeModalButton: document.getElementById('closeModalButton'),
        cancelButton: document.getElementById('cancelButton'),
        subjectForm: document.getElementById('semesterForm'),
        semesterCode: document.getElementById('semesterCode'),
        semesterName: document.getElementById('semesterName'),
        academicYear: document.getElementById('academicYear'),
        startDate: document.getElementById('startDate'),
        endDate: document.getElementById('endDate'),
        semesterStatus: document.getElementById('semesterStatus'),
        formMessage: document.getElementById('formMessage'),
        saveSemesterButton: document.getElementById('saveSemesterButton')
    };

    let currentPage = 1;
    let totalPages = 1;
    let totalRecords = 0;
    let editingId = null;
    let semesters = [];
    let isSaving = false;

    function getToken() {
        return localStorage.getItem('token');
    }

    function getCurrentUser() {
        try {
            return JSON.parse(localStorage.getItem('user') || '{}');
        } catch {
            return {};
        }
    }

    function isAdmin() {
        return getCurrentUser().role === 'Admin';
    }

    async function apiRequest(url, options = {}) {
        const token = getToken();

        if (!token) {
            window.location.href = '/login.html';
            throw new Error('Phiên đăng nhập đã hết hạn.');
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

        let result = {};

        try {
            result = await response.json();
        } catch {
            result = {};
        }

        if (response.status === 401) {
            localStorage.removeItem('token');
            localStorage.removeItem('user');
            window.location.href = '/login.html';
            throw new Error('Phiên đăng nhập đã hết hạn.');
        }

        if (!response.ok || result.success === false) {
            throw new Error(result.message || 'Đã xảy ra lỗi khi xử lý dữ liệu.');
        }

        return result;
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

    function showMessage(message, type = 'success') {
        elements.message.textContent = message;
        elements.message.className = `message ${type}`;

        window.clearTimeout(showMessage.timer);

        showMessage.timer = window.setTimeout(() => {
            elements.message.textContent = '';
            elements.message.className = 'message';
        }, 4500);
    }

    function showFormMessage(message) {
        elements.formMessage.textContent = message || '';
    }

    function formatDate(value) {
        if (!value) return '—';

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) return '—';

        return new Intl.DateTimeFormat('vi-VN', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            timeZone: 'UTC'
        }).format(date);
    }

    function getDateInputValue(value) {
        if (!value) return '';

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) return '';

        return [
            date.getUTCFullYear(),
            String(date.getUTCMonth() + 1).padStart(2, '0'),
            String(date.getUTCDate()).padStart(2, '0')
        ].join('-');
    }

    function getStatusInfo(status) {
        const statuses = {
            Upcoming: {
                label: 'Sắp diễn ra',
                className: 'upcoming'
            },
            Ongoing: {
                label: 'Đang diễn ra',
                className: 'ongoing'
            },
            Completed: {
                label: 'Đã kết thúc',
                className: 'completed'
            }
        };

        return statuses[status] || {
            label: status || 'Chưa xác định',
            className: 'completed'
        };
    }

    function renderRows() {
        if (!semesters.length) {
            elements.semesterTableBody.innerHTML = `
                <tr>
                    <td colspan="8" class="empty-cell">
                        Không tìm thấy học kỳ phù hợp.
                    </td>
                </tr>
            `;
            return;
        }

        elements.semesterTableBody.innerHTML = semesters.map((semester, index) => {
            const status = getStatusInfo(semester.status);
            const rowNumber = (currentPage - 1) * PAGE_SIZE + index + 1;

            const actions = isAdmin()
                ? `
                    <div class="action-buttons">
                        <button type="button"
                            class="action-button edit-button"
                            data-action="edit"
                            data-id="${escapeHTML(semester._id)}"
                            title="Chỉnh sửa">✎</button>
                        <button type="button"
                            class="action-button delete-button"
                            data-action="delete"
                            data-id="${escapeHTML(semester._id)}"
                            title="Xóa">⌫</button>
                    </div>
                `
                : '<span>—</span>';

            return `
                <tr>
                    <td>${rowNumber}</td>
                    <td>
                        <span class="semester-code">${escapeHTML(semester.semesterCode)}</span>
                    </td>
                    <td>
                        <span class="semester-name">${escapeHTML(semester.semesterName)}</span>
                    </td>
                    <td>
                        <span class="academic-year">${escapeHTML(semester.academicYear)}</span>
                    </td>
                    <td>
                        <span class="date-value">${formatDate(semester.startDate)}</span>
                    </td>
                    <td>
                        <span class="date-value">${formatDate(semester.endDate)}</span>
                    </td>
                    <td>
                        <span class="status-badge ${status.className}">
                            ${escapeHTML(status.label)}
                        </span>
                    </td>
                    <td>${actions}</td>
                </tr>
            `;
        }).join('');
    }

    async function loadSemesters() {
        elements.semesterTableBody.innerHTML = `
            <tr>
                <td colspan="8" class="loading-cell">Đang tải dữ liệu...</td>
            </tr>
        `;

        const params = new URLSearchParams({
            page: currentPage,
            limit: PAGE_SIZE
        });

        const keyword = elements.keywordInput.value.trim();
        const status = elements.statusFilter.value;
        const academicYear = elements.academicYearFilter.value;

        if (keyword) params.set('keyword', keyword);
        if (status) params.set('status', status);
        if (academicYear) params.set('academicYear', academicYear);

        try {
            const result = await apiRequest(`${API_URL}?${params.toString()}`);

            semesters = Array.isArray(result.data) ? result.data : [];
            totalRecords = Number(result.total) || 0;
            totalPages = Math.max(1, Number(result.totalPages) || 1);

            if (currentPage > totalPages) {
                currentPage = totalPages;
                return loadSemesters();
            }

            renderRows();

            elements.totalText.textContent = `Hiển thị ${semesters.length} / ${totalRecords} học kỳ`;
            elements.pageInfo.textContent = `Trang ${currentPage} / ${totalPages}`;
            elements.previousButton.disabled = currentPage <= 1;
            elements.nextButton.disabled = currentPage >= totalPages;
        } catch (error) {
            elements.semesterTableBody.innerHTML = `
                <tr>
                    <td colspan="8" class="empty-cell">
                        ${escapeHTML(error.message)}
                    </td>
                </tr>
            `;
            showMessage(error.message, 'error');
        }
    }

    async function loadSummary() {
        const requests = [
            apiRequest(`${API_URL}?limit=1`),
            apiRequest(`${API_URL}?status=Ongoing&limit=1`),
            apiRequest(`${API_URL}?status=Upcoming&limit=1`),
            apiRequest(`${API_URL}?status=Completed&limit=1`)
        ];

        try {
            const results = await Promise.all(requests);

            elements.totalSemesters.textContent = results[0].total ?? 0;
            elements.ongoingSemesters.textContent = results[1].total ?? 0;
            elements.upcomingSemesters.textContent = results[2].total ?? 0;
            elements.completedSemesters.textContent = results[3].total ?? 0;
        } catch (error) {
            console.error('Không thể tải thống kê học kỳ:', error);
        }
    }

    async function loadAcademicYears() {
        try {
            const result = await apiRequest(`${API_URL}?limit=100`);
            const allSemesters = Array.isArray(result.data) ? result.data : [];

            const years = [...new Set(
                allSemesters
                    .map(semester => semester.academicYear)
                    .filter(Boolean)
            )].sort((a, b) => b.localeCompare(a, 'vi', { numeric: true }));

            const selectedValue = elements.academicYearFilter.value;

            elements.academicYearFilter.innerHTML = `
                <option value="">Tất cả năm học</option>
                ${years.map(year => `
                    <option value="${escapeHTML(year)}">${escapeHTML(year)}</option>
                `).join('')}
            `;

            if (years.includes(selectedValue)) {
                elements.academicYearFilter.value = selectedValue;
            }
        } catch (error) {
            console.error('Không thể tải danh sách năm học:', error);
        }
    }

    function openModal(semester = null) {
        if (!isAdmin()) return;

        elements.subjectForm.reset();
        showFormMessage('');
        editingId = semester ? semester._id : null;

        elements.modalTitle.textContent = semester ? 'Cập nhật học kỳ' : 'Thêm học kỳ';
        elements.saveSemesterButton.textContent = semester ? 'Cập nhật' : 'Lưu thông tin';

        elements.semesterStatus.value = semester?.status || 'Upcoming';

        if (semester) {
            elements.semesterCode.value = semester.semesterCode || '';
            elements.semesterName.value = semester.semesterName || '';
            elements.academicYear.value = semester.academicYear || '';
            elements.startDate.value = getDateInputValue(semester.startDate);
            elements.endDate.value = getDateInputValue(semester.endDate);
            elements.semesterStatus.value = semester.status || 'Upcoming';
        }

        elements.semesterCode.readOnly = Boolean(semester);
        elements.modal.classList.add('show');
        document.body.style.overflow = 'hidden';

        elements.semesterCode.focus();
    }

    function closeModal() {
        elements.modal.classList.remove('show');
        document.body.style.overflow = '';
        elements.subjectForm.reset();
        showFormMessage('');
        editingId = null;
        elements.semesterCode.readOnly = false;
    }

    async function saveSemester(event) {
        event.preventDefault();

        if (!isAdmin() || isSaving) return;

        showFormMessage('');

        const semesterCode = elements.semesterCode.value.trim().toUpperCase();
        const semesterName = elements.semesterName.value.trim();
        const academicYear = elements.academicYear.value.trim();
        const startDate = elements.startDate.value;
        const endDate = elements.endDate.value;
        const status = elements.semesterStatus.value;

        if (!semesterCode || !semesterName || !academicYear || !startDate || !endDate) {
            showFormMessage('Vui lòng nhập đầy đủ các thông tin bắt buộc.');
            return;
        }

        if (startDate >= endDate) {
            showFormMessage('Ngày kết thúc phải sau ngày bắt đầu.');
            return;
        }

        const payload = {
            semesterCode,
            semesterName,
            academicYear,
            startDate,
            endDate,
            status
        };

        isSaving = true;
        elements.saveSemesterButton.disabled = true;
        elements.saveSemesterButton.textContent = 'Đang lưu...';

        try {
            if (editingId) {
                await apiRequest(`${API_URL}/${editingId}`, {
                    method: 'PUT',
                    body: JSON.stringify(payload)
                });

                showMessage('Cập nhật học kỳ thành công.');
            } else {
                await apiRequest(API_URL, {
                    method: 'POST',
                    body: JSON.stringify(payload)
                });

                showMessage('Thêm học kỳ thành công.');
            }

            closeModal();
            currentPage = 1;

            await Promise.all([
                loadSemesters(),
                loadSummary(),
                loadAcademicYears()
            ]);
        } catch (error) {
            showFormMessage(error.message);
        } finally {
            isSaving = false;
            elements.saveSemesterButton.disabled = false;
            elements.saveSemesterButton.textContent = editingId ? 'Cập nhật' : 'Lưu thông tin';
        }
    }

    async function deleteSemester(id) {
        if (!isAdmin()) return;

        const semester = semesters.find(item => item._id === id);

        if (!semester) return;

        const confirmed = window.confirm(
            `Bạn có chắc chắn muốn xóa học kỳ "${semester.semesterName}" (${semester.semesterCode}) không?\n\nNếu học kỳ đang được sử dụng trong học phần, hệ thống sẽ từ chối xóa.`
        );

        if (!confirmed) return;

        try {
            const result = await apiRequest(`${API_URL}/${id}`, {
                method: 'DELETE'
            });

            showMessage(result.message || 'Xóa học kỳ thành công.');

            await Promise.all([
                loadSemesters(),
                loadSummary(),
                loadAcademicYears()
            ]);
        } catch (error) {
            showMessage(error.message, 'error');
        }
    }

    function setupPermissions() {
        if (!isAdmin()) {
            elements.addSemesterButton.style.display = 'none';
        }
    }

    function setupEvents() {
        elements.searchButton.addEventListener('click', () => {
            currentPage = 1;
            loadSemesters();
        });

        elements.keywordInput.addEventListener('keydown', event => {
            if (event.key === 'Enter') {
                currentPage = 1;
                loadSemesters();
            }
        });

        elements.statusFilter.addEventListener('change', () => {
            currentPage = 1;
            loadSemesters();
        });

        elements.academicYearFilter.addEventListener('change', () => {
            currentPage = 1;
            loadSemesters();
        });

        elements.resetButton.addEventListener('click', () => {
            elements.keywordInput.value = '';
            elements.statusFilter.value = '';
            elements.academicYearFilter.value = '';
            currentPage = 1;
            loadSemesters();
        });

        elements.addSemesterButton.addEventListener('click', () => {
            openModal();
        });

        elements.closeModalButton.addEventListener('click', closeModal);
        elements.cancelButton.addEventListener('click', closeModal);
        elements.modalOverlay.addEventListener('click', closeModal);

        elements.subjectForm.addEventListener('submit', saveSemester);

        elements.previousButton.addEventListener('click', () => {
            if (currentPage > 1) {
                currentPage--;
                loadSemesters();
            }
        });

        elements.nextButton.addEventListener('click', () => {
            if (currentPage < totalPages) {
                currentPage++;
                loadSemesters();
            }
        });

        elements.semesterTableBody.addEventListener('click', event => {
            const button = event.target.closest('button[data-action]');

            if (!button) return;

            const { action, id } = button.dataset;

            if (action === 'edit') {
                const semester = semesters.find(item => item._id === id);

                if (semester) openModal(semester);
            }

            if (action === 'delete') {
                deleteSemester(id);
            }
        });

        document.addEventListener('keydown', event => {
            if (event.key === 'Escape' && elements.modal.classList.contains('show')) {
                closeModal();
            }
        });
    }

    async function initialize() {
        if (!getToken()) {
            window.location.href = '/login.html';
            return;
        }

        setupPermissions();
        setupEvents();

        await Promise.all([
            loadSemesters(),
            loadSummary(),
            loadAcademicYears()
        ]);
    }

    initialize();
})();
