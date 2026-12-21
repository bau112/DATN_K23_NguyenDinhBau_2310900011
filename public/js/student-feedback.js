
(function () {
    'use strict';

    const API = '/api';
    const token = localStorage.getItem('token');

    let feedbacks = [];
    let currentFeedbackId = null;

    const $ = id => document.getElementById(id);

    const elements = {
        openForm: $('openFeedbackFormButton'),
        message: $('studentFeedbackMessage'),

        total: $('studentTotalFeedbacks'),
        pending: $('studentPendingFeedbacks'),
        processing: $('studentProcessingFeedbacks'),
        responded: $('studentRespondedFeedbacks'),

        refresh: $('refreshStudentFeedbackButton'),
        categoryFilter: $('studentCategoryFilter'),
        statusFilter: $('studentStatusFilter'),

        list: $('studentFeedbackList'),
        empty: $('studentFeedbackEmpty'),

        createModal: $('createFeedbackModal'),
        createBackdrop: $('createFeedbackBackdrop'),
        closeCreate: $('closeCreateFeedbackButton'),
        cancelCreate: $('cancelCreateFeedbackButton'),
        createForm: $('studentFeedbackForm'),
        category: $('feedbackCategory'),
        title: $('feedbackTitle'),
        content: $('feedbackContent'),
        createMessage: $('createFeedbackMessage'),
        submit: $('submitFeedbackButton'),

        detailModal: $('studentFeedbackDetailModal'),
        detailBackdrop: $('studentFeedbackDetailBackdrop'),
        closeDetail: $('closeStudentFeedbackDetailButton'),
        detailLoading: $('studentFeedbackDetailLoading'),
        detailError: $('studentFeedbackDetailError'),
        detailContent: $('studentFeedbackDetailContent'),

        detailCategory: $('studentDetailCategory'),
        detailDate: $('studentDetailDate'),
        detailStatus: $('studentDetailStatus'),
        detailTitle: $('studentDetailTitle'),
        detailDescription: $('studentDetailContent'),
        responseCount: $('studentResponseCount'),
        conversation: $('studentFeedbackConversation')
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
                result.message || 'Phiên đăng nhập đã hết hạn hoặc không có quyền truy cập.'
            );
        }

        if (!response.ok || result.success === false) {
            throw new Error(
                result.message || 'Không thể thực hiện yêu cầu.'
            );
        }

        return result;
    }

    function getFeedbackArray(result) {
        if (Array.isArray(result.data)) {
            return result.data;
        }

        if (Array.isArray(result.feedbacks)) {
            return result.feedbacks;
        }

        if (Array.isArray(result.data?.feedbacks)) {
            return result.data.feedbacks;
        }

        return [];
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
        elements.message.className = `message ${type}`;
        elements.message.hidden = false;
    }

    function clearMessage() {
        elements.message.textContent = '';
        elements.message.className = 'message';
        elements.message.hidden = true;
    }

    function showCreateMessage(message, type = 'error') {
        elements.createMessage.textContent = message;
        elements.createMessage.className = `form-message ${type}`;
        elements.createMessage.hidden = false;
    }

    function hideCreateMessage() {
        elements.createMessage.textContent = '';
        elements.createMessage.hidden = true;
    }

    function renderStatus(status) {
        return `
            <span class="feedback-status status-${statusClass(status)}">
                ${escapeHTML(statusLabel(status))}
            </span>
        `;
    }

    function renderStatistics() {
        elements.total.textContent =
            feedbacks.length.toLocaleString('vi-VN');

        elements.pending.textContent =
            feedbacks.filter(item => item.status === 'Pending').length
                .toLocaleString('vi-VN');

        elements.processing.textContent =
            feedbacks.filter(item => item.status === 'Processing').length
                .toLocaleString('vi-VN');

        elements.responded.textContent =
            feedbacks.filter(item =>
                item.status === 'Responded' ||
                item.status === 'Closed'
            ).length.toLocaleString('vi-VN');
    }

    function getFilteredFeedbacks() {
        const category = elements.categoryFilter.value;
        const status = elements.statusFilter.value;

        return feedbacks.filter(feedback => {
            return (
                (!category || feedback.category === category) &&
                (!status || feedback.status === status)
            );
        });
    }

    function renderFeedbackCard(feedback) {
        const responses = Array.isArray(feedback.responses)
            ? feedback.responses
            : [];

        const latestResponse = responses.length
            ? responses[responses.length - 1]
            : null;

        return `
            <article class="feedback-card">
                <div class="feedback-card-header">
                    <div class="feedback-badges">
                        <span class="category-badge">
                            ${escapeHTML(categoryLabel(feedback.category))}
                        </span>

                        ${renderStatus(feedback.status)}
                    </div>

                    <span class="feedback-date">
                        ${escapeHTML(formatDate(feedback.createdAt))}
                    </span>
                </div>

                <div class="feedback-card-body">
                    <h3>${escapeHTML(feedback.title || 'Không có tiêu đề')}</h3>

                    <p class="feedback-description">
                        ${escapeHTML(feedback.content || '')}
                    </p>

                    ${latestResponse ? `
                        <div class="latest-response">
                            <span>Phản hồi mới nhất từ nhà trường</span>
                            <p>${escapeHTML(latestResponse.message || '')}</p>
                            <small>${escapeHTML(formatDateTime(latestResponse.createdAt))}</small>
                        </div>
                    ` : ''}
                </div>

                <div class="feedback-card-footer">
                    <span>${responses.length} lượt trả lời</span>

                    <button
                        type="button"
                        class="view-feedback-button"
                        data-feedback-id="${escapeHTML(getId(feedback))}">
                        Xem chi tiết
                    </button>
                </div>
            </article>
        `;
    }

    function renderFeedbackList() {
        const filtered = getFilteredFeedbacks();

        if (!filtered.length) {
            elements.list.hidden = true;
            elements.empty.hidden = false;

            const isFiltering =
                elements.categoryFilter.value ||
                elements.statusFilter.value;

            elements.empty.innerHTML = isFiltering
                ? `
                    <div class="empty-icon">⌕</div>
                    <h3>Không tìm thấy phản hồi</h3>
                    <p>
                        Không có phản hồi phù hợp với điều kiện lọc hiện tại.
                    </p>
                `
                : `
                    <div class="empty-icon">✉</div>
                    <h3>Chưa có phản hồi nào</h3>
                    <p>
                        Bạn chưa gửi phản hồi đến nhà trường.
                        Hãy chọn Gửi phản hồi để bắt đầu.
                    </p>
                `;

            return;
        }

        elements.empty.hidden = true;
        elements.list.hidden = false;

        elements.list.innerHTML = filtered
            .map(renderFeedbackCard)
            .join('');
    }

    async function loadFeedbacks() {
        elements.refresh.disabled = true;
        elements.refresh.textContent = 'Đang tải...';

        elements.list.hidden = false;
        elements.list.innerHTML = `
            <div class="feedback-empty">
                Đang tải danh sách phản hồi...
            </div>
        `;

        elements.empty.hidden = true;

        try {
            const firstResult = await apiRequest(
                '/feedbacks/my-feedbacks?page=1&limit=100'
            );

            const allRecords = getFeedbackArray(firstResult);
            const totalPages = Math.max(
                1,
                Number(firstResult.totalPages || 1)
            );

            if (totalPages > 1) {
                const requests = [];

                for (let page = 2; page <= totalPages; page++) {
                    requests.push(
                        apiRequest(
                            `/feedbacks/my-feedbacks?page=${page}&limit=100`
                        )
                    );
                }

                const results = await Promise.all(requests);

                results.forEach(result => {
                    allRecords.push(...getFeedbackArray(result));
                });
            }

            feedbacks = allRecords;

            renderStatistics();
            renderFeedbackList();

            clearMessage();
        } catch (error) {
            elements.list.hidden = true;
            elements.empty.hidden = false;

            elements.empty.innerHTML = `
                <div class="empty-icon">!</div>
                <h3>Không thể tải phản hồi</h3>
                <p>${escapeHTML(error.message)}</p>
            `;

            showMessage(error.message, 'error');

            console.error('Lỗi tải phản hồi sinh viên:', error);
        } finally {
            elements.refresh.disabled = false;
            elements.refresh.textContent = '↻ Làm mới';
        }
    }

    function resetCreateForm() {
        elements.createForm.reset();
        hideCreateMessage();

        elements.submit.disabled = false;
        elements.submit.textContent = 'Gửi phản hồi';
    }

    function openCreateModal() {
        resetCreateForm();

        elements.createModal.hidden = false;
        document.body.style.overflow = 'hidden';

        elements.category.focus();
    }

    function closeCreateModal() {
        elements.createModal.hidden = true;
        document.body.style.overflow = '';
        resetCreateForm();
    }

    async function createFeedback(event) {
        event.preventDefault();

        const payload = {
            category: elements.category.value,
            title: elements.title.value.trim(),
            content: elements.content.value.trim()
        };

        if (!payload.category) {
            showCreateMessage('Vui lòng chọn loại phản hồi.');
            elements.category.focus();
            return;
        }

        if (!payload.title) {
            showCreateMessage('Vui lòng nhập tiêu đề phản hồi.');
            elements.title.focus();
            return;
        }

        if (payload.title.length > 200) {
            showCreateMessage(
                'Tiêu đề không được vượt quá 200 ký tự.'
            );

            return;
        }

        if (!payload.content) {
            showCreateMessage('Vui lòng nhập nội dung phản hồi.');
            elements.content.focus();
            return;
        }

        if (payload.content.length > 5000) {
            showCreateMessage(
                'Nội dung không được vượt quá 5.000 ký tự.'
            );

            return;
        }

        elements.submit.disabled = true;
        elements.submit.textContent = 'Đang gửi...';

        hideCreateMessage();

        try {
            const result = await apiRequest('/feedbacks', {
                method: 'POST',
                body: JSON.stringify(payload)
            });

            closeCreateModal();

            elements.categoryFilter.value = '';
            elements.statusFilter.value = '';

            await loadFeedbacks();

            showMessage(
                result.message || 'Gửi phản hồi đến nhà trường thành công.',
                'success'
            );
        } catch (error) {
            showCreateMessage(error.message);

            elements.submit.disabled = false;
            elements.submit.textContent = 'Gửi phản hồi';
        }
    }

    function renderConversation(responses) {
        if (!Array.isArray(responses) || !responses.length) {
            elements.conversation.innerHTML = `
                <div class="conversation-empty">
                    Chưa có câu trả lời từ nhà trường.
                    Vui lòng theo dõi lại sau.
                </div>
            `;

            return;
        }

        elements.conversation.innerHTML = responses.map(response => {
            const responder = response.responderId || {};

            const name = responder.fullName ||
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

    function closeDetailModal() {
        elements.detailModal.hidden = true;
        document.body.style.overflow = '';
        currentFeedbackId = null;
    }

    async function openDetailModal(id) {
        if (!id) return;

        currentFeedbackId = id;

        elements.detailModal.hidden = false;
        document.body.style.overflow = 'hidden';

        elements.detailLoading.hidden = false;
        elements.detailError.hidden = true;
        elements.detailContent.hidden = true;

        try {
            const result = await apiRequest(
                `/feedbacks/${encodeURIComponent(id)}`
            );

            if (currentFeedbackId !== id) return;

            const feedback = result.data || result.feedback;

            if (!feedback || getId(feedback) !== id) {
                throw new Error('Dữ liệu chi tiết phản hồi không hợp lệ.');
            }

            const responses = Array.isArray(feedback.responses)
                ? feedback.responses
                : [];

            elements.detailCategory.textContent =
                categoryLabel(feedback.category);

            elements.detailDate.textContent =
                formatDateTime(feedback.createdAt);

            elements.detailStatus.innerHTML =
                renderStatus(feedback.status);

            elements.detailTitle.textContent =
                feedback.title || 'Không có tiêu đề';

            elements.detailDescription.textContent =
                feedback.content || 'Không có nội dung';

            elements.responseCount.textContent =
                `${responses.length} lượt trả lời`;

            renderConversation(responses);

            elements.detailLoading.hidden = true;
            elements.detailContent.hidden = false;
        } catch (error) {
            elements.detailLoading.hidden = true;
            elements.detailContent.hidden = true;

            elements.detailError.textContent = error.message;
            elements.detailError.hidden = false;
        }
    }

    function bindEvents() {
        elements.openForm.addEventListener(
            'click',
            openCreateModal
        );

        elements.refresh.addEventListener(
            'click',
            loadFeedbacks
        );

        elements.createForm.addEventListener(
            'submit',
            createFeedback
        );

        elements.closeCreate.addEventListener(
            'click',
            closeCreateModal
        );

        elements.cancelCreate.addEventListener(
            'click',
            closeCreateModal
        );

        elements.createBackdrop.addEventListener(
            'click',
            closeCreateModal
        );

        elements.categoryFilter.addEventListener(
            'change',
            renderFeedbackList
        );

        elements.statusFilter.addEventListener(
            'change',
            renderFeedbackList
        );

        elements.list.addEventListener('click', event => {
            const button = event.target.closest('[data-feedback-id]');

            if (button) {
                openDetailModal(button.dataset.feedbackId);
            }
        });

        elements.closeDetail.addEventListener(
            'click',
            closeDetailModal
        );

        elements.detailBackdrop.addEventListener(
            'click',
            closeDetailModal
        );

        document.addEventListener('keydown', event => {
            if (event.key !== 'Escape') return;

            if (!elements.createModal.hidden) {
                closeCreateModal();
            }

            if (!elements.detailModal.hidden) {
                closeDetailModal();
            }
        });
    }

    function initialize() {
        const missing = Object.entries(elements)
            .filter(([, element]) => !element)
            .map(([name]) => name);

        if (missing.length) {
            console.error(
                'Thiếu phần tử HTML trên trang phản hồi sinh viên:',
                missing
            );

            return;
        }

        bindEvents();
        loadFeedbacks();
    }

    initialize();
})();
