
(function () {
    'use strict';

    const API = '/api';
    const token = localStorage.getItem('token');

    let warnings = [];

    const $ = id => document.getElementById(id);

    const elements = {
        refreshButton: $('refreshWarningsButton'),
        message: $('studentWarningMessage'),

        totalCount: $('studentTotalWarnings'),
        legalCount: $('studentLegalCount'),
        ruleCount: $('studentRuleCount'),
        overdueCount: $('studentOverdueCount'),

        typeFilter: $('filterWarningType'),
        statusFilter: $('filterWarningStatus'),

        warningList: $('studentWarningList'),
        emptyState: $('studentWarningEmpty')
    };

    function escapeHTML(value) {
        return String(value ?? '').replace(/[&<>"']/g, char => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#039;'
        })[char]);
    }

    function formatMoney(value) {
        return new Intl.NumberFormat('vi-VN', {
            style: 'currency',
            currency: 'VND'
        }).format(Number(value) || 0);
    }

    function formatDate(value) {
        if (!value) return '—';

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) {
            return '—';
        }

        return date.toLocaleDateString('vi-VN');
    }

    function formatDateTime(value) {
        if (!value) return '—';

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) {
            return '—';
        }

        return date.toLocaleString('vi-VN', {
            hour: '2-digit',
            minute: '2-digit',
            day: '2-digit',
            month: '2-digit',
            year: 'numeric'
        });
    }

    async function apiRequest(url, options = {}) {
        if (!token) {
            window.location.replace('/login.html');
            throw new Error('Phiên đăng nhập đã hết hạn.');
        }

        const response = await fetch(url, {
            ...options,
            cache: 'no-store',
            headers: {
                Authorization: `Bearer ${token}`,
                ...(options.body ? {
                    'Content-Type': 'application/json'
                } : {}),
                ...options.headers
            }
        });

        let result;

        try {
            result = await response.json();
        } catch {
            throw new Error('Máy chủ trả về dữ liệu không hợp lệ.');
        }

        if (!response.ok || result.success === false) {
            throw new Error(
                result.message || 'Không thể tải thông tin cảnh báo.'
            );
        }

        return result;
    }

    function showMessage(message, type = 'info') {
        elements.message.textContent = message;
        elements.message.className = `message ${type}`;
        elements.message.style.display = 'block';
    }

    function clearMessage() {
        elements.message.textContent = '';
        elements.message.className = 'message';
        elements.message.style.display = 'none';
    }

    function typeLabel(type) {
        return ({
            LegalViolation: 'Vi phạm pháp luật',
            SchoolRuleViolation: 'Vi phạm nội quy nhà trường',
            OverdueTuition: 'Quá hạn đóng học phí'
        })[type] || 'Cảnh báo học vụ';
    }

    function statusLabel(status) {
        return ({
            Active: 'Đang xử lý',
            Resolved: 'Đã xử lý',
            Cancelled: 'Đã hủy'
        })[status] || 'Không xác định';
    }

    function severityLabel(severity) {
        return ({
            Low: 'Nhẹ',
            Medium: 'Trung bình',
            High: 'Nghiêm trọng'
        })[severity] || '—';
    }

    function typeClass(type) {
        return ({
            LegalViolation: 'legal',
            SchoolRuleViolation: 'school-rule',
            OverdueTuition: 'overdue'
        })[type] || 'neutral';
    }

    function statusClass(status) {
        return ({
            Active: 'active',
            Resolved: 'resolved',
            Cancelled: 'cancelled'
        })[status] || 'neutral';
    }

    function severityClass(severity) {
        return ({
            Low: 'low',
            Medium: 'medium',
            High: 'high'
        })[severity] || 'neutral';
    }

    function renderStatistics() {
        elements.totalCount.textContent =
            warnings.length.toLocaleString('vi-VN');

        elements.legalCount.textContent =
            warnings.filter(
                warning => warning.type === 'LegalViolation'
            ).length.toLocaleString('vi-VN');

        elements.ruleCount.textContent =
            warnings.filter(
                warning => warning.type === 'SchoolRuleViolation'
            ).length.toLocaleString('vi-VN');

        elements.overdueCount.textContent =
            warnings.filter(
                warning => warning.type === 'OverdueTuition'
            ).length.toLocaleString('vi-VN');
    }

    function renderTuitionDetails(warning) {
        if (warning.type !== 'OverdueTuition') {
            return '';
        }

        return `
            <div class="warning-information-grid">
                <div>
                    <span>Mã học phí</span>
                    <strong>${escapeHTML(warning.tuitionCode || '—')}</strong>
                </div>

                <div>
                    <span>Học kỳ</span>
                    <strong>
                        ${escapeHTML(
                            warning.semesterId?.semesterName ||
                            warning.semesterId?.semesterCode ||
                            '—'
                        )}
                    </strong>
                </div>

                <div>
                    <span>Tổng học phí</span>
                    <strong>${formatMoney(warning.totalAmount)}</strong>
                </div>

                <div>
                    <span>Đã thanh toán</span>
                    <strong>${formatMoney(warning.paidAmount)}</strong>
                </div>

                <div>
                    <span>Còn phải đóng</span>
                    <strong class="warning-remaining-amount">
                        ${formatMoney(warning.remainingAmount)}
                    </strong>
                </div>

                <div>
                    <span>Hạn thanh toán</span>
                    <strong>${formatDate(warning.dueDate)}</strong>
                </div>
            </div>
        `;
    }

    function renderManualDetails(warning) {
        if (warning.type === 'OverdueTuition') {
            return '';
        }

        return `
            <div class="warning-information-grid">
                <div>
                    <span>Ngày vi phạm</span>
                    <strong>${formatDate(warning.incidentDate)}</strong>
                </div>

                <div>
                    <span>Mức độ</span>
                    <strong>
                        <span class="severity-badge ${severityClass(warning.severity)}">
                            ${escapeHTML(severityLabel(warning.severity))}
                        </span>
                    </strong>
                </div>
            </div>

            ${warning.actionTaken ? `
                <div class="warning-action-information">
                    <span>Hình thức xử lý</span>
                    <p>${escapeHTML(warning.actionTaken)}</p>
                </div>
            ` : ''}
        `;
    }

    function renderWarningCard(warning) {
        const automatic =
            warning.isAutomatic ||
            warning.type === 'OverdueTuition';

        const sourceLabel = automatic
            ? 'Thông báo tự động từ hệ thống học phí'
            : 'Thông báo từ nhà trường';

        return `
            <article class="warning-card ${typeClass(warning.type)}">
                <div class="warning-card-header">
                    <div class="warning-card-heading">
                        <span class="warning-type-badge ${typeClass(warning.type)}">
                            ${escapeHTML(typeLabel(warning.type))}
                        </span>

                        <span class="warning-status-badge ${statusClass(warning.status)}">
                            ${escapeHTML(statusLabel(warning.status))}
                        </span>
                    </div>

                    <span class="warning-date">
                        ${formatDate(warning.incidentDate)}
                    </span>
                </div>

                <div class="warning-card-body">
                    <h3>${escapeHTML(warning.title || typeLabel(warning.type))}</h3>

                    <p class="warning-description">
                        ${escapeHTML(warning.description || 'Không có nội dung chi tiết.')}
                    </p>

                    ${renderTuitionDetails(warning)}
                    ${renderManualDetails(warning)}
                </div>

                <div class="warning-card-footer">
                    <span>${escapeHTML(sourceLabel)}</span>
                    <span>Ngày ghi nhận: ${formatDate(warning.createdAt)}</span>
                </div>
            </article>
        `;
    }

    function getFilteredWarnings() {
        const selectedType = elements.typeFilter.value;
        const selectedStatus = elements.statusFilter.value;

        return warnings.filter(warning => {
            const matchesType =
                !selectedType || warning.type === selectedType;

            const matchesStatus =
                !selectedStatus || warning.status === selectedStatus;

            return matchesType && matchesStatus;
        });
    }

    function renderWarningList() {
        const filteredWarnings = getFilteredWarnings();

        if (!filteredWarnings.length) {
            elements.warningList.hidden = true;
            elements.emptyState.hidden = false;

            const isFiltering =
                elements.typeFilter.value ||
                elements.statusFilter.value;

            elements.emptyState.innerHTML = isFiltering
                ? `
                    <div class="empty-icon">⌕</div>
                    <h3>Không tìm thấy cảnh báo</h3>
                    <p>Không có cảnh báo phù hợp với điều kiện lọc hiện tại.</p>
                `
                : `
                    <div class="empty-icon">✓</div>
                    <h3>Chưa có cảnh báo học vụ</h3>
                    <p>
                        Hiện tại hồ sơ của bạn không có cảnh báo nào
                        thuộc các nhóm được hệ thống quản lý.
                    </p>
                `;

            return;
        }

        elements.emptyState.hidden = true;
        elements.warningList.hidden = false;

        elements.warningList.innerHTML = filteredWarnings
            .map(renderWarningCard)
            .join('');
    }

    async function loadWarnings() {
        clearMessage();

        elements.refreshButton.disabled = true;
        elements.refreshButton.textContent = 'Đang tải...';

        elements.warningList.hidden = false;
        elements.warningList.innerHTML = `
            <div class="warning-empty">
                Đang tải thông tin cảnh báo...
            </div>
        `;

        elements.emptyState.hidden = true;

        try {
            const result = await apiRequest(
                `${API}/academic-warnings/my-warnings`
            );

            const data = Array.isArray(result.warnings)
                ? result.warnings
                : Array.isArray(result.data)
                    ? result.data
                    : [];

            warnings = data;

            renderStatistics();
            renderWarningList();
        } catch (error) {
            elements.warningList.hidden = false;
            elements.warningList.innerHTML = '';

            elements.emptyState.hidden = false;
            elements.emptyState.innerHTML = `
                <div class="empty-icon">!</div>
                <h3>Không thể tải cảnh báo học vụ</h3>
                <p>${escapeHTML(error.message)}</p>
            `;

            showMessage(error.message, 'error');

            console.error(
                'Lỗi tải cảnh báo học vụ sinh viên:',
                error
            );
        } finally {
            elements.refreshButton.disabled = false;
            elements.refreshButton.textContent = '↻ Làm mới';
        }
    }

    function bindEvents() {
        elements.refreshButton.addEventListener(
            'click',
            loadWarnings
        );

        elements.typeFilter.addEventListener(
            'change',
            renderWarningList
        );

        elements.statusFilter.addEventListener(
            'change',
            renderWarningList
        );
    }

    function init() {
        if (!token) {
            window.location.replace('/login.html');
            return;
        }

        const missing = Object.entries(elements)
            .filter(([, element]) => !element)
            .map(([name]) => name);

        if (missing.length) {
            console.error(
                'Thiếu phần tử HTML trên trang cảnh báo sinh viên:',
                missing
            );

            return;
        }

        bindEvents();
        loadWarnings();
    }

    init();
})();
