
(function () {
    'use strict';

    const path = window.location.pathname;
    const file = path.split('/').pop() || 'dashboard.html';

    const roleConfig = {
        Admin: {
            label: 'QUẢN TRỊ HỆ THỐNG',
            name: 'Quản trị viên'
        },
        Teacher: {
            label: 'CỔNG THÔNG TIN GIẢNG VIÊN',
            name: 'Giảng viên'
        },
        Student: {
            label: 'CỔNG THÔNG TIN SINH VIÊN',
            name: 'Sinh viên'
        }
    };

    function ensureRegistry() {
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
                    reject(new Error('Không khởi tạo được danh sách chức năng.'));
                }
            };

            script.onerror = () => {
                reject(new Error('Không tải được feature-registry.js.'));
            };

            document.head.appendChild(script);
        });
    }

    function handleUnauthorized() {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        window.location.replace('/login.html');
    }

    async function loadAccount() {
        const token = localStorage.getItem('token');

        if (!token) {
            handleUnauthorized();
            return null;
        }

        const response = await fetch('/api/auth/me', {
            headers: {
                Authorization: `Bearer ${token}`
            }
        });

        if (response.status === 401) {
            handleUnauthorized();
            return null;
        }

        const result = await response.json().catch(() => ({}));

        if (!response.ok || !result.success || !result.data) {
            throw new Error(
                result.message || 'Không thể xác thực tài khoản.'
            );
        }

        return result.data;
    }

    function createElement(tag, className, textContent) {
        const element = document.createElement(tag);

        if (className) {
            element.className = className;
        }

        if (textContent !== undefined) {
            element.textContent = textContent;
        }

        return element;
    }

    function getPageContent() {
        if (file === 'dashboard.html') {
            return document.getElementById('dashboardContent') ||
                document.querySelector('.ntu-shell #dashboardContent') ||
                document.querySelector('.page-content');
        }

        if (
            file === 'admin-tuition.html' ||
            file === 'admin-academic-warnings.html' ||
            file === 'admin-exam-schedules.html'
        ) {
            return document.querySelector('.page');
        }

        const selectors = [
            '.student-tuition-page',
            '.page > .content',
            '.profile-page > .container',
            '.grades-page > .container',
            '.curriculum-page > .container',
            '.conduct-page',
            '.page-content',
            'main .content'
        ];

        for (const selector of selectors) {
            const content = document.querySelector(selector);

            if (content) {
                return content;
            }
        }

        return null;
    }

    function getPageTitle(feature, role) {
        if (feature) {
            return feature.label;
        }

        if (role === 'Student') {
            return 'Không gian học tập';
        }

        return 'Tổng quan';
    }

    
