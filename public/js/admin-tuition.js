
(function () {
    'use strict';

    const API = '/api';
    const token = localStorage.getItem('token');

    let currentPage = 1;
    const pageSize = 10;
    let totalPages = 1;
    let currentTuitionId = null;
    let semesters = [];
    let students = [];

    const $ = id => document.getElementById(id);

    const elements = {
        rateForm: $('tuitionRateForm'),
        rateSemester: $('rateSemester'),
        unitPrice: $('unitPrice'),
        rateNote: $('rateNote'),
        generateButton: $('generateTuitionButton'),
        generateModal: $('generateTuitionModal'),
        generateForm: $('generateTuitionForm'),
        generateSemester: $('generateSemester'),
        generateStudent: $('generateStudentId'),
        generateDueDate: $('generateDueDate'),
        generateResult: $('generateTuitionResult'),
        search: $('tuitionSearch'),
        filterSemester: $('filterSemester'),
        filterStatus: $('filterStatus'),
        searchButton: $('searchTuitionButton'),
        tableBody: $('tuitionTableBody'),
        message: $('tuitionMessage'),
        previousButton: $('previousPageButton'),
        nextButton: $('nextPageButton'),
        paginationInfo: $('paginationInfo'),
        detailModal: $('tuitionDetailModal'),
        detailContent: $('tuitionDetailContent'),
        closeDetail: $('closeTuitionModal'),
        detailOverlay: $('tuitionModalOverlay'),
        paymentForm: $('paymentForm'),
        paymentAmount: $('paymentAmount'),
        paymentMethod: $('paymentMethod'),
        paymentReference: $('paymentReference'),
        paymentNote: $('paymentNote'),
        closeGenerate: $('closeGenerateModal'),
        generateOverlay: $('generateModalOverlay')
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

        return Number.isNaN(date.getTime())
            ? '—'
            : date.toLocaleDateString('vi-VN');
    }

    function formatDateInput(value) {
        if (!value) return '';

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) return '';

        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');

        return `${year}-${month}-${day}`;
    }

    function getId(value) {
        if (!value) return '';
        if (typeof value === 'string') return value;

        return String(value._id || value.id || '');
    }

    function getArray(result, keys = []) {
        if (Array.isArray(result)) return result;
        if (Array.isArray(result?.data)) return result.data;

        for (const key of keys) {
            if (Array.isArray(result?.[key])) return result[key];
            if (Array.isArray(result?.data?.[key])) return result.data[key];
        }

        return [];
    }

    async function apiRequest(url, options = {}) {
        if (!token) {
            window.location.href = '/login.html';
            throw new Error('Phiên đăng nhập đã hết hạn.');
        }

        const response = await fetch(url, {
            ...options,
            cache: 'no-store',
            headers: {
                Authorization: `Bearer ${token}`,
                ...(options.body ? { 'Content-Type': 'application/json' } : {}),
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
            throw new Error(result.message || 'Không thể thực hiện yêu cầu.');
        }

        return result;
    }

    function showMessage(message, type = 'info') {
        if (!elements.message) return;

        elements.message.textContent = message;
        elements.message.className = `message ${type}`;
        elements.message.style.display = 'block';
    }

    function clearMessage() {
        if (!elements.message) return;

        elements.message.textContent = '';
        elements.message.className = 'message';
        elements.message.style.display = 'none';
    }

    function getSemesterName(semester) {
        return semester?.semesterName
            || semester?.name
            || semester?.semesterCode
            || 'Chưa đặt tên học kỳ';
    }

    function fillSemesterOptions() {
        const options = semesters.map(semester => {
            const id = getId(semester);
            const name = `${getSemesterName(semester)} - ${semester.academicYear || ''}`;

            return `<option value="${escapeHTML(id)}">${escapeHTML(name)}</option>`;
        }).join('');

        elements.rateSemester.innerHTML =
            '<option value="">Chọn học kỳ</option>' + options;

        elements.generateSemester.innerHTML =
            '<option value="">Chọn học kỳ</option>' + options;

        elements.filterSemester.innerHTML =
            '<option value="">Tất cả học kỳ</option>' + options;

        if (!semesters.length) {
            elements.generateResult.textContent =
                'Chưa có học kỳ. Vui lòng tạo học kỳ trước.';
        }
    }

    async function loadSemesters() {
        const result = await apiRequest(`${API}/semesters?limit=100`);

        semesters = getArray(result, ['semesters', 'items']);

        fillSemesterOptions();

        if (!semesters.length) {
            throw new Error('Hệ thống chưa có học kỳ nào. Hãy tạo học kỳ trước.');
        }
    }

    async function loadStudents() {
        const result = await apiRequest(`${API}/students?limit=1000`);

        students = getArray(result, ['students', 'items']);

        elements.generateStudent.innerHTML =
            '<option value="">Tất cả sinh viên</option>' +
            students.map(student => {
                const id = getId(student);

                return `
                    <option value="${escapeHTML(id)}">
                        ${escapeHTML(student.studentCode || '')} -
                        ${escapeHTML(student.fullName || '')}
                    </option>
                `;
            }).join('');
    }

    async function loadRates() {
        const result = await apiRequest(`${API}/tuitions/rates`);

        const rates = getArray(result, ['rates', 'tuitionRates', 'items']);
        const selectedId = elements.rateSemester.value;

        const selectedRate = rates.find(
            rate => getId(rate.semesterId) === selectedId
        );

        elements.unitPrice.value = selectedRate?.unitPrice ?? '';
        elements.rateNote.value = selectedRate?.note ?? '';
    }

    function statusLabel(status) {
        return ({
            Unpaid: 'Chưa thanh toán',
            PartiallyPaid: 'Thanh toán một phần',
            Paid: 'Đã thanh toán'
        })[status] || status || 'Chưa xác định';
    }

    function statusHTML(status) {
        const styles = {
            Unpaid: 'danger',
            PartiallyPaid: 'warning',
            Paid: 'success'
        };

        return `
            <span class="status-badge ${styles[status] || 'neutral'}">
                ${escapeHTML(statusLabel(status))}
            </span>
        `;
    }

    function isOverdue(tuition) {
        const remaining = Number(tuition.remainingAmount || 0);

        if (remaining <= 0 || !tuition.dueDate) {
            return false;
        }

        const dueDate = new Date(tuition.dueDate);

        if (Number.isNaN(dueDate.getTime())) {
            return false;
        }

        return dueDate.getTime() < Date.now();
    }

    function renderDueDate(tuition) {
        if (!tuition.dueDate) {
            return `
                <span class="status-badge neutral">
                    Chưa đặt hạn
                </span>
            `;
        }

        const date = escapeHTML(formatDate(tuition.dueDate));

        if (isOverdue(tuition)) {
            return `
                <div>
                    <div>${date}</div>
                    <span class="status-badge danger">Quá hạn</span>
                </div>
            `;
        }

        return date;
    }

    async function loadTuitions() {
        elements.tableBody.innerHTML =
            '<tr><td colspan="12" class="empty-cell">Đang tải dữ liệu...</td></tr>';

        const params = new URLSearchParams({
            page: String(currentPage),
            limit: String(pageSize)
        });

        if (elements.search.value.trim()) {
            params.set('search', elements.search.value.trim());
        }

        if (elements.filterSemester.value) {
            params.set('semesterId', elements.filterSemester.value);
        }

        if (elements.filterStatus.value) {
            params.set('status', elements.filterStatus.value);
        }

        try {
            const result = await apiRequest(
                `${API}/tuitions?${params.toString()}`
            );

            const tuitions = getArray(result, ['tuitions', 'items']);

            totalPages = Math.max(1, Number(result.totalPages || 1));

            renderStatistics(tuitions, result);
            renderTuitionTable(tuitions);

            elements.paginationInfo.textContent =
                `Trang ${currentPage} / ${totalPages}`;

            elements.previousButton.disabled = currentPage <= 1;
            elements.nextButton.disabled = currentPage >= totalPages;

            return result;
        } catch (error) {
            elements.tableBody.innerHTML = `
                <tr>
                    <td colspan="12" class="empty-cell">
                        ${escapeHTML(error.message)}
                    </td>
                </tr>
            `;

            showMessage(error.message, 'error');
            throw error;
        }
    }

    function renderStatistics(tuitions, result) {
        const summary = result.summary || {};

        $('totalTuitionCount').textContent =
            Number(
                summary.totalCount ?? result.total ?? tuitions.length
            ).toLocaleString('vi-VN');

        $('totalTuitionAmount').textContent = formatMoney(
            summary.totalAmount ??
            tuitions.reduce(
                (sum, item) => sum + Number(item.totalAmount || 0),
                0
            )
        );

        $('totalPaidAmount').textContent = formatMoney(
            summary.paidAmount ??
            tuitions.reduce(
                (sum, item) => sum + Number(item.paidAmount || 0),
                0
            )
        );

        $('totalRemainingAmount').textContent = formatMoney(
            summary.remainingAmount ??
            tuitions.reduce(
                (sum, item) => sum + Number(item.remainingAmount || 0),
                0
            )
        );
    }

    function renderTuitionTable(tuitions) {
        if (!tuitions.length) {
            elements.tableBody.innerHTML = `
                <tr>
                    <td colspan="12" class="empty-cell">
                        Chưa có dữ liệu học phí.
                    </td>
                </tr>
            `;

            return;
        }

        elements.tableBody.innerHTML = tuitions.map((tuition, index) => {
            const student = tuition.studentId || {};
            const semester = tuition.semesterId || {};

            return `
                <tr>
                    <td>${(currentPage - 1) * pageSize + index + 1}</td>
                    <td>${escapeHTML(tuition.tuitionCode || '—')}</td>
                    <td>${escapeHTML(student.studentCode || '—')}</td>
                    <td>${escapeHTML(student.fullName || '—')}</td>
                    <td>${escapeHTML(getSemesterName(semester))}</td>
                    <td>${Number(tuition.totalCredits || 0)}</td>
                    <td>${formatMoney(tuition.totalAmount)}</td>
                    <td>${formatMoney(tuition.paidAmount)}</td>
                    <td>${formatMoney(tuition.remainingAmount)}</td>
                    <td>${renderDueDate(tuition)}</td>
                    <td>${statusHTML(tuition.status)}</td>
                    <td>
                        <button
                            type="button"
                            data-detail-id="${escapeHTML(getId(tuition))}"
                        >
                            Chi tiết
                        </button>
                    </td>
                </tr>
            `;
        }).join('');
    }

    async function saveRate(event) {
        event.preventDefault();
        clearMessage();

        const semesterId = elements.rateSemester.value;
        const unitPrice = Number(elements.unitPrice.value);

        if (!semesterId || !Number.isFinite(unitPrice) || unitPrice <= 0) {
            showMessage(
                'Vui lòng chọn học kỳ và nhập đơn giá hợp lệ.',
                'error'
            );

            return;
        }

        const button = elements.rateForm.querySelector('[type="submit"]');
        const originalText = button.textContent;

        button.disabled = true;
        button.textContent = 'Đang lưu...';

        try {
            const result = await apiRequest(`${API}/tuitions/rates`, {
                method: 'PUT',
                body: JSON.stringify({
                    semesterId,
                    unitPrice,
                    note: elements.rateNote.value.trim()
                })
            });

            showMessage(
                result.message || 'Lưu đơn giá tín chỉ thành công.',
                'success'
            );
        } catch (error) {
            showMessage(error.message, 'error');
        } finally {
            button.disabled = false;
            button.textContent = originalText;
        }
    }

    async function generateTuitions(event) {
        event.preventDefault();

        const semesterId = elements.generateSemester.value;
        const studentId = elements.generateStudent.value;
        const dueDate = elements.generateDueDate.value;

        if (!semesterId) {
            elements.generateResult.textContent = 'Vui lòng chọn học kỳ.';
            return;
        }

        if (!dueDate) {
            elements.generateResult.textContent =
                'Vui lòng chọn hạn thanh toán.';

            elements.generateDueDate.focus();
            return;
        }

        const submitButton =
            elements.generateForm.querySelector('[type="submit"]');

        submitButton.disabled = true;
        submitButton.textContent = 'Đang tạo...';

        try {
            const result = await apiRequest(`${API}/tuitions/generate`, {
                method: 'POST',
                body: JSON.stringify({
                    semesterId,
                    dueDate,
                    ...(studentId ? { studentId } : {})
                })
            });

            const summary = result.summary || {};

            elements.generateResult.innerHTML = `
                <p style="margin-top:16px;color:#218653;font-weight:600;">
                    ${escapeHTML(result.message || 'Đã xử lý tạo học phí.')}
                </p>
                <p>Tổng sinh viên xử lý: ${Number(summary.totalStudents || 0)}</p>
                <p>Số bản ghi tạo mới: ${Number(summary.created || 0)}</p>
                <p>Số bản ghi bỏ qua: ${Number(summary.skipped || 0)}</p>
                <p>Số bản ghi lỗi: ${Number(summary.failed || 0)}</p>
            `;

            elements.search.value = '';
            elements.filterSemester.value = '';
            elements.filterStatus.value = '';

            currentPage = 1;

            await loadTuitions();

            showMessage(
                `Đã tạo ${Number(summary.created || 0)} bảng học phí. Bỏ qua ${Number(summary.skipped || 0)} sinh viên.`,
                'success'
            );
        } catch (error) {
            elements.generateResult.textContent = error.message;
            elements.generateResult.style.color = '#c0392b';
        } finally {
            submitButton.disabled = false;
            submitButton.textContent = 'Xác nhận tạo học phí';
        }
    }

    function renderTuitionItems(items) {
        if (!Array.isArray(items) || !items.length) {
            return '<p>Không có thông tin học phần.</p>';
        }

        return `
            <div class="detail-section">
                <h3>Danh sách học phần</h3>

                <div class="table-wrapper">
                    <table>
                        <thead>
                            <tr>
                                <th>Mã học phần</th>
                                <th>Tên học phần</th>
                                <th>Tín chỉ</th>
                                <th>Đơn giá</th>
                                <th>Thành tiền</th>
                            </tr>
                        </thead>

                        <tbody>
                            ${items.map(item => `
                                <tr>
                                    <td>${escapeHTML(item.subjectCode || '—')}</td>
                                    <td>${escapeHTML(item.subjectName || '—')}</td>
                                    <td>${Number(item.credits || 0)}</td>
                                    <td>${formatMoney(item.unitPrice)}</td>
                                    <td>${formatMoney(item.amount)}</td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                </div>
            </div>
        `;
    }

    function paymentMethodLabel(method) {
        return ({
            Cash: 'Tiền mặt',
            BankTransfer: 'Chuyển khoản',
            Other: 'Khác'
        })[method] || method || '—';
    }

    function renderPayments(payments) {
        if (!Array.isArray(payments) || !payments.length) {
            return `
                <div class="detail-section">
                    <h3>Lịch sử thanh toán</h3>
                    <p>Chưa ghi nhận khoản thanh toán nào.</p>
                </div>
            `;
        }

        return `
            <div class="detail-section">
                <h3>Lịch sử thanh toán</h3>

                <div class="table-wrapper">
                    <table>
                        <thead>
                            <tr>
                                <th>Ngày thanh toán</th>
                                <th>Số tiền</th>
                                <th>Phương thức</th>
                                <th>Mã giao dịch</th>
                                <th>Ghi chú</th>
                            </tr>
                        </thead>

                        <tbody>
                            ${payments.map(payment => `
                                <tr>
                                    <td>${formatDate(payment.paymentDate)}</td>
                                    <td>${formatMoney(payment.amount)}</td>
                                    <td>${escapeHTML(paymentMethodLabel(payment.method))}</td>
                                    <td>${escapeHTML(payment.reference || '—')}</td>
                                    <td>${escapeHTML(payment.note || '—')}</td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                </div>
            </div>
        `;
    }

    function renderDueDateEditor(tuition) {
        const dueDate = formatDateInput(tuition.dueDate);
        const overdue = isOverdue(tuition);

        let statusText = 'Chưa đặt hạn thanh toán';

        if (tuition.dueDate && overdue) {
            statusText = 'Khoản học phí này đã quá hạn thanh toán.';
        } else if (tuition.dueDate && Number(tuition.remainingAmount || 0) <= 0) {
            statusText = 'Khoản học phí đã được thanh toán đủ.';
        } else if (tuition.dueDate) {
            statusText = 'Khoản học phí chưa quá hạn thanh toán.';
        }

        return `
            <div class="detail-section">
                <h3>Hạn thanh toán</h3>

                <form id="dueDateForm" class="due-date-form">
                    <div class="form-group">
                        <label for="tuitionDueDate">
                            Ngày hết hạn thanh toán
                        </label>

                        <input
                            type="date"
                            id="tuitionDueDate"
                            value="${escapeHTML(dueDate)}"
                        >

                        <small>
                            Để trống ngày và chọn xóa hạn nếu muốn bỏ hạn thanh toán.
                        </small>
                    </div>

                    <p class="due-date-status">
                        ${escapeHTML(statusText)}
                    </p>

                    <div class="modal-footer">
                        <button type="submit" class="primary-button">
                            Lưu hạn thanh toán
                        </button>

                        <button
                            type="button"
                            data-clear-due-date
                        >
                            Xóa hạn thanh toán
                        </button>
                    </div>
                </form>
            </div>
        `;
    }

    async function openTuitionDetail(id) {
        if (!id) {
            showMessage('Không xác định được mã học phí.', 'error');
            return;
        }

        currentTuitionId = id;
        elements.detailModal.hidden = false;
        elements.detailContent.textContent = 'Đang tải chi tiết học phí...';

        elements.paymentForm.reset();
        elements.paymentForm.style.display = '';

        try {
            const result = await apiRequest(
                `${API}/tuitions/${encodeURIComponent(id)}`
            );

            const tuition = result.tuition || result.data || result;

            if (!tuition || !tuition._id) {
                throw new Error('Dữ liệu chi tiết học phí không hợp lệ.');
            }

            const student = tuition.studentId || {};
            const semester = tuition.semesterId || {};
            const remaining = Number(tuition.remainingAmount || 0);

            elements.detailContent.innerHTML = `
                <div class="detail-section">
                    <h3>Thông tin học phí</h3>

                    <div class="detail-grid">
                        <div>
                            <span>Mã học phí</span>
                            <strong>${escapeHTML(tuition.tuitionCode || '—')}</strong>
                        </div>

                        <div>
                            <span>Mã sinh viên</span>
                            <strong>${escapeHTML(student.studentCode || '—')}</strong>
                        </div>

                        <div>
                            <span>Họ và tên</span>
                            <strong>${escapeHTML(student.fullName || '—')}</strong>
                        </div>

                        <div>
                            <span>Học kỳ</span>
                            <strong>${escapeHTML(getSemesterName(semester))}</strong>
                        </div>

                        <div>
                            <span>Tổng số tín chỉ</span>
                            <strong>${Number(tuition.totalCredits || 0)}</strong>
                        </div>

                        <div>
                            <span>Đơn giá tín chỉ</span>
                            <strong>${formatMoney(tuition.unitPrice)}</strong>
                        </div>

                        <div>
                            <span>Tổng học phí</span>
                            <strong>${formatMoney(tuition.totalAmount)}</strong>
                        </div>

                        <div>
                            <span>Đã thanh toán</span>
                            <strong>${formatMoney(tuition.paidAmount)}</strong>
                        </div>

                        <div>
                            <span>Còn phải thu</span>
                            <strong>${formatMoney(remaining)}</strong>
                        </div>

                        <div>
                            <span>Trạng thái</span>
                            <strong>${statusHTML(tuition.status)}</strong>
                        </div>
                    </div>
                </div>

                ${renderDueDateEditor(tuition)}
                ${renderTuitionItems(tuition.items)}
                ${renderPayments(tuition.payments)}
            `;

            elements.paymentAmount.max = remaining;
            elements.paymentAmount.value = remaining > 0 ? remaining : '';
            elements.paymentForm.style.display = remaining > 0 ? '' : 'none';
        } catch (error) {
            elements.detailContent.innerHTML = `
                <p class="detail-error">
                    ${escapeHTML(error.message)}
                </p>
            `;
        }
    }

    async function updateDueDate(dueDate, button) {
        if (!currentTuitionId) return;

        const originalText = button?.textContent || '';

        if (button) {
            button.disabled = true;
            button.textContent = 'Đang cập nhật...';
        }

        try {
            const result = await apiRequest(
                `${API}/tuitions/${encodeURIComponent(currentTuitionId)}/due-date`,
                {
                    method: 'PUT',
                    body: JSON.stringify({ dueDate })
                }
            );

            showMessage(
                result.message || 'Cập nhật hạn thanh toán thành công.',
                'success'
            );

            await openTuitionDetail(currentTuitionId);
            await loadTuitions();
        } catch (error) {
            showMessage(error.message, 'error');

            if (button) {
                button.disabled = false;
                button.textContent = originalText;
            }
        }
    }

    async function saveDueDate(event) {
        event.preventDefault();

        const input = $('tuitionDueDate');

        if (!input) return;

        const dueDate = input.value.trim();

        await updateDueDate(
            dueDate || null,
            event.submitter
        );
    }

    async function clearDueDate(event) {
        const button = event.target.closest('[data-clear-due-date]');

        if (!button) return;

        const confirmed = window.confirm(
            'Bạn có chắc chắn muốn xóa hạn thanh toán của khoản học phí này?'
        );

        if (!confirmed) return;

        await updateDueDate(null, button);
    }

    async function recordPayment(event) {
        event.preventDefault();

        if (!currentTuitionId) return;

        const amount = Number(elements.paymentAmount.value);

        if (!Number.isFinite(amount) || amount <= 0) {
            alert('Vui lòng nhập số tiền thanh toán hợp lệ.');
            return;
        }

        const button = elements.paymentForm.querySelector('[type="submit"]');

        button.disabled = true;
        button.textContent = 'Đang xử lý...';

        try {
            const result = await apiRequest(
                `${API}/tuitions/${encodeURIComponent(currentTuitionId)}/payments`,
                {
                    method: 'POST',
                    body: JSON.stringify({
                        amount,
                        method: elements.paymentMethod.value,
                        reference: elements.paymentReference.value.trim(),
                        note: elements.paymentNote.value.trim(),
                        paymentDate: new Date().toISOString()
                    })
                }
            );

            alert(result.message || 'Ghi nhận thanh toán thành công.');

            await openTuitionDetail(currentTuitionId);
            await loadTuitions();
        } catch (error) {
            alert(error.message);
        } finally {
            button.disabled = false;
            button.textContent = 'Xác nhận thanh toán';
        }
    }

    function openGenerateModal() {
        elements.generateModal.hidden = false;
        elements.generateResult.textContent = '';
        elements.generateResult.style.color = '';
    }

    function closeModal(modal) {
        if (!modal) return;

        modal.hidden = true;

        if (modal === elements.detailModal) {
            currentTuitionId = null;
        }
    }

    function bindEvents() {
        elements.rateForm.addEventListener('submit', saveRate);

        elements.rateSemester.addEventListener('change', async () => {
            try {
                await loadRates();
            } catch (error) {
                showMessage(error.message, 'error');
            }
        });

        elements.generateButton.addEventListener('click', openGenerateModal);

        elements.closeGenerate.addEventListener('click', () => {
            closeModal(elements.generateModal);
        });

        elements.generateOverlay.addEventListener('click', () => {
            closeModal(elements.generateModal);
        });

        elements.generateForm.addEventListener('submit', generateTuitions);

        elements.closeDetail.addEventListener('click', () => {
            closeModal(elements.detailModal);
        });

        elements.detailOverlay.addEventListener('click', () => {
            closeModal(elements.detailModal);
        });

        elements.searchButton.addEventListener('click', () => {
            currentPage = 1;
            loadTuitions();
        });

        elements.search.addEventListener('keydown', event => {
            if (event.key === 'Enter') {
                currentPage = 1;
                loadTuitions();
            }
        });

        elements.filterSemester.addEventListener('change', () => {
            currentPage = 1;
            loadTuitions();
        });

        elements.filterStatus.addEventListener('change', () => {
            currentPage = 1;
            loadTuitions();
        });

        elements.previousButton.addEventListener('click', () => {
            if (currentPage > 1) {
                currentPage--;
                loadTuitions();
            }
        });

        elements.nextButton.addEventListener('click', () => {
            if (currentPage < totalPages) {
                currentPage++;
                loadTuitions();
            }
        });

        elements.tableBody.addEventListener('click', event => {
            const button = event.target.closest('[data-detail-id]');

            if (button) {
                openTuitionDetail(button.dataset.detailId);
            }
        });

        elements.detailContent.addEventListener('submit', event => {
            if (event.target.id === 'dueDateForm') {
                saveDueDate(event);
            }
        });

        elements.detailContent.addEventListener('click', clearDueDate);

        elements.paymentForm.addEventListener('submit', recordPayment);

        document.addEventListener('keydown', event => {
            if (event.key === 'Escape') {
                closeModal(elements.detailModal);
                closeModal(elements.generateModal);
            }
        });
    }

    async function init() {
        if (!token) {
            window.location.href = '/login.html';
            return;
        }

        const missing = Object.entries(elements)
            .filter(([, element]) => !element)
            .map(([name]) => name);

        if (missing.length) {
            console.error('Thiếu phần tử HTML:', missing);
            return;
        }

        bindEvents();

        try {
            await Promise.all([
                loadSemesters(),
                loadStudents()
            ]);

            await Promise.all([
                loadRates(),
                loadTuitions()
            ]);
        } catch (error) {
            showMessage(error.message, 'error');
            console.error('Lỗi khởi tạo trang học phí:', error);
        }
    }

    init();
})();
