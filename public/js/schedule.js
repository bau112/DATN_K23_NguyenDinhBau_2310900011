
(function () {
    'use strict';

    const token = localStorage.getItem('token');

    if (!token) {
        window.location.replace('/login.html');
        return;
    }

    const $ = id => document.getElementById(id);

    const dayNames = {
        2: 'Thứ 2',
        3: 'Thứ 3',
        4: 'Thứ 4',
        5: 'Thứ 5',
        6: 'Thứ 6',
        7: 'Thứ 7',
        8: 'Chủ nhật'
    };

    let allSessions = [];
    let allEnrollments = [];

    function setText(id, value) {
        const target = $(id);

        if (target) {
            target.textContent = value ?? '--';
        }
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

    async function readResponse(response) {
        try {
            return await response.json();
        } catch {
            throw new Error('Máy chủ trả về dữ liệu không hợp lệ.');
        }
    }

    function showError(message) {
        const error = $('errorMessage');

        if (!error) return;

        error.textContent = message;
        error.classList.remove('hidden');
    }

    function hideError() {
        $('errorMessage')?.classList.add('hidden');
    }

    function handleUnauthorized() {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        window.location.replace('/login.html');
    }

    async function fetchAPI(url) {
        const response = await fetch(url, {
            method: 'GET',
            headers: {
                Authorization: `Bearer ${token}`
            }
        });

        if (response.status === 401) {
            handleUnauthorized();
            return null;
        }

        const result = await readResponse(response);

        if (!response.ok || !result.success) {
            throw new Error(
                result.message || 'Không thể tải dữ liệu từ máy chủ.'
            );
        }

        return result;
    }

    function getCourse(enrollment) {
        return enrollment?.courseOfferingId || {};
    }

    function getSemesterName(semester) {
        const name = semester?.semesterName ||
            semester?.semesterCode ||
            'Chưa xác định';

        return semester?.academicYear
            ? `${name} - ${semester.academicYear}`
            : name;
    }

    function getDayName(day) {
        return dayNames[Number(day)] || 'Chưa xác định';
    }

    function normalizeEnrollments(enrollments) {
        const sessions = [];

        enrollments.forEach(enrollment => {
            if (enrollment.status !== 'Enrolled') {
                return;
            }

            const course = getCourse(enrollment);

            if (
                !course ||
                typeof course !== 'object' ||
                !course._id
            ) {
                return;
            }

            const subject = course.subjectId || {};
            const teacher = course.teacherId || {};
            const semester = course.semesterId || {};

            const schedule = Array.isArray(course.schedule)
                ? course.schedule
                : [];

            schedule.forEach((item, index) => {
                const day = Number(item.dayOfWeek);
                const start = Number(item.startPeriod);
                const end = Number(item.endPeriod);

                if (
                    !dayNames[day] ||
                    !Number.isInteger(start) ||
                    !Number.isInteger(end) ||
                    start < 1 ||
                    end < start
                ) {
                    return;
                }

                sessions.push({
                    id: `${course._id}-${index}`,
                    courseOfferingId: String(course._id),
                    courseCode: course.courseCode || '--',
                    subjectCode: subject.subjectCode || '--',
                    subjectName: subject.subjectName || 'Chưa xác định',
                    credits: subject.credits ?? '--',
                    teacherName:
                        teacher.fullName ||
                        teacher.username ||
                        'Chưa phân công',
                    semesterId: semester._id
                        ? String(semester._id)
                        : '',
                    semesterName: getSemesterName(semester),
                    day,
                    startPeriod: start,
                    endPeriod: end,
                    room: item.room || 'Chưa cập nhật'
                });
            });
        });

        return sessions.sort((a, b) =>
            a.day - b.day ||
            a.startPeriod - b.startPeriod ||
            a.endPeriod - b.endPeriod
        );
    }

    function loadSemesterOptions() {
        const select = $('semesterFilter');
        const previousValue = select.value;
        const semesters = new Map();

        allEnrollments.forEach(enrollment => {
            if (enrollment.status !== 'Enrolled') {
                return;
            }

            const semester = getCourse(enrollment).semesterId;

            if (
                semester &&
                typeof semester === 'object' &&
                semester._id
            ) {
                semesters.set(
                    String(semester._id),
                    getSemesterName(semester)
                );
            }
        });

        select.innerHTML = '<option value="">Tất cả học kỳ</option>';

        [...semesters.entries()]
            .sort((a, b) => a[1].localeCompare(b[1], 'vi'))
            .forEach(([id, name]) => {
                const option = document.createElement('option');
                option.value = id;
                option.textContent = name;
                select.appendChild(option);
            });

        if (semesters.has(previousValue)) {
            select.value = previousValue;
        }
    }

    function updateSummary(sessions) {
        const courseIds = new Set(
            sessions.map(session => session.courseOfferingId)
        );

        const days = new Set(
            sessions.map(session => session.day)
        );

        setText('totalCourses', courseIds.size);
        setText('totalSessions', sessions.length);
        setText('totalDays', days.size);
    }

    function renderCourse(session) {
        return `
            <article class="course-card">
                <div class="course-time">
                    Tiết ${escapeHTML(session.startPeriod)}
                    – ${escapeHTML(session.endPeriod)}
                </div>

                <h3 class="course-name">
                    ${escapeHTML(session.subjectName)}
                </h3>

                <div class="course-code">
                    ${escapeHTML(session.courseCode)}
                </div>

                <div class="course-info">
                    <span>
                        <span>👨‍🏫</span>
                        ${escapeHTML(session.teacherName)}
                    </span>

                    <span>
                        <span>📍</span>
                        ${escapeHTML(session.room)}
                    </span>

                    <span>
                        <span>📖</span>
                        ${escapeHTML(session.subjectCode)}
                    </span>
                </div>
            </article>
        `;
    }

    function renderSchedule(sessions) {
        const grid = $('scheduleGrid');
        const empty = $('emptyState');
        const loading = $('loadingState');

        loading.classList.add('hidden');

        setText('resultCount', `${sessions.length} buổi học`);

        updateSummary(sessions);

        if (!sessions.length) {
            grid.innerHTML = '';
            grid.classList.add('hidden');
            empty.classList.remove('hidden');
            return;
        }

        empty.classList.add('hidden');
        grid.classList.remove('hidden');

        const selectedDay = $('dayFilter').value;

        const days = selectedDay
            ? [Number(selectedDay)]
            : [2, 3, 4, 5, 6, 7, 8];

        grid.innerHTML = days.map(day => {
            const daySessions = sessions.filter(
                session => session.day === day
            );

            return `
                <section class="day-column">
                    <div class="day-heading">
                        <strong>${getDayName(day)}</strong>
                        <span>${daySessions.length} buổi học</span>
                    </div>

                    <div class="day-courses">
                        ${
                            daySessions.length
                                ? daySessions.map(renderCourse).join('')
                                : '<div class="day-empty">Không có lịch học</div>'
                        }
                    </div>
                </section>
            `;
        }).join('');
    }

    function applyFilters() {
        const semesterId = $('semesterFilter').value;
        const day = $('dayFilter').value;

        const filtered = allSessions.filter(session => {
            const matchesSemester =
                !semesterId || session.semesterId === semesterId;

            const matchesDay =
                !day || session.day === Number(day);

            return matchesSemester && matchesDay;
        });

        renderSchedule(filtered);
    }

    async function loadSchedule() {
        const loading = $('loadingState');
        const empty = $('emptyState');
        const grid = $('scheduleGrid');
        const refreshButton = $('refreshButton');

        loading.classList.remove('hidden');
        empty.classList.add('hidden');
        grid.classList.add('hidden');

        refreshButton.disabled = true;
        hideError();

        try {
            const profileResult = await fetchAPI('/api/students/me');

            if (!profileResult) return;

            const student = profileResult.data || {};

            const user = JSON.parse(
                localStorage.getItem('user') || '{}'
            );

            setText(
                'headerName',
                student.fullName ||
                user.fullName ||
                user.username ||
                'Sinh viên'
            );

            const enrollmentResult = await fetchAPI(
                '/api/enrollments/my-enrollments'
            );

            if (!enrollmentResult) return;

            allEnrollments = Array.isArray(enrollmentResult.data)
                ? enrollmentResult.data
                : [];

            allSessions = normalizeEnrollments(allEnrollments);

            loadSemesterOptions();
            applyFilters();

        } catch (error) {
            console.error('Lỗi tải lịch học:', error);

            loading.classList.add('hidden');
            grid.classList.add('hidden');
            empty.classList.add('hidden');

            showError(
                error.message || 'Không thể tải thời khóa biểu.'
            );
        } finally {
            refreshButton.disabled = false;
        }
    }

    $('semesterFilter').addEventListener('change', applyFilters);

    $('dayFilter').addEventListener('change', applyFilters);

    $('resetFilter').addEventListener('click', () => {
        $('semesterFilter').value = '';
        $('dayFilter').value = '';
        applyFilters();
    });

    $('refreshButton').addEventListener('click', loadSchedule);

    $('logoutButton').addEventListener('click', () => {
        if (!confirm('Bạn có chắc chắn muốn đăng xuất không?')) {
            return;
        }

        localStorage.removeItem('token');
        localStorage.removeItem('user');

        window.location.replace('/login.html');
    });

    loadSchedule();
})();
