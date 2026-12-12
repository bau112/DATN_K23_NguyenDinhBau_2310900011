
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

    function loadFeatureRegistry() {
        if (window.NTU_FEATURE_REGISTRY) {
            return Promise.resolve(window.NTU_FEATURE_REGISTRY);
        }

        return new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = '/js/feature-registry.js';

            script.onload = () => {
                if (window.NTU_FEATURE_REGISTRY) {
                    resolve(window.NTU_FEATURE_REGISTRY);
                } else {
                    reject(new Error('Không tải được danh sách chức năng'));
                }
            };

            script.onerror = () => reject(
                new Error('Không thể tải feature-registry.js')
            );

            document.head.appendChild(script);
        });
    }

    async function initializeShell() {
        const token = localStorage.getItem('token');

        if (!token) {
            window.location.replace('/login.html');
            return;
        }

        let registry;
        let account;

        try {
            registry = await loadFeatureRegistry();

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

        const roleConfig = {
            Student: {
                label: 'CỔNG THÔNG TIN SINH VIÊN',
                name: 'Sinh viên'
            },
            Teacher: {
                label: 'CỔNG THÔNG TIN GIẢNG VIÊN',
                name: 'Giảng viên'
            },
            Admin: {
                label: 'QUẢN TRỊ HỆ THỐNG',
                name: 'Quản trị viên'
            }
        };

        const config = roleConfig[account.role];

        if (!config) {
            window.location.replace('/login.html');
            return;
        }

        const links = registry.getFeatures(account.role);
        const currentPage = registry.getFeatureByPage(account.role, file);

        if (!currentPage) {
            window.location.replace('/dashboard.html');
            return;
        }

        const contentSelectors = [
            '.page',
            '.profile-page',
            '.grades-page',
            '.curriculum-page',
            '.conduct-page',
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
            console.error('Không tìm thấy vùng nội dung của trang:', file);
            return;
        }

        const oldHeader = document.querySelector(
            '.page > .topbar, .profile-page > .topbar, .grades-page > .topbar, .curriculum-page > .topbar, .conduct-page > .topbar'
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

        links.forEach(feature => {
            const link = document.createElement('a');
            link.href = feature.url;
            link.className = 'ntu-nav-link';

            if (file === feature.page) {
                link.classList.add('active');
                link.setAttribute('aria-current', 'page');
            }

            const icon = document.createElement('span');
            icon.className = 'ntu-nav-icon';
            icon.setAttribute('aria-hidden', 'true');
            icon.textContent = feature.icon;

            const label = document.createElement('span');
            label.className = 'ntu-nav-text';
            label.textContent = feature.label;

            link.append(icon, label);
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
        title.textContent = currentPage.label;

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
