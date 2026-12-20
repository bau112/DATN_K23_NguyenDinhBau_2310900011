
(function () {
    'use strict';

    const API = '/api';
    const token = localStorage.getItem('token');

    const elements = {
        headerName: document.getElementById('headerName'),
        logoutButton: document.getElementById('logoutButton'),
        tableBody: document.getElementById('studentTuitionTableBody'),
        detailContainer: document.getElementById('studentTuitionDetail'),
        message: document.getElementById('studentTuitionMessage'),
        totalTuition: document.getElementById('studentTotalTuition'),
        paidTuition: document.getElementById('studentPaidTuition'),
        remainingTuition: document.getElementById('studentRemainingTuition')
    };

    let tuitionData = [];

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
            currency: 'VND',
            maximumFractionDigits: 0
        }).format(Number(value) || 0);
    }

    function formatDate(value) {
        if (!value) return '—';

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) return '—';

        return date.toLocaleDateString('vi-VN');
    }

    function getId(value) {
        if (!value) return '';

        if (typeof value === 'string') return value;

        return String(value._id || value.id || '');
    }

    function getArray(data, keys = []) {
        if (Array.isArray(data)) return data;

        if (!data || typeof data !== 'object') return [];

        for (const key of keys) {
            if (Array.isArray(data[key])) return data[key];
        }

        if (data.data) {
            if (Array.isArray(data.data)) return data.data;

            for (const key of keys) {
                if (Array.isArray(data.data[key])) {
                    return data.data[key];
                }
            }
        }

        return [];
    }

    async function apiRequest(url) {
        if (!token) {
            window.location.href = '/login.html';
            throw new Error('Phiên đăng nhập đã hết hạn.');
        }

        const response = await fetch(url, {
            method: 'GET',
            headers: {
                Authorization: `Bearer ${token}`,
                Accept: 'application/json'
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
                result.message || 'Không thể tải dữ liệu học phí.'
            );
        }

        return result;
    }

    function getSemesterName(semester) {
        if (!semester) return '—';

        if (typeof semester === 'string') return semester;

        return semester.semesterName ||
            semester.name ||
            semester.semesterCode ||
            '—';
    }

    function statusLabel(status) {
        const labels = {
            Unpaid: 'Chưa thanh toán',
            PartiallyPaid: 'Thanh toán một phần',
            Paid: 'Đã thanh toán'
        };

        return labels[status] || 'Chưa xác định';
    }

    function statusHTML(status) {
        const styles = {
            Unpaid: 'background:#fff1f0;color:#c0392b;',
            PartiallyPaid: 'background:#fff7e6;color:#b7791f;',
            Paid: 'background:#eaf7ef;color:#218653;'
        };

        return `
            <span style="
                display:inline-block;
                padding:6px 11px;
                border-radius:20px;
                font-size:11px;
                font-weight:700;
                white-space:nowrap;
                ${styles[status] || 'background:#eef2f6;color:#526477;'}
            ">
                ${escapeHTML(statusLabel(status))}
            </span>
        `;
    }

    function paymentMethodLabel(method) {
        const labels = {
            Cash: 'Tiền mặt',
            BankTransfer: 'Chuyển khoản',
            Other: 'Khác'
        };

        return labels[method] || method || '—';
    }

    function showMessage(text, isError = false) {
        if (!elements.message) return;

        elements.message.textContent = text;
        elements.message.style.color = isError ? '#c0392b' : '#526477';
    }

    function renderSummary() {
        const totalAmount = tuitionData.reduce(
            (sum, item) => sum + Number(item.totalAmount || 0),
            0
        );

        const paidAmount = tuitionData.reduce(
            (sum, item) => sum + Number(item.paidAmount || 0),
            0
        );

        const remainingAmount = tuitionData.reduce(
            (sum, item) => sum + Number(item.remainingAmount || 0),
            0
        );

        if (elements.totalTuition) {
            elements.totalTuition.textContent = formatMoney(totalAmount);
        }

        if (elements.paidTuition) {
            elements.paidTuition.textContent = formatMoney(paidAmount);
        }

        if (elements.remainingTuition) {
            elements.remainingTuition.textContent = formatMoney(remainingAmount);
        }
    }

    function renderEmptyDetail() {
        elements.detailContainer.innerHTML = `
            <div class="tuition-empty-state">
                Chọn một học kỳ ở bảng phía trên để xem chi tiết học phí.
            </div>
        `;
    }

    function renderTable() {
        if (!tuitionData.length) {
            elements.tableBody.innerHTML = `
                <tr>
                    <td colspan="10">
                        Hiện tại chưa có thông tin học phí.
                    </td>
                </tr>
            `;

            renderEmptyDetail();
            return;
        }

        elements.tableBody.innerHTML = tuitionData.map((tuition, index) => {
            const semester = tuition.semesterId || {};

            return `
                <tr>
                    <td>${index + 1}</td>

                    <td>
                        <strong>${escapeHTML(tuition.tuitionCode || '—')}</strong>
                    </td>

                    <td>
                        ${escapeHTML(getSemesterName(semester))}
                    </td>

                    <td>
                        ${escapeHTML(
                            tuition.academicYear ||
                            semester.academicYear ||
                            '—'
                        )}
                    </td>

                    <td>${Number(tuition.totalCredits || 0)}</td>

                    <td>
                        <strong>${formatMoney(tuition.totalAmount)}</strong>
                    </td>

                    <td>${formatMoney(tuition.paidAmount)}</td>

                    <td>${formatMoney(tuition.remainingAmount)}</td>

                    <td>${statusHTML(tuition.status)}</td>

                    <td>
                        <button
                            type="button"
                            class="student-tuition-detail-button"
                            data-tuition-id="${escapeHTML(getId(tuition))}"
                        >
                            Chi tiết
                        </button>
                    </td>
                </tr>
            `;
        }).join('');

        renderDetail(tuitionData[0]);
    }

    function renderDetail(tuition) {
        if (!tuition || !elements.detailContainer) return;

        const semester = tuition.semesterId || {};
        const items = Array.isArray(tuition.items) ? tuition.items : [];
        const payments = Array.isArray(tuition.payments)
            ? tuition.payments
            : [];

        const itemRows = items.map((item, index) => `
            <tr>
                <td>${index + 1}</td>
                <td>${escapeHTML(item.subjectCode || '—')}</td>
                <td>${escapeHTML(item.subjectName || '—')}</td>
                <td>${Number(item.credits || 0)}</td>
                <td>${formatMoney(item.unitPrice)}</td>
                <td>${formatMoney(item.amount)}</td>
            </tr>
        `).join('');

        const paymentRows = payments.map((payment, index) => `
            <tr>
                <td>${index + 1}</td>
                <td>${formatDate(payment.paymentDate)}</td>
                <td>${formatMoney(payment.amount)}</td>
                <td>${escapeHTML(paymentMethodLabel(payment.method))}</td>
                <td>${escapeHTML(payment.reference || '—')}</td>
            </tr>
        `).join('');

        elements.detailContainer.innerHTML = `
            <div class="student-tuition-detail-header">
                <div>
                    <span>MÃ HỌC PHÍ</span>
                    <h3>${escapeHTML(tuition.tuitionCode || '—')}</h3>
                </div>

                ${statusHTML(tuition.status)}
            </div>

            <div class="student-tuition-detail-grid">
                <div>
                    <span>Học kỳ</span>
                    <strong>${escapeHTML(getSemesterName(semester))}</strong>
                </div>

                <div>
                    <span>Năm học</span>
                    <strong>
                        ${escapeHTML(
                            tuition.academicYear ||
                            semester.academicYear ||
                            '—'
                        )}
                    </strong>
                </div>

                <div>
                    <span>Tổng số tín chỉ</span>
                    <strong>${Number(tuition.totalCredits || 0)} tín chỉ</strong>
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
                    <strong class="tuition-paid-value">
                        ${formatMoney(tuition.paidAmount)}
                    </strong>
                </div>

                <div>
                    <span>Còn phải đóng</span>
                    <strong class="tuition-remaining-value">
                        ${formatMoney(tuition.remainingAmount)}
                    </strong>
                </div>

                <div>
                    <span>Trạng thái</span>
                    <strong>${escapeHTML(statusLabel(tuition.status))}</strong>
                </div>
            </div>

            <div class="student-tuition-detail-section">
                <h3>Danh sách học phần</h3>

                <div class="student-tuition-table-wrapper">
                    <table class="student-tuition-table">
                        <thead>
                            <tr>
                                <th>STT</th>
                                <th>Mã môn</th>
                                <th>Tên môn học</th>
                                <th>Tín chỉ</th>
                                <th>Đơn giá</th>
                                <th>Thành tiền</th>
                            </tr>
                        </thead>

                        <tbody>
                            ${itemRows || `
                                <tr>
                                    <td colspan="6">
                                        Không có học phần được ghi nhận.
                                    </td>
                                </tr>
                            `}
                        </tbody>
                    </table>
                </div>
            </div>

            <div class="student-tuition-detail-section">
                <h3>Lịch sử thanh toán</h3>

                <div class="student-tuition-table-wrapper">
                    <table class="student-tuition-table">
                        <thead>
                            <tr>
                                <th>STT</th>
                                <th>Ngày thanh toán</th>
                                <th>Số tiền</th>
                                <th>Phương thức</th>
                                <th>Mã giao dịch</th>
                            </tr>
                        </thead>

                        <tbody>
                            ${paymentRows || `
                                <tr>
                                    <td colspan="5">
                                        Chưa có giao dịch thanh toán.
                                    </td>
                                </tr>
                            `}
                        </tbody>
                    </table>
                </div>
            </div>

            ${tuition.note ? `
                <div class="student-tuition-note">
                    <strong>Ghi chú:</strong>
                    ${escapeHTML(tuition.note)}
                </div>
            ` : ''}
        `;

        document.querySelectorAll('[data-tuition-id]').forEach(button => {
            button.classList.toggle(
                'active',
                button.dataset.tuitionId === getId(tuition)
            );
        });
    }

    async function loadTuitions() {
        elements.tableBody.innerHTML = `
            <tr>
                <td colspan="10">Đang tải dữ liệu học phí...</td>
            </tr>
        `;

        try {
            const result = await apiRequest(
                `${API}/tuitions/my-tuitions`
            );

            tuitionData = getArray(result, ['tuitions', 'items']);

            renderSummary();
            renderTable();

            showMessage(
                tuitionData.length
                    ? `Bạn hiện có ${tuitionData.length} khoản học phí được ghi nhận.`
                    : 'Chưa có khoản học phí nào được ghi nhận.'
            );
        } catch (error) {
            tuitionData = [];

            renderSummary();

            elements.tableBody.innerHTML = `
                <tr>
                    <td colspan="10">
                        ${escapeHTML(error.message)}
                    </td>
                </tr>
            `;

            renderEmptyDetail();
            showMessage(error.message, true);
        }
    }

    function bindEvents() {
        elements.tableBody.addEventListener('click', event => {
            const button = event.target.closest('[data-tuition-id]');

            if (!button) return;

            const tuition = tuitionData.find(
                item => getId(item) === button.dataset.tuitionId
            );

            if (tuition) {
                renderDetail(tuition);
            }
        });

        if (elements.logoutButton) {
            elements.logoutButton.addEventListener('click', () => {
                localStorage.removeItem('token');
                localStorage.removeItem('user');
                window.location.href = '/login.html';
            });
        }
    }

    async function init() {
        if (!token) {
            window.location.href = '/login.html';
            return;
        }

        if (!elements.tableBody || !elements.detailContainer) {
            console.error('Không tìm thấy vùng hiển thị học phí.');
            return;
        }

        bindEvents();
        await loadTuitions();
    }

    init();
})();
