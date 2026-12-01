
(function () {
    'use strict';

    const API_URL = '/api/attendance';
    const PAGE_LIMIT = 10;

    let currentPage = 1;
    let totalPages = 1;
    let currentRecords = [];
    let students = [];
    let courses = [];

    const $ = (id) => document.getElementById(id);

    const elements = {
        message: $('message'),
        totalAttendances: $('totalAttendances'),
        presentAttendances: $('presentAttendances'),
        absentAttendances: $('absentAttendances'),
        lateAttendances: $('lateAttendances'),
        studentFilter: $('studentFilter'),
        courseFilter: $('courseFilter'),
        attendanceStatusFilter: $('attendanceStatusFilter'),
        recognitionStatusFilter: $('recognitionStatusFilter'),
        sessionNumberFilter: $('sessionNumberFilter'),
        searchButton: $('searchButton'),
        resetButton: $('resetButton'),
        attendanceTableBody: $('attendanceTableBody'),
        totalText: $('totalText'),
        previousButton: $('previousButton'),
        nextButton: $('nextButton'),
        pageInfo: $('pageInfo'),
        addAttendanceButton: $('addAttendanceButton'),
        attendanceModal: $('attendanceModal'),
        modalTitle: $('modalTitle'),
        attendanceForm: $('attendanceForm'),
        attendanceId: $('attendanceId'),
        studentId: $('studentId'),
        courseOfferingId: $('courseOfferingId'),
        sessionDate: $('sessionDate'),
        sessionNumber: $('sessionNumber'),
        checkInTime: $('checkInTime'),
        attendanceStatus: $('attendanceStatus'),
        recognitionStatus: $('recognitionStatus'),
        method: $('method'),
        formMessage: $('formMessage'),
        saveAttendanceButton: $('saveAttendanceButton'),
        cancelButton: $('cancelButton'),
        closeModalButton: $('closeModalButton')
    };

    function getToken() {
        return localStorage.getItem('token');
    }

    async function apiRequest(url, options = {}) {
        const token = getToken();

        if (!token) {
            window.location.replace('/login.html');
            throw new Error('Bạn chưa đăng nhập.');
        }

        const response = await fetch(url, {
            ...options,
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
                ...options.headers
            }
        });

        const result = await response.json().catch(() => ({}));

        if (response.status === 401) {
            localStorage.removeItem('token');
            localStorage.removeItem('user');
            window.location.replace('/login.html');
            throw new Error('Phiên đăng nhập đã hết hạn.');
        }

        if (!response.ok || result.success === false) {
            throw new Error(result.message || 'Có lỗi xảy ra khi xử lý dữ liệu.');
        }

        return result;
    }

    function showMessage(message, type = 'error') {
        if (!elements.message) return;

        elements.message.textContent = message;
        elements.message.className = `message ${message ? type : ''}`;
    }

    function showFormMessage(message, type = 'error') {
        if (!elements.formMessage) return;

        elements.formMessage.textContent = message;
        elements.formMessage.className = `form-message ${message ? type : ''}`;
    }

    function escapeHTML(value) {
        return String(value ?? '').replace(/[&<>"']/g, char => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#39;'
        })[char]);
    }

    function formatDate(value) {
        if (!value) return '—';

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) return '—';

        return date.toLocaleDateString('vi-VN');
    }

    function formatDateTime(value) {
        if (!value) return '—';

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) return '—';

        return date.toLocaleString('vi-VN');
    }

    function getStudentName(record) {
        return record.studentId?.fullName || 'Không xác định';
    }

    function getStudentCode(record) {
        return record.studentId?.studentCode || '';
    }

    function getCourseName(record) {
        const course = record.courseOfferingId;

        if (!course) return 'Không xác định';

        const subject = course.subjectId;

        return [
            course.courseCode,
            subject?.subjectName,
            course.semesterId?.semesterName
        ].filter(Boolean).join(' - ') || 'Không xác định';
    }

    function attendanceLabel(status) {
        const labels = {
            Present: 'Có mặt',
            Absent: 'Vắng mặt',
            Late: 'Đi muộn',
            Excused: 'Có phép'
        };

        return labels[status] || status || '—';
    }

    function recognitionLabel(status) {
        const labels = {
            Recognized: 'Đã nhận diện',
            NotRecognized: 'Chưa nhận diện',
            Pending: 'Đang chờ'
        };

        return labels[status] || status || '—';
    }

    function methodLabel(method) {
        return method === 'Manual'
            ? 'Thủ công'
            : method === 'FaceRecognition'
                ? 'Nhận diện khuôn mặt'
                : '—';
    }

    function statusClass(status) {
        return {
            Present: 'success',
            Absent: 'danger',
            Late: 'warning',
            Excused: 'info',
            Recognized: 'success',
            NotRecognized: 'danger',
            Pending: 'warning'
        }[status] || 'secondary';
    }

    async function loadStudents() {
        const result = await apiRequest('/api/students?page=1&limit=100');
        students = result.data || [];

        const options = students.map(student => `
            <option value="${escapeHTML(student._id)}">
                ${escapeHTML(student.studentCode || '')} - ${escapeHTML(student.fullName || '')}
            </option>
        `).join('');

        elements.studentFilter.innerHTML =
            '<option value="">Tất cả sinh viên</option>' + options;

        elements.studentId.innerHTML =
            '<option value="">Chọn sinh viên</option>' + options;
    }

    async function loadCourses() {
        const result = await apiRequest('/api/course-offerings?page=1&limit=100');
        courses = result.data || [];

        const options = courses.map(course => {
            const subjectName = course.subjectId?.subjectName || '';
            const className = course.classId?.className || '';

            return `
                <option value="${escapeHTML(course._id)}">
                    ${escapeHTML(course.courseCode || '')}
                    - ${escapeHTML(subjectName)}
                    ${className ? '- ' + escapeHTML(className) : ''}
                </option>
            `;
        }).join('');

        elements.courseFilter.innerHTML =
            '<option value="">Tất cả học phần</option>' + options;

        elements.courseOfferingId.innerHTML =
            '<option value="">Chọn học phần</option>' + options;
    }

    function getFilters() {
        const params = new URLSearchParams();

        const filters = {
            studentId: elements.studentFilter.value,
            courseOfferingId: elements.courseFilter.value,
            attendanceStatus: elements.attendanceStatusFilter.value,
            recognitionStatus: elements.recognitionStatusFilter.value,
            sessionNumber: elements.sessionNumberFilter.value
        };

        Object.entries(filters).forEach(([key, value]) => {
            if (value) params.set(key, value);
        });

        return params.toString();
    }

    async function loadAttendances() {
        try {
            showMessage('');

            elements.attendanceTableBody.innerHTML = `
                <tr>
                    <td colspan="9" class="loading-cell">Đang tải dữ liệu...</td>
                </tr>
            `;

            const query = getFilters();
            const separator = query ? '&' : '?';

            const result = await apiRequest(
                `${API_URL}?${query}${separator}page=${currentPage}&limit=${PAGE_LIMIT}`
            );

            currentRecords = result.data || [];
            totalPages = result.totalPages || 1;

            renderAttendances();
            updatePagination(result.total || 0);
        } catch (error) {
            elements.attendanceTableBody.innerHTML = `
                <tr>
                    <td colspan="9" class="loading-cell">
                        ${escapeHTML(error.message)}
                    </td>
                </tr>
            `;
            showMessage(error.message);
        }
    }

    function renderAttendances() {
        if (!currentRecords.length) {
            elements.attendanceTableBody.innerHTML = `
                <tr>
                    <td colspan="9" class="loading-cell">
                        Không có dữ liệu điểm danh.
                    </td>
                </tr>
            `;
            return;
        }

        elements.attendanceTableBody.innerHTML = currentRecords.map((record, index) => {
            const rowNumber = (currentPage - 1) * PAGE_LIMIT + index + 1;

            return `
                <tr>
                    <td>${rowNumber}</td>
                    <td>
                        <strong>${escapeHTML(getStudentName(record))}</strong>
                        <small>${escapeHTML(getStudentCode(record))}</small>
                    </td>
                    <td>${escapeHTML(getCourseName(record))}</td>
                    <td>${formatDate(record.sessionDate)}</td>
                    <td>${escapeHTML(record.sessionNumber)}</td>
                    <td>
                        <span class="status-badge ${statusClass(record.attendanceStatus)}">
                            ${attendanceLabel(record.attendanceStatus)}
                        </span>
                    </td>
                    <td>
                        <span class="status-badge ${statusClass(record.recognitionStatus)}">
                            ${recognitionLabel(record.recognitionStatus)}
                        </span>
                    </td>
                    <td>${methodLabel(record.method)}</td>
                    <td>
                        <div class="action-group">
                            <button type="button"
                                class="edit-button"
                                data-action="edit"
                                data-id="${escapeHTML(record._id)}">
                                Sửa
                            </button>
                            <button type="button"
                                class="delete-button"
                                data-action="delete"
                                data-id="${escapeHTML(record._id)}">
                                Xóa
                            </button>
                        </div>
                    </td>
                </tr>
            `;
        }).join('');
    }

    function updatePagination(total) {
        elements.totalText.textContent = `Tổng số: ${total} bản ghi`;
        elements.pageInfo.textContent = `Trang ${currentPage} / ${totalPages}`;

        elements.previousButton.disabled = currentPage <= 1;
        elements.nextButton.disabled = currentPage >= totalPages;
    }

    async function loadStatistics() {
        const statuses = ['Present', 'Absent', 'Late'];

        try {
            const results = await Promise.all(
                statuses.map(status => {
                    const params = new URLSearchParams(getFilters());
                    params.set('attendanceStatus', status);
                    params.set('page', '1');
                    params.set('limit', '1');

                    return apiRequest(`${API_URL}?${params.toString()}`);
                })
            );

            const counts = results.map(result => result.total || 0);

            elements.presentAttendances.textContent = counts[0];
            elements.absentAttendances.textContent = counts[1];
            elements.lateAttendances.textContent = counts[2];

            const params = new URLSearchParams(getFilters());
            params.set('page', '1');
            params.set('limit', '1');

            const totalResult = await apiRequest(`${API_URL}?${params.toString()}`);

            elements.totalAttendances.textContent = totalResult.total || 0;
        } catch (error) {
            console.error('Không thể tải thống kê điểm danh:', error);
        }
    }

    function openModal(record = null) {
        elements.attendanceForm.reset();
        elements.attendanceId.value = '';
        showFormMessage('');

        elements.studentId.disabled = false;
        elements.courseOfferingId.disabled = false;

        if (record) {
            elements.modalTitle.textContent = 'Cập nhật điểm danh';
            elements.attendanceId.value = record._id;

            elements.studentId.value = record.studentId?._id || record.studentId || '';
            elements.courseOfferingId.value =
                record.courseOfferingId?._id || record.courseOfferingId || '';

            elements.sessionDate.value = record.sessionDate
                ? new Date(record.sessionDate).toISOString().slice(0, 10)
                : '';

            elements.sessionNumber.value = record.sessionNumber || '';

            elements.checkInTime.value = record.checkInTime
                ? new Date(record.checkInTime).toISOString().slice(0, 16)
                : '';

            elements.attendanceStatus.value = record.attendanceStatus || 'Absent';
            elements.recognitionStatus.value = record.recognitionStatus || 'Pending';
            elements.method.value = record.method || 'Manual';

            elements.studentId.disabled = true;
            elements.courseOfferingId.disabled = true;
        } else {
            elements.modalTitle.textContent = 'Thêm bản ghi điểm danh';
            elements.attendanceStatus.value = 'Present';
            elements.recognitionStatus.value = 'Pending';
            elements.method.value = 'Manual';
            elements.sessionDate.value = new Date().toISOString().slice(0, 10);
        }

        elements.attendanceModal.classList.add('active');
    }

    function closeModal() {
        elements.attendanceModal.classList.remove('active');
        elements.attendanceForm.reset();
        elements.studentId.disabled = false;
        elements.courseOfferingId.disabled = false;
        showFormMessage('');
    }

    async function saveAttendance(event) {
        event.preventDefault();

        try {
            elements.saveAttendanceButton.disabled = true;
            showFormMessage('');

            const id = elements.attendanceId.value;

            const data = {
                sessionDate: elements.sessionDate.value,
                sessionNumber: Number(elements.sessionNumber.value),
                checkInTime: elements.checkInTime.value || null,
                attendanceStatus: elements.attendanceStatus.value,
                recognitionStatus: elements.recognitionStatus.value,
                method: elements.method.value
            };

            let url = API_URL;
            let method = 'POST';

            if (id) {
                url = `${API_URL}/${id}`;
                method = 'PUT';
            } else {
                data.studentId = elements.studentId.value;
                data.courseOfferingId = elements.courseOfferingId.value;
            }

            await apiRequest(url, {
                method,
                body: JSON.stringify(data)
            });

            closeModal();
            showMessage(id
                ? 'Cập nhật điểm danh thành công.'
                : 'Thêm điểm danh thành công.', 'success');

            await Promise.all([
                loadAttendances(),
                loadStatistics()
            ]);
        } catch (error) {
            showFormMessage(error.message);
        } finally {
            elements.saveAttendanceButton.disabled = false;
        }
    }

    async function deleteAttendance(id) {
        const confirmed = window.confirm(
            'Bạn có chắc chắn muốn xóa bản ghi điểm danh này không?'
        );

        if (!confirmed) return;

        try {
            await apiRequest(`${API_URL}/${id}`, {
                method: 'DELETE'
            });

            showMessage('Xóa bản ghi điểm danh thành công.', 'success');

            await Promise.all([
                loadAttendances(),
                loadStatistics()
            ]);
        } catch (error) {
            showMessage(error.message);
        }
    }

    function bindEvents() {
        elements.searchButton.addEventListener('click', async () => {
            currentPage = 1;
            await Promise.all([
                loadAttendances(),
                loadStatistics()
            ]);
        });

        elements.resetButton.addEventListener('click', async () => {
            elements.studentFilter.value = '';
            elements.courseFilter.value = '';
            elements.attendanceStatusFilter.value = '';
            elements.recognitionStatusFilter.value = '';
            elements.sessionNumberFilter.value = '';

            currentPage = 1;

            await Promise.all([
                loadAttendances(),
                loadStatistics()
            ]);
        });

        elements.previousButton.addEventListener('click', async () => {
            if (currentPage > 1) {
                currentPage--;
                await loadAttendances();
            }
        });

        elements.nextButton.addEventListener('click', async () => {
            if (currentPage < totalPages) {
                currentPage++;
                await loadAttendances();
            }
        });

        elements.addAttendanceButton.addEventListener('click', () => {
            openModal();
        });

        elements.cancelButton.addEventListener('click', closeModal);
        elements.closeModalButton.addEventListener('click', closeModal);

        elements.attendanceForm.addEventListener('submit', saveAttendance);

        elements.attendanceTableBody.addEventListener('click', event => {
            const button = event.target.closest('button[data-action]');

            if (!button) return;

            const id = button.dataset.id;
            const record = currentRecords.find(item => item._id === id);

            if (button.dataset.action === 'edit' && record) {
                openModal(record);
            }

            if (button.dataset.action === 'delete') {
                deleteAttendance(id);
            }
        });

        elements.attendanceModal.addEventListener('click', event => {
            if (event.target === elements.attendanceModal) {
                closeModal();
            }
        });
    }

    async function initialize() {
        try {
            if (!getToken()) {
                window.location.replace('/login.html');
                return;
            }

            bindEvents();

            await Promise.all([
                loadStudents(),
                loadCourses()
            ]);

            await Promise.all([
                loadAttendances(),
                loadStatistics()
            ]);
        } catch (error) {
            showMessage(error.message);
            console.error('Lỗi khởi tạo quản lý điểm danh:', error);
        }
    }

    initialize();
})();
