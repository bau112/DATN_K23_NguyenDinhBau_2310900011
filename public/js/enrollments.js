(function () {
    'use strict';

    const API = '/api';
    const token = localStorage.getItem('token');

    let currentPage = 1;
    const pageSize = 10;
    let totalPages = 1;
    let editingId = null;
    let isAdmin = false;
    let enrollmentData = [];

    const elements = {
        addButton: document.getElementById('addEnrollmentButton'),
        pageMessage: document.getElementById('pageMessage'),

        totalEnrollments: document.getElementById('totalEnrollments'),
        enrolledCount: document.getElementById('enrolledCount'),
        cancelledCount: document.getElementById('cancelledCount'),
        completedCount: document.getElementById('completedCount'),

        studentFilter: document.getElementById('studentFilter'),
        courseFilter: document.getElementById('courseFilter'),
        statusFilter: document.getElementById('statusFilter'),
        searchButton: document.getElementById('searchButton'),
        resetButton: document.getElementById('resetButton'),

        tableBody: document.getElementById('enrollmentTableBody'),
        tableDescription: document.getElementById('tableDescription'),
        tableTotal: document.getElementById('tableTotal'),

        paginationInfo: document.getElementById('paginationInfo'),
        currentPage: document.getElementById('currentPage'),
        previousPage: document.getElementById('previousPage'),
        nextPage: document.getElementById('nextPage'),

        modal: document.getElementById('enrollmentModal'),
        modalTitle: document.getElementById('modalTitle'),
        closeModalButton: document.getElementById('closeModalButton'),
        cancelButton: document.getElementById('cancelButton'),
        form: document.getElementById('enrollmentForm'),
        createFields: document.getElementById('createFields'),
        statusField: document.getElementById('statusField'),

        studentId: document.getElementById('studentId'),
        courseOfferingId: document.getElementById('courseOfferingId'),
        enrollmentStatus: document.getElementById('enrollmentStatus'),

        formMessage: document.getElementById('formMessage'),
        saveButton: document.getElementById('saveButton')
    };

    const referenceData = {
        students: [],
        courses: []
    };

    function escapeHTML(value) {
        return String(value ?? '').replace(/[&<>"']/g, function (character) {
            return {
                '&': '&amp;',
                '<': '&lt;',
                '>': '&gt;',
                '"': '&quot;',
                "'": '&#039;'
            }[character];
        });
    }

    function getId(value) {
        if (!value) return '';

        if (typeof value === 'object') {
            return value._id || value.id || '';
        }

        return value;
    }

    function getArray(result) {
        if (Array.isArray(result.data)) {
            return result.data;
        }

        if (Array.isArray(result.data?.data)) {
            return result.data.data;
        }

        return [];
    }

    async function apiRequest(url, options = {}) {
        const response = await fetch(`${API}${url}`, {
            ...options,
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
                ...(options.headers || {})
            }
        });

        const result = await response.json().catch(() => ({}));

        if (!response.ok) {
            throw new Error(result.message || 'Có lỗi xảy ra khi xử lý yêu cầu.');
        }

        return result;
    }

    function showMessage(message, type = 'success') {
        elements.pageMessage.textContent = message;
        elements.pageMessage.className = `message show ${type}`;

        window.scrollTo({
            top: 0,
            behavior: 'smooth'
        });

        setTimeout(() => {
            elements.pageMessage.className = 'message';
        }, 4500);
    }

    function showFormMessage(message, type = 'error') {
        elements.formMessage.textContent = message;
        elements.formMessage.className = `form-message show ${type}`;
    }

    function clearFormMessage() {
        elements.formMessage.textContent = '';
        elements.formMessage.className = 'form-message';
    }

    function formatDate(value) {
        if (!value) return '—';

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) {
            return '—';
        }

        return date.toLocaleDateString('vi-VN');
    }

    function getStatusLabel(status) {
        const labels = {
            Enrolled: 'Đã đăng ký',
            Cancelled: 'Đã hủy',
            Completed: 'Đã hoàn thành'
        };

        return labels[status] || 'Không xác định';
    }

    function getStatusClass(status) {
        const classes = {
            Enrolled: 'enrolled',
            Cancelled: 'cancelled',
            Completed: 'completed'
        };

        return classes[status] || '';
    }

    function fillSelect(select, items, placeholder, valueField, labelCallback) {
        const currentValue = select.value;

        select.innerHTML = '';

        const defaultOption = document.createElement('option');
        defaultOption.value = '';
        defaultOption.textContent = placeholder;
        select.appendChild(defaultOption);

        items.forEach(item => {
            const option = document.createElement('option');
            option.value = item[valueField];
            option.textContent = labelCallback(item);
            select.appendChild(option);
        });

        if ([...select.options].some(option => option.value === currentValue)) {
            select.value = currentValue;
        }
    }

    async function loadReferenceData() {
        const results = await Promise.all([
            apiRequest('/students?limit=100'),
            apiRequest('/course-offerings?limit=100')
        ]);

        referenceData.students = getArray(results[0]);
        referenceData.courses = getArray(results[1]);

        renderReferenceOptions();
    }

    function renderReferenceOptions() {
        fillSelect(
            elements.studentFilter,
            referenceData.students,
            'Tất cả sinh viên',
            '_id',
            student => `${student.studentCode || ''} - ${student.fullName || ''}`
        );

        fillSelect(
            elements.studentId,
            referenceData.students,
            'Chọn sinh viên',
            '_id',
            student => `${student.studentCode || ''} - ${student.fullName || ''}`
        );

        const openCourses = referenceData.courses.filter(course => {
            return course.status === 'Open';
        });

        fillSelect(
            elements.courseFilter,
            referenceData.courses,
            'Tất cả học phần',
            '_id',
            course => `${course.courseCode || ''} - ${course.subjectId?.subjectName || 'Chưa có tên môn học'}`
        );

        fillSelect(
            elements.courseOfferingId,
            openCourses,
            'Chọn học phần đang mở',
            '_id',
            course => {
                const subjectName = course.subjectId?.subjectName || '';
                const semesterName = course.semesterId?.semesterName || '';

                return `${course.courseCode} - ${subjectName} (${semesterName})`;
            }
        );
    }

    function renderTable(items) {
        if (!items.length) {
            elements.tableBody.innerHTML = `
                <tr>
                    <td colspan="8" class="empty-cell">
                        Không tìm thấy đăng ký học phần phù hợp.
                    </td>
                </tr>
            `;
            return;
        }

        elements.tableBody.innerHTML = items.map((item, index) => {
            const student = item.studentId || {};
            const course = item.courseOfferingId || {};
            const subject = course.subjectId || {};
            const semester = course.semesterId || {};

            const rowNumber = (currentPage - 1) * pageSize + index + 1;

            return `
                <tr>
                    <td>${rowNumber}</td>

                    <td>
                        <span class="student-code">
                            ${escapeHTML(student.studentCode || '—')}
                        </span>
                        <span class="sub-text">
                            ${escapeHTML(student.fullName || 'Chưa có thông tin')}
                        </span>
                    </td>

                    <td>
                        <span class="course-code">
                            ${escapeHTML(course.courseCode || '—')}
                        </span>
                        <span class="sub-text">
                            ${escapeHTML(course.classId?.classCode || '')}
                        </span>
                    </td>

                    <td>
                        <div class="primary-cell">
                            ${escapeHTML(subject.subjectName || 'Chưa có thông tin')}
                        </div>
                        <span class="sub-text">
                            ${escapeHTML(subject.subjectCode || '')}
                            ${subject.credits ? ` · ${subject.credits} tín chỉ` : ''}
                        </span>
                    </td>

                    <td>
                        ${escapeHTML(semester.semesterName || '—')}
                        <span class="sub-text">
                            ${escapeHTML(semester.academicYear || '')}
                        </span>
                    </td>

                    <td>${formatDate(item.enrollmentDate)}</td>

                    <td>
                        <span class="status ${getStatusClass(item.status)}">
                            ${getStatusLabel(item.status)}
                        </span>
                    </td>

                    <td>
                        <div class="action-buttons">
                            ${isAdmin ? `
                                <button
                                    class="action-button edit"
                                    data-action="edit"
                                    data-id="${item._id}"
                                    title="Cập nhật trạng thái"
                                >✎</button>

                                <button
                                    class="action-button delete"
                                    data-action="delete"
                                    data-id="${item._id}"
                                    title="Xóa đăng ký"
                                >⌫</button>
                            ` : `
                                <span class="sub-text">Chỉ xem</span>
                            `}
                        </div>
                    </td>
                </tr>
            `;
        }).join('');
    }

    async function loadStatistics() {
        try {
            const statuses = ['', 'Enrolled', 'Cancelled', 'Completed'];

            const results = await Promise.all(
                statuses.map(status => {
                    const query = status
                        ? `?status=${status}&limit=1`
                        : '?limit=1';

                    return apiRequest(`/enrollments${query}`);
                })
            );

            elements.totalEnrollments.textContent = results[0].total ?? 0;
            elements.enrolledCount.textContent = results[1].total ?? 0;
            elements.cancelledCount.textContent = results[2].total ?? 0;
            elements.completedCount.textContent = results[3].total ?? 0;
        } catch (error) {
            console.error('Lỗi thống kê đăng ký:', error);
        }
    }

    async function loadEnrollments() {
        elements.tableBody.innerHTML = `
            <tr>
                <td colspan="8" class="loading-cell">Đang tải dữ liệu...</td>
            </tr>
        `;

        const params = new URLSearchParams({
            page: currentPage,
            limit: pageSize
        });

        const studentId = elements.studentFilter.value;
        const courseOfferingId = elements.courseFilter.value;
        const status = elements.statusFilter.value;

        if (studentId) {
            params.set('studentId', studentId);
        }

        if (courseOfferingId) {
            params.set('courseOfferingId', courseOfferingId);
        }

        if (status) {
            params.set('status', status);
        }

        try {
            const result = await apiRequest(
                `/enrollments?${params.toString()}`
            );

            enrollmentData = result.data || [];
            totalPages = Math.max(1, result.totalPages || 1);

            renderTable(enrollmentData);

            elements.tableTotal.textContent =
                `${result.total || 0} đăng ký`;

            elements.tableDescription.textContent =
                `Hiển thị ${enrollmentData.length} trên tổng số ${result.total || 0} đăng ký`;

            elements.paginationInfo.textContent =
                `Trang ${currentPage} / ${totalPages}`;

            elements.currentPage.textContent = currentPage;
            elements.previousPage.disabled = currentPage <= 1;
            elements.nextPage.disabled = currentPage >= totalPages;

            await loadStatistics();
        } catch (error) {
            elements.tableBody.innerHTML = `
                <tr>
                    <td colspan="8" class="empty-cell">
                        ${escapeHTML(error.message)}
                    </td>
                </tr>
            `;

            showMessage(error.message, 'error');
        }
    }

    function openModal(enrollment = null) {
        if (!isAdmin) return;

        editingId = enrollment ? enrollment._id : null;

        elements.form.reset();
        clearFormMessage();

        elements.modalTitle.textContent = enrollment
            ? 'Cập nhật đăng ký học phần'
            : 'Thêm đăng ký học phần';

        elements.saveButton.textContent = enrollment
            ? 'Lưu thay đổi'
            : 'Lưu đăng ký';

        elements.createFields.style.display = enrollment ? 'none' : 'block';
        elements.statusField.style.display = enrollment ? 'flex' : 'none';

        if (enrollment) {
            elements.enrollmentStatus.value = enrollment.status || 'Enrolled';
        }

        elements.modal.classList.add('show');
        document.body.style.overflow = 'hidden';
    }

    function closeModal() {
        elements.modal.classList.remove('show');
        document.body.style.overflow = '';
        editingId = null;
    }

    async function editEnrollment(id) {
        try {
            const result = await apiRequest(`/enrollments/${id}`);
            openModal(result.data);
        } catch (error) {
            showMessage(error.message, 'error');
        }
    }

    async function deleteEnrollment(id) {
        const enrollment = enrollmentData.find(item => item._id === id);
        const studentName = enrollment?.studentId?.fullName || 'sinh viên này';
        const courseCode = enrollment?.courseOfferingId?.courseCode || '';

        const confirmed = confirm(
            `Bạn có chắc chắn muốn xóa đăng ký của ${studentName} đối với học phần ${courseCode} không?`
        );

        if (!confirmed) return;

        try {
            const result = await apiRequest(`/enrollments/${id}`, {
                method: 'DELETE'
            });

            showMessage(result.message || 'Xóa đăng ký thành công.');

            if (enrollmentData.length === 1 && currentPage > 1) {
                currentPage--;
            }

            await loadEnrollments();
        } catch (error) {
            showMessage(error.message, 'error');
        }
    }

    async function saveEnrollment(event) {
        event.preventDefault();
        clearFormMessage();

        const isEditing = Boolean(editingId);

        let payload;
        let url;
        let method;

        if (isEditing) {
            payload = {
                status: elements.enrollmentStatus.value
            };

            url = `/enrollments/${editingId}`;
            method = 'PUT';
        } else {
            const studentId = elements.studentId.value;
            const courseOfferingId = elements.courseOfferingId.value;

            if (!studentId || !courseOfferingId) {
                showFormMessage('Vui lòng chọn sinh viên và học phần.');
                return;
            }

            payload = {
                studentId,
                courseOfferingId
            };

            url = '/enrollments';
            method = 'POST';
        }

        elements.saveButton.disabled = true;
        elements.saveButton.textContent = 'Đang lưu...';

        try {
            const result = await apiRequest(url, {
                method,
                body: JSON.stringify(payload)
            });

            closeModal();

            showMessage(
                result.message ||
                (isEditing
                    ? 'Cập nhật đăng ký thành công.'
                    : 'Thêm đăng ký thành công.')
            );

            await loadEnrollments();
        } catch (error) {
            showFormMessage(error.message);
        } finally {
            elements.saveButton.disabled = false;
            elements.saveButton.textContent = isEditing
                ? 'Lưu thay đổi'
                : 'Lưu đăng ký';
        }
    }

    function resetFilters() {
        elements.studentFilter.value = '';
        elements.courseFilter.value = '';
        elements.statusFilter.value = '';

        currentPage = 1;
        loadEnrollments();
    }

    function bindEvents() {
        elements.addButton.addEventListener('click', () => {
            openModal();
        });

        elements.closeModalButton.addEventListener('click', closeModal);
        elements.cancelButton.addEventListener('click', closeModal);

        elements.modal.addEventListener('click', event => {
            if (event.target === elements.modal) {
                closeModal();
            }
        });

        elements.form.addEventListener('submit', saveEnrollment);

        elements.searchButton.addEventListener('click', () => {
            currentPage = 1;
            loadEnrollments();
        });

        elements.resetButton.addEventListener('click', resetFilters);

        elements.previousPage.addEventListener('click', () => {
            if (currentPage > 1) {
                currentPage--;
                loadEnrollments();
            }
        });

        elements.nextPage.addEventListener('click', () => {
            if (currentPage < totalPages) {
                currentPage++;
                loadEnrollments();
            }
        });

        elements.tableBody.addEventListener('click', event => {
            const button = event.target.closest('[data-action]');

            if (!button) return;

            const id = button.dataset.id;
            const action = button.dataset.action;

            if (action === 'edit') {
                editEnrollment(id);
            }

            if (action === 'delete') {
                deleteEnrollment(id);
            }
        });

        document.addEventListener('keydown', event => {
            if (
                event.key === 'Escape' &&
                elements.modal.classList.contains('show')
            ) {
                closeModal();
            }
        });
    }

    async function initialize() {
        if (!token) {
            alert('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
            window.location.href = '/login.html';
            return;
        }

        let user = {};

        try {
            user = JSON.parse(localStorage.getItem('user') || '{}');
        } catch (error) {
            user = {};
        }

        isAdmin = user.role === 'Admin';

        if (!isAdmin) {
            elements.addButton.style.display = 'none';
        }

        bindEvents();

        try {
            await loadReferenceData();
            await loadEnrollments();
        } catch (error) {
            showMessage(
                `Không thể tải dữ liệu danh mục: ${error.message}`,
                'error'
            );
        }
    }

    initialize();
})();