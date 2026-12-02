
(function () {
    'use strict';

    const API = '/api';
    const token = localStorage.getItem('token');

    let currentPage = 1;
    const pageSize = 10;
    let totalPages = 1;

    const elements = {
        pageMessage: document.getElementById('pageMessage'),

        totalCourses: document.getElementById('totalCourses'),
        openCourses: document.getElementById('openCourses'),
        closedCourses: document.getElementById('closedCourses'),
        completedCourses: document.getElementById('completedCourses'),

        keyword: document.getElementById('keyword'),
        semesterFilter: document.getElementById('semesterFilter'),
        classFilter: document.getElementById('classFilter'),
        statusFilter: document.getElementById('statusFilter'),

        searchButton: document.getElementById('searchButton'),
        resetButton: document.getElementById('resetButton'),

        tableBody: document.getElementById('courseTableBody'),
        tableDescription: document.getElementById('tableDescription'),
        tableTotal: document.getElementById('tableTotal'),

        paginationInfo: document.getElementById('paginationInfo'),
        currentPage: document.getElementById('currentPage'),
        previousPage: document.getElementById('previousPage'),
        nextPage: document.getElementById('nextPage')
    };

    const referenceData = {
        semesters: [],
        classes: []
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

    function showMessage(message, type = 'error') {
        elements.pageMessage.textContent = message;
        elements.pageMessage.className = `message show ${type}`;

        window.scrollTo({
            top: 0,
            behavior: 'smooth'
        });
    }

    async function apiRequest(url) {
        const response = await fetch(`${API}${url}`, {
            headers: {
                Authorization: `Bearer ${token}`
            }
        });

        const result = await response.json().catch(() => ({}));

        if (!response.ok) {
            throw new Error(result.message || 'Không thể tải dữ liệu');
        }

        return result;
    }

    function getArray(result) {
        if (Array.isArray(result.data)) {
            return result.data;
        }

        if (Array.isArray(result.data?.data)) {
            return result.data.data;
        }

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

        if (code && name) {
            return `${code} - ${name}`;
        }

        return name || code;
    }

    function fillSelect(select, items, placeholder, labelCallback) {
        const currentValue = select.value;

        select.innerHTML = '';

        const firstOption = document.createElement('option');
        firstOption.value = '';
        firstOption.textContent = placeholder;
        select.appendChild(firstOption);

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

    async function loadReferenceData() {
        const results = await Promise.all([
            apiRequest('/semesters?limit=100'),
            apiRequest('/classes?limit=100')
        ]);

        referenceData.semesters = getArray(results[0]);
        referenceData.classes = getArray(results[1]);

        fillSelect(
            elements.semesterFilter,
            referenceData.semesters,
            'Tất cả học kỳ',
            item => getOptionText(item, 'semesterCode', 'semesterName')
        );

        fillSelect(
            elements.classFilter,
            referenceData.classes,
            'Tất cả lớp học',
            item => getOptionText(item, 'classCode', 'className')
        );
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
            return '<span class="sub-text">Chưa xếp lịch</span>';
        }

        return `
            <div class="schedule-list">
                ${schedule.map(item => {
                    const day = Number(item.dayOfWeek) === 8
                        ? 'Chủ nhật'
                        : `Thứ ${escapeHTML(item.dayOfWeek)}`;

                    const room = item.room
                        ? ` · Phòng ${escapeHTML(item.room)}`
                        : '';

                    return `
                        <div class="schedule-item">
                            ${day}, tiết ${escapeHTML(item.startPeriod)}-${escapeHTML(item.endPeriod)}${room}
                        </div>
                    `;
                }).join('')}
            </div>
        `;
    }

    function renderTable(items) {
        if (!items.length) {
            elements.tableBody.innerHTML = `
                <tr>
                    <td colspan="8" class="empty-cell">
                        Bạn chưa được phân công học phần phù hợp.
                    </td>
                </tr>
            `;
            return;
        }

        elements.tableBody.innerHTML = items.map((item, index) => {
            const subject = item.subjectId || {};
            const semester = item.semesterId || {};
            const classData = item.classId || {};

            const rowNumber = (currentPage - 1) * pageSize + index + 1;

            return `
                <tr>
                    <td>${rowNumber}</td>

                    <td>
                        <span class="course-code">
                            ${escapeHTML(item.courseCode)}
                        </span>
                    </td>

                    <td>
                        <div class="subject-name">
                            ${escapeHTML(subject.subjectName || 'Chưa có dữ liệu')}
                        </div>
                        <span class="sub-text">
                            ${escapeHTML(subject.subjectCode || '')}
                            ${subject.credits ? ` · ${escapeHTML(subject.credits)} tín chỉ` : ''}
                        </span>
                    </td>

                    <td>
                        ${escapeHTML(semester.semesterName || 'Chưa có dữ liệu')}
                        <span class="sub-text">
                            ${escapeHTML(semester.academicYear || '')}
                        </span>
                    </td>

                    <td>
                        <div class="class-code">
                            ${escapeHTML(classData.classCode || '—')}
                        </div>
                        <span class="sub-text">
                            ${escapeHTML(classData.className || '')}
                        </span>
                    </td>

                    <td>
                        <strong>${Number(item.maxStudents || 0)}</strong> sinh viên
                    </td>

                    <td>
                        ${getScheduleText(item.schedule)}
                    </td>

                    <td>
                        <span class="status ${getStatusClass(item.status)}">
                            ${getStatusLabel(item.status)}
                        </span>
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
                    const params = new URLSearchParams({
                        page: 1,
                        limit: 1
                    });

                    if (status) {
                        params.set('status', status);
                    }

                    return apiRequest(
                        `/course-offerings?${params.toString()}`
                    );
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
                <td colspan="8" class="loading-cell">Đang tải dữ liệu...</td>
            </tr>
        `;

        const params = new URLSearchParams({
            page: currentPage,
            limit: pageSize
        });

        const keyword = elements.keyword.value.trim();
        const semesterId = elements.semesterFilter.value;
        const classId = elements.classFilter.value;
        const status = elements.statusFilter.value;

        if (keyword) params.set('keyword', keyword);
        if (semesterId) params.set('semesterId', semesterId);
        if (classId) params.set('classId', classId);
        if (status) params.set('status', status);

        try {
            const result = await apiRequest(
                `/course-offerings?${params.toString()}`
            );

            const courses = getArray(result);
            totalPages = Math.max(1, Number(result.totalPages) || 1);

            renderTable(courses);

            elements.tableTotal.textContent =
                `${result.total || 0} học phần`;

            elements.tableDescription.textContent =
                `Hiển thị ${courses.length} trên tổng số ${result.total || 0} học phần được phân công`;

            elements.paginationInfo.textContent =
                `Trang ${currentPage} / ${totalPages}`;

            elements.currentPage.textContent = currentPage;
            elements.previousPage.disabled = currentPage <= 1;
            elements.nextPage.disabled = currentPage >= totalPages;

            await loadStatistics();
        } catch (error) {
            elements.tableBody.innerHTML = `
                <tr>
                    <td colspan="8" class="empty-cell">
                        ${escapeHTML(error.message)}
                    </td>
                </tr>
            `;

            showMessage(error.message);
        }
    }

    function resetFilters() {
        elements.keyword.value = '';
        elements.semesterFilter.value = '';
        elements.classFilter.value = '';
        elements.statusFilter.value = '';

        currentPage = 1;
        loadCourseOfferings();
    }

    function bindEvents() {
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
    }

    async function initialize() {
        if (!token) {
            alert('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
            window.location.href = '/login.html';
            return;
        }

        try {
            const userResponse = await apiRequest('/auth/me');
            const user = userResponse.data?.user || userResponse.data;

            if (!user || user.role !== 'Teacher') {
                window.location.href = '/dashboard.html';
                return;
            }

            bindEvents();

            await loadReferenceData();
            await loadCourseOfferings();
        } catch (error) {
            elements.tableBody.innerHTML = `
                <tr>
                    <td colspan="8" class="empty-cell">
                        ${escapeHTML(error.message)}
                    </td>
                </tr>
            `;

            showMessage(error.message);
        }
    }

    initialize();
})();
