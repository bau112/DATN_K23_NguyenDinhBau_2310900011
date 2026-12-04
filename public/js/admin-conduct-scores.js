
'use strict';

const API_URL = '/api';
const token = localStorage.getItem('token');

const PRESET_CRITERIA = [
    {
        category: 'Ý thức học tập',
        criterion: 'Tham gia học tập đầy đủ',
        maxScore: 2
    },
    {
        category: 'Chấp hành nội quy',
        criterion: 'Thực hiện nội quy nhà trường',
        maxScore: 2
    },
    {
        category: 'Hoạt động phong trào',
        criterion: 'Tham gia hoạt động đoàn thể',
        maxScore: 2
    },
    {
        category: 'Ý thức cộng đồng',
        criterion: 'Tham gia hoạt động tình nguyện',
        maxScore: 2
    },
    {
        category: 'Phẩm chất và trách nhiệm',
        criterion: 'Tinh thần trách nhiệm và đạo đức',
        maxScore: 2
    }
];

let currentPage = 1;
let totalPages = 1;
let editingId = null;
let students = [];
let semesters = [];

function escapeHTML(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    })[char]);
}

async function apiRequest(url, options = {}) {
    const response = await fetch(`${API_URL}${url}`, {
        ...options,
        headers: {
            Authorization: `Bearer ${token}`,
            ...(options.body ? { 'Content-Type': 'application/json' } : {}),
            ...options.headers
        }
    });

    let result;

    try {
        result = await response.json();
    } catch {
        throw new Error('Máy chủ trả về dữ liệu không hợp lệ.');
    }

    if (response.status === 401) {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        window.location.replace('/login.html');
        throw new Error('Phiên đăng nhập đã hết hạn.');
    }

    if (!response.ok || result.success === false) {
        throw new Error(result.message || 'Không thể thực hiện yêu cầu.');
    }

    return result;
}

function getArray(result) {
    if (Array.isArray(result?.data)) return result.data;
    if (Array.isArray(result?.data?.data)) return result.data.data;
    if (Array.isArray(result?.students)) return result.students;
    if (Array.isArray(result?.semesters)) return result.semesters;
    return [];
}

function setText(id, value) {
    const element = document.getElementById(id);
    if (element) element.textContent = value;
}

function getClassification(score) {
    if (score >= 9) return 'Xuất sắc';
    if (score >= 8) return 'Tốt';
    if (score >= 6.5) return 'Khá';
    if (score >= 5) return 'Trung bình';
    if (score >= 3.5) return 'Yếu';
    return 'Kém';
}

function getStatusName(status) {
    const names = {
        Draft: 'Bản nháp',
        Submitted: 'Chờ duyệt',
        Approved: 'Đã phê duyệt',
        Rejected: 'Từ chối'
    };

    return names[status] || status || '—';
}

function getStatusClass(status) {
    const classes = {
        Draft: 'status-draft',
        Submitted: 'status-submitted',
        Approved: 'status-approved',
        Rejected: 'status-rejected'
    };

    return classes[status] || '';
}

function getStudentName(student) {
    return student?.fullName || student?.studentName || 'Chưa cập nhật';
}

function getStudentCode(student) {
    return student?.studentCode || student?.studentCodeId || '—';
}

function showMessage(message, type = 'error') {
    const element = document.getElementById('formMessage');

    if (!element) {
        alert(message);
        return;
    }

    element.textContent = message;
    element.className = `form-message ${type}`;
    element.style.display = 'block';
}

function clearMessage() {
    const element = document.getElementById('formMessage');

    if (!element) return;

    element.textContent = '';
    element.className = 'form-message';
    element.style.display = 'none';
}

