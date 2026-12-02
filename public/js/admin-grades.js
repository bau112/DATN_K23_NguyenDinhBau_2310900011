(function () {
    'use strict';

    const API = '/api';
    const token = localStorage.getItem('token');
    const pageSize = 10;

    let currentPage = 1;
    let totalPages = 1;
    let editingId = null;
    let isAdmin = false;
    let gradeData = [];

    const references = {
        students: [],
        courses: []
    };

    const el = {
        addButton: document.getElementById('addGradeButton'),
        pageMessage: document.getElementById('pageMessage'),

        totalGrades: document.getElementById('totalGrades'),
        passedGrades: document.getElementById('passedGrades'),
        failedGrades: document.getElementById('failedGrades'),
        pendingGrades: document.getElementById('pendingGrades'),

        studentFilter: document.getElementById('studentFilter'),
        courseFilter: document.getElementById('courseFilter'),
        resultFilter: document.getElementById('resultFilter'),
        searchButton: document.getElementById('searchButton'),
        resetButton: document.getElementById('resetButton'),

        tableBody: document.getElementById('gradeTableBody'),
        tableDescription: document.getElementById('tableDescription'),
        tableTotal: document.getElementById('tableTotal'),

        paginationInfo: document.getElementById('paginationInfo'),
        currentPage: document.getElementById('currentPage'),
        previousPage: document.getElementById('previousPage'),
        nextPage: document.getElementById('nextPage'),

        modal: document.getElementById('gradeModal'),
        modalTitle: document.getElementById('modalTitle'),
        closeModalButton: document.getElementById('closeModalButton'),
        cancelButton: document.getElementById('cancelButton'),

        form: document.getElementById('gradeForm'),
        studentId: document.getElementById('studentId'),
        courseOfferingId: document.getElementById('courseOfferingId'),

        addComponentButton: document.getElementById('addComponentButton'),
        componentList: document.getElementById('componentList'),
        totalWeight: document.getElementById('totalWeight'),
        previewScore: document.getElementById('previewScore'),
        previewGrade: document.getElementById('previewGrade'),

        formMessage: document.getElementById('formMessage'),
        saveButton: document.getElementById('saveButton')
    };

    async function apiRequest(url, options = {}) {
        const response = await fetch(`${API}${url}`, {
            ...options,
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
                ...(options.headers || {})
            }
        });

        const result = await response.json().catch(() => ({}));

        if (!response.ok) {
            throw new Error(result.message || 'Có lỗi xảy ra khi xử lý yêu cầu.');
        }

        return result;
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

    function getArray(result) {
        if (Array.isArray(result.data)) return result.data;
        if (Array.isArray(result.data?.data)) return result.data.data;
        return [];
    }

    function showMessage(message, type = 'success') {
        el.pageMessage.textContent = message;
        el.pageMessage.className = `message show ${type}`;

        window.scrollTo({
            top: 0,
            behavior: 'smooth'
        });

        setTimeout(() => {
            el.pageMessage.className = 'message';
        }, 4500);
    }

    function showFormMessage(message, type = 'error') {
        el.formMessage.textContent = message;
        el.formMessage.className = `form-message show ${type}`;
    }

    function clearFormMessage() {
        el.formMessage.textContent = '';
        el.formMessage.className = 'form-message';
    }

    function fillSelect(select, items, placeholder, labelCallback) {
        const currentValue = select.value;

        select.innerHTML = '';

        const defaultOption = document.createElement('option');
        defaultOption.value = '';
        defaultOption.textContent = placeholder;
        select.appendChild(defaultOption);

        items.forEach(item => {
            const option = document.createElement('option');
            option.value = item._id;
            option.textContent = labelCallback(item);
            select.appendChild(option);
        });

        if ([...select.options].some(option => option.value === currentValue)) {
            select.value = currentValue;
        }
    }

    async function loadReferences() {
        const [studentResult, courseResult] = await Promise.all([
            apiRequest('/students?limit=100'),
            apiRequest('/course-offerings?limit=100')
        ]);

        references.students = getArray(studentResult);
        references.courses = getArray(courseResult);

        fillSelect(
            el.studentFilter,
            references.students,
            'Tất cả sinh viên',
            student => `${student.studentCode || ''} - ${student.fullName || ''}`
        );

        fillSelect(
            el.courseFilter,
            references.courses,
            'Tất cả học phần',
            course => `${course.courseCode || ''} - ${course.subjectId?.subjectName || ''}`
        );

        fillSelect(
            el.studentId,
            references.students,
            'Chọn sinh viên',
            student => `${student.studentCode || ''} - ${student.fullName || ''}`
        );

        fillSelect(
            el.courseOfferingId,
            references.courses,
            'Chọn học phần',
            course => `${course.courseCode || ''} - ${course.subjectId?.subjectName || ''}`
        );
    }

    function formatScore(value) {
        if (value === null || value === undefined || value === '') {
            return '—';
        }

        return Number(value).toFixed(1);
    }

    function getResultLabel(result) {
        const labels = {
            Passed: 'Đạt',
            Failed: 'Không đạt',
            Pending: 'Chờ kết quả'
        };

        return labels[result] || 'Chưa xác định';
    }

    function getResultClass(result) {
        const classes = {
            Passed: 'passed',
            Failed: 'failed',
            Pending: 'pending'
        };

        return classes[result] || '';
    }

    function renderComponentsSummary(components) {
        if (!Array.isArray(components) || !components.length) {
            return '<span>Chưa có điểm thành phần</span>';
        }

        return `
            <div class="component-summary">
                ${components.map(component => `
                    <span>
                        ${escapeHTML(component.name)}:
                        <strong>${formatScore(component.score)}</strong>
                        (${Number(component.weight)}%)
                    </span>
                `).join('')}
            </div>
        `;
    }

    function renderTable(items) {
        if (!items.length) {
            el.tableBody.innerHTML = `
                <tr>
                    <td colspan="9" class="empty-cell">
                        Chưa có bảng điểm phù hợp.
                    </td>
                </tr>
            `;
            return;
        }

        el.tableBody.innerHTML = items.map((grade, index) => {
            const student = grade.studentId || {};
            const course = grade.courseOfferingId || {};
            const subject = course.subjectId || {};
            const semester = course.semesterId || {};

            const rowNumber = (currentPage - 1) * pageSize + index + 1;

            return `
                <tr>
                    <td>${rowNumber}</td>

                    <td>
                        <span class="student-code">
                            ${escapeHTML(student.studentCode || '—')}
                        </span>
                        <span class="sub-text">
                            ${escapeHTML(student.fullName || 'Chưa có thông tin')}
                        </span>
                    </td>

                    <td>
                        <span class="course-code">
                            ${escapeHTML(course.courseCode || '—')}
                        </span>
                        <span class="sub-text">
                            ${escapeHTML(semester.semesterName || '')}
                        </span>
                    </td>

                    <td>
                        <div class="primary-cell">
                            ${escapeHTML(subject.subjectName || 'Chưa có thông tin')}
                        </div>
                        <span class="sub-text">
                            ${escapeHTML(subject.subjectCode || '')}
                            ${subject.credits ? ` · ${subject.credits} tín chỉ` : ''}
                        </span>
                    </td>

                    <td>${renderComponentsSummary(grade.components)}</td>

                    <td>
                        <span class="score-value">
                            ${formatScore(grade.totalScore)}
                        </span>
                    </td>

                    <td>
                        <span class="letter-grade">
                            ${escapeHTML(grade.letterGrade || '—')}
                        </span>
                    </td>

                    <td>
                        <span class="result ${getResultClass(grade.result)}">
                            ${getResultLabel(grade.result)}
                        </span>
                    </td>

                    <td>
                        <div class="action-buttons">
                            <button
                                class="action-button edit"
                                data-action="edit"
                                data-id="${grade._id}"
                                title="Sửa bảng điểm"
                            >✎</button>

                            ${isAdmin ? `
                                <button
                                    class="action-button delete"
                                    data-action="delete"
                                    data-id="${grade._id}"
                                    title="Xóa bảng điểm"
                                >⌫</button>
                            ` : ''}
                        </div>
                    </td>
                </tr>
            `;
        }).join('');
    }

    async function loadStatistics() {
        try {
            const results = await Promise.all([
                apiRequest('/grades?limit=1'),
                apiRequest('/grades?result=Passed&limit=1'),
                apiRequest('/grades?result=Failed&limit=1'),
                apiRequest('/grades?result=Pending&limit=1')
            ]);

            el.totalGrades.textContent = results[0].total ?? 0;
            el.passedGrades.textContent = results[1].total ?? 0;
            el.failedGrades.textContent = results[2].total ?? 0;
            el.pendingGrades.textContent = results[3].total ?? 0;
        } catch (error) {
            console.error('Không thể tải thống kê điểm:', error);
        }
    }

    async function loadGrades() {
        el.tableBody.innerHTML = `
            <tr>
                <td colspan="9" class="loading-cell">Đang tải dữ liệu...</td>
            </tr>
        `;

        const params = new URLSearchParams({
            page: currentPage,
            limit: pageSize
        });

        if (el.studentFilter.value) {
            params.set('studentId', el.studentFilter.value);
        }

        if (el.courseFilter.value) {
            params.set('courseOfferingId', el.courseFilter.value);
        }

        if (el.resultFilter.value) {
            params.set('result', el.resultFilter.value);
        }

        try {
            const result = await apiRequest(`/grades?${params.toString()}`);

            gradeData = result.data || [];
            totalPages = Math.max(1, result.totalPages || 1);

            renderTable(gradeData);

            el.tableTotal.textContent = `${result.total || 0} bảng điểm`;
            el.tableDescription.textContent =
                `Hiển thị ${gradeData.length} trên tổng số ${result.total || 0} bảng điểm`;

            el.paginationInfo.textContent = `Trang ${currentPage} / ${totalPages}`;
            el.currentPage.textContent = currentPage;
            el.previousPage.disabled = currentPage <= 1;
            el.nextPage.disabled = currentPage >= totalPages;

            await loadStatistics();
        } catch (error) {
            el.tableBody.innerHTML = `
                <tr>
                    <td colspan="9" class="empty-cell">
                        ${escapeHTML(error.message)}
                    </td>
                </tr>
            `;

            showMessage(error.message, 'error');
        }
    }

    function addComponentRow(component = {}) {
        const row = document.createElement('div');
        row.className = 'component-row';

        row.innerHTML = `
            <div class="form-group">
                <label>Tên thành phần</label>
                <input
                    type="text"
                    class="component-name"
                    placeholder="Ví dụ: Điểm giữa kỳ"
                    maxlength="100"
                    value="${escapeHTML(component.name || '')}"
                    required
                >
            </div>

            <div class="form-group">
                <label>Điểm (0–10)</label>
                <input
                    type="number"
                    class="component-score"
                    min="0"
                    max="10"
                    step="0.1"
                    placeholder="0.0"
                    value="${component.score ?? ''}"
                    required
                >
            </div>

            <div class="form-group">
                <label>Trọng số (%)</label>
                <input
                    type="number"
                    class="component-weight"
                    min="0.1"
                    max="100"
                    step="0.1"
                    placeholder="0"
                    value="${component.weight ?? ''}"
                    required
                >
            </div>

            <button
                type="button"
                class="remove-component-button"
                title="Xóa thành phần"
            >×</button>
        `;

        row.querySelectorAll('input').forEach(input => {
            input.addEventListener('input', updatePreview);
        });

        row.querySelector('.remove-component-button').addEventListener('click', () => {
            row.remove();
            updatePreview();
        });

        el.componentList.appendChild(row);
        updatePreview();
    }

    function getComponentsFromForm() {
        const rows = [...el.componentList.querySelectorAll('.component-row')];

        return rows.map(row => ({
            name: row.querySelector('.component-name').value.trim(),
            score: Number(row.querySelector('.component-score').value),
            weight: Number(row.querySelector('.component-weight').value)
        }));
    }

    function calculatePreview(components) {
        if (!components.length) return null;

        if (components.some(item =>
            !item.name ||
            !Number.isFinite(item.score) ||
            !Number.isFinite(item.weight) ||
            item.score < 0 ||
            item.score > 10 ||
            item.weight <= 0 ||
            item.weight > 100
        )) {
            return null;
        }

        const totalWeight = components.reduce(
            (sum, item) => sum + item.weight,
            0
        );

        if (Math.abs(totalWeight - 100) > 0.01) {
            return null;
        }

        const totalScore = Number(
            components.reduce(
                (sum, item) => sum + item.score * item.weight / 100,
                0
            ).toFixed(1)
        );

        let letterGrade;

        if (totalScore >= 8.5) {
            letterGrade = 'A';
        } else if (totalScore >= 7) {
            letterGrade = 'B';
        } else if (totalScore >= 5.5) {
            letterGrade = 'C';
        } else if (totalScore >= 4) {
            letterGrade = 'D';
        } else {
            letterGrade = 'F';
        }

        return { totalWeight, totalScore, letterGrade };
    }

    function updatePreview() {
        const components = getComponentsFromForm();

        const totalWeight = components.reduce(
            (sum, item) => sum + (Number.isFinite(item.weight) ? item.weight : 0),
            0
        );

        el.totalWeight.textContent = `${Number(totalWeight.toFixed(2))}%`;
        el.totalWeight.classList.toggle(
            'invalid',
            Math.abs(totalWeight - 100) > 0.01
        );

        const preview = calculatePreview(components);

        if (!preview) {
            el.previewScore.textContent = '—';
            el.previewGrade.textContent = '—';
            return;
        }

        el.previewScore.textContent = preview.totalScore.toFixed(1);
        el.previewGrade.textContent = preview.letterGrade;
    }

    function resetComponentRows(components = []) {
        el.componentList.innerHTML = '';

        if (components.length) {
            components.forEach(component => addComponentRow(component));
            return;
        }

        addComponentRow({
            name: 'Điểm chuyên cần',
            score: '',
            weight: 10
        });

        addComponentRow({
            name: 'Điểm giữa kỳ',
            score: '',
            weight: 30
        });

        addComponentRow({
            name: 'Điểm cuối kỳ',
            score: '',
            weight: 60
        });
    }

    function openModal(grade = null) {
        editingId = grade ? grade._id : null;

        el.form.reset();
        clearFormMessage();

        el.modalTitle.textContent = grade
            ? 'Cập nhật bảng điểm'
            : 'Thêm bảng điểm';

        el.saveButton.textContent = grade
            ? 'Lưu thay đổi'
            : 'Lưu bảng điểm';

        if (grade) {
            el.studentId.value = grade.studentId?._id || '';
            el.courseOfferingId.value = grade.courseOfferingId?._id || '';

            resetComponentRows(grade.components || []);
        } else {
            resetComponentRows();
        }

        el.modal.classList.add('show');
        document.body.style.overflow = 'hidden';
        updatePreview();
    }

    function closeModal() {
        el.modal.classList.remove('show');
        document.body.style.overflow = '';
        editingId = null;
    }

    async function editGrade(id) {
        try {
            const result = await apiRequest(`/grades/${id}`);
            openModal(result.data);
        } catch (error) {
            showMessage(error.message, 'error');
        }
    }

    async function deleteGrade(id) {
        const grade = gradeData.find(item => item._id === id);
        const studentName = grade?.studentId?.fullName || 'sinh viên này';
        const courseCode = grade?.courseOfferingId?.courseCode || '';

        const confirmed = confirm(
            `Bạn có chắc chắn muốn xóa bảng điểm của ${studentName} ở học phần ${courseCode} không?`
        );

        if (!confirmed) return;

        try {
            const result = await apiRequest(`/grades/${id}`, {
                method: 'DELETE'
            });

            showMessage(result.message || 'Xóa bảng điểm thành công.');

            if (gradeData.length === 1 && currentPage > 1) {
                currentPage--;
            }

            await loadGrades();
        } catch (error) {
            showMessage(error.message, 'error');
        }
    }

    async function saveGrade(event) {
        event.preventDefault();
        clearFormMessage();

        const studentId = el.studentId.value;
        const courseOfferingId = el.courseOfferingId.value;
        const components = getComponentsFromForm();

        if (!studentId || !courseOfferingId) {
            showFormMessage('Vui lòng chọn sinh viên và học phần.');
            return;
        }

        if (!components.length) {
            showFormMessage('Vui lòng thêm ít nhất một thành phần điểm.');
            return;
        }

        if (components.some(item =>
            !item.name ||
            !Number.isFinite(item.score) ||
            !Number.isFinite(item.weight) ||
            item.score < 0 ||
            item.score > 10 ||
            item.weight <= 0 ||
            item.weight > 100
        )) {
            showFormMessage('Vui lòng kiểm tra tên, điểm và trọng số của từng thành phần.');
            return;
        }

        const totalWeight = components.reduce(
            (sum, item) => sum + item.weight,
            0
        );

        if (Math.abs(totalWeight - 100) > 0.01) {
            showFormMessage(
                `Tổng trọng số hiện tại là ${Number(totalWeight.toFixed(2))}%. Tổng trọng số phải bằng 100%.`
            );
            return;
        }

        const payload = {
            studentId,
            courseOfferingId,
            components
        };

        const isEditing = Boolean(editingId);
        const url = isEditing ? `/grades/${editingId}` : '/grades';
        const method = isEditing ? 'PUT' : 'POST';

        el.saveButton.disabled = true;
        el.saveButton.textContent = 'Đang lưu...';

        try {
            const result = await apiRequest(url, {
                method,
                body: JSON.stringify(payload)
            });

            closeModal();

            showMessage(
                result.message ||
                (isEditing
                    ? 'Cập nhật bảng điểm thành công.'
                    : 'Thêm bảng điểm thành công.')
            );

            await loadGrades();
        } catch (error) {
            showFormMessage(error.message);
        } finally {
            el.saveButton.disabled = false;
            el.saveButton.textContent = isEditing
                ? 'Lưu thay đổi'
                : 'Lưu bảng điểm';
        }
    }

    function resetFilters() {
        el.studentFilter.value = '';
        el.courseFilter.value = '';
        el.resultFilter.value = '';

        currentPage = 1;
        loadGrades();
    }

    function bindEvents() {
        el.addButton.addEventListener('click', () => openModal());

        el.closeModalButton.addEventListener('click', closeModal);
        el.cancelButton.addEventListener('click', closeModal);

        el.modal.addEventListener('click', event => {
            if (event.target === el.modal) {
                closeModal();
            }
        });

        el.form.addEventListener('submit', saveGrade);

        el.addComponentButton.addEventListener('click', () => {
            addComponentRow();
        });

        el.searchButton.addEventListener('click', () => {
            currentPage = 1;
            loadGrades();
        });

        el.resetButton.addEventListener('click', resetFilters);

        el.previousPage.addEventListener('click', () => {
            if (currentPage > 1) {
                currentPage--;
                loadGrades();
            }
        });

        el.nextPage.addEventListener('click', () => {
            if (currentPage < totalPages) {
                currentPage++;
                loadGrades();
            }
        });

        el.tableBody.addEventListener('click', event => {
            const button = event.target.closest('[data-action]');

            if (!button) return;

            const id = button.dataset.id;
            const action = button.dataset.action;

            if (action === 'edit') {
                editGrade(id);
            }

            if (action === 'delete') {
                deleteGrade(id);
            }
        });

        document.addEventListener('keydown', event => {
            if (
                event.key === 'Escape' &&
                el.modal.classList.contains('show')
            ) {
                closeModal();
            }
        });
    }

    async function initialize() {
        if (!token) {
            alert('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
            window.location.href = '/login.html';
            return;
        }

        let user = {};

        try {
            user = JSON.parse(localStorage.getItem('user') || '{}');
        } catch (error) {
            user = {};
        }

        isAdmin = user.role === 'Admin';

        if (user.role !== 'Admin' && user.role !== 'Teacher') {
            el.addButton.style.display = 'none';
        }

        bindEvents();

        try {
            await loadReferences();
            await loadGrades();
        } catch (error) {
            showMessage(
                `Không thể tải dữ liệu danh mục: ${error.message}`,
                'error'
            );
        }
    }

    initialize();
})();