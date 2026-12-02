
(() => {
    'use strict';

    const API = '/api';
    const token = localStorage.getItem('token');
    const PAGE_SIZE = 10;

    let currentPage = 1;
    let totalPages = 1;
    let students = [];
    let semesters = [];
    let currentScores = [];
    let editingId = null;

    const $ = (id) => document.getElementById(id);

    const elements = {
        addButton: $('addConductScoreButton'),
        refreshButton: $('refreshButton'),
        filterButton: $('filterButton'),
        studentFilter: $('studentFilter'),
        semesterFilter: $('semesterFilter'),
        statusFilter: $('statusFilter'),
        tableBody: $('conductScoreTableBody'),
        totalScores: $('totalScores'),
        approvedScores: $('approvedScores'),
        submittedScores: $('submittedScores'),
        otherScores: $('otherScores'),
        paginationInfo: $('paginationInfo'),
        previousButton: $('previousPageButton'),
        nextButton: $('nextPageButton'),
        modal: $('conductScoreModal'),
        modalTitle: $('modalTitle'),
        closeModalButton: $('closeModalButton'),
        cancelModalButton: $('cancelModalButton'),
        form: $('conductScoreForm'),
        scoreId: $('conductScoreId'),
        studentId: $('studentId'),
        semesterId: $('semesterId'),
        criterionList: $('criterionList'),
        addCriterionButton: $('addCriterionButton'),
        totalMaxScore: $('totalMaxScore'),
        previewScore: $('previewScore'),
        previewClassification: $('previewClassification'),
        generalComment: $('generalComment'),
        formMessage: $('formMessage'),
        saveButton: $('saveButton')
    };

    const statusLabels = {
        Draft: 'Bản nháp',
        Submitted: 'Chờ duyệt',
        Approved: 'Đã duyệt',
        Rejected: 'Từ chối'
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

    async function apiRequest(path, options = {}) {
        const response = await fetch(`${API}${path}`, {
            ...options,
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
                ...(options.headers || {})
            }
        });

        const result = await response.json().catch(() => ({}));

        if (!response.ok || result.success === false) {
            throw new Error(result.message || 'Có lỗi xảy ra khi xử lý dữ liệu.');
        }

        return result;
    }

    function getArray(result) {
        if (Array.isArray(result)) return result;
        if (Array.isArray(result.data)) return result.data;
        return [];
    }

    function getStudentName(student) {
        if (!student) return 'Không xác định';
        return student.fullName || student.studentName || student.name || 'Không xác định';
    }

    function getStudentCode(student) {
        if (!student) return '';
        return student.studentCode || student.studentCodeId || student.code || '';
    }

    function getSemesterName(semester) {
        if (!semester) return 'Không xác định';
        return semester.semesterName || semester.name || semester.semesterCode || 'Không xác định';
    }

    function fillSelect(select, data, placeholder, getValue, getLabel) {
        select.innerHTML = `<option value="">${placeholder}</option>`;

        data.forEach(item => {
            const option = document.createElement('option');
            option.value = getValue(item);
            option.textContent = getLabel(item);
            select.appendChild(option);
        });
    }

    async function loadReferences() {
        const [studentResult, semesterResult] = await Promise.all([
            apiRequest('/students?limit=100'),
            apiRequest('/semesters?limit=100')
        ]);

        students = getArray(studentResult);
        semesters = getArray(semesterResult);

        fillSelect(
            elements.studentFilter,
            students,
            'Tất cả sinh viên',
            item => item._id,
            item => `${getStudentCode(item)} - ${getStudentName(item)}`
        );

        fillSelect(
            elements.semesterFilter,
            semesters,
            'Tất cả học kỳ',
            item => item._id,
            getSemesterName
        );

        fillSelect(
            elements.studentId,
            students,
            'Chọn sinh viên',
            item => item._id,
            item => `${getStudentCode(item)} - ${getStudentName(item)}`
        );

        fillSelect(
            elements.semesterId,
            semesters,
            'Chọn học kỳ',
            item => item._id,
            getSemesterName
        );
    }

    function getClassification(score) {
        if (score >= 90) return 'Xuất sắc';
        if (score >= 80) return 'Tốt';
        if (score >= 65) return 'Khá';
        if (score >= 50) return 'Trung bình';
        if (score >= 35) return 'Yếu';
        return 'Kém';
    }

    function getStatusBadge(status) {
        const classes = {
            Draft: 'status-draft',
            Submitted: 'status-submitted',
            Approved: 'status-approved',
            Rejected: 'status-rejected'
        };

        return `<span class="status-badge ${classes[status] || 'status-draft'}">${statusLabels[status] || escapeHTML(status)}</span>`;
    }

    function renderTable(data) {
        currentScores = data;

        if (!data.length) {
            elements.tableBody.innerHTML = `
                <tr>
                    <td colspan="8" class="empty-cell">Chưa có dữ liệu điểm rèn luyện.</td>
                </tr>
            `;
            return;
        }

        elements.tableBody.innerHTML = data.map((item, index) => {
            const student = item.studentId || {};
            const semester = item.semesterId || {};
            const status = item.status;

            let actions = '';

            if (status !== 'Approved') {
                actions += `<button class="btn-edit" data-action="edit" data-id="${item._id}">Sửa</button>`;
            }

            if (status === 'Draft' || status === 'Rejected') {
                actions += `<button class="btn-approve" data-action="submit" data-id="${item._id}">Gửi duyệt</button>`;
            }

            if (status === 'Submitted') {
                actions += `
                    <button class="btn-approve" data-action="approve" data-id="${item._id}">Duyệt</button>
                    <button class="btn-reject" data-action="reject" data-id="${item._id}">Từ chối</button>
                `;
            }

            actions += `<button class="btn-delete" data-action="delete" data-id="${item._id}">Xóa</button>`;

            return `
                <tr>
                    <td>${(currentPage - 1) * PAGE_SIZE + index + 1}</td>
                    <td>${escapeHTML(getStudentCode(student))}</td>
                    <td>${escapeHTML(getStudentName(student))}</td>
                    <td>${escapeHTML(getSemesterName(semester))}</td>
                    <td><strong>${Number(item.totalScore || 0).toFixed(1)}</strong></td>
                    <td>${escapeHTML(item.classification || getClassification(item.totalScore || 0))}</td>
                    <td>${getStatusBadge(status)}</td>
                    <td><div class="action-buttons">${actions}</div></td>
                </tr>
            `;
        }).join('');
    }

    async function loadScores() {
        elements.tableBody.innerHTML = `
            <tr><td colspan="8" class="empty-cell">Đang tải dữ liệu...</td></tr>
        `;

        const params = new URLSearchParams({
            page: currentPage,
            limit: PAGE_SIZE
        });

        if (elements.studentFilter.value) {
            params.set('studentId', elements.studentFilter.value);
        }

        if (elements.semesterFilter.value) {
            params.set('semesterId', elements.semesterFilter.value);
        }

        if (elements.statusFilter.value) {
            params.set('status', elements.statusFilter.value);
        }

        try {
            const result = await apiRequest(`/conduct-scores?${params.toString()}`);
            renderTable(getArray(result));

            totalPages = Number(result.totalPages || 1);

            elements.paginationInfo.textContent =
                `Trang ${currentPage} / ${totalPages}`;

            elements.previousButton.disabled = currentPage <= 1;
            elements.nextButton.disabled = currentPage >= totalPages;
        } catch (error) {
            elements.tableBody.innerHTML = `
                <tr><td colspan="8" class="empty-cell">${escapeHTML(error.message)}</td></tr>
            `;
        }
    }

    async function loadStatistics() {
        try {
            const [all, approved, submitted] = await Promise.all([
                apiRequest('/conduct-scores?limit=1'),
                apiRequest('/conduct-scores?status=Approved&limit=1'),
                apiRequest('/conduct-scores?status=Submitted&limit=1')
            ]);

            const total = Number(all.total || 0);
            const approvedTotal = Number(approved.total || 0);
            const submittedTotal = Number(submitted.total || 0);

            elements.totalScores.textContent = total;
            elements.approvedScores.textContent = approvedTotal;
            elements.submittedScores.textContent = submittedTotal;
            elements.otherScores.textContent = Math.max(0, total - approvedTotal - submittedTotal);
        } catch (error) {
            console.error('Không thể tải thống kê:', error);
        }
    }

    function addCriterion(data = {}) {
        const row = document.createElement('div');
        row.className = 'criterion-row';

        row.innerHTML = `
            <input type="text" class="criterion-category" placeholder="Nhóm tiêu chí" value="${escapeHTML(data.category || '')}" required>
            <input type="text" class="criterion-name" placeholder="Tên tiêu chí" value="${escapeHTML(data.criterion || '')}" required>
            <input type="number" class="criterion-max" placeholder="Điểm tối đa" min="0" step="0.5" value="${data.maxScore ?? ''}" required>
            <input type="number" class="criterion-score" placeholder="Điểm đạt" min="0" step="0.5" value="${data.score ?? ''}" required>
            <input type="text" class="criterion-note" placeholder="Ghi chú" value="${escapeHTML(data.note || '')}">
            <button type="button" class="remove-criterion" title="Xóa tiêu chí">&times;</button>
        `;

        elements.criterionList.appendChild(row);

        row.querySelectorAll('input').forEach(input => {
            input.addEventListener('input', updatePreview);
        });

        row.querySelector('.remove-criterion').addEventListener('click', () => {
            row.remove();
            updatePreview();
        });

        updatePreview();
    }

    function getCriteriaFromForm() {
        return [...elements.criterionList.querySelectorAll('.criterion-row')].map(row => ({
            category: row.querySelector('.criterion-category').value.trim(),
            criterion: row.querySelector('.criterion-name').value.trim(),
            maxScore: Number(row.querySelector('.criterion-max').value),
            score: Number(row.querySelector('.criterion-score').value),
            note: row.querySelector('.criterion-note').value.trim()
        }));
    }

    function updatePreview() {
        const criteria = getCriteriaFromForm();
        const totalMax = criteria.reduce((sum, item) => sum + (item.maxScore || 0), 0);
        const totalScore = criteria.reduce((sum, item) => sum + (item.score || 0), 0);

        elements.totalMaxScore.textContent = `${totalMax.toFixed(1)} / 100`;
        elements.previewScore.textContent = totalScore.toFixed(1);
        elements.previewClassification.textContent =
            totalMax === 100 ? getClassification(totalScore) : 'Chưa xếp loại';

        elements.totalMaxScore.style.color =
            totalMax === 100 ? '#15803d' : '#b45309';
    }

    function resetForm() {
        editingId = null;
        elements.form.reset();
        elements.scoreId.value = '';
        elements.criterionList.innerHTML = '';
        elements.formMessage.textContent = '';
        elements.modalTitle.textContent = 'Tạo bảng điểm rèn luyện';
        elements.saveButton.textContent = 'Lưu bảng điểm';

        addCriterion({
            category: 'Ý thức học tập',
            criterion: 'Tham gia học tập đầy đủ',
            maxScore: 20,
            score: 0
        });

        addCriterion({
            category: 'Chấp hành nội quy',
            criterion: 'Thực hiện nội quy nhà trường',
            maxScore: 20,
            score: 0
        });

        addCriterion({
            category: 'Hoạt động phong trào',
            criterion: 'Tham gia hoạt động đoàn thể',
            maxScore: 20,
            score: 0
        });

        addCriterion({
            category: 'Ý thức cộng đồng',
            criterion: 'Tham gia hoạt động tình nguyện',
            maxScore: 20,
            score: 0
        });

        addCriterion({
            category: 'Phẩm chất và trách nhiệm',
            criterion: 'Tinh thần trách nhiệm và đạo đức',
            maxScore: 20,
            score: 0
        });
    }

    function openModal() {
        elements.modal.classList.add('show');
        document.body.style.overflow = 'hidden';
    }

    function closeModal() {
        elements.modal.classList.remove('show');
        document.body.style.overflow = '';
    }

    function openCreateModal() {
        resetForm();
        openModal();
    }

    async function openEditModal(id) {
        try {
            const result = await apiRequest(`/conduct-scores/${id}`);
            const item = result.data;

            if (!item) throw new Error('Không tìm thấy bảng điểm.');

            if (item.status === 'Approved') {
                throw new Error('Bảng điểm đã duyệt không thể chỉnh sửa.');
            }

            resetForm();
            editingId = id;

            elements.modalTitle.textContent = 'Cập nhật điểm rèn luyện';
            elements.saveButton.textContent = 'Cập nhật';
            elements.studentId.value = item.studentId?._id || item.studentId || '';
            elements.semesterId.value = item.semesterId?._id || item.semesterId || '';
            elements.generalComment.value = item.generalComment || '';
            elements.criterionList.innerHTML = '';

            (item.criteria || []).forEach(criterion => addCriterion(criterion));

            openModal();
        } catch (error) {
            alert(error.message);
        }
    }

    async function saveConductScore(event) {
        event.preventDefault();
        elements.formMessage.textContent = '';

        const criteria = getCriteriaFromForm();

        if (!elements.studentId.value || !elements.semesterId.value) {
            elements.formMessage.textContent = 'Vui lòng chọn sinh viên và học kỳ.';
            return;
        }

        if (!criteria.length) {
            elements.formMessage.textContent = 'Vui lòng thêm ít nhất một tiêu chí.';
            return;
        }

        const invalid = criteria.some(item =>
            !item.category ||
            !item.criterion ||
            !Number.isFinite(item.maxScore) ||
            !Number.isFinite(item.score) ||
            item.maxScore <= 0 ||
            item.score < 0 ||
            item.score > item.maxScore
        );

        if (invalid) {
            elements.formMessage.textContent =
                'Vui lòng kiểm tra tên tiêu chí, điểm tối đa và điểm đạt.';
            return;
        }

        const totalMax = criteria.reduce((sum, item) => sum + item.maxScore, 0);

        if (Math.abs(totalMax - 100) > 0.001) {
            elements.formMessage.textContent =
                `Tổng điểm tối đa hiện tại là ${totalMax}. Tổng phải bằng 100 điểm.`;
            return;
        }

        const payload = {
            studentId: elements.studentId.value,
            semesterId: elements.semesterId.value,
            criteria,
            generalComment: elements.generalComment.value.trim()
        };

        try {
            elements.saveButton.disabled = true;
            elements.saveButton.textContent = 'Đang lưu...';

            if (editingId) {
                await apiRequest(`/conduct-scores/${editingId}`, {
                    method: 'PUT',
                    body: JSON.stringify(payload)
                });
            } else {
                await apiRequest('/conduct-scores', {
                    method: 'POST',
                    body: JSON.stringify(payload)
                });
            }

            closeModal();
            await Promise.all([loadScores(), loadStatistics()]);
        } catch (error) {
            elements.formMessage.textContent = error.message;
        } finally {
            elements.saveButton.disabled = false;
            elements.saveButton.textContent = editingId ? 'Cập nhật' : 'Lưu bảng điểm';
        }
    }

    async function changeStatus(id, status) {
        const messages = {
            Submitted: 'Gửi bảng điểm này để chờ phê duyệt?',
            Approved: 'Xác nhận phê duyệt bảng điểm này?',
            Rejected: 'Xác nhận từ chối bảng điểm này?'
        };

        if (!confirm(messages[status] || 'Xác nhận thay đổi trạng thái?')) return;

        try {
            await apiRequest(`/conduct-scores/${id}/status`, {
                method: 'PATCH',
                body: JSON.stringify({ status })
            });

            await Promise.all([loadScores(), loadStatistics()]);
        } catch (error) {
            alert(error.message);
        }
    }

    async function deleteConductScore(id) {
        if (!confirm('Bạn có chắc chắn muốn xóa bảng điểm rèn luyện này?')) return;

        try {
            await apiRequest(`/conduct-scores/${id}`, {
                method: 'DELETE'
            });

            await Promise.all([loadScores(), loadStatistics()]);
        } catch (error) {
            alert(error.message);
        }
    }

    async function handleTableAction(event) {
        const button = event.target.closest('button[data-action]');
        if (!button) return;

        const { action, id } = button.dataset;

        if (action === 'edit') {
            await openEditModal(id);
        } else if (action === 'delete') {
            await deleteConductScore(id);
        } else if (action === 'submit') {
            await changeStatus(id, 'Submitted');
        } else if (action === 'approve') {
            await changeStatus(id, 'Approved');
        } else if (action === 'reject') {
            await changeStatus(id, 'Rejected');
        }
    }

    function bindEvents() {
        elements.addButton.addEventListener('click', openCreateModal);
        elements.refreshButton.addEventListener('click', () => {
            loadScores();
            loadStatistics();
        });

        elements.filterButton.addEventListener('click', () => {
            currentPage = 1;
            loadScores();
        });

        elements.previousButton.addEventListener('click', () => {
            if (currentPage > 1) {
                currentPage--;
                loadScores();
            }
        });

        elements.nextButton.addEventListener('click', () => {
            if (currentPage < totalPages) {
                currentPage++;
                loadScores();
            }
        });

        elements.closeModalButton.addEventListener('click', closeModal);
        elements.cancelModalButton.addEventListener('click', closeModal);
        elements.addCriterionButton.addEventListener('click', () => addCriterion());
        elements.form.addEventListener('submit', saveConductScore);
        elements.tableBody.addEventListener('click', handleTableAction);

        elements.modal.addEventListener('click', event => {
            if (event.target === elements.modal) closeModal();
        });

        document.addEventListener('keydown', event => {
            if (event.key === 'Escape') closeModal();
        });
    }

    async function initialize() {
        if (!token) {
            alert('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
            window.location.href = '/login.html';
            return;
        }

        try {
            const userResult = await apiRequest('/auth/me');
            const user = userResult.data || userResult.user || {};

            if (user.role !== 'Admin') {
                alert('Bạn không có quyền truy cập chức năng này.');
                window.location.href = '/dashboard.html';
                return;
            }

            bindEvents();
            await loadReferences();
            await Promise.all([loadScores(), loadStatistics()]);
        } catch (error) {
            console.error(error);
            alert(`Không thể khởi tạo trang: ${error.message}`);
        }
    }

    initialize();
})();