function renderPresetCriteria(scores = []) {
    const container = document.getElementById('criterionList');

    if (!container) return;

    container.innerHTML = PRESET_CRITERIA.map((item, index) => {
        const score = Number(scores[index]?.score ?? 0);

        return `
            <div class="criterion-row" data-index="${index}">
                <div class="criterion-information">
                    <strong>${escapeHTML(item.category)}</strong>
                    <span>${escapeHTML(item.criterion)}</span>
                </div>

                <div class="criterion-max">
                    <span>Điểm tối đa</span>
                    <strong>${item.maxScore.toFixed(1)}</strong>
                </div>

                <div class="criterion-score">
                    <label for="criterionScore${index}">Điểm đạt được</label>
                    <input
                        type="number"
                        id="criterionScore${index}"
                        class="criterion-score-input"
                        min="0"
                        max="${item.maxScore}"
                        step="0.1"
                        value="${Number.isFinite(score) ? score : 0}"
                        required
                    >
                </div>
            </div>
        `;
    }).join('');

    container.querySelectorAll('.criterion-score-input').forEach(input => {
        input.addEventListener('input', calculatePreview);

        input.addEventListener('change', () => {
            let value = Number(input.value);
            const index = Number(input.closest('.criterion-row').dataset.index);
            const maxScore = PRESET_CRITERIA[index].maxScore;

            if (!Number.isFinite(value)) value = 0;

            value = Math.max(0, Math.min(maxScore, value));
            input.value = value;

            calculatePreview();
        });
    });

    const addButton = document.getElementById('addCriterionButton');
    if (addButton) addButton.style.display = 'none';

    calculatePreview();
}

function getEnteredCriteria() {
    return PRESET_CRITERIA.map((item, index) => {
        const input = document.getElementById(`criterionScore${index}`);
        const score = Number(input?.value ?? 0);

        return {
            category: item.category,
            criterion: item.criterion,
            maxScore: item.maxScore,
            score,
            note: ''
        };
    });
}

function calculatePreview() {
    const criteria = getEnteredCriteria();

    const total = criteria.reduce((sum, item) => {
        return sum + (Number.isFinite(item.score) ? item.score : 0);
    }, 0);

    const totalElement = document.getElementById('totalMaxScore');
    const scoreElement = document.getElementById('previewScore');
    const classificationElement = document.getElementById('previewClassification');

    if (totalElement) totalElement.textContent = '10 / 10';
    if (scoreElement) scoreElement.textContent = `${total.toFixed(1)} / 10`;

    if (classificationElement) {
        classificationElement.textContent = getClassification(total);
    }

    return total;
}

function fillSelect(elementId, items, placeholder, valueField, labelFunction) {
    const select = document.getElementById(elementId);

    if (!select) return;

    const currentValue = select.value;

    select.innerHTML = `<option value="">${escapeHTML(placeholder)}</option>` +
        items.map(item => `
            <option value="${escapeHTML(item[valueField])}">
                ${escapeHTML(labelFunction(item))}
            </option>
        `).join('');

    if (currentValue) select.value = currentValue;
}

async function loadStudents() {
    const result = await apiRequest('/students?page=1&limit=100');
    students = getArray(result);

    fillSelect(
        'studentFilter',
        students,
        'Tất cả sinh viên',
        '_id',
        student => `${getStudentCode(student)} - ${getStudentName(student)}`
    );

    fillSelect(
        'studentId',
        students,
        'Chọn sinh viên',
        '_id',
        student => `${getStudentCode(student)} - ${getStudentName(student)}`
    );
}

async function loadSemesters() {
    const result = await apiRequest('/semesters?page=1&limit=100');
    semesters = getArray(result);

    fillSelect(
        'semesterFilter',
        semesters,
        'Tất cả học kỳ',
        '_id',
        semester => semester.semesterName || semester.semesterCode || 'Học kỳ'
    );

    fillSelect(
        'semesterId',
        semesters,
        'Chọn học kỳ',
        '_id',
        semester => semester.semesterName || semester.semesterCode || 'Học kỳ'
    );
}

function getFilterParams() {
    const params = new URLSearchParams();

    const studentId = document.getElementById('studentFilter')?.value;
    const semesterId = document.getElementById('semesterFilter')?.value;
    const status = document.getElementById('statusFilter')?.value;

    if (studentId) params.set('studentId', studentId);
    if (semesterId) params.set('semesterId', semesterId);
    if (status) params.set('status', status);

    params.set('page', currentPage);
    params.set('limit', 10);

    return params.toString();
}

