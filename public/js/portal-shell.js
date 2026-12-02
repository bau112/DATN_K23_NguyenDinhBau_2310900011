
(function () {
    'use strict';

    const path = window.location.pathname;
    const file = path.split('/').pop() || 'dashboard.html';

    if (file === 'dashboard.html' || file === '') {
        return;
    }

    if (document.querySelector('.ntu-shell')) {
        return;
    }

    const studentPages = [
        ['profile.html', '/profile.html', '♙', 'Thông tin sinh viên'],
        ['curriculum.html', '/curriculum.html', '▤', 'Chương trình đào tạo'],
        ['grades.html', '/grades.html', '▥', 'Điểm học tập'],
        ['conduct-scores.html', '/conduct-scores.html', '★', 'Điểm rèn luyện'],
        ['schedule.html', '/schedule.html', '▦', 'Lịch học'],
        ['exam-schedule.html', '/exam-schedule.html', '▧', 'Lịch thi'],
        ['course-registration.html', '/course-registration.html', '＋', 'Đăng ký học'],
        ['tuition.html', '/tuition.html', '₫', 'Học phí'],
        ['academic-warnings.html', '/academic-warnings.html', '!', 'Cảnh báo học vụ'],
        ['feedback.html', '/feedback.html', '✉', 'Phản hồi nhà trường']
    ];

    const adminPages = [
        ['dashboard.html', '/dashboard.html', '⌂', 'Tổng quan'],
        ['students.html', '/students.html', '♙', 'Quản lý sinh viên'],
        ['classes.html', '/classes.html', '▦', 'Quản lý lớp học'],
        ['teachers.html', '/teachers.html', '♟', 'Quản lý giảng viên'],
        ['subjects.html', '/subjects.html', '▤', 'Quản lý môn học'],
        ['semesters.html', '/semesters.html', '▧', 'Quản lý học kỳ'],
        ['course-offerings.html', '/course-offerings.html', '▣', 'Lớp học phần'],
        ['enrollments.html', '/enrollments.html', '＋', 'Đăng ký học phần'],
        ['admin-grades.html', '/admin-grades.html', '▥', 'Quản lý điểm'],
        ['admin-conduct-scores.html', '/admin-conduct-scores.html', '★', 'Quản lý điểm rèn luyện'],
        ['admin-attendance.html', '/admin-attendance.html', '◷', 'Quản lý điểm danh']
    ];

   const teacherPages = [
    ['students.html', '/students.html', '♙', 'Sinh viên'],
    ['teacher-courses.html', '/teacher-courses.html', '▣', 'Học phần giảng dạy'],
    ['teacher-grades.html', '/teacher-grades.html', '▥', 'Quản lý điểm'],
    ['teacher-attendance.html', '/teacher-attendance.html', '◷', 'Điểm danh']
];

    const roleConfig = {
        Student: {
            pages: studentPages,
            label: 'CỔNG THÔNG TIN SINH VIÊN',
            name: 'Sinh viên'
        },
        Teacher: {
            pages: teacherPages,
            label: 'CỔNG THÔNG TIN GIẢNG VIÊN',
            name: 'Giảng viên'
        },
        Admin: {
            pages: adminPages,
            label: 'QUẢN TRỊ HỆ THỐNG',
            name: 'Quản trị viên'
        }
    };

    async function initializeShell() {
        const token = localStorage.getItem('token');

        if (!token) {
            window.location.replace('/login.html');
            return;
        }

        let account;

        try {
            const response = await fetch('/api/auth/me', {
                method: 'GET',
                headers: {
                    Authorization: `Bearer ${token}`
                }
            });

            if (!response.ok) {
                throw new Error('Phiên đăng nhập không hợp lệ');
            }

            const result = await response.json();

            if (!result.success || !result.data) {
                throw new Error('Không thể xác thực tài khoản');
            }

            account = result.data;
        } catch (error) {
            localStorage.removeItem('token');
            localStorage.removeItem('user');
            window.location.replace('/login.html');
            return;
        }

        const config = roleConfig[account.role];

        if (!config) {
            window.location.replace('/login.html');
            return;
        }

        const links = config.pages;
        const currentPage = links.find(item => item[0] === file);

        if (!currentPage) {
            window.location.replace('/dashboard.html');
            return;
        }

        const contentSelectors = [
        '.page > .content',
        '.profile-page > .container',
        '.grades-page > .container',
        '.curriculum-page > .container',
        '.conduct-page > .container',
        '.page-content',
        'main .content'
        ];

        let content = null;

        for (const selector of contentSelectors) {
            content = document.querySelector(selector);

            if (content) {
                break;
            }
        }

        if (!content) {
            console.warn('NTU Shell: Không tìm thấy vùng nội dung:', file);
            return;
        }

        const oldHeader = document.querySelector(
        '.page > .topbar, .profile-page > .topbar, .grades-page > .topbar, .curriculum-page > .topbar'
        );

        const oldLogoutButton = document.getElementById('logoutButton');

        const displayName =
            account.fullName ||
            account.username ||
            config.name;

        const shell = document.createElement('div');
        shell.className = 'ntu-shell';

        const sidebar = document.createElement('aside');
        sidebar.className = 'ntu-sidebar';
        sidebar.id = 'ntuSidebar';
        sidebar.setAttribute('aria-label', 'Thanh điều hướng');

        sidebar.innerHTML = `
            <a class="ntu-brand" href="/dashboard.html">
                <span class="ntu-brand-mark">NTU</span>
                <span class="ntu-brand-copy">
                    <strong>ĐẠI HỌC NGUYỄN TRÃI</strong>
                    <small>HỆ THỐNG QUẢN LÝ ĐÀO TẠO</small>
                </span>
            </a>

            <div class="ntu-nav-label">${config.label}</div>

            <nav class="ntu-nav" aria-label="Điều hướng chính"></nav>

            <div class="ntu-sidebar-footer"></div>
        `;

        const nav = sidebar.querySelector('.ntu-nav');
        const usedUrls = new Set();
        const usedLabels = new Set();

        links.forEach(([page, url, icon, label]) => {
            const normalizedUrl = url.toLowerCase();
            const normalizedLabel = label.trim().toLowerCase();

            if (usedUrls.has(normalizedUrl) || usedLabels.has(normalizedLabel)) {
                return;
            }

            usedUrls.add(normalizedUrl);
            usedLabels.add(normalizedLabel);

            const link = document.createElement('a');
            link.href = url;
            link.className = 'ntu-nav-link';

            if (file === page) {
                link.classList.add('active');
                link.setAttribute('aria-current', 'page');
            }

            const iconNode = document.createElement('span');
            iconNode.className = 'ntu-nav-icon';
            iconNode.setAttribute('aria-hidden', 'true');
            iconNode.textContent = icon;

            const labelNode = document.createElement('span');
            labelNode.className = 'ntu-nav-text';
            labelNode.textContent = label;

            link.append(iconNode, labelNode);
            nav.appendChild(link);
        });

        const footer = sidebar.querySelector('.ntu-sidebar-footer');

        function logout() {
            if (!confirm('Bạn có chắc chắn muốn đăng xuất không?')) {
                return;
            }

            localStorage.removeItem('token');
            localStorage.removeItem('user');

            window.location.replace('/login.html');
        }

        if (oldLogoutButton) {
            oldLogoutButton.id = 'logoutButton';
            oldLogoutButton.classList.add('ntu-logout');
            oldLogoutButton.addEventListener('click', logout);
            footer.appendChild(oldLogoutButton);
        } else {
            const logoutButton = document.createElement('button');

            logoutButton.type = 'button';
            logoutButton.id = 'logoutButton';
            logoutButton.className = 'ntu-logout';
            logoutButton.innerHTML = '<span aria-hidden="true">⇥</span> Đăng xuất';
            logoutButton.addEventListener('click', logout);

            footer.appendChild(logoutButton);
        }

        const main = document.createElement('main');
        main.className = 'ntu-main';

        const topbar = document.createElement('header');
        topbar.className = 'ntu-topbar';

        const left = document.createElement('div');
        left.className = 'ntu-topbar-left';

        const toggle = document.createElement('button');
        toggle.className = 'ntu-mobile-toggle';
        toggle.type = 'button';
        toggle.textContent = '☰';
        toggle.setAttribute('aria-label', 'Mở menu');
        toggle.setAttribute('aria-expanded', 'false');
        toggle.setAttribute('aria-controls', 'ntuSidebar');

        const title = document.createElement('span');
        title.className = 'ntu-topbar-title';
        title.textContent = currentPage[3];

        left.append(toggle, title);

        const user = document.createElement('div');
        user.className = 'ntu-topbar-user';

        const avatar = document.createElement('span');
        avatar.className = 'ntu-topbar-avatar';
        avatar.textContent = displayName.trim().charAt(0).toUpperCase();

        const details = document.createElement('div');
        details.className = 'ntu-topbar-user-details';

        const name = document.createElement('strong');
        name.className = 'ntu-topbar-user-name';
        name.textContent = displayName;

        const role = document.createElement('small');
        role.className = 'ntu-topbar-user-role';
        role.textContent = config.name;

        details.append(name, role);
        user.append(avatar, details);
        topbar.append(left, user);

        main.appendChild(topbar);

        const pageContent = document.createElement('div');
        pageContent.className = 'ntu-page-content';
        pageContent.appendChild(content);

        main.appendChild(pageContent);

        const backdrop = document.createElement('div');
        backdrop.className = 'ntu-backdrop';
        backdrop.setAttribute('aria-hidden', 'true');

        shell.append(sidebar, main, backdrop);

        document.body.insertBefore(shell, document.body.firstChild);

        if (oldHeader) {
            oldHeader.remove();
        }

        function closeMenu() {
            shell.classList.remove('ntu-menu-open');
            toggle.setAttribute('aria-expanded', 'false');
            toggle.setAttribute('aria-label', 'Mở menu');
        }

        function openMenu() {
            shell.classList.add('ntu-menu-open');
            toggle.setAttribute('aria-expanded', 'true');
            toggle.setAttribute('aria-label', 'Đóng menu');
        }

        toggle.addEventListener('click', function () {
            if (shell.classList.contains('ntu-menu-open')) {
                closeMenu();
            } else {
                openMenu();
            }
        });

        backdrop.addEventListener('click', closeMenu);

        nav.addEventListener('click', function (event) {
            if (event.target.closest('a')) {
                closeMenu();
            }
        });

        document.addEventListener('keydown', function (event) {
            if (event.key === 'Escape') {
                closeMenu();
            }
        });

        window.addEventListener('resize', function () {
            if (window.innerWidth > 900) {
                closeMenu();
            }
        });
    }

    initializeShell();
})();
