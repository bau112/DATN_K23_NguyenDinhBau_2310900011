
(function () {
    'use strict';

    const API = '/api';
    const token = localStorage.getItem('token');
    const pageSize = 10;

    let currentPage = 1;
    let totalPages = 1;
    let currentFeedbackId = null;
    let feedbackRecords = [];

    const $ = id => document.getElementById(id);

    const elements = {
        refresh: $('refreshFeedbackButton'),
        message: $('feedbackMessage'),

        total: $('totalFeedbacks'),
        pending: $('pendingFeedbacks'),
        processing: $('processingFeedbacks'),
        responded: $('respondedFeedbacks'),
        closed: $('closedFeedbacks'),

        search: $('feedbackSearch'),
        categoryFilter: $('feedbackCategoryFilter'),
        statusFilter: $('feedbackStatusFilter'),
        searchButton: $('searchFeedbackButton'),
        resetButton: $('resetFeedbackButton'),

        loading: $('feedbackLoading'),
        empty: $('feedbackEmpty'),
        error: $('feedbackError'),
        tableWrapper: $('feedbackTableWrapper'),
        tableBody: $('feedbackTableBody'),
        resultCount: $('feedbackResultCount'),

        paginationInfo: $('feedbackPaginationInfo'),
        currentPage: $('feedbackCurrentPage'),
        previous: $('previousFeedbackPage'),
        next: $('nextFeedbackPage'),

        modal: $('feedbackDetailModal'),
        modalBackdrop: $('feedbackModalBackdrop'),
        closeModal: $('closeFeedbackModal'),
        detailLoading: $('feedbackDetailLoading'),
        detailError: $('feedbackDetailError'),
        detailContent: $('feedbackDetailContent'),

        studentCode: $('detailStudentCode'),
        studentName: $('detailStudentName'),
        category: $('detailCategory'),
        createdAt: $('detailCreatedAt'),
        title: $('detailTitle'),
        content: $('detailContent'),
        responseCount: $('responseCount'),
        conversation: $('feedbackConversation'),

        status: $('detailFeedbackStatus'),
        updateStatus: $('updateFeedbackStatusButton'),

        replyForm: $('feedbackReplyForm'),
        reply: $('feedbackReply'),
        replyMessage: $('feedbackReplyMessage'),
        sendReply: $('sendFeedbackReplyButton')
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
            "'": '&#039;'
        })[char]);
    }

    function getId(value) {
        if (!value) return '';

        if (typeof value === 'string') {
            return value;
        }

        return String(value._id || value.id || '');
    }

    function getArray(result) {
        if (Array.isArray(result)) return result;
        if (Array.isArray(result?.data)) return result.data;
        if (Array.isArray(result?.feedbacks)) return result.feedbacks;
        if (Array.isArray(result?.data?.feedbacks)) return result.data.feedbacks;

        return [];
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
            throw new Error('Máy chủ trả về dữ liệu không hợp lệ.');
        }

        if (response.status === 401 || response.status === 403) {
            localStorage.removeItem('token');
            localStorage.removeItem('user');
            window.location.replace('/login.html');

            throw new Error(
                result.message || 'Phiên đăng nhập không hợp lệ hoặc bạn không có quyền truy cập.'
            );
        }

        if (!response.ok || result.success === false) {
            throw new Error(
                result.message || 'Không thể thực hiện yêu cầu.'
            );
        }

        return result;
    }

    function formatDate(value) {
        if (!value) return '—';

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) return '—';

        return date.toLocaleDateString('vi-VN');
    }

    function formatDateTime(value) {
        if (!value) return '—';

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) return '—';

        return date.toLocaleString('vi-VN', {
            hour: '2-digit',
            minute: '2-digit',
            day: '2-digit',
            month: '2-digit',
            year: 'numeric'
        });
    }

    function categoryLabel(category) {
        return ({
            Training: 'Đào tạo',
            Lecturer: 'Giảng viên',
            Facilities: 'Cơ sở vật chất',
            Tuition: 'Học phí',
            StudentAffairs: 'Công tác sinh viên',
            Other: 'Khác'
        })[category] || 'Không xác định';
    }

    function statusLabel(status) {
        return ({
            Pending: 'Chờ xử lý',
            Processing: 'Đang xử lý',
            Responded: 'Đã phản hồi',
            Closed: 'Đã đóng'
        })[status] || 'Không xác định';
    }

    function statusClass(status) {
        return ({
            Pending: 'pending',
            Processing: 'processing',
            Responded: 'responded',
            Closed: 'closed'
        })[status] || 'neutral';
    }

    function showMessage(message, type = 'success') {
        elements.message.textContent = message;
        elements.message.className = `page-message ${type}`;
        elements.message.hidden = false;

        window.clearTimeout(showMessage.timer);

        showMessage.timer = window.setTimeout(() => {
            elements.message.hidden = true;
        }, 4500);
    }

    function showReplyMessage(message, type = 'error') {
        elements.replyMessage.textContent = message;
        elements.replyMessage.className = `form-message ${type}`;
        elements.replyMessage.hidden = false;
    }

    function hideReplyMessage() {
        elements.replyMessage.hidden = true;
        elements.replyMessage.textContent = '';
    }

    function renderStatus(status) {
        return `
            <span class="feedback-status status-${statusClass(status)}">
                ${escapeHTML(statusLabel(status))}
            </span>
        `;
    }

    function renderStatistics(summary = {}) {
        elements.total.textContent =
            Number(summary.totalCount || 0).toLocaleString('vi-VN');

        elements.pending.textContent =
            Number(summary.pendingCount || 0).toLocaleString('vi-VN');

        elements.processing.textContent =
            Number(summary.processingCount || 0).toLocaleString('vi-VN');

        elements.responded.textContent =
            Number(summary.respondedCount || 0).toLocaleString('vi-VN');

        elements.closed.textContent =
            Number(summary.closedCount || 0).toLocaleString('vi-VN');
    }

    function renderTable(feedbacks) {
        elements.tableBody.innerHTML = '';

        if (!feedbacks.length) {
            elements.empty.hidden = false;
            elements.tableWrapper.hidden = true;
            return;
        }

        elements.empty.hidden = true;
        elements.tableWrapper.hidden = false;

        feedbacks.forEach((feedback, index) => {
            const student = feedback.studentId || {};
            const responses = Array.isArray(feedback.responses)
                ? feedback.responses
                : [];

            const studentName =
                student.fullName || 'Chưa xác định';

            const studentCode =
                student.studentCode || '—';

            const row = document.createElement('tr');

            row.innerHTML = `
                <td>${(currentPage - 1) * pageSize + index + 1}</td>

                <td>
                    <div class="student-cell">
                        <strong>${escapeHTML(studentName)}</strong>
                        <span>${escapeHTML(studentCode)}</span>
                    </div>
                </td>

                <td>
                    <span class="category-badge">
                        ${escapeHTML(categoryLabel(feedback.category))}
                    </span>
                </td>

                <td class="feedback-title-cell">
                    ${escapeHTML(feedback.title || '—')}
                </td>

                <td>${escapeHTML(formatDate(feedback.createdAt))}</td>

                <td class="response-count">
                    ${responses.length}
                </td>

                <td>${renderStatus(feedback.status)}</td>

                <td>
                    <button
                        type="button"
                        class="view-feedback-button"
                        data-feedback-id="${escapeHTML(getId(feedback))}">
                        Chi tiết
                    </button>
                </td>
            `;

            elements.tableBody.appendChild(row);
        });
    }

    async function loadFeedbacks() {
        elements.loading.hidden = false;
        elements.empty.hidden = true;
        elements.error.hidden = true;
        elements.tableWrapper.hidden = true;

        elements.resultCount.textContent = 'Đang tải dữ liệu...';

        const params = new URLSearchParams({
            page: String(currentPage),
            limit: String(pageSize)
        });

        if (elements.search.value.trim()) {
            params.set('search', elements.search.value.trim());
        }

        if (elements.categoryFilter.value) {
            params.set('category', elements.categoryFilter.value);
        }

        if (elements.statusFilter.value) {
            params.set('status', elements.statusFilter.value);
        }

        try {
            const result = await apiRequest(
                `/feedbacks?${params.toString()}`
            );

            feedbackRecords = getArray(result);

            totalPages = Math.max(
                1,
                Number(result.totalPages || 1)
            );

            renderStatistics(result.summary || {});
            renderTable(feedbackRecords);

            elements.loading.hidden = true;

            elements.resultCount.textContent =
                `${Number(result.total || 0).toLocaleString('vi-VN')} phản hồi`;

            elements.paginationInfo.textContent =
                `Trang ${currentPage} / ${totalPages}`;

            elements.currentPage.textContent = currentPage;

            elements.previous.disabled = currentPage <= 1;
            elements.next.disabled = currentPage >= totalPages;

            return result;
        } catch (error) {
            elements.loading.hidden = true;
            elements.tableWrapper.hidden = true;
            elements.empty.hidden = true;

            elements.error.textContent = error.message;
            elements.error.hidden = false;

            elements.resultCount.textContent = 'Không tải được dữ liệu';

            throw error;
        }
    }

    function clearDetail() {
        currentFeedbackId = null;

        elements.studentCode.textContent = '—';
        elements.studentName.textContent = '—';
        elements.category.textContent = '—';
        elements.createdAt.textContent = '—';
        elements.title.textContent = '—';
        elements.content.textContent = '';
        elements.responseCount.textContent = '0 phản hồi';

        elements.conversation.innerHTML = '';
        elements.status.value = 'Pending';

        elements.reply.value = '';
        elements.reply.disabled = false;
        elements.sendReply.disabled = false;
        elements.sendReply.textContent = 'Gửi câu trả lời';

        elements.updateStatus.disabled = false;
        elements.updateStatus.textContent = 'Cập nhật trạng thái';

        hideReplyMessage();
    }

    function renderConversation(responses) {
        if (!Array.isArray(responses) || !responses.length) {
            elements.conversation.innerHTML = `
                <div class="conversation-empty">
                    Chưa có câu trả lời nào từ nhà trường.
                </div>
            `;

            return;
        }

        elements.conversation.innerHTML = responses.map(response => {
            const responder = response.responderId || {};

            const name =
                responder.fullName ||
                responder.username ||
                'Nhà trường';

            return `
                <article class="conversation-item">
                    <div class="conversation-item-header">
                        <strong>${escapeHTML(name)}</strong>
                        <time>${escapeHTML(formatDateTime(response.createdAt))}</time>
                    </div>

                    <div class="conversation-message">
                        ${escapeHTML(response.message || '')}
                    </div>
                </article>
            `;
        }).join('');
    }

    function updateReplyAvailability(feedback) {
        const isClosed = feedback.status === 'Closed';

        elements.reply.disabled = isClosed;
        elements.sendReply.disabled = isClosed;

        elements.sendReply.textContent = isClosed
            ? 'Phản hồi đã đóng'
            : 'Gửi câu trả lời';

        if (isClosed) {
            showReplyMessage(
                'Phản hồi đã đóng. Hãy chuyển trạng thái sang Đang xử lý trước khi gửi câu trả lời mới.',
                'info'
            );
        }
    }

    function renderFeedbackDetail(feedback) {
        const student = feedback.studentId || {};
        const responses = Array.isArray(feedback.responses)
            ? feedback.responses
            : [];

        elements.studentCode.textContent =
            student.studentCode || '—';

        elements.studentName.textContent =
            student.fullName || '—';

        elements.category.textContent =
            categoryLabel(feedback.category);

        elements.createdAt.textContent =
            formatDateTime(feedback.createdAt);

        elements.title.textContent =
            feedback.title || 'Không có tiêu đề';

        elements.content.textContent =
            feedback.content || 'Không có nội dung';

        elements.responseCount.textContent =
            `${responses.length} lượt trả lời`;

        elements.status.value = feedback.status || 'Pending';

        renderConversation(responses);
        updateReplyAvailability(feedback);
    }

    async function openFeedbackDetail(id) {
        if (!id) return;

        currentFeedbackId = id;

        clearDetail();

        currentFeedbackId = id;

        elements.modal.hidden = false;
        document.body.style.overflow = 'hidden';

        elements.detailContent.hidden = true;
        elements.detailLoading.hidden = false;
        elements.detailError.hidden = true;

        try {
            const result = await apiRequest(
                `/feedbacks/${encodeURIComponent(id)}`
            );

            const feedback = result.data || result.feedback;

            if (!feedback || !getId(feedback)) {
                throw new Error('Dữ liệu chi tiết phản hồi không hợp lệ.');
            }

            if (currentFeedbackId !== id) return;

            renderFeedbackDetail(feedback);

            elements.detailLoading.hidden = true;
            elements.detailContent.hidden = false;
        } catch (error) {
            elements.detailLoading.hidden = true;
            elements.detailContent.hidden = true;

            elements.detailError.textContent = error.message;
            elements.detailError.hidden = false;
        }
    }

    async function sendReply(event) {
        event.preventDefault();

        if (!currentFeedbackId) {
            showReplyMessage('Không xác định được phản hồi cần trả lời.');
            return;
        }

        const message = elements.reply.value.trim();

        if (!message) {
            showReplyMessage('Vui lòng nhập nội dung trả lời.');
            elements.reply.focus();
            return;
        }

        if (message.length > 5000) {
            showReplyMessage(
                'Nội dung trả lời không được vượt quá 5.000 ký tự.'
            );

            return;
        }

        const id = currentFeedbackId;

        elements.sendReply.disabled = true;
        elements.sendReply.textContent = 'Đang gửi...';

        hideReplyMessage();

        try {
            const result = await apiRequest(
                `/feedbacks/${encodeURIComponent(id)}/replies`,
                {
                    method: 'POST',
                    body: JSON.stringify({ message })
                }
            );

            elements.reply.value = '';

            await openFeedbackDetail(id);
            await loadFeedbacks();

            showMessage(
                result.message || 'Gửi câu trả lời thành công.'
            );
        } catch (error) {
            showReplyMessage(error.message);

            elements.sendReply.disabled = false;
            elements.sendReply.textContent = 'Gửi câu trả lời';
        }
    }

    async function updateStatus() {
        if (!currentFeedbackId) {
            return;
        }

        const status = elements.status.value;
        const id = currentFeedbackId;

        elements.updateStatus.disabled = true;
        elements.updateStatus.textContent = 'Đang cập nhật...';

        try {
            const result = await apiRequest(
                `/feedbacks/${encodeURIComponent(id)}/status`,
                {
                    method: 'PATCH',
                    body: JSON.stringify({ status })
                }
            );

            await openFeedbackDetail(id);
            await loadFeedbacks();

            showMessage(
                result.message || 'Cập nhật trạng thái thành công.'
            );
        } catch (error) {
            elements.updateStatus.disabled = false;
            elements.updateStatus.textContent = 'Cập nhật trạng thái';

            showMessage(error.message, 'error');
        }
    }

    function closeModal() {
        elements.modal.hidden = true;
        document.body.style.overflow = '';
        clearDetail();
    }

    function bindEvents() {
        elements.refresh.addEventListener('click', async () => {
            elements.refresh.disabled = true;
            elements.refresh.textContent = 'Đang tải...';

            try {
                await loadFeedbacks();
                showMessage('Đã làm mới danh sách phản hồi.');
            } catch (error) {
                showMessage(error.message, 'error');
            } finally {
                elements.refresh.disabled = false;
                elements.refresh.textContent = '↻ Làm mới';
            }
        });

        elements.searchButton.addEventListener('click', () => {
            currentPage = 1;
            loadFeedbacks();
        });

        elements.search.addEventListener('keydown', event => {
            if (event.key === 'Enter') {
                event.preventDefault();
                currentPage = 1;
                loadFeedbacks();
            }
        });

        elements.categoryFilter.addEventListener('change', () => {
            currentPage = 1;
            loadFeedbacks();
        });

        elements.statusFilter.addEventListener('change', () => {
            currentPage = 1;
            loadFeedbacks();
        });

        elements.resetButton.addEventListener('click', () => {
            elements.search.value = '';
            elements.categoryFilter.value = '';
            elements.statusFilter.value = '';

            currentPage = 1;
            loadFeedbacks();
        });

        elements.previous.addEventListener('click', () => {
            if (currentPage > 1) {
                currentPage--;
                loadFeedbacks();
            }
        });

        elements.next.addEventListener('click', () => {
            if (currentPage < totalPages) {
                currentPage++;
                loadFeedbacks();
            }
        });

        elements.tableBody.addEventListener('click', event => {
            const button = event.target.closest('[data-feedback-id]');

            if (button) {
                openFeedbackDetail(button.dataset.feedbackId);
            }
        });

        elements.closeModal.addEventListener('click', closeModal);
        elements.modalBackdrop.addEventListener('click', closeModal);

        elements.replyForm.addEventListener('submit', sendReply);
        elements.updateStatus.addEventListener('click', updateStatus);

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
            await loadFeedbacks();
        } catch (error) {
            console.error('Lỗi khởi tạo trang phản hồi:', error);
        }
    }

    initialize();
})();