async function loadStatistics() {
    const [all, approved, submitted] = await Promise.all([
        apiRequest('/conduct-scores?limit=1'),
        apiRequest('/conduct-scores?status=Approved&limit=1'),
        apiRequest('/conduct-scores?status=Submitted&limit=1')
    ]);

    const allCount = Number(all.total ?? getArray(all).length);
    const approvedCount = Number(approved.total ?? getArray(approved).length);
    const submittedCount = Number(submitted.total ?? getArray(submitted).length);

    setText('totalScores', allCount);
    setText('approvedScores', approvedCount);
    setText('submittedScores', submittedCount);
    setText('otherScores', Math.max(0, allCount - approvedCount - submittedCount));
}

function renderPagination(result = {}) {
    totalPages = Math.max(
        1,
        Number(result.totalPages || result.pagination?.totalPages || 1)
    );

    const info = document.getElementById('paginationInfo');
    const previousButton = document.getElementById('previousPageButton');
    const nextButton = document.getElementById('nextPageButton');

    if (info) {
        info.textContent = `Trang ${currentPage} / ${totalPages}`;
    }

    if (previousButton) {
        previousButton.disabled = currentPage <= 1;
    }

    if (nextButton) {
        nextButton.disabled = currentPage >= totalPages;
    }
}

