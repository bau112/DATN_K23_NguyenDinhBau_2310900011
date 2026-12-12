
(function () {
    'use strict';

    const API = '/api';
    const token = localStorage.getItem('token');

    const elements = {
        total: document.getElementById('totalExams'),
        upcoming: document.getElementById('upcomingExams'),
        completed: document.getElementById('completedExams'),
        keyword: document.getElementById('keyword'),
        semester: document.getElementById('semesterFilter'),
        period: document.getElementById('periodFilter'),
        status: document.getElementById('statusFilter'),
        reset: document.getElementById('resetFilter'),
        refresh: document.getElementById('refreshButton'),
        resultCount: document.getElementById('resultCount'),
        list: document.getElementById('examList'),
        loading: document.getElementById('loadingState'),
        empty: document.getElementById('emptyState'),
        error: document.getElementById('errorMessage')
    };

    let allExams = [];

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

    async function apiRequest(endpoint) {
        const response = await fetch(`${API}${endpoint}`, {
            headers: {
                Authorization: `Bearer ${token}`
            }
        });

        const result = await response.json();

        if (response.status === 401 || response.status === 403) {
            localStorage.removeItem('token');
            localStorage.removeItem('user');
            window.location.replace('/login.html');
            throw new Error('Phiên đăng nhập đã hết hạn.');
        }

        if (!response.ok || result.success === false) {
            throw new Error(result.message || 'Không thể tải dữ liệu.');
        }

        return result;
    }

    function extractArray(result) {
        if (Array.isArray(result)) return result;
        if (Array.isArray(result.data)) return result.data;
        if (Array.isArray(result.data?.data)) return result.data.data;
        if (Array.isArray(result.items)) return result.items;
        if (Array.isArray(result.examSchedules)) return result.examSchedules;
        return [];
    }

    function getCourse(exam) {
        return exam.courseOfferingId || {};
    }

    function getSubject(exam) {
        return getCourse(exam).subjectId || {};
    }

    function getSemester(exam) {
        return getCourse(exam).semesterId || {};
    }

    function getTeacher(exam) {
        return getCourse(exam).teacherId || {};
    }

    function getExamPeriod(value) {
        const labels = {
            Midterm: 'Giữa kỳ',
            Final: 'Cuối kỳ',
            Retake: 'Thi lại',
            Other: 'Khác'
        };

        return labels[value] || 'Khác';
    }

    function getExamType(value) {
        const labels = {
            Written: 'Thi viết',
            Practical: 'Thực hành',
            Oral: 'Vấn đáp',
            Online: 'Trực tuyến'
        };

        return labels[value] || 'Thi viết';
    }

    function getStatus(value) {
        const labels = {
            Scheduled: 'Đã lên lịch',
            Completed: 'Đã hoàn thành',
            Cancelled: 'Đã hủy'
        };

        return labels[value] || 'Đã lên lịch';
    }

    function formatDate(value) {
        if (!value) return '--';

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) return '--';

        return date.toLocaleDateString('vi-VN');
    }

    function getTimestamp(value) {
        if (!value) return 0;

        const date = new Date(value);
        return Number.isNaN(date.getTime()) ? 0 : date.getTime();
    }

    function getSemesterName(exam) {
        const semester = getSemester(exam);

        if (typeof semester === 'string') return 'Học kỳ';

        return semester.name ||
            semester.semesterName ||
            semester.semesterCode ||
            'Học kỳ';
    }

    function getCourseCode(exam) {
        const course = getCourse(exam);
        return course.courseCode || getSubject(exam).subjectCode || 'Chưa có mã';
    }

    function getSubjectName(exam) {
        const subject = getSubject(exam);
        return subject.name || subject.subjectName || getCourse(exam).name || 'Chưa có tên môn học';
    }

    function getTeacherName(exam) {
        const teacher = getTeacher(exam);

        if (typeof teacher === 'string') return 'Giảng viên';

        return teacher.fullName || teacher.username || 'Chưa cập nhật giảng viên';
    }

    function updateSummary(exams) {
        const now = new Date();

        const upcoming = exams.filter(exam =>
            exam.status === 'Scheduled' &&
            getTimestamp(exam.examDate) >= new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
        );

        const completed = exams.filter(exam => exam.status === 'Completed');

        elements.total.textContent = exams.length;
        elements.upcoming.textContent = upcoming.length;
        elements.completed.textContent = completed.length;
    }

    function populateSemesters(exams) {
        const selected = elements.semester.value;
        const semesters = new Map();

        exams.forEach(exam => {
            const semester = getSemester(exam);

            if (semester && typeof semester === 'object' && semester._id) {
                semesters.set(semester._id, getSemesterName(exam));
            }
        });

        elements.semester.innerHTML = '<option value="">Tất cả học kỳ</option>';

        semesters.forEach((name, id) => {
            const option = document.createElement('option');
            option.value = id;
            option.textContent = name;
            elements.semester.appendChild(option);
        });

        if (semesters.has(selected)) {
            elements.semester.value = selected;
        }
    }

    function getFilteredExams() {
        const keyword = elements.keyword.value.trim().toLowerCase();
        const semesterId = elements.semester.value;
        const period = elements.period.value;
        const status = elements.status.value;

        return allExams.filter(exam => {
            const course = getCourse(exam);
            const subject = getSubject(exam);
            const semester = getSemester(exam);

            const searchable = [
                course.courseCode,
                course.name,
                subject.subjectCode,
                subject.name,
                subject.subjectName,
                exam.room,
                getTeacherName(exam)
            ].join(' ').toLowerCase();

            const matchesKeyword = !keyword || searchable.includes(keyword);
            const matchesSemester = !semesterId || semester?._id === semesterId;
            const matchesPeriod = !period || (exam.examPeriod || 'Other') === period;
            const matchesStatus = !status || exam.status === status;

            return matchesKeyword && matchesSemester && matchesPeriod && matchesStatus;
        }).sort((a, b) => getTimestamp(a.examDate) - getTimestamp(b.examDate));
    }

    function renderExams() {
        const exams = getFilteredExams();

        elements.resultCount.textContent = `${exams.length} lịch thi`;
        elements.list.innerHTML = '';
        elements.empty.hidden = exams.length > 0;

        exams.forEach(exam => {
            const course = getCourse(exam);
            const subject = getSubject(exam);
            const status = exam.status || 'Scheduled';
            const period = exam.examPeriod || 'Other';

            const card = document.createElement('article');
            card.className = 'exam-card';

            card.innerHTML = `
                <div class="exam-card-top">
                    <div>
                        <div class="exam-course-code">${escapeHTML(getCourseCode(exam))}</div>
                        <div class="exam-course-name">${escapeHTML(getSubjectName(exam))}</div>
                    </div>
                    <span class="exam-period">${escapeHTML(getExamPeriod(period))}</span>
                </div>

                <div class="exam-details">
                    <div class="exam-detail">
                        <span>Ngày thi</span>
                        <strong>${escapeHTML(formatDate(exam.examDate))}</strong>
                    </div>
                    <div class="exam-detail time-detail">
                        <span>Thời gian</span>
                        <strong>${escapeHTML(exam.startTime || '--')} - ${escapeHTML(exam.endTime || '--')}</strong>
                    </div>
                    <div class="exam-detail">
                        <span>Phòng thi</span>
                        <strong>${escapeHTML(exam.room || '--')}</strong>
                    </div>
                    <div class="exam-detail">
                        <span>Hình thức thi</span>
                        <strong>${escapeHTML(getExamType(exam.examType))}</strong>
                    </div>
                    <div class="exam-detail">
                        <span>Học kỳ</span>
                        <strong>${escapeHTML(getSemesterName(exam))}</strong>
                    </div>
                    <div class="exam-detail">
                        <span>Lớp học phần</span>
                        <strong>${escapeHTML(course.courseCode || '--')}</strong>
                    </div>
                </div>

                <div class="exam-card-bottom">
                    <span class="exam-teacher">Giảng viên: ${escapeHTML(getTeacherName(exam))}</span>
                    <span class="exam-status status-${escapeHTML(status.toLowerCase())}">
                        ${escapeHTML(getStatus(status))}
                    </span>
                </div>
            `;

            elements.list.appendChild(card);
        });
    }

    async function loadExamSchedules() {
        elements.loading.hidden = false;
        elements.empty.hidden = true;
        elements.error.hidden = true;
        elements.list.innerHTML = '';

        try {
            const result = await apiRequest('/exam-schedules/my-exams');
            allExams = extractArray(result);

            populateSemesters(allExams);
            updateSummary(allExams);
            renderExams();
        } catch (error) {
            elements.error.textContent = error.message || 'Không thể tải lịch thi.';
            elements.error.hidden = false;
            elements.resultCount.textContent = 'Không tải được dữ liệu';
        } finally {
            elements.loading.hidden = true;
        }
    }

    elements.keyword.addEventListener('input', renderExams);
    elements.semester.addEventListener('change', renderExams);
    elements.period.addEventListener('change', renderExams);
    elements.status.addEventListener('change', renderExams);

    elements.reset.addEventListener('click', () => {
        elements.keyword.value = '';
        elements.semester.value = '';
        elements.period.value = '';
        elements.status.value = '';
        renderExams();
    });

    elements.refresh.addEventListener('click', loadExamSchedules);

    loadExamSchedules();
})();
