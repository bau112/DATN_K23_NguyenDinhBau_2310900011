
(function () {
    'use strict';

    const API = '/api';
    const token = localStorage.getItem('token');

    let currentPage = 1;
    const pageSize = 10;
    let totalPages = 1;
    let editingId = null;
    let courseData = [];
    let isAdmin = false;

    const elements = {
        addButton: document.getElementById('addCourseButton'),
        pageMessage: document.getElementById('pageMessage'),
        totalCourses: document.getElementById('totalCourses'),
        openCourses: document.getElementById('openCourses'),
        closedCourses: document.getElementById('closedCourses'),
        completedCourses: document.getElementById('completedCourses'),
        keyword: document.getElementById('keyword'),
        semesterFilter: document.getElementById('semesterFilter'),
        classFilter: document.getElementById('classFilter'),
        teacherFilter: document.getElementById('teacherFilter'),
        statusFilter: document.getElementById('statusFilter'),
        searchButton: document.getElementById('searchButton'),
        resetButton: document.getElementById('resetButton'),
        tableBody: document.getElementById('courseTableBody'),
        tableDescription: document.getElementById('tableDescription'),
        tableTotal: document.getElementById('tableTotal'),
        paginationInfo: document.getElementById('paginationInfo'),
        currentPage: document.getElementById('currentPage'),
        previousPage: document.getElementById('previousPage'),
        nextPage: document.getElementById('nextPage'),
        modal: document.getElementById('courseModal'),
        modalTitle: document.getElementById('modalTitle'),
        closeModalButton: document.getElementById('closeModalButton'),
        cancelButton: document.getElementById('cancelButton'),
        form: document.getElementById('courseForm'),
        subjectId: document.getElementById('subjectId'),
        semesterId: document.getElementById('semesterId'),
        classId: document.getElementById('classId'),
        teacherId: document.getElementById('teacherId'),
        maxStudents: document.getElementById('maxStudents'),
        courseStatus: document.getElementById('courseStatus'),
        statusGroup: document.getElementById('statusGroup'),
        scheduleList: document.getElementById('scheduleList'),
        addScheduleButton: document.getElementById('addScheduleButton'),
        formMessage: document.getElementById('formMessage'),
        saveButton: document.getElementById('saveButton'),
        selectedSubjectCode: document.getElementById('selectedSubjectCode'),
        selectedSubjectName: document.getElementById('selectedSubjectName'),
        selectedSubjectCredits: document.getElementById('selectedSubjectCredits'),
        generatedCourseCode: document.getElementById('generatedCourseCode')
    };

    const referenceData = {
        subjects: [],
        semesters: [],
        classes: [],
        teachers: []
    };

    function escapeHTML(value) {
        return String(value ?? '').replace(/[&<>"']/g, character => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#039;'
        })[character]);
    }

    function showMessage(message, type = 'success') {
        elements.pageMessage.textContent = message;
        elements.pageMessage.className = `message show ${type}`;

        window.scrollTo({
            top: 0,
            behavior: 'smooth'
        });

        setTimeout(() => {
            elements.pageMessage.className = 'message';
        }, 4500);
    }

    function showFormMessage(message, type = 'error') {
        elements.formMessage.textContent = message;
        elements.formMessage.className = `form-message show ${type}`;
    }

    function clearFormMessage() {
        elements.formMessage.textContent = '';
        elements.formMessage.className = 'form-message';
    }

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
            throw new Error(result.message || 'Có lỗi xảy ra khi xử lý yêu cầu');
        }

        return result;
    }

    function getArray(result) {
        if (Array.isArray(result)) return result;
        if (Array.isArray(result.data)) return result.data;
        if (Array.isArray(result.data?.data)) return result.data.data;
        if (Array.isArray(result.items)) return result.items;
        return [];
    }

    function getId(value) {
        if (!value) return '';
        if (typeof value === 'object') {
            return value._id || value.id || '';
        }
        return value;
    }

    function getOptionText(item, codeField, nameField) {
        const code = item[codeField] || '';
        const name = item[nameField] || '';
        return code && name ? `${code} - ${name}` : name || code;
    }

    async function loadReferenceData() {
        const results = await Promise.all([
            apiRequest('/subjects?limit=100'),
            apiRequest('/semesters?limit=100'),
            apiRequest('/classes?limit=100'),
            apiRequest('/course-offerings/teachers')
        ]);

        referenceData.subjects = getArray(results[0]);
        referenceData.semesters = getArray(results[1]);
        referenceData.classes = getArray(results[2]);
        referenceData.teachers = getArray(results[3]);

        renderReferenceOptions();
    }

    function fillSelect(select, items, placeholder, valueField, labelCallback) {
        const currentValue = select.value;
        select.innerHTML = '';

        const firstOption = document.createElement('option');
        firstOption.value = '';
        firstOption.textContent = placeholder;
        select.appendChild(firstOption);

        items.forEach(item => {
            const option = document.createElement('option');
            option.value = item[valueField];
            option.textContent = labelCallback(item);
            select.appendChild(option);
        });

        if ([...select.options].some(option => option.value === currentValue)) {
            select.value = currentValue;
        }
    }

    function renderReferenceOptions() {
        fillSelect(
            elements.subjectId,
            referenceData.subjects,
            'Chọn môn học trong chương trình đào tạo',
            '_id',
            item => getOptionText(item, 'subjectCode', 'subjectName')
        );

        fillSelect(
            elements.semesterId,
            referenceData.semesters,
            'Chọn học kỳ',
            '_id',
            item => getOptionText(item, 'semesterCode', 'semesterName')
        );

        fillSelect(
            elements.classId,
            referenceData.classes,
            'Chọn lớp sinh viên',
            '_id',
            item => getOptionText(item, 'classCode', 'className')
        );

        fillSelect(
            elements.teacherId,
            referenceData.teachers,
            'Chọn giảng viên',
            '_id',
            item => `${item.fullName || item.username} (${item.username || ''})`
        );

        fillSelect(
            elements.semesterFilter,
            referenceData.semesters,
            'Tất cả học kỳ',
            '_id',
            item => getOptionText(item, 'semesterCode', 'semesterName')
        );

        fillSelect(
            elements.classFilter,
            referenceData.classes,
            'Tất cả lớp',
            '_id',
            item => getOptionText(item, 'classCode', 'className')
        );

        fillSelect(
            elements.teacherFilter,
            referenceData.teachers,
            'Tất cả giảng viên',
            '_id',
            item => item.fullName || item.username
        );
    }

    function updateSubjectInformation() {
        const subject = referenceData.subjects.find(
            item => item._id === elements.subjectId.value
        );

        if (!subject) {
            elements.selectedSubjectCode.textContent = 'Chưa chọn';
            elements.selectedSubjectName.textContent = 'Chưa chọn';
            elements.selectedSubjectCredits.textContent = '—';
            return;
        }

        elements.selectedSubjectCode.textContent = subject.subjectCode || '—';
        elements.selectedSubjectName.textContent = subject.subjectName || '—';
        elements.selectedSubjectCredits.textContent =
            `${subject.credits ?? '—'} tín chỉ`;
    }

    function getStatusLabel(status) {
        const labels = {
            Open: 'Đang mở',
            Closed: 'Đã đóng',
            Completed: 'Đã hoàn thành'
        };

        return labels[status] || status || 'Chưa xác định';
    }

    function getStatusClass(status) {
        const classes = {
            Open: 'open',
            Closed: 'closed',
            Completed: 'completed'
        };

        return classes[status] || '';
    }

    function getScheduleText(schedule) {
        if (!Array.isArray(schedule) || schedule.length === 0) {
            return 'Chưa xếp lịch';
        }

        return schedule.map(item => {
            const day = Number(item.dayOfWeek) === 8
                ? 'Chủ nhật'
                : `Thứ ${item.dayOfWeek}`;

            return `${day}, tiết ${item.startPeriod}-${item.endPeriod}`;
        }).join('; ');
    }

    function renderTable(items) {
        if (!items.length) {
            elements.tableBody.innerHTML = `
                <tr>
                    <td colspan="9" class="empty-cell">
                        Không tìm thấy học phần phù hợp
                    </td>
                </tr>
            `;
            return;
        }

        elements.tableBody.innerHTML = items.map((item, index) => {
            const subject = item.subjectId || {};
            const semester = item.semesterId || {};
            const classData = item.classId || {};
            const teacher = item.teacherId || {};
            const rowNumber = (currentPage - 1) * pageSize + index + 1;

            return `
                <tr>
                    <td>${rowNumber}</td>
                    <td>
                        <span class="course-code">${escapeHTML(item.courseCode)}</span>
                    </td>
                    <td>
                        <div class="subject-name">
                            ${escapeHTML(subject.subjectName || 'Chưa có dữ liệu')}
                        </div>
                        <span class="sub-text">
                            ${escapeHTML(subject.subjectCode || '')}
                            ${subject.credits ? ` · ${subject.credits} tín chỉ` : ''}
                        </span>
                    </td>
                    <td>
                        ${escapeHTML(semester.semesterName || 'Chưa có dữ liệu')}
                        <span class="sub-text">
                            ${escapeHTML(semester.academicYear || '')}
                        </span>
                    </td>
                    <td>
                        <strong>${escapeHTML(classData.classCode || '—')}</strong>
                        <span class="sub-text">
                            ${escapeHTML(classData.className || '')}
                        </span>
                    </td>
                    <td>
                        <div class="teacher-name">
                            ${escapeHTML(teacher.fullName || teacher.username || 'Chưa phân công')}
                        </div>
                        <span class="sub-text">
                            ${escapeHTML(teacher.email || '')}
                        </span>
                    </td>
                    <td>${Number(item.maxStudents || 0)} sinh viên</td>
                    <td>
                        <span class="status ${getStatusClass(item.status)}">
                            ${getStatusLabel(item.status)}
                        </span>
                    </td>
                    <td>
                        <div class="action-buttons">
                            <button
                                class="action-button edit"
                                data-action="edit"
                                data-id="${item._id}"
                                title="Chỉnh sửa"
                            >✎</button>
                            ${isAdmin ? `
                                <button
                                    class="action-button delete"
                                    data-action="delete"
                                    data-id="${item._id}"
                                    title="Xóa học phần"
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
            const statuses = ['', 'Open', 'Closed', 'Completed'];

            const results = await Promise.all(
                statuses.map(status => {
                    const query = status
                        ? `?status=${status}&limit=1`
                        : '?limit=1';

                    return apiRequest(`/course-offerings${query}`);
                })
            );

            elements.totalCourses.textContent = results[0].total ?? 0;
            elements.openCourses.textContent = results[1].total ?? 0;
            elements.closedCourses.textContent = results[2].total ?? 0;
            elements.completedCourses.textContent = results[3].total ?? 0;
        } catch (error) {
            console.error('Lỗi thống kê học phần:', error);
        }
    }

    async function loadCourseOfferings() {
        elements.tableBody.innerHTML = `
            <tr>
                <td colspan="9" class="loading-cell">Đang tải dữ liệu...</td>
            </tr>
        `;

        const params = new URLSearchParams({
            page: currentPage,
            limit: pageSize
        });

        const keyword = elements.keyword.value.trim();
        const semesterId = elements.semesterFilter.value;
        const classId = elements.classFilter.value;
        const teacherId = elements.teacherFilter.value;
        const status = elements.statusFilter.value;

        if (keyword) params.set('keyword', keyword);
        if (semesterId) params.set('semesterId', semesterId);
        if (classId) params.set('classId', classId);
        if (teacherId) params.set('teacherId', teacherId);
        if (status) params.set('status', status);

        try {
            const result = await apiRequest(
                `/course-offerings?${params.toString()}`
            );

            courseData = getArray(result);
            totalPages = Math.max(1, result.totalPages || 1);

            renderTable(courseData);

            elements.tableTotal.textContent = `${result.total || 0} học phần`;
            elements.tableDescription.textContent =
                `Hiển thị ${courseData.length} trên tổng số ${result.total || 0} học phần`;

            elements.paginationInfo.textContent =
                `Trang ${currentPage} / ${totalPages}`;

            elements.currentPage.textContent = currentPage;
            elements.previousPage.disabled = currentPage <= 1;
            elements.nextPage.disabled = currentPage >= totalPages;

            await loadStatistics();
        } catch (error) {
            elements.tableBody.innerHTML = `
                <tr>
                    <td colspan="9" class="empty-cell">
                        ${escapeHTML(error.message)}
                    </td>
                </tr>
            `;

            showMessage(error.message, 'error');
        }
    }

    
function addScheduleRow(schedule = {}) {
    const row = document.createElement('div');
    row.className = 'schedule-row';

    const day = Number(schedule.dayOfWeek || 2);
    const start = Number(schedule.startPeriod || 1);
    const end = Number(schedule.endPeriod || 2);

    const periodOptions = Array.from({ length: 20 }, (_, index) => {
        const value = index + 1;
        return `<option value="${value}">${value}</option>`;
    }).join('');

    row.innerHTML = `
        <div class="form-group">
            <label>Thứ trong tuần</label>
            <select class="schedule-day">
                <option value="2">Thứ 2</option>
                <option value="3">Thứ 3</option>
                <option value="4">Thứ 4</option>
                <option value="5">Thứ 5</option>
                <option value="6">Thứ 6</option>
                <option value="7">Thứ 7</option>
                <option value="8">Chủ nhật</option>
            </select>
        </div>

        <div class="form-group">
            <label>Tiết bắt đầu</label>
            <select class="schedule-start">${periodOptions}</select>
        </div>

        <div class="form-group">
            <label>Tiết kết thúc</label>
            <select class="schedule-end">${periodOptions}</select>
        </div>

        <div class="form-group">
            <label>Giờ bắt đầu</label>
            <input
                type="time"
                class="schedule-start-time"
                value="${escapeHTML(schedule.startTime || '')}"
                required
            >
        </div>

        <div class="form-group">
            <label>Giờ kết thúc</label>
            <input
                type="time"
                class="schedule-end-time"
                value="${escapeHTML(schedule.endTime || '')}"
                required
            >
        </div>

        <div class="form-group">
            <label>Phòng học</label>
            <input
                type="text"
                class="schedule-room"
                maxlength="50"
                placeholder="VD: A101"
                value="${escapeHTML(schedule.room || '')}"
            >
        </div>

        <button
            type="button"
            class="remove-schedule"
            title="Xóa lịch"
        >×</button>
    `;

    row.querySelector('.schedule-day').value = String(day);
    row.querySelector('.schedule-start').value = String(start);
    row.querySelector('.schedule-end').value = String(end);

    row.querySelector('.remove-schedule').addEventListener('click', () => {
        row.remove();
    });

    elements.scheduleList.appendChild(row);
}



function getScheduleData() {
    const rows = [
        ...elements.scheduleList.querySelectorAll('.schedule-row')
    ];

    const schedule = [];

    if (!rows.length) {
        throw new Error('Vui lòng thêm ít nhất một lịch học.');
    }

    for (const row of rows) {
        const dayOfWeek = Number(
            row.querySelector('.schedule-day').value
        );

        const startPeriod = Number(
            row.querySelector('.schedule-start').value
        );

        const endPeriod = Number(
            row.querySelector('.schedule-end').value
        );

        const startTime = row.querySelector(
            '.schedule-start-time'
        ).value;

        const endTime = row.querySelector(
            '.schedule-end-time'
        ).value;

        const room = row.querySelector(
            '.schedule-room'
        ).value.trim();

        if (!startTime || !endTime) {
            throw new Error(
                'Vui lòng nhập giờ bắt đầu và giờ kết thúc cho từng lịch học.'
            );
        }

        if (startTime >= endTime) {
            throw new Error(
                'Giờ kết thúc phải sau giờ bắt đầu.'
            );
        }

        if (!room) {
            throw new Error(
                'Vui lòng nhập phòng học cho từng lịch.'
            );
        }

        if (startPeriod > endPeriod) {
            throw new Error(
                'Tiết bắt đầu không được lớn hơn tiết kết thúc.'
            );
        }

        schedule.push({
            dayOfWeek,
            startPeriod,
            endPeriod,
            startTime,
            endTime,
            room
        });
    }

    return schedule;
}


    function resetSubjectInformation() {
        elements.selectedSubjectCode.textContent = 'Chưa chọn';
        elements.selectedSubjectName.textContent = 'Chưa chọn';
        elements.selectedSubjectCredits.textContent = '—';
    }

    function openModal(course = null) {
        if (!isAdmin) return;

        editingId = course ? course._id : null;

        elements.form.reset();
        elements.scheduleList.innerHTML = '';
        clearFormMessage();
        resetSubjectInformation();

        elements.modalTitle.textContent = course
            ? 'Cập nhật học phần'
            : 'Mở lớp học phần mới';

        elements.saveButton.textContent = course
            ? 'Lưu thay đổi'
            : 'Tạo học phần';

        elements.statusGroup.style.display = course ? 'flex' : 'none';

        if (course) {
            elements.subjectId.value = getId(course.subjectId);
            elements.semesterId.value = getId(course.semesterId);
            elements.classId.value = getId(course.classId);
            elements.teacherId.value = getId(course.teacherId);
            elements.maxStudents.value = course.maxStudents || 50;
            elements.courseStatus.value = course.status || 'Open';
            elements.generatedCourseCode.textContent =
                course.courseCode || 'Chưa có mã học phần';

            if (Array.isArray(course.schedule) && course.schedule.length) {
                course.schedule.forEach(item => addScheduleRow(item));
            } else {
                addScheduleRow();
            }
        } else {
            elements.maxStudents.value = 50;
            elements.courseStatus.value = 'Open';
            elements.generatedCourseCode.textContent =
                'Mã sẽ được tự động tạo khi lưu';
            addScheduleRow();
        }

        updateSubjectInformation();

        elements.modal.classList.add('show');
        document.body.style.overflow = 'hidden';
    }

    function closeModal() {
        elements.modal.classList.remove('show');
        document.body.style.overflow = '';
        editingId = null;
    }

    async function editCourse(id) {
        try {
            const result = await apiRequest(`/course-offerings/${id}`);
            openModal(result.data);
        } catch (error) {
            showMessage(error.message, 'error');
        }
    }

    async function deleteCourse(id) {
        const course = courseData.find(item => item._id === id);

        const confirmed = confirm(
            `Bạn có chắc chắn muốn xóa học phần "${course?.courseCode || ''}" không?\n\nKhông thể xóa học phần đã có sinh viên đăng ký.`
        );

        if (!confirmed) return;

        try {
            const result = await apiRequest(`/course-offerings/${id}`, {
                method: 'DELETE'
            });

            showMessage(result.message || 'Xóa học phần thành công.');

            if (courseData.length === 1 && currentPage > 1) {
                currentPage--;
            }

            await loadCourseOfferings();
        } catch (error) {
            showMessage(error.message, 'error');
        }
    }

    async function saveCourse(event) {
        event.preventDefault();
        clearFormMessage();

        const subjectId = elements.subjectId.value;
        const semesterId = elements.semesterId.value;
        const classId = elements.classId.value;
        const teacherId = elements.teacherId.value;
        const maxStudents = Number(elements.maxStudents.value);

        if (!subjectId || !semesterId || !classId || !teacherId) {
            showFormMessage('Vui lòng chọn đầy đủ môn học, học kỳ, lớp sinh viên và giảng viên.');
            return;
        }

        if (!Number.isInteger(maxStudents) || maxStudents < 1 || maxStudents > 500) {
            showFormMessage('Sĩ số tối đa phải là số nguyên từ 1 đến 500.');
            return;
        }

        let schedule;

        try {
            schedule = getScheduleData();
        } catch (error) {
            showFormMessage(error.message);
            return;
        }

        const payload = {
            subjectId,
            semesterId,
            classId,
            teacherId,
            maxStudents,
            schedule
        };

        if (editingId) {
            payload.status = elements.courseStatus.value;
        }

        const wasEditing = Boolean(editingId);

        elements.saveButton.disabled = true;
        elements.saveButton.textContent = 'Đang lưu...';

        try {
            const result = await apiRequest(
                wasEditing
                    ? `/course-offerings/${editingId}`
                    : '/course-offerings',
                {
                    method: wasEditing ? 'PUT' : 'POST',
                    body: JSON.stringify(payload)
                }
            );

            const savedCourse = result.data || {};
            const savedCode = savedCourse.courseCode;

            closeModal();

            showMessage(
                result.message ||
                (wasEditing
                    ? 'Cập nhật học phần thành công.'
                    : `Mở lớp học phần thành công${savedCode ? `: ${savedCode}` : '.'}`)
            );

            currentPage = 1;
            await loadCourseOfferings();
        } catch (error) {
            showFormMessage(error.message);
        } finally {
            elements.saveButton.disabled = false;
            elements.saveButton.textContent = editingId
                ? 'Lưu thay đổi'
                : 'Tạo học phần';
        }
    }

    function resetFilters() {
        elements.keyword.value = '';
        elements.semesterFilter.value = '';
        elements.classFilter.value = '';
        elements.teacherFilter.value = '';
        elements.statusFilter.value = '';

        currentPage = 1;
        loadCourseOfferings();
    }

    function bindEvents() {
        elements.addButton.addEventListener('click', () => openModal());

        elements.closeModalButton.addEventListener('click', closeModal);
        elements.cancelButton.addEventListener('click', closeModal);

        elements.modal.addEventListener('click', event => {
            if (event.target === elements.modal) {
                closeModal();
            }
        });

        elements.subjectId.addEventListener('change', updateSubjectInformation);

        elements.addScheduleButton.addEventListener('click', () => {
            addScheduleRow();
        });

        elements.form.addEventListener('submit', saveCourse);

        elements.searchButton.addEventListener('click', () => {
            currentPage = 1;
            loadCourseOfferings();
        });

        elements.keyword.addEventListener('keydown', event => {
            if (event.key === 'Enter') {
                event.preventDefault();
                currentPage = 1;
                loadCourseOfferings();
            }
        });

        elements.resetButton.addEventListener('click', resetFilters);

        elements.previousPage.addEventListener('click', () => {
            if (currentPage > 1) {
                currentPage--;
                loadCourseOfferings();
            }
        });

        elements.nextPage.addEventListener('click', () => {
            if (currentPage < totalPages) {
                currentPage++;
                loadCourseOfferings();
            }
        });

        elements.tableBody.addEventListener('click', event => {
            const button = event.target.closest('[data-action]');
            if (!button) return;

            const id = button.dataset.id;
            const action = button.dataset.action;

            if (action === 'edit') editCourse(id);
            if (action === 'delete') deleteCourse(id);
        });

        document.addEventListener('keydown', event => {
            if (
                event.key === 'Escape' &&
                elements.modal.classList.contains('show')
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

        if (!isAdmin) {
            elements.addButton.style.display = 'none';
            elements.statusGroup.style.display = 'none';
        }

        bindEvents();

        try {
            await loadReferenceData();
            await loadCourseOfferings();
        } catch (error) {
            showMessage(
                `Không thể tải dữ liệu danh mục: ${error.message}`,
                'error'
            );
        }
    }

    initialize();
})();