async function loadConductScores() {
    const tbody = document.getElementById('conductScoreTableBody');

    if (!tbody) return;

    tbody.innerHTML = `
        <tr>
            <td colspan="8" class="loading-cell">Đang tải dữ liệu...</td>
        </tr>
    `;

    try {
        const result = await apiRequest(`/conduct-scores?${getFilterParams()}`);
        const records = getArray(result);

        renderPagination(result);

        if (records.length === 0) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="8" class="empty-cell">
                        Chưa có dữ liệu điểm rèn luyện.
                    </td>
                </tr>
            `;
            return;
        }

        tbody.innerHTML = records.map((item, index) => {
            const student = item.studentId || {};
            const semester = item.semesterId || {};

            const studentCode = getStudentCode(student);
            const studentName = getStudentName(student);
            const semesterName = semester.semesterName || semester.semesterCode || '—';
            const score = Number(item.totalScore || 0);

            let actions = `
                <button class="action-button view-button" data-action="view" data-id="${escapeHTML(item._id)}">
                    Chi tiết
                </button>
                <button class="action-button delete-button" data-action="delete" data-id="${escapeHTML(item._id)}">
                    Xóa
                </button>
            `;

            if (item.status !== 'Approved') {
                actions = `
                    <button class="action-button edit-button" data-action="edit" data-id="${escapeHTML(item._id)}">
                        Sửa
                    </button>
                    ${actions}
                `;
            }

            if (item.status === 'Submitted') {
                actions += `
                    <button class="action-button approve-button" data-action="approve" data-id="${escapeHTML(item._id)}">
                        Duyệt
                    </button>
                    <button class="action-button reject-button" data-action="reject" data-id="${escapeHTML(item._id)}">
                        Từ chối
                    </button>
                `;
            } else if (item.status === 'Draft' || item.status === 'Rejected') {
                actions += `
                    <button class="action-button submit-button" data-action="submit" data-id="${escapeHTML(item._id)}">
                        Gửi duyệt
                    </button>
                `;
            }

            return `
                <tr>
                    <td>${(currentPage - 1) * 10 + index + 1}</td>
                    <td>${escapeHTML(studentCode)}</td>
                    <td>${escapeHTML(studentName)}</td>
                    <td>${escapeHTML(semesterName)}</td>
                    <td><strong>${score.toFixed(1)} / 10</strong></td>
                    <td>${escapeHTML(item.classification || getClassification(score))}</td>
                    <td>
                        <span class="status-badge ${getStatusClass(item.status)}">
                            ${escapeHTML(getStatusName(item.status))}
                        </span>
                    </td>
                    <td class="action-cell">${actions}</td>
                </tr>
            `;
        }).join('');
    } catch (error) {
        tbody.innerHTML = `
            <tr>
                <td colspan="8" class="empty-cell">${escapeHTML(error.message)}</td>
            </tr>
        `;
    }
}

function openModal() {
    const modal = document.getElementById('conductScoreModal');
    if (modal) modal.style.display = 'flex';
}

function closeModal() {
    const modal = document.getElementById('conductScoreModal');
    if (modal) modal.style.display = 'none';

    editingId = null;
    clearMessage();
}

function resetForm() {
    const form = document.getElementById('conductScoreForm');

    if (form) form.reset();

    const studentSelect = document.getElementById('studentId');
    const semesterSelect = document.getElementById('semesterId');
    const comment = document.getElementById('generalComment');
    const saveButton = document.getElementById('saveButton');

    if (studentSelect) studentSelect.disabled = false;
    if (semesterSelect) semesterSelect.disabled = false;
    if (comment) comment.disabled = false;
    if (saveButton) saveButton.style.display = '';

    renderPresetCriteria();
    clearMessage();
}

function openCreateModal() {
    editingId = null;
    resetForm();

    setText('modalTitle', 'Tạo bảng điểm rèn luyện');

    const saveButton = document.getElementById('saveButton');
    if (saveButton) saveButton.textContent = 'Lưu bảng điểm';

    openModal();
}

async function openEditModal(id, readOnly = false) {
    try {
        const result = await apiRequest(`/conduct-scores/${id}`);
        const item = result.data;

        if (!item) throw new Error('Không tìm thấy bảng điểm.');

        editingId = id;
        resetForm();

        setText(
            'modalTitle',
            readOnly ? 'Chi tiết bảng điểm rèn luyện' : 'Cập nhật bảng điểm rèn luyện'
        );

        document.getElementById('studentId').value =
            item.studentId?._id || item.studentId || '';

        document.getElementById('semesterId').value =
            item.semesterId?._id || item.semesterId || '';

        document.getElementById('generalComment').value = item.generalComment || '';

        const scores = PRESET_CRITERIA.map((preset, index) => {
            const existing = (item.criteria || []).find(criterion =>
                criterion.category === preset.category
            );

            return {
                score: existing?.score ?? item.criteria?.[index]?.score ?? 0
            };
        });

        renderPresetCriteria(scores);

        const disabled = readOnly || item.status === 'Approved';

        document.getElementById('studentId').disabled = disabled;
        document.getElementById('semesterId').disabled = disabled;
        document.getElementById('generalComment').disabled = disabled;

        document.querySelectorAll('.criterion-score-input').forEach(input => {
            input.disabled = disabled;
        });

        const saveButton = document.getElementById('saveButton');
        if (saveButton) {
            saveButton.style.display = disabled ? 'none' : '';
            saveButton.textContent = 'Lưu thay đổi';
        }

        openModal();
    } catch (error) {
        alert(error.message);
    }
}

async function saveConductScore(event) {
    event.preventDefault();
    clearMessage();

    const studentId = document.getElementById('studentId').value;
    const semesterId = document.getElementById('semesterId').value;
    const criteria = getEnteredCriteria();
    const generalComment = document.getElementById('generalComment').value.trim();

    if (!studentId || !semesterId) {
        showMessage('Vui lòng chọn sinh viên và học kỳ.');
        return;
    }

    const invalid = criteria.some(item =>
        !Number.isFinite(item.score) ||
        item.score < 0 ||
        item.score > item.maxScore
    );

    if (invalid) {
        showMessage('Mỗi tiêu chí chỉ được nhập từ 0 đến 2 điểm.');
        return;
    }

    const maxTotal = criteria.reduce((sum, item) => sum + item.maxScore, 0);

    if (Math.abs(maxTotal - 10) > 0.01) {
        showMessage('Tổng điểm tối đa của các tiêu chí phải bằng 10.');
        return;
    }

    const totalScore = criteria.reduce((sum, item) => sum + item.score, 0);

    if (totalScore > 10) {
        showMessage('Tổng điểm không được vượt quá 10.');
        return;
    }

    const payload = {
        studentId,
        semesterId,
        criteria,
        generalComment
    };

    const saveButton = document.getElementById('saveButton');

    try {
        if (saveButton) {
            saveButton.disabled = true;
            saveButton.textContent = 'Đang lưu...';
        }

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
        await refreshPage();
    } catch (error) {
        showMessage(error.message);
    } finally {
        if (saveButton) {
            saveButton.disabled = false;
            saveButton.textContent = editingId ? 'Lưu thay đổi' : 'Lưu bảng điểm';
        }
    }
}

async function changeStatus(id, status) {
    const messages = {
        Submitted: 'Gửi bảng điểm này để chờ duyệt?',
        Approved: 'Bạn có chắc chắn muốn phê duyệt bảng điểm này?',
        Rejected: 'Bạn có chắc chắn muốn từ chối bảng điểm này?'
    };

    if (!confirm(messages[status] || 'Xác nhận thay đổi trạng thái?')) return;

    try {
        await apiRequest(`/conduct-scores/${id}/status`, {
            method: 'PATCH',
            body: JSON.stringify({ status })
        });

        await refreshPage();
    } catch (error) {
        alert(error.message);
    }
}

async function deleteConductScore(id) {
    if (!confirm('Bạn có chắc chắn muốn xóa bảng điểm này không?')) return;

    try {
        await apiRequest(`/conduct-scores/${id}`, {
            method: 'DELETE'
        });

        await refreshPage();
    } catch (error) {
        alert(error.message);
    }
}

async function refreshPage() {
    await Promise.all([
        loadConductScores(),
        loadStatistics()
    ]);
}

function setupEvents() {
    document.getElementById('conductScoreForm')?.addEventListener(
        'submit',
        saveConductScore
    );

    document.getElementById('filterButton')?.addEventListener('click', () => {
        currentPage = 1;
        loadConductScores();
    });

    document.getElementById('resetFilterButton')?.addEventListener('click', () => {
        document.getElementById('studentFilter').value = '';
        document.getElementById('semesterFilter').value = '';
        document.getElementById('statusFilter').value = '';
        currentPage = 1;
        refreshPage();
    });

    document.getElementById('refreshButton')?.addEventListener('click', refreshPage);

    document.getElementById('closeModalButton')?.addEventListener('click', closeModal);
    document.getElementById('cancelModalButton')?.addEventListener('click', closeModal);

    document.getElementById('addConductScoreButton')?.addEventListener(
        'click',
        openCreateModal
    );

    document.getElementById('conductScoreTableBody')?.addEventListener('click', event => {
        const button = event.target.closest('[data-action]');
        if (!button) return;

        const id = button.dataset.id;
        const action = button.dataset.action;

        if (action === 'edit') openEditModal(id);
        if (action === 'view') openEditModal(id, true);
        if (action === 'delete') deleteConductScore(id);
        if (action === 'submit') changeStatus(id, 'Submitted');
        if (action === 'approve') changeStatus(id, 'Approved');
        if (action === 'reject') changeStatus(id, 'Rejected');
    });

    document.getElementById('previousPageButton')?.addEventListener('click', () => {
        if (currentPage > 1) {
            currentPage--;
            loadConductScores();
        }
    });

    document.getElementById('nextPageButton')?.addEventListener('click', () => {
        if (currentPage < totalPages) {
            currentPage++;
            loadConductScores();
        }
    });

    document.getElementById('conductScoreModal')?.addEventListener('click', event => {
        if (event.target.id === 'conductScoreModal') {
            closeModal();
        }
    });
}

async function initialize() {
    if (!token) {
        window.location.replace('/login.html');
        return;
    }

    try {
        const result = await apiRequest('/auth/me');

        if (result.data?.role !== 'Admin') {
            window.location.replace('/dashboard.html');
            return;
        }

        setupEvents();

        await Promise.all([
            loadStudents(),
            loadSemesters()
        ]);

        renderPresetCriteria();
        await refreshPage();
    } catch (error) {
        console.error('Lỗi khởi tạo quản lý điểm rèn luyện:', error);
        alert(error.message);
    }
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initialize);
} else {
    initialize();
}
