
document.addEventListener('DOMContentLoaded', () => {
    const API_URL = '/api/conduct-scores/my-scores';

    const tableBody = document.getElementById('conductScoreTable');
    const loadingMessage = document.getElementById('loadingMessage');
    const errorMessage = document.getElementById('errorMessage');
    const refreshButton = document.getElementById('refreshButton');

    const totalSemesters = document.getElementById('totalSemesters');
    const latestScore = document.getElementById('latestScore');
    const latestClassification = document.getElementById('latestClassification');

    const detailCard = document.getElementById('detailCard');
    const detailSemester = document.getElementById('detailSemester');
    const criteriaTable = document.getElementById('criteriaTable');
    const generalComment = document.getElementById('generalComment');
    const closeDetail = document.getElementById('closeDetail');

    let conductScores = [];

    if (!tableBody || !loadingMessage || !errorMessage || !refreshButton) {
        console.error('Không tìm thấy các thành phần giao diện điểm rèn luyện.');
        return;
    }

    const escapeHTML = (value) => {
        return String(value ?? '').replace(/[&<>"']/g, character => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#39;'
        })[character]);
    };

    const formatScore = (score) => {
        const number = Number(score);

        return Number.isFinite(number)
            ? number.toFixed(2).replace(/\.?0+$/, '')
            : '--';
    };

    const getStatusLabel = (status) => {
        const labels = {
            Draft: 'Bản nháp',
            Submitted: 'Đã gửi',
            Approved: 'Đã duyệt',
            Rejected: 'Bị từ chối'
        };

        return labels[status] || status || 'Chưa xác định';
    };

    const getClassification = (score, classification) => {
        if (classification) return classification;

        const value = Number(score);

        if (!Number.isFinite(value)) return '--';
        if (value >= 90) return 'Xuất sắc';
        if (value >= 80) return 'Tốt';
        if (value >= 65) return 'Khá';
        if (value >= 50) return 'Trung bình';
        if (value >= 35) return 'Yếu';

        return 'Kém';
    };

    const showError = (message) => {
        errorMessage.textContent = message;
        errorMessage.hidden = false;
    };

    const hideError = () => {
        errorMessage.textContent = '';
        errorMessage.hidden = true;
    };

    const renderSummary = () => {
        const approvedScores = conductScores.filter(
            item => item.status === 'Approved'
        );

        const latest = approvedScores[0];

        totalSemesters.textContent = conductScores.length;

        latestScore.textContent = latest
            ? formatScore(latest.totalScore)
            : '--';

        latestClassification.textContent = latest
            ? getClassification(latest.totalScore, latest.classification)
            : '--';
    };

    const renderTable = () => {
        if (!conductScores.length) {
            tableBody.innerHTML = `
                <tr>
                    <td colspan="7" class="empty-cell">
                        Chưa có dữ liệu điểm rèn luyện.
                    </td>
                </tr>
            `;
            return;
        }

        tableBody.innerHTML = conductScores.map((item, index) => {
            const semester = item.semesterId || {};

            const semesterName =
                semester.semesterName ||
                semester.semesterCode ||
                'Chưa xác định';

            const year = semester.academicYear || '--';

            const classification = getClassification(
                item.totalScore,
                item.classification
            );

            return `
                <tr>
                    <td>${index + 1}</td>
                    <td>${escapeHTML(semesterName)}</td>
                    <td>${escapeHTML(year)}</td>
                    <td><strong>${formatScore(item.totalScore)}</strong></td>
                    <td>${escapeHTML(classification)}</td>
                    <td>
                        <span class="conduct-status status-${escapeHTML(item.status)}">
                            ${escapeHTML(getStatusLabel(item.status))}
                        </span>
                    </td>
                    <td>
                        <button
                            class="refresh-button detail-button"
                            type="button"
                            data-id="${escapeHTML(item._id)}"
                        >
                            Chi tiết
                        </button>
                    </td>
                </tr>
            `;
        }).join('');
    };

    const showDetails = (id) => {
        const item = conductScores.find(
            score => score._id === id
        );

        if (!item || !detailCard) return;

        const semester = item.semesterId || {};

        detailSemester.textContent =
            semester.semesterName ||
            semester.semesterCode ||
            'Thông tin học kỳ';

        const criteria = Array.isArray(item.criteria)
            ? item.criteria
            : [];

        if (!criteria.length) {
            criteriaTable.innerHTML = `
                <tr>
                    <td colspan="5" class="empty-cell">
                        Chưa có chi tiết tiêu chí đánh giá.
                    </td>
                </tr>
            `;
        } else {
            criteriaTable.innerHTML = criteria.map(criterion => `
                <tr>
                    <td>${escapeHTML(criterion.category)}</td>
                    <td>${escapeHTML(criterion.criterion)}</td>
                    <td>${formatScore(criterion.maxScore)}</td>
                    <td>${formatScore(criterion.score)}</td>
                    <td>${escapeHTML(criterion.note || '--')}</td>
                </tr>
            `).join('');
        }

        generalComment.textContent =
            item.generalComment || 'Chưa có nhận xét.';

        detailCard.hidden = false;

        detailCard.scrollIntoView({
            behavior: 'smooth',
            block: 'start'
        });
    };

    const loadConductScores = async () => {
        const token = localStorage.getItem('token');

        if (!token) {
            loadingMessage.hidden = true;

            showError(
                'Phiên đăng nhập không tồn tại. Vui lòng đăng nhập lại.'
            );

            tableBody.innerHTML = `
                <tr>
                    <td colspan="7" class="empty-cell">
                        Không có dữ liệu.
                    </td>
                </tr>
            `;
            return;
        }

        loadingMessage.hidden = false;
        hideError();
        refreshButton.disabled = true;

        try {
            const response = await fetch(API_URL, {
                method: 'GET',
                headers: {
                    Authorization: `Bearer ${token}`
                }
            });

            const result = await response.json();

            if (!response.ok || !result.success) {
                throw new Error(
                    result.message ||
                    'Không thể tải dữ liệu điểm rèn luyện.'
                );
            }

            conductScores = Array.isArray(result.data)
                ? result.data
                : [];

            renderSummary();
            renderTable();

        } catch (error) {
            console.error('Load conduct scores error:', error);

            showError(
                error.message ||
                'Đã xảy ra lỗi khi tải dữ liệu.'
            );

            tableBody.innerHTML = `
                <tr>
                    <td colspan="7" class="empty-cell">
                        Không thể tải dữ liệu điểm rèn luyện.
                    </td>
                </tr>
            `;
        } finally {
            loadingMessage.hidden = true;
            refreshButton.disabled = false;
        }
    };

    tableBody.addEventListener('click', (event) => {
        const button = event.target.closest('.detail-button');

        if (!button) return;

        showDetails(button.dataset.id);
    });

    refreshButton.addEventListener('click', loadConductScores);

    if (closeDetail) {
        closeDetail.addEventListener('click', () => {
            detailCard.hidden = true;
        });
    }

    loadConductScores();
});
