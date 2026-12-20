
(function () {
    'use strict';

    const API = '/api';
    const token = localStorage.getItem('token');
    const pageSize = 10;

    let allExams = [];
    let allCourses = [];
    let allSemesters = [];
    let currentPage = 1;
    let editingId = null;

    const elements = {
        add: document.getElementById('addExamButton'),
        message: document.getElementById('pageMessage'),
        total: document.getElementById('totalExams'),
        scheduled: document.getElementById('scheduledExams'),
        completed: document.getElementById('completedExams'),
        cancelled: document.getElementById('cancelledExams'),
        keyword: document.getElementById('keyword'),
        semesterFilter: document.getElementById('semesterFilter'),
        periodFilter: document.getElementById('periodFilter'),
        statusFilter: document.getElementById('statusFilter'),
        search: document.getElementById('searchButton'),
        reset: document.getElementById('resetButton'),
        refresh: document.getElementById('refreshButton'),
        resultCount: document.getElementById('resultCount'),
        loading: document.getElementById('loadingState'),
        empty: document.getElementById('emptyState'),
        tableError: document.getElementById('tableError'),
        tableWrapper: document.getElementById('tableWrapper'),
        tableBody: document.getElementById('examTableBody'),
        paginationInfo: document.getElementById('paginationInfo'),
        currentPage: document.getElementById('currentPage'),
        previous: document.getElementById('previousPage'),
        next: document.getElementById('nextPage'),
        modal: document.getElementById('examModal'),
        modalTitle: document.getElementById('modalTitle'),
        closeModal: document.getElementById('closeModalButton'),
        backdrop: document.getElementById('modalBackdrop'),
        cancel: document.getElementById('cancelButton'),
        form: document.getElementById('examForm'),
        formMessage: document.getElementById('formMessage'),
        save: document.getElementById('saveButton'),
        course: document.getElementById('courseOfferingId'),
        courseInfo: document.getElementById('courseInformation'),
        infoSubject: document.getElementById('infoSubject'),
        infoSemester: document.getElementById('infoSemester'),
        infoClass: document.getElementById('infoClass'),
        infoTeacher: document.getElementById('infoTeacher'),
        period: document.getElementById('examPeriod'),
        type: document.getElementById('examType'),
        date: document.getElementById('examDate'),
        room: document.getElementById('room'),
        start: document.getElementById('startTime'),
        end: document.getElementById('endTime'),
        statusGroup: document.getElementById('statusGroup'),
        status: document.getElementById('examStatus'),
        notes: document.getElementById('notes')
    };

    if (!token) {
        window.location.replace('/login.html');
        return;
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

    async function apiRequest(endpoint, options = {}) {
        const response = await fetch(`${API}${endpoint}`, {
            ...options,
            cache: 'no-store',
            headers: {
                Authorization: `Bearer ${token}`,
                ...(options.body ? {
                    'Content-Type': 'application/json'
                } : {}),
                ...(options.headers || {})
            }
        });

        let result;

        try {
            result = await response.json();
        } catch {
            result = {};
        }

        if (response.status === 401 || response.status === 403) {
            localStorage.removeItem('token');
            localStorage.removeItem('user');
            window.location.replace('/login.html');

            throw new Error(
                result.message ||
                'Bạn không có quyền truy cập hoặc phiên đăng nhập đã hết hạn.'
            );
        }

        if (!response.ok || result.success === false) {
            throw new Error(
                result.message || 'Yêu cầu không thành công.'
            );
        }

        return result;
    }

    function extractArray(result) {
        if (Array.isArray(result)) return result;
        if (Array.isArray(result?.data)) return result.data;
        if (Array.isArray(result?.data?.data)) return result.data.data;
        if (Array.isArray(result?.items)) return result.items;
        if (Array.isArray(result?.examSchedules)) return result.examSchedules;
        if (Array.isArray(result?.courseOfferings)) return result.courseOfferings;
        if (Array.isArray(result?.semesters)) return result.semesters;

        return [];
    }

    function getId(value) {
        if (!value) return '';

        return typeof value === 'object'
            ? String(value._id || value.id || '')
            : String(value);
    }

    function getCourse(exam) {
        return exam.courseOfferingId &&
            typeof exam.courseOfferingId === 'object'
            ? exam.courseOfferingId
            : {};
    }

    function getSubject(course) {
        return course.subjectId &&
            typeof course.subjectId === 'object'
            ? course.subjectId
            : {};
    }

    function getSemester(course) {
        return course.semesterId &&
            typeof course.semesterId === 'object'
            ? course.semesterId
            : {};
    }

    function getClass(course) {
        return course.classId &&
            typeof course.classId === 'object'
            ? course.classId
            : {};
    }

    function getTeacher(course) {
        return course.teacherId &&
            typeof course.teacherId === 'object'
            ? course.teacherId
            : {};
    }

    function getCourseCode(course) {
        return course.courseCode ||
            getSubject(course).subjectCode ||
            '--';
    }

    function getSubjectName(course) {
        const subject = getSubject(course);

        return subject.subjectName ||
            subject.name ||
            course.name ||
            '--';
    }

    function getSemesterName(course) {
        const semester = getSemester(course);

        return semester.semesterName ||
            semester.name ||
            semester.semesterCode ||
            '--';
    }

    function getClassName(course) {
        const classInfo = getClass(course);

        return classInfo.className ||
            classInfo.name ||
            classInfo.classCode ||
            '--';
    }

    function getTeacherName(course) {
        const teacher = getTeacher(course);

        return teacher.fullName ||
            teacher.username ||
            '--';
    }

    function periodLabel(value) {
        return ({
            Midterm: 'Giữa kỳ',
            Final: 'Cuối kỳ',
            Retake: 'Thi lại',
            Other: 'Khác'
        })[value] || 'Khác';
    }

    function typeLabel(value) {
        return ({
            Written: 'Thi viết',
            Practical: 'Thực hành',
            Oral: 'Vấn đáp',
            Online: 'Trực tuyến'
        })[value] || 'Thi viết';
    }

    function statusLabel(value) {
        return ({
            Scheduled: 'Đã lên lịch',
            Completed: 'Đã hoàn thành',
            Cancelled: 'Đã hủy'
        })[value] || 'Không xác định';
    }

    function formatDate(value) {
        if (!value) return '--';

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) return '--';

        return date.toLocaleDateString('vi-VN');
    }

    function dateForInput(value) {
        if (!value) return '';

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) return '';

        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');

        return `${year}-${month}-${day}`;
    }

    function showPageMessage(message, type = 'success') {
        elements.message.textContent = message;
        elements.message.className = `page-message ${type}`;
        elements.message.hidden = false;

        window.clearTimeout(showPageMessage.timer);

        showPageMessage.timer = window.setTimeout(() => {
            elements.message.hidden = true;
        }, 4500);
    }

    function showFormMessage(message, type = 'error') {
        elements.formMessage.textContent = message;
        elements.formMessage.className = `form-message ${type}`;
        elements.formMessage.hidden = false;
    }

    function hideFormMessage() {
        elements.formMessage.hidden = true;
        elements.formMessage.textContent = '';
    }

    function updateStatistics() {
        elements.total.textContent = allExams.length;

        elements.scheduled.textContent = allExams.filter(
            item => item.status === 'Scheduled'
        ).length;

        elements.completed.textContent = allExams.filter(
            item => item.status === 'Completed'
        ).length;

        elements.cancelled.textContent = allExams.filter(
            item => item.status === 'Cancelled'
        ).length;
    }

    function populateSemesterFilter() {
        const selected = elements.semesterFilter.value;

        elements.semesterFilter.innerHTML =
            '<option value="">Tất cả học kỳ</option>';

        allSemesters.forEach(semester => {
            const option = document.createElement('option');

            option.value = getId(semester);

            option.textContent =
                semester.semesterName ||
                semester.name ||
                semester.semesterCode ||
                'Học kỳ';

            elements.semesterFilter.appendChild(option);
        });

        if (allSemesters.some(item => getId(item) === selected)) {
            elements.semesterFilter.value = selected;
        }
    }

    function populateCourseOptions(selectedId = '') {
        elements.course.innerHTML =
            '<option value="">-- Chọn lớp học phần --</option>';

        allCourses.forEach(course => {
            const subject = getSubject(course);
            const semester = getSemester(course);
            const option = document.createElement('option');

            option.value = getId(course);

            option.textContent =
                `${getCourseCode(course)} - ${getSubjectName(course)} ` +
                `(${getSemesterName(course)})`;

            elements.course.appendChild(option);
        });

        if (selectedId) {
            elements.course.value = selectedId;
        }

        updateCourseInformation();
    }

    function updateCourseInformation() {
        const course = allCourses.find(
            item => getId(item) === elements.course.value
        );

        if (!course) {
            elements.courseInfo.hidden = true;
            return;
        }

        elements.infoSubject.textContent =
            `${getCourseCode(course)} - ${getSubjectName(course)}`;

        elements.infoSemester.textContent = getSemesterName(course);
        elements.infoClass.textContent = getClassName(course);
        elements.infoTeacher.textContent = getTeacherName(course);

        elements.courseInfo.hidden = false;
    }

    function getFilteredExams() {
        const keyword = elements.keyword.value.trim().toLowerCase();
        const semesterId = elements.semesterFilter.value;
        const period = elements.periodFilter.value;
        const status = elements.statusFilter.value;

        return allExams.filter(exam => {
            const course = getCourse(exam);
            const subject = getSubject(course);

            const searchable = [
                course.courseCode,
                subject.subjectCode,
                subject.subjectName,
                subject.name,
                course.name,
                exam.room,
                exam.notes,
                getClassName(course),
                getTeacherName(course)
            ].join(' ').toLowerCase();

            const examSemesterId = getId(course.semesterId);
            const examPeriod = exam.examPeriod || 'Other';

            return (
                (!keyword || searchable.includes(keyword)) &&
                (!semesterId || examSemesterId === semesterId) &&
                (!period || examPeriod === period) &&
                (!status || exam.status === status)
            );
        }).sort((a, b) => {
            const dateDifference =
                new Date(a.examDate) - new Date(b.examDate);

            if (dateDifference !== 0) {
                return dateDifference;
            }

            return String(a.startTime || '')
                .localeCompare(String(b.startTime || ''));
        });
    }

    function renderTable() {
        const filtered = getFilteredExams();
        const totalPages = Math.max(
            1,
            Math.ceil(filtered.length / pageSize)
        );

        currentPage = Math.min(currentPage, totalPages);

        const startIndex = (currentPage - 1) * pageSize;
        const pageItems = filtered.slice(
            startIndex,
            startIndex + pageSize
        );

        elements.resultCount.textContent =
            `${filtered.length} lịch thi`;

        elements.currentPage.textContent = currentPage;

        elements.paginationInfo.textContent =
            `Hiển thị ${pageItems.length ? startIndex + 1 : 0} - ` +
            `${startIndex + pageItems.length} trong ${filtered.length} lịch thi`;

        elements.previous.disabled = currentPage <= 1;
        elements.next.disabled = currentPage >= totalPages;

        elements.loading.hidden = true;
        elements.tableError.hidden = true;
        elements.empty.hidden = filtered.length > 0;
        elements.tableWrapper.hidden = filtered.length === 0;

        elements.tableBody.innerHTML = '';

        pageItems.forEach((exam, index) => {
            const course = getCourse(exam);
            const status = exam.status || 'Scheduled';
            const period = exam.examPeriod || 'Other';
            const row = document.createElement('tr');

            const cancelButton = status === 'Scheduled'
                ? `
                    <button
                        type="button"
                        class="action-button delete"
                        data-action="cancel"
                        data-id="${escapeHTML(exam._id)}"
                        title="Hủy lịch thi">
                        Hủy
                    </button>
                `
                : '';

            row.innerHTML = `
                <td>${startIndex + index + 1}</td>

                <td>
                    <span class="course-code">
                        ${escapeHTML(getCourseCode(course))}
                    </span>

                    <span class="subject-name">
                        ${escapeHTML(getSubjectName(course))}
                    </span>

                    <span class="sub-text">
                        ${escapeHTML(getClassName(course))}
                    </span>
                </td>

                <td>${escapeHTML(getSemesterName(course))}</td>

                <td>
                    <span class="period-badge">
                        ${escapeHTML(periodLabel(period))}
                    </span>
                </td>

                <td>${escapeHTML(formatDate(exam.examDate))}</td>

                <td>
                    ${escapeHTML(exam.startTime || '--')} -
                    ${escapeHTML(exam.endTime || '--')}
                </td>

                <td>${escapeHTML(exam.room || '--')}</td>

                <td>${escapeHTML(typeLabel(exam.examType))}</td>

                <td>
                    <span class="status-badge status-${escapeHTML(status.toLowerCase())}">
                        ${escapeHTML(statusLabel(status))}
                    </span>
                </td>

                <td>
                    <div class="action-buttons">
                        <button
                            type="button"
                            class="action-button"
                            data-action="edit"
                            data-id="${escapeHTML(exam._id)}"
                            title="Chỉnh sửa">
                            Sửa
                        </button>

                        ${cancelButton}
                    </div>
                </td>
            `;

            elements.tableBody.appendChild(row);
        });
    }

    async function loadReferenceData() {
        const [courseResult, semesterResult] = await Promise.all([
            apiRequest('/course-offerings?limit=1000'),
            apiRequest('/semesters?limit=1000')
        ]);

        allCourses = extractArray(courseResult);
        allSemesters = extractArray(semesterResult);

        populateSemesterFilter();
        populateCourseOptions();
    }

    async function loadExamSchedules() {
        elements.loading.hidden = false;
        elements.empty.hidden = true;
        elements.tableWrapper.hidden = true;
        elements.tableError.hidden = true;

        try {
            const result = await apiRequest(
                '/exam-schedules?limit=1000&page=1'
            );

            allExams = extractArray(result);

            updateStatistics();
            renderTable();

            return true;
        } catch (error) {
            elements.loading.hidden = true;
            elements.tableError.textContent =
                error.message || 'Không thể tải danh sách lịch thi.';

            elements.tableError.hidden = false;
            elements.resultCount.textContent = 'Không tải được dữ liệu';

            throw error;
        }
    }

    function resetForm() {
        elements.form.reset();

        elements.period.value = 'Midterm';
        elements.type.value = 'Written';
        elements.status.value = 'Scheduled';

        elements.statusGroup.hidden = true;
        elements.course.disabled = false;
        elements.courseInfo.hidden = true;

        elements.save.disabled = false;
        elements.save.textContent = 'Lưu lịch thi';

        editingId = null;

        hideFormMessage();
    }

    function openModal(exam = null) {
        resetForm();

        if (exam) {
            editingId = getId(exam);

            elements.modalTitle.textContent = 'Cập nhật lịch thi';
            elements.save.textContent = 'Lưu thay đổi';
            elements.statusGroup.hidden = false;

            elements.course.value = getId(exam.courseOfferingId);
            elements.course.disabled = false;

            updateCourseInformation();

            elements.period.value = exam.examPeriod || 'Other';
            elements.type.value = exam.examType || 'Written';
            elements.date.value = dateForInput(exam.examDate);
            elements.room.value = exam.room || '';
            elements.start.value = exam.startTime || '';
            elements.end.value = exam.endTime || '';
            elements.status.value = exam.status || 'Scheduled';
            elements.notes.value = exam.notes || '';
        } else {
            elements.modalTitle.textContent = 'Thêm lịch thi';
        }

        elements.modal.hidden = false;
        document.body.style.overflow = 'hidden';
    }

    function closeModal() {
        elements.modal.hidden = true;
        document.body.style.overflow = '';
        resetForm();
    }

    function validateForm() {
        if (!elements.course.value) {
            showFormMessage('Vui lòng chọn lớp học phần.');
            return false;
        }

        if (!elements.date.value) {
            showFormMessage('Vui lòng chọn ngày thi.');
            return false;
        }

        if (!elements.room.value.trim()) {
            showFormMessage('Vui lòng nhập phòng thi.');
            return false;
        }

        if (!elements.start.value || !elements.end.value) {
            showFormMessage(
                'Vui lòng nhập giờ bắt đầu và giờ kết thúc.'
            );

            return false;
        }

        if (elements.end.value <= elements.start.value) {
            showFormMessage(
                'Giờ kết thúc phải sau giờ bắt đầu.'
            );

            return false;
        }

        if (!elements.period.value) {
            showFormMessage('Vui lòng chọn đợt thi.');
            return false;
        }

        if (!elements.type.value) {
            showFormMessage('Vui lòng chọn hình thức thi.');
            return false;
        }

        return true;
    }

    async function saveExam(event) {
        event.preventDefault();
        hideFormMessage();

        if (!validateForm()) return;

        const isEditing = Boolean(editingId);
        const examId = editingId;

        const payload = {
            courseOfferingId: elements.course.value,
            examPeriod: elements.period.value,
            examDate: elements.date.value,
            startTime: elements.start.value,
            endTime: elements.end.value,
            room: elements.room.value.trim(),
            examType: elements.type.value,
            notes: elements.notes.value.trim()
        };

        if (isEditing) {
            payload.status = elements.status.value;
        }

        elements.save.disabled = true;
        elements.save.textContent = 'Đang lưu...';

        try {
            const result = await apiRequest(
                isEditing
                    ? `/exam-schedules/${encodeURIComponent(examId)}`
                    : '/exam-schedules',
                {
                    method: isEditing ? 'PUT' : 'POST',
                    body: JSON.stringify(payload)
                }
            );

            closeModal();

            await loadExamSchedules();

            showPageMessage(
                result.message ||
                (
                    isEditing
                        ? 'Cập nhật lịch thi thành công.'
                        : 'Thêm lịch thi thành công.'
                )
            );
        } catch (error) {
            showFormMessage(
                error.message || 'Không thể lưu lịch thi.'
            );

            elements.save.disabled = false;
            elements.save.textContent = isEditing
                ? 'Lưu thay đổi'
                : 'Lưu lịch thi';
        }
    }

    async function cancelExam(id) {
        const exam = allExams.find(
            item => String(item._id) === String(id)
        );

        if (!exam) return;

        if (exam.status !== 'Scheduled') {
            showPageMessage(
                'Chỉ có thể hủy lịch thi đang ở trạng thái Đã lên lịch.',
                'error'
            );

            return;
        }

        const course = getCourse(exam);

        const confirmed = window.confirm(
            `Bạn có chắc chắn muốn hủy lịch thi ${getCourseCode(course)} ngày ${formatDate(exam.examDate)} không? Dữ liệu lịch thi sẽ được giữ lại.`
        );

        if (!confirmed) return;

        try {
            const result = await apiRequest(
                `/exam-schedules/${encodeURIComponent(id)}`,
                {
                    method: 'DELETE'
                }
            );

            await loadExamSchedules();

            showPageMessage(
                result.message || 'Hủy lịch thi thành công.'
            );
        } catch (error) {
            showPageMessage(
                error.message || 'Không thể hủy lịch thi.',
                'error'
            );
        }
    }

    function bindEvents() {
        elements.add.addEventListener('click', () => openModal());

        elements.closeModal.addEventListener('click', closeModal);
        elements.cancel.addEventListener('click', closeModal);
        elements.backdrop.addEventListener('click', closeModal);

        elements.form.addEventListener('submit', saveExam);

        elements.course.addEventListener(
            'change',
            updateCourseInformation
        );

        elements.tableBody.addEventListener('click', event => {
            const button = event.target.closest('button[data-action]');

            if (!button) return;

            const id = button.dataset.id;
            const action = button.dataset.action;

            if (action === 'edit') {
                const exam = allExams.find(
                    item => String(item._id) === String(id)
                );

                if (exam) {
                    openModal(exam);
                }

                return;
            }

            if (action === 'cancel') {
                cancelExam(id);
            }
        });

        elements.search.addEventListener('click', () => {
            currentPage = 1;
            renderTable();
        });

        elements.keyword.addEventListener('keydown', event => {
            if (event.key === 'Enter') {
                currentPage = 1;
                renderTable();
            }
        });

        [
            elements.semesterFilter,
            elements.periodFilter,
            elements.statusFilter
        ].forEach(element => {
            element.addEventListener('change', () => {
                currentPage = 1;
                renderTable();
            });
        });

        elements.reset.addEventListener('click', () => {
            elements.keyword.value = '';
            elements.semesterFilter.value = '';
            elements.periodFilter.value = '';
            elements.statusFilter.value = '';

            currentPage = 1;
            renderTable();
        });

        elements.refresh.addEventListener('click', async () => {
            elements.refresh.disabled = true;
            elements.refresh.textContent = 'Đang tải...';

            try {
                await loadReferenceData();
                await loadExamSchedules();

                showPageMessage('Đã làm mới dữ liệu.');
            } catch (error) {
                showPageMessage(
                    error.message || 'Không thể làm mới dữ liệu.',
                    'error'
                );
            } finally {
                elements.refresh.disabled = false;
                elements.refresh.textContent = '↻ Làm mới';
            }
        });

        elements.previous.addEventListener('click', () => {
            if (currentPage > 1) {
                currentPage--;
                renderTable();
            }
        });

        elements.next.addEventListener('click', () => {
            const totalPages = Math.max(
                1,
                Math.ceil(getFilteredExams().length / pageSize)
            );

            if (currentPage < totalPages) {
                currentPage++;
                renderTable();
            }
        });

        document.addEventListener('keydown', event => {
            if (event.key === 'Escape' && !elements.modal.hidden) {
                closeModal();
            }
        });
    }

    async function initialize() {
        const missing = Object.entries(elements)
            .filter(([, element]) => !element)
            .map(([name]) => name);

        if (missing.length) {
            console.error('Thiếu phần tử HTML:', missing);
            return;
        }

        bindEvents();

        try {
            await loadReferenceData();
            await loadExamSchedules();
        } catch (error) {
            elements.loading.hidden = true;
            elements.tableError.textContent =
                error.message || 'Không thể khởi tạo trang quản lý lịch thi.';

            elements.tableError.hidden = false;

            console.error(
                'Lỗi khởi tạo trang quản lý lịch thi:',
                error
            );
        }
    }

    initialize();
})();
