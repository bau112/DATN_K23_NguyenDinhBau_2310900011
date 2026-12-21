
(function () {
    'use strict';

    let currentUser = null;
    let initialized = false;

    const token = () => localStorage.getItem('token');

    function setText(id, value) {
        const element = document.getElementById(id);

        if (element) {
            element.textContent = value;
        }
    }

    function setHTML(id, html) {
        const element = document.getElementById(id);

        if (element) {
            element.innerHTML = html;
        }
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

    function getRoleName(role) {
        return {
            Admin: 'Quản trị viên',
            Teacher: 'Giảng viên',
            Student: 'Sinh viên'
        }[role] || 'Người dùng';
    }

    async function apiRequest(url) {
        const currentToken = token();

        if (!currentToken) {
            throw new Error('Phiên đăng nhập đã hết hạn.');
        }

        const response = await fetch(url, {
            headers: {
                Authorization: `Bearer ${currentToken}`
            }
        });

        const result = await response.json().catch(() => {
            throw new Error('Máy chủ trả về dữ liệu không hợp lệ.');
        });

        if (response.status === 401) {
            localStorage.removeItem('token');
            localStorage.removeItem('user');
            window.location.replace('/login.html');

            throw new Error('Phiên đăng nhập đã hết hạn.');
        }

        if (!response.ok || result.success === false) {
            throw new Error(
                result.message || 'Không thể tải dữ liệu.'
            );
        }

        return result;
    }

    function getTotal(result) {
        if (typeof result.total === 'number') {
            return result.total;
        }

        if (typeof result.pagination?.total === 'number') {
            return result.pagination.total;
        }

        if (typeof result.data?.total === 'number') {
            return result.data.total;
        }

        if (Array.isArray(result.data)) {
            return result.data.length;
        }

        return 0;
    }

    function getRegistry() {
        return window.NTU_FEATURE_REGISTRY || null;
    }

    function getDashboardFeatures(role) {
        const registry = getRegistry();

        return registry
            ? registry.getDashboardFeatures(role)
            : [];
    }

    function setupDashboardDate() {
        window.NTU_DASHBOARD_DATE = new Date().toLocaleDateString(
            'vi-VN',
            {
                weekday: 'long',
                day: '2-digit',
                month: '2-digit',
                year: 'numeric'
            }
        );
    }

    function getDisplayName(user) {
        return user.fullName ||
            user.username ||
            getRoleName(user.role);
    }

    function renderFeatureCards(role) {
        const features = getDashboardFeatures(role);

        if (!features.length) {
            return `
                <p class="empty-feature">
                    Chưa có chức năng được khai báo.
                </p>
            `;
        }

        return features.map(feature => `
            <a
                href="${escapeHTML(feature.url)}"
                class="shortcut-card feature-shortcut"
                data-feature-id="${escapeHTML(feature.id)}"
            >
                <span class="shortcut-icon">
                    ${escapeHTML(feature.icon)}
                </span>

                <strong>
                    ${escapeHTML(feature.label)}
                </strong>

                <small>Truy cập chức năng</small>
            </a>
        `).join('');
    }

    function renderFeatureOverview(role) {
        const features = getDashboardFeatures(role);

        if (!features.length) {
            return `
                <p class="empty-feature">
                    Chưa có chức năng được khai báo.
                </p>
            `;
        }

        return features.map(feature => `
            <a
                href="${escapeHTML(feature.url)}"
                class="overview-row"
                data-feature-id="${escapeHTML(feature.id)}"
            >
                <span class="overview-symbol">
                    ${escapeHTML(feature.icon)}
                </span>

                <span class="overview-copy">
                    <strong>
                        ${escapeHTML(feature.label)}
                    </strong>

                    <small>
                        Mở chức năng ${escapeHTML(
                            feature.label.toLowerCase()
                        )}
                    </small>
                </span>

                <span class="overview-action">
                    Mở chức năng →
                </span>
            </a>
        `).join('');
    }

    function renderAdminDashboard(user) {
        const content = document.getElementById('dashboardContent');

        if (!content) return;

        content.innerHTML = `
            <section class="page-intro">
                <div>
                    <p class="eyebrow">
                        NTU · CỔNG QUẢN LÝ ĐÀO TẠO
                    </p>

                    <h1>Tổng quan hệ thống</h1>

                    <p class="intro-text">
                        Xin chào
                        <strong>${escapeHTML(getDisplayName(user))}</strong>,
                        chúc bạn một ngày làm việc hiệu quả.
                    </p>
                </div>

                <div class="academic-year">
                    <span class="calendar-icon">▦</span>

                    <span>
                        <small>NĂM HỌC</small>
                        <strong>2026 – 2027</strong>
                    </span>
                </div>
            </section>

            <section class="stats-grid">
                <article class="stat-card stat-blue">
                    <div class="stat-icon">♙</div>

                    <div class="stat-info">
                        <span>Tổng số sinh viên</span>
                        <strong id="studentCount">—</strong>
                        <small id="studentHint">Đang tải dữ liệu</small>
                    </div>

                    <span class="stat-decoration">01</span>
                </article>

                <article class="stat-card stat-green">
                    <div class="stat-icon">▦</div>

                    <div class="stat-info">
                        <span>Lớp học</span>
                        <strong id="classCount">—</strong>
                        <small id="classHint">Đang tải dữ liệu</small>
                    </div>

                    <span class="stat-decoration">02</span>
                </article>

                <article class="stat-card stat-amber">
                    <div class="stat-icon">▤</div>

                    <div class="stat-info">
                        <span>Môn học</span>
                        <strong id="subjectCount">—</strong>
                        <small id="subjectHint">Đang tải dữ liệu</small>
                    </div>

                    <span class="stat-decoration">03</span>
                </article>

                <article class="stat-card stat-violet">
                    <div class="stat-icon">▧</div>

                    <div class="stat-info">
                        <span>Lịch thi</span>
                        <strong id="examCount">—</strong>
                        <small id="examHint">Đang tải dữ liệu</small>
                    </div>

                    <span class="stat-decoration">04</span>
                </article>
            </section>

            <section class="content-grid">
                <article class="panel activity-panel">
                    <div class="panel-heading">
                        <div>
                            <p class="eyebrow">DANH MỤC CHỨC NĂNG</p>
                            <h2>Quản lý hệ thống</h2>
                        </div>

                        <span class="live-label">
                            <i></i>
                            Theo vai trò
                        </span>
                    </div>

                    <div class="overview-list">
                        ${renderFeatureOverview('Admin')}
                    </div>
                </article>

                <article class="panel notice-panel">
                    <div class="panel-heading">
                        <div>
                            <p class="eyebrow">THÔNG TIN</p>
                            <h2>Thông tin hệ thống</h2>
                        </div>

                        <span class="notice-icon">ⓘ</span>
                    </div>

                    <div class="notice-item">
                        <span class="notice-dot dot-blue"></span>

                        <div>
                            <strong>Quản lý đào tạo</strong>
                            <p>
                                Quản lý sinh viên, lớp học, giảng viên,
                                môn học và học kỳ.
                            </p>
                        </div>
                    </div>

                    <div class="notice-item">
                        <span class="notice-dot dot-green"></span>

                        <div>
                            <strong>Kết quả học tập</strong>
                            <p>
                                Theo dõi điểm học tập, điểm rèn luyện
                                và điểm danh.
                            </p>
                        </div>
                    </div>

                    <div class="notice-item">
                        <span class="notice-dot dot-orange"></span>

                        <div>
                            <strong>Lịch thi</strong>
                            <p>
                                Quản lý lịch thi và thông tin kỳ thi
                                của các học phần.
                            </p>
                        </div>
                    </div>

                    <div class="system-note">
                        <strong>NTU System</strong>
                        <span>
                            Hệ thống quản lý điểm học tập sinh viên
                        </span>
                    </div>
                </article>
            </section>

            <section class="bottom-grid">
                <article class="panel shortcuts-panel">
                    <div class="panel-heading">
                        <div>
                            <p class="eyebrow">TRUY CẬP NHANH</p>
                            <h2>Tất cả chức năng quản trị</h2>
                        </div>
                    </div>

                    <div class="shortcut-grid">
                        ${renderFeatureCards('Admin')}
                    </div>
                </article>

                <article class="campus-banner">
                    <div class="banner-content">
                        <p>TRƯỜNG ĐẠI HỌC NGUYỄN TRÃI</p>

                        <h2>
                            Tri thức hôm nay<br>
                            Kiến tạo ngày mai
                        </h2>

                        <span>
                            Hệ thống quản lý đào tạo NTU
                        </span>
                    </div>

                    <div class="banner-seal">NTU</div>
                </article>
            </section>

            <footer class="page-footer">
                © 2026 NTU System · Hệ thống quản lý điểm học tập sinh viên
            </footer>
        `;

        loadAdminStatistics();
    }

    async function loadAdminStatistics() {
        const requests = [
            [
                'studentCount',
                'studentHint',
                '/api/students?page=1&limit=1',
                'Sinh viên trong hệ thống'
            ],
            [
                'classCount',
                'classHint',
                '/api/classes?page=1&limit=1',
                'Lớp học trong hệ thống'
            ],
            [
                'subjectCount',
                'subjectHint',
                '/api/subjects?page=1&limit=1',
                'Môn học trong hệ thống'
            ],
            [
                'examCount',
                'examHint',
                '/api/exam-schedules?page=1&limit=1',
                'Lịch thi trong hệ thống'
            ]
        ];

        await Promise.all(requests.map(async ([
            countId,
            hintId,
            url,
            hint
        ]) => {
            try {
                const result = await apiRequest(url);

                setText(
                    countId,
                    getTotal(result).toLocaleString('vi-VN')
                );

                setText(hintId, hint);

            } catch (error) {
                console.error(`Lỗi tải thống kê ${countId}:`, error);

                setText(countId, '—');
                setText(hintId, 'Chưa tải được dữ liệu');
            }
        }));
    }

    function renderStudentDashboard(user) {
        const content = document.getElementById('dashboardContent');

        if (!content) return;

        content.innerHTML = `
            <section class="page-intro">
                <div>
                    <p class="eyebrow">
                        NTU · CỔNG THÔNG TIN SINH VIÊN
                    </p>

                    <h1>Không gian học tập</h1>

                    <p class="intro-text">
                        Xin chào
                        <strong>${escapeHTML(getDisplayName(user))}</strong>,
                        chúc bạn có một ngày học tập hiệu quả.
                    </p>
                </div>

                <div class="academic-year">
                    <span class="calendar-icon">▦</span>

                    <span>
                        <small>NĂM HỌC</small>
                        <strong>2026 – 2027</strong>
                    </span>
                </div>
            </section>

            <section class="stats-grid">
                <article class="stat-card stat-blue">
                    <div class="stat-icon">♙</div>

                    <div class="stat-info">
                        <span>Mã sinh viên</span>
                        <strong id="studentCode">—</strong>
                        <small>Thông tin cá nhân</small>
                    </div>

                    <span class="stat-decoration">01</span>
                </article>

                <article class="stat-card stat-green">
                    <div class="stat-icon">▧</div>

                    <div class="stat-info">
                        <span>Lớp hành chính</span>
                        <strong id="studentClass">—</strong>
                        <small>Lớp đang theo học</small>
                    </div>

                    <span class="stat-decoration">02</span>
                </article>

                <article class="stat-card stat-amber">
                    <div class="stat-icon">▨</div>

                    <div class="stat-info">
                        <span>Số học phần có điểm</span>
                        <strong id="gradeCount">—</strong>
                        <small>Kết quả đã ghi nhận</small>
                    </div>

                    <span class="stat-decoration">03</span>
                </article>

                <article class="stat-card stat-violet">
                    <div class="stat-icon">★</div>

                    <div class="stat-info">
                        <span>Điểm trung bình</span>
                        <strong id="averageScore">—</strong>
                        <small>Trung bình các học phần có điểm</small>
                    </div>

                    <span class="stat-decoration">04</span>
                </article>
            </section>

            <section class="content-grid">
                <article class="panel activity-panel">
                    <div class="panel-heading">
                        <div>
                            <p class="eyebrow">HỌC TẬP</p>
                            <h2>Kết quả học tập gần đây</h2>
                        </div>

                        <a href="/grades.html" class="overview-action">
                            Xem tất cả →
                        </a>
                    </div>

                    <div id="recentGrades" class="overview-list">
                        <p>Đang tải kết quả học tập...</p>
                    </div>
                </article>

                <article class="panel notice-panel">
                    <div class="panel-heading">
                        <div>
                            <p class="eyebrow">HỒ SƠ SINH VIÊN</p>
                            <h2>Thông tin của tôi</h2>
                        </div>

                        <span class="notice-icon">ⓘ</span>
                    </div>

                    <div class="notice-item">
                        <span class="notice-dot dot-blue"></span>

                        <div>
                            <strong>Thông tin cá nhân</strong>
                            <p>
                                Xem và kiểm tra thông tin hồ sơ sinh viên.
                            </p>
                        </div>
                    </div>

                    <div class="notice-item">
                        <span class="notice-dot dot-green"></span>

                        <div>
                            <strong>Kết quả học tập</strong>
                            <p>
                                Theo dõi điểm số và kết quả các học phần.
                            </p>
                        </div>
                    </div>

                    <div class="notice-item">
                        <span class="notice-dot dot-orange"></span>

                        <div>
                            <strong>Điểm danh</strong>
                            <p>
                                Theo dõi tình hình chuyên cần trong quá trình học tập.
                            </p>
                        </div>
                    </div>

                    <div class="system-note">
                        <strong>NTU Student Portal</strong>
                        <span>Cổng thông tin sinh viên</span>
                    </div>
                </article>
            </section>

            <section class="panel enrollment-panel" id="myEnrollments">
                <div class="panel-heading">
                    <div>
                        <p class="eyebrow">KẾ HOẠCH HỌC TẬP</p>
                        <h2>Học phần đã đăng ký</h2>
                    </div>

                    <span class="overview-action" id="enrollmentCount">
                        0 học phần
                    </span>
                </div>

                <div id="enrollmentList" class="overview-list">
                    <p>Đang tải danh sách học phần...</p>
                </div>
            </section>

            <section class="panel enrollment-panel" id="myAttendance">
                <div class="panel-heading">
                    <div>
                        <p class="eyebrow">THEO DÕI CHUYÊN CẦN</p>
                        <h2>Lịch sử điểm danh</h2>
                    </div>

                    <span class="overview-action" id="attendanceCount">
                        0 buổi học
                    </span>
                </div>

                <div id="attendanceList" class="overview-list">
                    <p>Đang tải lịch sử điểm danh...</p>
                </div>
            </section>

            <section class="panel shortcuts-panel">
                <div class="panel-heading">
                    <div>
                        <p class="eyebrow">TRUY CẬP NHANH</p>
                        <h2>Các chức năng sinh viên</h2>
                    </div>
                </div>

                <div class="shortcut-grid">
                    ${renderFeatureCards('Student')}
                </div>
            </section>

            <footer class="page-footer">
                © 2026 NTU System · Cổng thông tin sinh viên
            </footer>
        `;

        loadStudentData(user);
    }

    async function loadStudentData(user) {
        const results = await Promise.allSettled([
            apiRequest('/api/students/me'),
            apiRequest('/api/grades/my-results'),
            apiRequest('/api/enrollments/my-enrollments'),
            apiRequest('/api/attendance/my-attendance')
        ]);

        const [
            profileResult,
            gradesResult,
            enrollmentsResult,
            attendanceResult
        ] = results;

        if (profileResult.status === 'fulfilled') {
            const raw = profileResult.value.data || {};

            const student =
                raw.student ||
                raw.profile ||
                raw;

            const classInfo =
                student.classId ||
                student.class ||
                {};

            setText(
                'studentCode',
                student.studentCode ||
                student.studentId ||
                user.studentId ||
                'Chưa có'
            );

            setText(
                'studentClass',
                classInfo.classCode ||
                classInfo.className ||
                student.className ||
                student.classCode ||
                'Chưa cập nhật'
            );

        } else {
            setText('studentCode', 'Chưa liên kết');
            setText('studentClass', 'Chưa có dữ liệu');
        }

        if (gradesResult.status === 'fulfilled') {
            const data = gradesResult.value.data;

            const grades = Array.isArray(data)
                ? data
                : Array.isArray(data?.grades)
                    ? data.grades
                    : [];

            renderStudentGrades(grades);

        } else {
            setText('gradeCount', '—');
            setText('averageScore', '—');

            setHTML(
                'recentGrades',
                '<p>Không tải được kết quả học tập.</p>'
            );
        }

        if (enrollmentsResult.status === 'fulfilled') {
            const data = enrollmentsResult.value.data;

            const enrollments = Array.isArray(data)
                ? data
                : Array.isArray(data?.enrollments)
                    ? data.enrollments
                    : [];

            renderStudentEnrollments(enrollments);

        } else {
            setText('enrollmentCount', '— học phần');

            setHTML(
                'enrollmentList',
                '<p>Không tải được danh sách học phần.</p>'
            );
        }

        if (attendanceResult.status === 'fulfilled') {
            const data = attendanceResult.value.data;

            const attendances = Array.isArray(data)
                ? data
                : Array.isArray(data?.attendances)
                    ? data.attendances
                    : [];

            renderStudentAttendance(attendances);

        } else {
            setText('attendanceCount', '— buổi học');

            setHTML(
                'attendanceList',
                '<p>Không tải được lịch sử điểm danh.</p>'
            );
        }
    }

    function renderStudentGrades(grades) {
        const scores = grades
            .map(item => Number(item.totalScore))
            .filter(score => Number.isFinite(score));

        const average = scores.length
            ? scores.reduce((sum, score) => sum + score, 0) / scores.length
            : null;

        setText('gradeCount', String(grades.length));

        setText(
            'averageScore',
            average === null ? '—' : average.toFixed(2)
        );

        const container = document.getElementById('recentGrades');

        if (!container) return;

        if (!grades.length) {
            container.innerHTML = `
                <div class="overview-row">
                    <span class="overview-symbol">▨</span>

                    <span class="overview-copy">
                        <strong>Chưa có kết quả học tập</strong>
                        <small>
                            Kết quả học phần sẽ hiển thị khi được cập nhật.
                        </small>
                    </span>
                </div>
            `;

            return;
        }

        container.innerHTML = grades.slice(0, 5).map(item => {
            const offering =
                item.courseOffering ||
                item.courseOfferingId ||
                {};

            const courseName =
                offering.courseCode ||
                offering.subjectId?.subjectName ||
                offering.subjectName ||
                item.courseCode ||
                item.courseName ||
                'Học phần';

            const score = Number(item.totalScore);

            const scoreText = Number.isFinite(score)
                ? score.toFixed(1)
                : '—';

            return `
                <div class="overview-row">
                    <span class="overview-symbol">▨</span>

                    <span class="overview-copy">
                        <strong>${escapeHTML(courseName)}</strong>

                        <small>
                            Điểm chữ: ${escapeHTML(item.letterGrade || 'Chưa xếp loại')}
                            · ${escapeHTML(item.result || 'Chưa xác định')}
                        </small>
                    </span>

                    <span class="overview-action">
                        ${escapeHTML(scoreText)}
                    </span>
                </div>
            `;
        }).join('');
    }

    function renderStudentEnrollments(enrollments) {
        setText(
            'enrollmentCount',
            `${enrollments.length} học phần`
        );

        const container = document.getElementById('enrollmentList');

        if (!container) return;

        if (!enrollments.length) {
            container.innerHTML = `
                <div class="overview-row">
                    <span class="overview-symbol">▧</span>

                    <span class="overview-copy">
                        <strong>Chưa có học phần đăng ký</strong>
                        <small>
                            Các học phần được phân công sẽ hiển thị tại đây.
                        </small>
                    </span>
                </div>
            `;

            return;
        }

        const statusNames = {
            Enrolled: 'Đã đăng ký',
            Cancelled: 'Đã hủy',
            Completed: 'Đã hoàn thành'
        };

        container.innerHTML = enrollments.map(item => {
            const offering =
                item.courseOfferingId ||
                item.courseOffering ||
                {};

            const subject = offering.subjectId || {};
            const semester = offering.semesterId || {};
            const teacher = offering.teacherId || {};

            const subjectName =
                subject.subjectName ||
                offering.courseCode ||
                'Học phần';

            const enrollmentDate = item.enrollmentDate
                ? new Date(item.enrollmentDate).toLocaleDateString('vi-VN')
                : 'Chưa cập nhật';

            return `
                <div class="overview-row enrollment-row">
                    <span class="overview-symbol">▧</span>

                    <span class="overview-copy">
                        <strong>${escapeHTML(subjectName)}</strong>

                        <small>
                            ${escapeHTML(subject.subjectCode || '')}
                            ${offering.courseCode
                                ? ` · ${escapeHTML(offering.courseCode)}`
                                : ''}
                            · ${escapeHTML(subject.credits ?? '—')} tín chỉ
                        </small>

                        <small>
                            ${escapeHTML(
                                semester.semesterName ||
                                semester.semesterCode ||
                                'Chưa cập nhật'
                            )}
                            · Giảng viên:
                            ${escapeHTML(teacher.fullName || 'Chưa phân công')}
                        </small>

                        <small>
                            Ngày đăng ký: ${escapeHTML(enrollmentDate)}
                        </small>
                    </span>

                    <span class="overview-action">
                        ${escapeHTML(
                            statusNames[item.status] ||
                            item.status ||
                            'Chưa xác định'
                        )}
                    </span>
                </div>
            `;
        }).join('');
    }

    function renderStudentAttendance(attendances) {
        setText(
            'attendanceCount',
            `${attendances.length} buổi học`
        );

        const container = document.getElementById('attendanceList');

        if (!container) return;

        if (!attendances.length) {
            container.innerHTML = `
                <div class="overview-row">
                    <span class="overview-symbol">◷</span>

                    <span class="overview-copy">
                        <strong>Chưa có dữ liệu điểm danh</strong>
                        <small>
                            Lịch sử điểm danh sẽ hiển thị khi được ghi nhận.
                        </small>
                    </span>
                </div>
            `;

            return;
        }

        const attendanceNames = {
            Present: 'Có mặt',
            Absent: 'Vắng',
            Late: 'Đi muộn',
            Excused: 'Vắng có phép',
            Partial: 'Chờ giảng viên duyệt'
        };

        const recognitionNames = {
            Recognized: 'Đã nhận diện',
            NotRecognized: 'Không nhận diện',
            Pending: 'Chờ nhận diện'
        };

        const methodNames = {
            FaceRecognition: 'Nhận diện khuôn mặt',
            Manual: 'Điểm danh thủ công'
        };

        container.innerHTML = attendances.map(item => {
            const offering =
                item.courseOfferingId ||
                item.courseOffering ||
                {};

            const subject = offering.subjectId || {};
            const semester = offering.semesterId || {};

            const sessionDate = item.sessionDate
                ? new Date(item.sessionDate).toLocaleDateString('vi-VN')
                : 'Chưa cập nhật';

            const checkInTime = item.checkInTime
                ? new Date(item.checkInTime).toLocaleTimeString('vi-VN', {
                    hour: '2-digit',
                    minute: '2-digit'
                })
                : 'Chưa ghi nhận';

            return `
                <div class="overview-row enrollment-row">
                    <span class="overview-symbol">◷</span>

                    <span class="overview-copy">
                        <strong>
                            ${escapeHTML(
                                subject.subjectName ||
                                offering.courseCode ||
                                'Học phần'
                            )}
                        </strong>

                        <small>
                            ${escapeHTML(subject.subjectCode || '')}
                            ${offering.courseCode
                                ? ` · ${escapeHTML(offering.courseCode)}`
                                : ''}
                            · Buổi ${escapeHTML(item.sessionNumber || '—')}
                        </small>

                        <small>
                            Ngày học: ${escapeHTML(sessionDate)}
                            · ${escapeHTML(
                                semester.semesterName ||
                                semester.semesterCode ||
                                ''
                            )}
                        </small>

                        <small>
                            Giờ điểm danh: ${escapeHTML(checkInTime)}
                        </small>

                        <small>
                            ${escapeHTML(
                                recognitionNames[item.recognitionStatus] ||
                                item.recognitionStatus ||
                                'Chưa xác định'
                            )}
                            · ${escapeHTML(
                                methodNames[item.method] ||
                                item.method ||
                                'Chưa xác định'
                            )}
                        </small>
                    </span>

                    <span class="overview-action">
                        ${escapeHTML(
                            attendanceNames[item.attendanceStatus] ||
                            item.attendanceStatus ||
                            'Chưa xác định'
                        )}
                    </span>
                </div>
            `;
        }).join('');
    }

    function renderTeacherDashboard(user) {
        const content = document.getElementById('dashboardContent');

        if (!content) return;

        content.innerHTML = `
            <section class="page-intro">
                <div>
                    <p class="eyebrow">
                        NTU · CỔNG THÔNG TIN GIẢNG VIÊN
                    </p>

                    <h1>Không gian giảng viên</h1>

                    <p class="intro-text">
                        Xin chào
                        <strong>${escapeHTML(getDisplayName(user))}</strong>,
                        chúc thầy/cô có một ngày làm việc hiệu quả.
                    </p>
                </div>

                <div class="academic-year">
                    <span class="calendar-icon">▦</span>

                    <span>
                        <small>NĂM HỌC</small>
                        <strong>2026 – 2027</strong>
                    </span>
                </div>
            </section>

            <section class="content-grid">
                <article class="panel activity-panel">
                    <div class="panel-heading">
                        <div>
                            <p class="eyebrow">CÔNG VIỆC GIẢNG DẠY</p>
                            <h2>Chức năng giảng viên</h2>
                        </div>

                        <span class="live-label">
                            <i></i>
                            Theo vai trò
                        </span>
                    </div>

                    <div class="overview-list">
                        ${renderFeatureOverview('Teacher')}
                    </div>
                </article>

                <article class="panel notice-panel">
                    <div class="panel-heading">
                        <div>
                            <p class="eyebrow">THÔNG TIN</p>
                            <h2>Khu vực giảng viên</h2>
                        </div>

                        <span class="notice-icon">ⓘ</span>
                    </div>

                    <div class="notice-item">
                        <span class="notice-dot dot-blue"></span>

                        <div>
                            <strong>Học phần giảng dạy</strong>
                            <p>
                                Theo dõi các học phần được phân công.
                            </p>
                        </div>
                    </div>

                    <div class="notice-item">
                        <span class="notice-dot dot-green"></span>

                        <div>
                            <strong>Kết quả học tập</strong>
                            <p>
                                Hỗ trợ theo dõi và đánh giá kết quả học tập.
                            </p>
                        </div>
                    </div>

                    <div class="notice-item">
                        <span class="notice-dot dot-orange"></span>

                        <div>
                            <strong>Điểm danh</strong>
                            <p>
                                Quản lý tình hình tham gia học tập.
                            </p>
                        </div>
                    </div>

                    <div class="system-note">
                        <strong>NTU Teacher Portal</strong>
                        <span>Khu vực làm việc giảng viên</span>
                    </div>
                </article>
            </section>

            <section class="panel shortcuts-panel">
                <div class="panel-heading">
                    <div>
                        <p class="eyebrow">TRUY CẬP NHANH</p>
                        <h2>Các chức năng giảng viên</h2>
                    </div>
                </div>

                <div class="shortcut-grid">
                    ${renderFeatureCards('Teacher')}
                </div>
            </section>

            <footer class="page-footer">
                © 2026 NTU System · Khu vực làm việc giảng viên
            </footer>
        `;
    }

    function initializeDashboard(event) {
        if (initialized) return;

        const detail = event?.detail || {};

        const user =
            detail.user ||
            window.NTU_CURRENT_USER;

        if (!user) {
            return;
        }

        if (!getRegistry()) {
            console.error('Không tìm thấy NTU_FEATURE_REGISTRY.');
            return;
        }

        const content = document.getElementById('dashboardContent');

        if (!content) {
            console.error('Không tìm thấy vùng dashboardContent.');
            return;
        }

        initialized = true;
        currentUser = user;

        setupDashboardDate();

        if (user.role === 'Admin') {
            renderAdminDashboard(user);

        } else if (user.role === 'Student') {
            renderStudentDashboard(user);

        } else if (user.role === 'Teacher') {
            renderTeacherDashboard(user);

        } else {
            content.innerHTML = `
                <section class="page-intro">
                    <div>
                        <h1>Không có quyền truy cập</h1>
                        <p class="intro-text">
                            Vai trò tài khoản chưa được hỗ trợ.
                        </p>
                    </div>
                </section>
            `;
        }
    }

    document.addEventListener(
        'ntu-shell-ready',
        initializeDashboard
    );

    if (window.NTU_CURRENT_USER) {
        initializeDashboard({
            detail: {
                user: window.NTU_CURRENT_USER,
                role: window.NTU_CURRENT_ROLE
            }
        });
    }
})();