function createBrand() {
    const brand = createElement('a', 'ntu-brand');
    brand.href = '/dashboard.html';

    const logo = document.createElement('img');
    logo.className = 'ntu-brand-mark ntu-brand-logo';
    logo.src = '/images/logo.webp';
    logo.alt = 'Logo Đại học Nguyễn Trãi';

    logo.onerror = function () {
        const fallback = createElement('span', 'ntu-brand-mark', 'NTU');
        logo.replaceWith(fallback);
    };

    const copy = createElement('span', 'ntu-brand-copy');

    copy.append(
        createElement('strong', '', 'ĐẠI HỌC NGUYỄN TRÃI'),
        createElement('span', '', 'HỆ THỐNG QUẢN LÝ ĐÀO TẠO')
    );

    brand.append(logo, copy);

    return brand;
}


    function createNavigation(features, currentPage) {
        const nav = createElement('nav', 'ntu-nav');

        nav.setAttribute('aria-label', 'Điều hướng chính');

        features.forEach(feature => {
            const link = createElement('a', 'ntu-nav-link');

            link.href = feature.url;

            if (feature.page === currentPage) {
                link.classList.add('active');
                link.setAttribute('aria-current', 'page');
            }

            const icon = createElement(
                'span',
                'ntu-nav-icon',
                feature.icon
            );

            icon.setAttribute('aria-hidden', 'true');

            const label = createElement(
                'span',
                'ntu-nav-text',
                feature.label
            );

            link.append(icon, label);
            nav.appendChild(link);
        });

        return nav;
    }

    function createSidebar(account, features, oldShell) {
        const sidebar = createElement('aside', 'ntu-sidebar');

        sidebar.id = 'ntuSidebar';

        sidebar.appendChild(createBrand());

        const navLabel = createElement(
            'div',
            'ntu-nav-label',
            roleConfig[account.role].label
        );

        sidebar.appendChild(navLabel);

        sidebar.appendChild(
            createNavigation(features, file)
        );

        const footer = createElement(
            'div',
            'ntu-sidebar-footer'
        );

        const logoutButton = createElement(
            'button',
            'ntu-logout'
        );

        logoutButton.type = 'button';

        const logoutIcon = createElement(
            'span',
            '',
            '⇥'
        );

        logoutButton.append(
            logoutIcon,
            document.createTextNode(' Đăng xuất')
        );

        logoutButton.addEventListener('click', () => {
            if (!window.confirm('Bạn có chắc chắn muốn đăng xuất không?')) {
                return;
            }

            localStorage.removeItem('token');
            localStorage.removeItem('user');

            window.location.replace('/login.html');
        });

        footer.appendChild(logoutButton);
        sidebar.appendChild(footer);

        return sidebar;
    }

    function createTopbar(account, title, isDashboard) {
        const topbar = createElement('header', 'ntu-topbar');

        const left = createElement('div', 'ntu-topbar-left');

        const toggle = createElement(
            'button',
            'ntu-mobile-toggle',
            '☰'
        );

        toggle.type = 'button';
        toggle.id = 'ntuMobileToggle';
        toggle.setAttribute('aria-label', 'Mở menu');
        toggle.setAttribute('aria-expanded', 'false');
        toggle.setAttribute('aria-controls', 'ntuSidebar');

        left.appendChild(toggle);

        if (isDashboard) {
            const searchBox = createElement('div', 'search-box');

            searchBox.appendChild(
                createElement('span', '', '⌕')
            );

            const searchInput = document.createElement('input');

            searchInput.id = 'quickSearch';
            searchInput.type = 'search';
            searchInput.placeholder = 'Tìm chức năng nhanh...';
            searchInput.autocomplete = 'off';

            const shortcut = createElement('kbd', '', 'Ctrl K');

            searchBox.append(searchInput, shortcut);
            left.appendChild(searchBox);
        } else {
            left.appendChild(
                createElement('span', 'ntu-topbar-title', title)
            );
        }

        const right = createElement('div', 'ntu-topbar-right');

        if (isDashboard) {
            const today = createElement('span', 'today');

            today.id = 'todayText';

            today.textContent = new Date().toLocaleDateString(
                'vi-VN',
                {
                    weekday: 'long',
                    day: '2-digit',
                    month: '2-digit',
                    year: 'numeric'
                }
            );

            right.appendChild(today);
        }

        const displayName =
            account.fullName ||
            account.username ||
            roleConfig[account.role].name;

        const user = createElement('div', 'ntu-topbar-user');

        const avatar = createElement(
            'span',
            'ntu-topbar-avatar',
            String(displayName).trim().charAt(0).toUpperCase()
        );

        avatar.id = 'userAvatar';

        const details = createElement(
            'div',
            'ntu-topbar-user-details'
        );

        const name = createElement(
            'strong',
            'ntu-topbar-user-name',
            displayName
        );

        name.id = 'userName';

        const role = createElement(
            'span',
            'ntu-topbar-user-role',
            roleConfig[account.role].name
        );

        role.id = 'userRole';

        details.append(name, role);
        user.append(avatar, details);
        right.appendChild(user);

        topbar.append(left, right);

        return {
            topbar,
            toggle
        };
    }

    function setupMobileMenu(shell, toggle, backdrop) {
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

        toggle.addEventListener('click', () => {
            shell.classList.contains('ntu-menu-open')
                ? closeMenu()
                : openMenu();
        });

        backdrop.addEventListener('click', closeMenu);

        shell.querySelector('.ntu-nav').addEventListener(
            'click',
            event => {
                if (event.target.closest('a')) {
                    closeMenu();
                }
            }
        );

        document.addEventListener('keydown', event => {
            if (event.key === 'Escape') {
                closeMenu();
            }
        });

        window.addEventListener('resize', () => {
            if (window.innerWidth > 900) {
                closeMenu();
            }
        });
    }

    function setupDashboardSearch() {
        const input = document.getElementById('quickSearch');

        if (!input) return;

        function filterItems() {
            const keyword = input.value.trim().toLowerCase();

            const items = document.querySelectorAll(
                '.ntu-nav-link, ' +
                '#dashboardContent .shortcut-card, ' +
                '#dashboardContent .overview-row'
            );

            items.forEach(item => {
                const matched =
                    !keyword ||
                    item.textContent.toLowerCase().includes(keyword);

                item.classList.toggle('search-hidden', !matched);
            });
        }

        input.addEventListener('input', filterItems);

        document.addEventListener('keydown', event => {
            if (
                (event.ctrlKey || event.metaKey) &&
                event.key.toLowerCase() === 'k'
            ) {
                event.preventDefault();
                input.focus();
            }

            if (event.key === 'Escape') {
                input.value = '';
                filterItems();
                input.blur();
            }
        });

        const content = document.getElementById('dashboardContent');

        if (content) {
            const observer = new MutationObserver(() => {
                if (input.value.trim()) {
                    filterItems();
                }
            });

            observer.observe(content, {
                childList: true,
                subtree: true
            });
        }
    }

    async function initializeShell() {
        if (
            document.querySelector('.ntu-shell') &&
            file !== 'dashboard.html'
        ) {
            return;
        }

        try {
            const registry = await ensureRegistry();
            const account = await loadAccount();

            if (!account) return;

            const config = roleConfig[account.role];

            if (!config) {
                window.location.replace('/login.html');
                return;
            }

            const isDashboard = file === 'dashboard.html';

            const features = registry.getFeatures(account.role);

            const currentFeature = registry.getFeatureByPage(
                account.role,
                file
            );

            if (!isDashboard && !currentFeature) {
                window.location.replace('/dashboard.html');
                return;
            }

            const content = getPageContent();

            if (!content) {
                console.error(
                    'Không tìm thấy vùng nội dung của trang:',
                    file
                );
                return;
            }

            const oldShell = isDashboard
                ? document.querySelector('.ntu-shell')
                : null;

            const oldHeader = !isDashboard
                ? document.querySelector(
                    '.student-tuition-page > .topbar, ' +
                    '.page > .topbar, ' +
                    '.profile-page > .topbar, ' +
                    '.grades-page > .topbar, ' +
                    '.curriculum-page > .topbar, ' +
                    '.conduct-page > .topbar'
                )
                : null;

            const shell = createElement('div', 'ntu-shell');

            shell.dataset.role = account.role;

            const sidebar = createSidebar(
                account,
                features,
                oldShell
            );

            const main = createElement('main', 'ntu-main');

            const title = getPageTitle(
                currentFeature,
                account.role
            );

            const topbarResult = createTopbar(
                account,
                title,
                isDashboard
            );

            const pageContent = createElement(
                'div',
                'ntu-page-content'
            );

            if (isDashboard) {
                content.classList.remove('page-content');
                content.classList.remove('ntu-page-content');
            }

            pageContent.appendChild(content);

            const backdrop = createElement('div', 'ntu-backdrop');

            main.append(
                topbarResult.topbar,
                pageContent
            );

            shell.append(
                sidebar,
                main,
                backdrop
            );

            if (oldHeader) {
                oldHeader.remove();
            }

            if (oldShell) {
                oldShell.remove();
            }

            const oldLogoutButton = document.getElementById('logoutButton');

            if (oldLogoutButton) {
                oldLogoutButton.remove();
            }

            document.body.insertBefore(
                shell,
                document.body.firstChild
            );

            setupMobileMenu(
                shell,
                topbarResult.toggle,
                backdrop
            );

            if (isDashboard) {
                setupDashboardSearch();
            }

            window.NTU_CURRENT_USER = account;
            window.NTU_CURRENT_ROLE = account.role;

            document.dispatchEvent(
                new CustomEvent('ntu-shell-ready', {
                    detail: {
                        user: account,
                        role: account.role,
                        features,
                        dashboardFeatures:
                            registry.getDashboardFeatures(account.role)
                    }
                })
            );

        } catch (error) {
            console.error('Lỗi khởi tạo Portal Shell:', error);
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener(
            'DOMContentLoaded',
            initializeShell
        );
    } else {
        initializeShell();
    }
})();
