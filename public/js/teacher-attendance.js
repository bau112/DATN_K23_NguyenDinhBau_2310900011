
(function () {
    'use strict';

    const API_URL = '/api/attendance';
    const PAGE_LIMIT = 10;

    let currentPage = 1;
    let totalPages = 1;
    let currentRecords = [];
    let students = [];
    let courses = [];
    let enrollments = [];

    const $ = id => document.getElementById(id);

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
        pageInfo: $('pageInfo'),
        previousButton: $('previousButton'),
        nextButton: $('nextButton'),
        addAttendanceButton: $('addAttendanceButton'),
        attendanceModal: $('attendanceModal'),
        modalOverlay: $('modalOverlay'),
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

    function getArray(result) {
        if (Array.isArray(result.data)) return result.data;
        if (Array.isArray(result.data?.data)) return result.data.data;
        return [];
    }

    function showMessage(message, type = 'error') {
        elements.message.textContent = message;
        elements.message.className = `message ${message ? type : ''}`;
    }

    function showFormMessage(message, type = 'error') {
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

        return Number.isNaN(date.getTime())
            ? '—'
            : date.toLocaleDateString('vi-VN');
    }

    function formatDateTime(value) {
        if (!value) return '—';

        const date = new Date(value);

        return Number.isNaN(date.getTime())
            ? '—'
            : date.toLocaleString('vi-VN');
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

        return [
            course.courseCode,
            course.subjectId?.subjectName,
            course.semesterId?.semesterName
        ].filter(Boolean).join(' - ');
    }

    function attendanceLabel(status) {
        return {
            Present: 'Có mặt',
            Absent: 'Vắng mặt',
            Late: 'Đi muộn',
            Excused: 'Có phép'
        }[status] || status || '—';
    }

    function recognitionLabel(status) {
        return {
            Recognized: 'Đã nhận diện',
            NotRecognized: 'Chưa nhận diện',
            Pending: 'Đang chờ'
        }[status] || status || '—';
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

    function getId(value) {
        if (!value) return '';
        return typeof value === 'object' ? value._id : value;
    }

    async function loadReferences() {
        const results = await Promise.all([
            apiRequest('/api/course-offerings?page=1&limit=100'),
            apiRequest('/api/enrollments?page=1&limit=100')
        ]);

        courses = getArray(results[0]);
        enrollments = getArray(results[1]);

        const courseIds = new Set(courses.map(course => course._id));

        enrollments = enrollments.filter(enrollment =>
            courseIds.has(getId(enrollment.courseOfferingId)) &&
            enrollment.status === 'Enrolled' &&
            enrollment.studentId
        );

        const studentMap = new Map();

        enrollments.forEach(enrollment => {
            const student = enrollment.studentId;
            const studentId = getId(student);

            if (studentId && !studentMap.has(studentId)) {
                studentMap.set(studentId, student);
            }
        });

        students = Array.from(studentMap.values());

        renderCourseOptions();
        renderStudentFilter();
        renderStudentFormOptions();
    }

    function renderCourseOptions() {
        const options = courses.map(course => `
            <option value="${escapeHTML(course._id)}">
                ${escapeHTML(course.courseCode || '')}
                - ${escapeHTML(course.subjectId?.subjectName || '')}
                ${course.classId?.className
                    ? '- ' + escapeHTML(course.classId.className)
                    : ''}
            </option>
        `).join('');

        elements.courseFilter.innerHTML =
            '<option value="">Tất cả học phần</option>' + options;

        elements.courseOfferingId.innerHTML =
            '<option value="">Chọn học phần</option>' + options;
    }

    function renderStudentFilter() {
        const options = students.map(student => `
            <option value="${escapeHTML(student._id)}">
                ${escapeHTML(student.studentCode || '')}
                - ${escapeHTML(student.fullName || '')}
            </option>
        `).join('');

        elements.studentFilter.innerHTML =
            '<option value="">Tất cả sinh viên</option>' + options;
    }

    function getStudentsByCourse(courseId) {
        const selectedEnrollments = enrollments.filter(enrollment =>
            getId(enrollment.courseOfferingId) === courseId
        );

        const uniqueStudents = new Map();

        selectedEnrollments.forEach(enrollment => {
            const student = enrollment.studentId;
            const studentId = getId(student);

            if (studentId) {
                uniqueStudents.set(studentId, student);
            }
        });

        return Array.from(uniqueStudents.values());
    }

    function renderStudentFormOptions(selectedStudentId = '') {
        const courseId = elements.courseOfferingId.value;
        const availableStudents = courseId
            ? getStudentsByCourse(courseId)
            : [];

        elements.studentId.innerHTML =
            '<option value="">Chọn sinh viên</option>' +
            availableStudents.map(student => `
                <option value="${escapeHTML(student._id)}">
                    ${escapeHTML(student.studentCode || '')}
                    - ${escapeHTML(student.fullName || '')}
                </option>
            `).join('');

        if (selectedStudentId) {
            elements.studentId.value = selectedStudentId;
        }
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
                    <td colspan="10" class="loading-cell">Đang tải dữ liệu...</td>
                </tr>
            `;

            const query = getFilters();
            const separator = query ? '&' : '?';

            const result = await apiRequest(
                `${API_URL}?${query}${separator}page=${currentPage}&limit=${PAGE_LIMIT}`
            );

            currentRecords = getArray(result);
            totalPages = result.totalPages || 1;

            renderAttendances();
            updatePagination(result.total || 0);
        } catch (error) {
            elements.attendanceTableBody.innerHTML = `
                <tr>
                    <td colspan="10" class="loading-cell">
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
                    <td colspan="10" class="loading-cell">
                        Chưa có dữ liệu điểm danh.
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
                    <td>${formatDateTime(record.checkInTime)}</td>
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
                        <button type="button"
                            class="edit-button"
                            data-action="edit"
                            data-id="${escapeHTML(record._id)}">
                            Sửa
                        </button>
                    </td>
                </tr>
            `;
        }).join('');
    }

    function updatePagination(total) {
        elements.totalText.textContent = `Tổng: ${total} bản ghi`;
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

            elements.presentAttendances.textContent = results[0].total || 0;
            elements.absentAttendances.textContent = results[1].total || 0;
            elements.lateAttendances.textContent = results[2].total || 0;

            const params = new URLSearchParams(getFilters());
            params.set('page', '1');
            params.set('limit', '1');

            const totalResult = await apiRequest(
                `${API_URL}?${params.toString()}`
            );

            elements.totalAttendances.textContent = totalResult.total || 0;
        } catch (error) {
            console.error('Không thể tải thống kê điểm danh:', error);
        }
    }

    function openModal(record = null) {
        elements.attendanceForm.reset();
        elements.attendanceId.value = '';
        showFormMessage('');

        elements.courseOfferingId.disabled = false;
        elements.studentId.disabled = false;

        if (record) {
            elements.modalTitle.textContent = 'Cập nhật điểm danh';
            elements.attendanceId.value = record._id;

            const courseId = getId(record.courseOfferingId);
            const studentId = getId(record.studentId);

            elements.courseOfferingId.value = courseId;
            renderStudentFormOptions(studentId);

            elements.courseOfferingId.disabled = true;
            elements.studentId.disabled = true;

            elements.sessionDate.value = record.sessionDate
                ? new Date(record.sessionDate).toISOString().slice(0, 10)
                : '';

            elements.sessionNumber.value = record.sessionNumber || 1;

            elements.checkInTime.value = record.checkInTime
                ? new Date(record.checkInTime).toISOString().slice(0, 16)
                : '';

            elements.attendanceStatus.value = record.attendanceStatus || 'Absent';
            elements.recognitionStatus.value = record.recognitionStatus || 'Pending';
            elements.method.value = record.method || 'Manual';
        } else {
            elements.modalTitle.textContent = 'Tạo bản ghi điểm danh';
            elements.courseOfferingId.value = '';
            renderStudentFormOptions();

            elements.attendanceStatus.value = 'Present';
            elements.recognitionStatus.value = 'Pending';
            elements.method.value = 'Manual';
            elements.sessionNumber.value = 1;
            elements.sessionDate.value = new Date().toLocaleDateString('en-CA');
        }

        elements.attendanceModal.classList.add('active');
    }

    function closeModal() {
        elements.attendanceModal.classList.remove('active');
        elements.attendanceForm.reset();
        elements.courseOfferingId.disabled = false;
        elements.studentId.disabled = false;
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

            if (!id && (!data.studentId || !data.courseOfferingId)) {
                throw new Error('Vui lòng chọn học phần và sinh viên.');
            }

            await apiRequest(url, {
                method,
                body: JSON.stringify(data)
            });

            closeModal();

            showMessage(
                id ? 'Cập nhật điểm danh thành công.' : 'Tạo bản ghi điểm danh thành công.',
                'success'
            );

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

        elements.courseOfferingId.addEventListener('change', () => {
            renderStudentFormOptions();
        });

        elements.cancelButton.addEventListener('click', closeModal);
        elements.closeModalButton.addEventListener('click', closeModal);
        elements.modalOverlay.addEventListener('click', closeModal);

        elements.attendanceForm.addEventListener('submit', saveAttendance);

        elements.attendanceTableBody.addEventListener('click', event => {
            const button = event.target.closest('button[data-action]');

            if (!button) return;

            const record = currentRecords.find(
                item => item._id === button.dataset.id
            );

            if (button.dataset.action === 'edit' && record) {
                openModal(record);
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

            const userResult = await apiRequest('/api/auth/me');
            const user = userResult.data?.user || userResult.data;

            if (user?.role && user.role !== 'Teacher') {
                window.location.replace('/dashboard.html');
                return;
            }

            await loadReferences();

            await Promise.all([
                loadAttendances(),
                loadStatistics()
            ]);
        } catch (error) {
            showMessage(error.message);
            console.error('Lỗi khởi tạo điểm danh giảng viên:', error);
        }
    }

    initialize();
})();
