
(function () {
    'use strict';

    const API_URL = '/api/attendance';
    const PAGE_LIMIT = 10;
    const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
    const AUTO_SCAN_INTERVAL = 2500;

    let currentPage = 1;
    let totalPages = 1;
    let currentRecords = [];
    let faceCameraStream = null;
    let faceCameraStarting = false;
    let faceRecognizing = false;
    let faceAutoScanning = false;
    let faceScanTimer = null;
    let faceScanCount = 0;

    const $ = id => document.getElementById(id);

    const elements = {
        message: $('message'),
        totalAttendances: $('totalAttendances'),
        presentAttendances: $('presentAttendances'),
        absentAttendances: $('absentAttendances'),
        lateAttendances: $('lateAttendances'),

        studentFilter: $('studentFilter'),
        courseFilter: $('courseFilter'),
        attendanceStatusFilter: $('attendanceStatusFilter'),
        recognitionStatusFilter: $('recognitionStatusFilter'),
        sessionNumberFilter: $('sessionNumberFilter'),

        searchButton: $('searchButton'),
        resetButton: $('resetButton'),

        attendanceTableBody: $('attendanceTableBody'),
        totalText: $('totalText'),
        previousButton: $('previousButton'),
        nextButton: $('nextButton'),
        pageInfo: $('pageInfo'),

        addAttendanceButton: $('addAttendanceButton'),
        attendanceModal: $('attendanceModal'),
        modalOverlay: $('modalOverlay'),
        modalTitle: $('modalTitle'),
        attendanceForm: $('attendanceForm'),
        attendanceId: $('attendanceId'),
        studentId: $('studentId'),
        courseOfferingId: $('courseOfferingId'),
        sessionDate: $('sessionDate'),
        sessionNumber: $('sessionNumber'),
        checkInTime: $('checkInTime'),
        attendanceStatus: $('attendanceStatus'),
        recognitionStatus: $('recognitionStatus'),
        method: $('method'),
        formMessage: $('formMessage'),
        saveAttendanceButton: $('saveAttendanceButton'),
        cancelButton: $('cancelButton'),
        closeModalButton: $('closeModalButton'),

        faceCourseOfferingId: $('faceCourseOfferingId'),
        faceSessionDate: $('faceSessionDate'),
        faceSessionNumber: $('faceSessionNumber'),

        faceAttendanceCameraPanel: $('faceAttendanceCameraPanel'),
        faceAttendanceVideo: $('faceAttendanceVideo'),
        faceAttendanceCanvas: $('faceAttendanceCanvas'),
        faceAttendanceCameraMessage: $('faceAttendanceCameraMessage'),

        startFaceAttendanceCameraButton: $('startFaceAttendanceCameraButton'),
        captureFaceAttendanceButton: $('captureFaceAttendanceButton'),
        stopFaceAttendanceCameraButton: $('stopFaceAttendanceCameraButton'),

        faceAttendanceMessage: $('faceAttendanceMessage'),
        faceAttendanceResult: $('faceAttendanceResult'),

        recognizedStudentCode: $('recognizedStudentCode'),
        recognizedStudentName: $('recognizedStudentName'),
        recognizedSimilarity: $('recognizedSimilarity'),
        recognizedAttendanceStatus: $('recognizedAttendanceStatus')
    };

    function getToken() {
        return localStorage.getItem('token');
    }

    function handleUnauthorized() {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        window.location.replace('/login.html');
    }

    async function readResponse(response) {
        return response.json().catch(() => ({}));
    }

    async function apiRequest(url, options = {}) {
        const token = getToken();

        if (!token) {
            handleUnauthorized();
            throw new Error('Bạn chưa đăng nhập.');
        }

        const headers = new Headers(options.headers || {});

        headers.set('Authorization', `Bearer ${token}`);

        const isFormData =
            typeof FormData !== 'undefined' &&
            options.body instanceof FormData;

        if (!isFormData && !headers.has('Content-Type')) {
            headers.set('Content-Type', 'application/json');
        }

        const response = await fetch(url, {
            ...options,
            headers
        });

        const result = await readResponse(response);

        if (response.status === 401) {
            handleUnauthorized();
            throw new Error('Phiên đăng nhập đã hết hạn.');
        }

        if (!response.ok || result.success === false) {
            throw new Error(
                result.message || 'Có lỗi xảy ra khi xử lý dữ liệu.'
            );
        }

        return result;
    }

    function escapeHTML(value) {
        return String(value ?? '').replace(/[&<>"']/g, char => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#39;'
        })[char]);
    }

    function showMessage(message, type = 'error') {
        if (!elements.message) return;

        elements.message.textContent = message;
        elements.message.className = `message ${message ? type : ''}`;
    }

    function showFormMessage(message, type = 'error') {
        if (!elements.formMessage) return;

        elements.formMessage.textContent = message;
        elements.formMessage.className =
            `form-message ${message ? type : ''}`;
    }

    function showFaceMessage(message, type = 'info') {
        if (!elements.faceAttendanceMessage) return;

        elements.faceAttendanceMessage.textContent = message;
        elements.faceAttendanceMessage.className =
            `face-registration-message ${type}`;

        elements.faceAttendanceMessage.classList.remove('hidden');
    }

    function hideFaceMessage() {
        if (!elements.faceAttendanceMessage) return;

        elements.faceAttendanceMessage.textContent = '';
        elements.faceAttendanceMessage.className =
            'face-registration-message hidden';
    }

    function formatDate(value) {
        if (!value) return '—';

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) return '—';

        return date.toLocaleDateString('vi-VN');
    }

    function formatTime(value) {
        if (!value) return '—';

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) return '—';

        return date.toLocaleTimeString('vi-VN', {
            hour: '2-digit',
            minute: '2-digit'
        });
    }

    function getLocalDateValue() {
        return new Intl.DateTimeFormat('en-CA', {
            timeZone: 'Asia/Ho_Chi_Minh',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit'
        }).format(new Date());
    }

    function getDateInputValue(value) {
        if (!value) return '';

        const dateString = String(value);

        if (/^\d{4}-\d{2}-\d{2}/.test(dateString)) {
            return dateString.slice(0, 10);
        }

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) return '';

        return date.toISOString().slice(0, 10);
    }

    function toDateTimeLocal(value) {
        if (!value) return '';

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) return '';

        const offset = date.getTimezoneOffset();

        return new Date(date.getTime() - offset * 60000)
            .toISOString()
            .slice(0, 16);
    }

    function getStudentName(record) {
        return record.studentId?.fullName || 'Không xác định';
    }

    function getStudentCode(record) {
        return record.studentId?.studentCode || '';
    }

    function getCourseName(record) {
        const course = record.courseOfferingId;

        if (!course) return 'Không xác định';

        return [
            course.courseCode,
            course.subjectId?.subjectName,
            course.semesterId?.semesterName
        ].filter(Boolean).join(' - ') || 'Không xác định';
    }

    function attendanceLabel(status) {
        const labels = {
            Present: 'Có mặt',
            Absent: 'Vắng mặt',
            Late: 'Đi muộn',
            Excused: 'Có phép',
            Partial: 'Cần giảng viên duyệt'
        };

        return labels[status] || status || '—';
    }

    function recognitionLabel(status) {
        const labels = {
            Recognized: 'Đã nhận diện',
            NotRecognized: 'Không nhận diện',
            Pending: 'Chưa nhận diện'
        };

        return labels[status] || status || '—';
    }

    function methodLabel(method) {
        return method === 'Manual'
            ? 'Thủ công'
            : method === 'FaceRecognition'
                ? 'Nhận diện khuôn mặt'
                : '—';
    }

    function statusClass(status) {
        return {
            Present: 'success',
            Absent: 'danger',
            Late: 'warning',
            Excused: 'info',
            Partial: 'warning',
            Recognized: 'success',
            NotRecognized: 'danger',
            Pending: 'warning'
        }[status] || 'secondary';
    }

    function renderRecognitionDetails(record) {
        const startStatus =
            record.startRecognitionStatus || 'Pending';

        const endStatus =
            record.endRecognitionStatus || 'Pending';

        return `
            <div class="recognition-details">
                <div class="recognition-summary">
                    <span>Đầu giờ</span>
                    <span class="status-badge ${statusClass(startStatus)}">
                        ${escapeHTML(recognitionLabel(startStatus))}
                    </span>
                </div>

                <div class="recognition-summary">
                    <span>Cuối giờ</span>
                    <span class="status-badge ${statusClass(endStatus)}">
                        ${escapeHTML(recognitionLabel(endStatus))}
                    </span>
                </div>
            </div>
        `;
    }

    function renderActions(record) {
        const id = escapeHTML(record._id);

        if (record.attendanceStatus === 'Partial') {
            return `
                <div class="action-group review-actions">
                    <button
                        type="button"
                        class="edit-button"
                        data-action="review-present"
                        data-id="${id}"
                    >
                        Xác nhận có mặt
                    </button>

                    <button
                        type="button"
                        class="delete-button"
                        data-action="review-absent"
                        data-id="${id}"
                    >
                        Xác nhận vắng
                    </button>
                </div>
            `;
        }

        return `
            <div class="action-group">
                <button
                    type="button"
                    class="edit-button"
                    data-action="edit"
                    data-id="${id}"
                >
                    Sửa
                </button>
            </div>
        `;
    }

    async function loadStudents() {
        const result = await apiRequest(
            '/api/students?page=1&limit=100'
        );

        const students = result.data || [];

        const options = students.map(student => `
            <option value="${escapeHTML(student._id)}">
                ${escapeHTML(student.studentCode || '')}
                - ${escapeHTML(student.fullName || '')}
            </option>
        `).join('');

        if (elements.studentFilter) {
            elements.studentFilter.innerHTML =
                '<option value="">Tất cả sinh viên</option>' + options;
        }

        if (elements.studentId) {
            elements.studentId.innerHTML =
                '<option value="">Chọn sinh viên</option>' + options;
        }
    }

    async function loadCourses() {
        const result = await apiRequest(
            '/api/course-offerings?page=1&limit=100'
        );

        const courses = result.data || [];

        const options = courses.map(course => {
            const subjectName =
                course.subjectId?.subjectName || '';

            const className =
                course.classId?.className || '';

            return `
                <option value="${escapeHTML(course._id)}">
                    ${escapeHTML(course.courseCode || '')}
                    - ${escapeHTML(subjectName)}
                    ${className ? '- ' + escapeHTML(className) : ''}
                </option>
            `;
        }).join('');

        if (elements.courseFilter) {
            elements.courseFilter.innerHTML =
                '<option value="">Tất cả học phần</option>' + options;
        }

        if (elements.courseOfferingId) {
            elements.courseOfferingId.innerHTML =
                '<option value="">Chọn học phần</option>' + options;
        }

        if (elements.faceCourseOfferingId) {
            elements.faceCourseOfferingId.innerHTML =
                '<option value="">Chọn học phần điểm danh</option>' + options;
        }
    }

    function getFilters() {
        const params = new URLSearchParams();

        const filters = {
            studentId: elements.studentFilter?.value,
            courseOfferingId: elements.courseFilter?.value,
            attendanceStatus: elements.attendanceStatusFilter?.value,
            recognitionStatus: elements.recognitionStatusFilter?.value,
            sessionNumber: elements.sessionNumberFilter?.value
        };

        Object.entries(filters).forEach(([key, value]) => {
            if (value) params.set(key, value);
        });

        return params;
    }

    async function loadAttendances() {
        try {
            showMessage('');

            elements.attendanceTableBody.innerHTML = `
                <tr>
                    <td colspan="10" class="loading-cell">
                        Đang tải dữ liệu...
                    </td>
                </tr>
            `;

            const params = getFilters();

            params.set('page', currentPage);
            params.set('limit', PAGE_LIMIT);

            const result = await apiRequest(
                `${API_URL}?${params.toString()}`
            );

            currentRecords = result.data || [];
            totalPages = result.totalPages || 1;

            renderAttendances();
            updatePagination(result.total || 0);

        } catch (error) {
            elements.attendanceTableBody.innerHTML = `
                <tr>
                    <td colspan="10" class="loading-cell">
                        ${escapeHTML(error.message)}
                    </td>
                </tr>
            `;

            showMessage(error.message);
        }
    }

    function renderAttendances() {
        if (!currentRecords.length) {
            elements.attendanceTableBody.innerHTML = `
                <tr>
                    <td colspan="10" class="empty-cell">
                        Không có dữ liệu điểm danh.
                    </td>
                </tr>
            `;
            return;
        }

        elements.attendanceTableBody.innerHTML =
            currentRecords.map((record, index) => {
                const rowNumber =
                    (currentPage - 1) * PAGE_LIMIT + index + 1;

                return `
                    <tr>
                        <td>${rowNumber}</td>

                        <td>
                            <strong>${escapeHTML(getStudentName(record))}</strong>
                            <small>${escapeHTML(getStudentCode(record))}</small>
                        </td>

                        <td>${escapeHTML(getCourseName(record))}</td>

                        <td>${formatDate(record.sessionDate)}</td>

                        <td>${escapeHTML(record.sessionNumber)}</td>

                        <td>${formatTime(record.checkInTime)}</td>

                        <td>
                            <span class="status-badge ${statusClass(record.attendanceStatus)}">
                                ${escapeHTML(attendanceLabel(record.attendanceStatus))}
                            </span>
                        </td>

                        <td>${renderRecognitionDetails(record)}</td>

                        <td>${escapeHTML(methodLabel(record.method))}</td>

                        <td>${renderActions(record)}</td>
                    </tr>
                `;
            }).join('');
    }

    function updatePagination(total) {
        elements.totalText.textContent = `Tổng: ${total} bản ghi`;
        elements.pageInfo.textContent =
            `Trang ${currentPage} / ${totalPages}`;

        elements.previousButton.disabled = currentPage <= 1;
        elements.nextButton.disabled = currentPage >= totalPages;
    }

    async function loadStatistics() {
        try {
            const statuses = ['Present', 'Absent', 'Late'];

            const results = await Promise.all(
                statuses.map(status => {
                    const params = getFilters();

                    params.set('attendanceStatus', status);
                    params.set('page', '1');
                    params.set('limit', '1');

                    return apiRequest(
                        `${API_URL}?${params.toString()}`
                    );
                })
            );

            elements.presentAttendances.textContent =
                results[0].total || 0;

            elements.absentAttendances.textContent =
                results[1].total || 0;

            elements.lateAttendances.textContent =
                results[2].total || 0;

            const params = getFilters();

            params.set('page', '1');
            params.set('limit', '1');

            const totalResult = await apiRequest(
                `${API_URL}?${params.toString()}`
            );

            elements.totalAttendances.textContent =
                totalResult.total || 0;

        } catch (error) {
            console.error('Không thể tải thống kê:', error);
        }
    }

    function openModal(record = null) {
        elements.attendanceForm.reset();
        elements.attendanceId.value = '';

        showFormMessage('');

        elements.studentId.disabled = false;
        elements.courseOfferingId.disabled = false;

        if (record) {
            elements.modalTitle.textContent = 'Cập nhật điểm danh';

            elements.attendanceId.value = record._id;

            elements.studentId.value =
                record.studentId?._id || record.studentId || '';

            elements.courseOfferingId.value =
                record.courseOfferingId?._id || record.courseOfferingId || '';

            elements.sessionDate.value =
                getDateInputValue(record.sessionDate);

            elements.sessionNumber.value =
                record.sessionNumber || '';

            elements.checkInTime.value =
                toDateTimeLocal(record.checkInTime);

            elements.attendanceStatus.value =
                record.attendanceStatus || 'Absent';

            elements.recognitionStatus.value =
                record.recognitionStatus || 'Pending';

            elements.method.value =
                record.method || 'Manual';

            elements.studentId.disabled = true;
            elements.courseOfferingId.disabled = true;

        } else {
            elements.modalTitle.textContent = 'Tạo bản ghi điểm danh';

            elements.attendanceStatus.value = 'Present';
            elements.recognitionStatus.value = 'Pending';
            elements.method.value = 'Manual';
            elements.sessionDate.value = getLocalDateValue();
            elements.sessionNumber.value = 1;
        }

        elements.attendanceModal.classList.add('active');
    }

    function closeModal() {
        elements.attendanceModal.classList.remove('active');
        elements.attendanceForm.reset();

        elements.studentId.disabled = false;
        elements.courseOfferingId.disabled = false;

        showFormMessage('');
    }

    async function saveAttendance(event) {
        event.preventDefault();

        try {
            elements.saveAttendanceButton.disabled = true;
            showFormMessage('');

            const id = elements.attendanceId.value;

            const data = {
                sessionDate: elements.sessionDate.value,
                sessionNumber: Number(elements.sessionNumber.value),
                checkInTime: elements.checkInTime.value
                    ? new Date(elements.checkInTime.value).toISOString()
                    : null,
                attendanceStatus: elements.attendanceStatus.value,
                recognitionStatus: elements.recognitionStatus.value,
                method: elements.method.value
            };

            let url = API_URL;
            let method = 'POST';

            if (id) {
                url = `${API_URL}/${id}`;
                method = 'PUT';
            } else {
                data.studentId = elements.studentId.value;
                data.courseOfferingId = elements.courseOfferingId.value;
            }

            await apiRequest(url, {
                method,
                body: JSON.stringify(data)
            });

            closeModal();

            showMessage(
                id
                    ? 'Cập nhật điểm danh thành công.'
                    : 'Tạo bản ghi điểm danh thành công.',
                'success'
            );

            await Promise.all([
                loadAttendances(),
                loadStatistics()
            ]);

        } catch (error) {
            showFormMessage(error.message);

        } finally {
            elements.saveAttendanceButton.disabled = false;
        }
    }

    async function reviewAttendance(id, attendanceStatus, button) {
        const record = currentRecords.find(item => item._id === id);

        if (!record || record.attendanceStatus !== 'Partial') {
            showMessage('Bản ghi này không còn ở trạng thái cần duyệt.');
            return;
        }

        const decision = attendanceStatus === 'Present'
            ? 'xác nhận sinh viên có mặt'
            : 'xác nhận sinh viên vắng mặt';

        const confirmed = window.confirm(
            `Bạn có chắc chắn muốn ${decision} "${getStudentName(record)}" không?`
        );

        if (!confirmed) return;

        try {
            button.disabled = true;

            await apiRequest(`${API_URL}/${id}/review`, {
                method: 'PUT',
                body: JSON.stringify({ attendanceStatus })
            });

            showMessage(
                `Đã xác nhận ${attendanceLabel(attendanceStatus).toLowerCase()} cho sinh viên ${getStudentName(record)}.`,
                'success'
            );

            await Promise.all([
                loadAttendances(),
                loadStatistics()
            ]);

        } catch (error) {
            showMessage(error.message);
            button.disabled = false;
        }
    }

    function waitForVideoFrame(video, timeoutMs = 10000) {
        return new Promise((resolve, reject) => {
            if (!video) {
                reject(new Error('Không tìm thấy video camera.'));
                return;
            }

            let completed = false;
            let timeoutId;

            const cleanup = () => {
                clearTimeout(timeoutId);

                video.removeEventListener('loadedmetadata', checkFrame);
                video.removeEventListener('loadeddata', checkFrame);
                video.removeEventListener('canplay', checkFrame);
                video.removeEventListener('playing', checkFrame);
                video.removeEventListener('error', handleError);
            };

            const finish = (callback, value) => {
                if (completed) return;

                completed = true;
                cleanup();
                callback(value);
            };

            const checkFrame = () => {
                if (
                    video.readyState >= 2 &&
                    video.videoWidth > 0 &&
                    video.videoHeight > 0
                ) {
                    finish(resolve, {
                        width: video.videoWidth,
                        height: video.videoHeight
                    });
                }
            };

            const handleError = () => {
                finish(
                    reject,
                    new Error('Không thể nhận dữ liệu hình ảnh từ webcam.')
                );
            };

            video.addEventListener('loadedmetadata', checkFrame);
            video.addEventListener('loadeddata', checkFrame);
            video.addEventListener('canplay', checkFrame);
            video.addEventListener('playing', checkFrame);
            video.addEventListener('error', handleError);

            timeoutId = setTimeout(() => {
                finish(
                    reject,
                    new Error('Webcam chưa truyền được hình ảnh. Vui lòng thử lại.')
                );
            }, timeoutMs);

            checkFrame();
        });
    }

    function stopFaceAttendanceCamera() {
        faceAutoScanning = false;

        if (faceScanTimer) {
            clearTimeout(faceScanTimer);
            faceScanTimer = null;
        }

        if (faceCameraStream) {
            faceCameraStream.getTracks().forEach(track => track.stop());
            faceCameraStream = null;
        }

        if (elements.faceAttendanceVideo) {
            elements.faceAttendanceVideo.pause();
            elements.faceAttendanceVideo.srcObject = null;
        }

        if (elements.captureFaceAttendanceButton) {
            elements.captureFaceAttendanceButton.disabled = true;
            elements.captureFaceAttendanceButton.textContent =
                'Chụp và nhận diện';
        }

        if (elements.startFaceAttendanceCameraButton) {
            elements.startFaceAttendanceCameraButton.disabled = false;
        }
    }

    function resetFaceAttendanceResult() {
        elements.faceAttendanceResult.classList.add('hidden');

        elements.recognizedStudentCode.textContent = '--';
        elements.recognizedStudentName.textContent = '--';
        elements.recognizedSimilarity.textContent = '--';
        elements.recognizedAttendanceStatus.textContent = '--';
    }

    function showFaceAttendanceResult(data, status) {
        const student = data?.student || {};

        elements.recognizedStudentCode.textContent =
            student.studentCode || '—';

        elements.recognizedStudentName.textContent =
            student.fullName || '—';

        elements.recognizedSimilarity.textContent =
            Number.isFinite(Number(data?.similarity))
                ? `${(Number(data.similarity) * 100).toFixed(2)}%`
                : '—';

        elements.recognizedAttendanceStatus.textContent = status;

        elements.faceAttendanceResult.classList.remove('hidden');
    }

    function validateFaceAttendanceForm() {
        const courseOfferingId =
            elements.faceCourseOfferingId.value;

        const sessionDate =
            elements.faceSessionDate.value;

        const sessionNumber =
            Number(elements.faceSessionNumber.value);

        if (!courseOfferingId) {
            throw new Error('Vui lòng chọn học phần cần điểm danh.');
        }

        if (!sessionDate) {
            throw new Error('Vui lòng chọn ngày điểm danh.');
        }

        if (!Number.isInteger(sessionNumber) || sessionNumber < 1) {
            throw new Error('Số buổi học không hợp lệ.');
        }

        return {
            courseOfferingId,
            sessionDate,
            sessionNumber
        };
    }

    async function startFaceAttendanceCamera() {
        if (faceCameraStarting || faceAutoScanning) return;

        if (!navigator.mediaDevices?.getUserMedia) {
            showFaceMessage(
                'Trình duyệt không hỗ trợ camera hoặc trang chưa chạy bằng HTTPS/localhost.',
                'error'
            );
            return;
        }

        try {
            validateFaceAttendanceForm();
        } catch (error) {
            showFaceMessage(error.message, 'error');
            return;
        }

        faceCameraStarting = true;

        try {
            hideFaceMessage();
            resetFaceAttendanceResult();
            stopFaceAttendanceCamera();

            elements.faceAttendanceCameraPanel.classList.remove('hidden');

            elements.faceAttendanceCameraMessage.textContent =
                'Đang kết nối webcam...';

            elements.faceAttendanceCameraMessage.classList.remove('hidden');

            elements.startFaceAttendanceCameraButton.disabled = true;

            faceCameraStream = await navigator.mediaDevices.getUserMedia({
                audio: false,
                video: {
                    facingMode: 'user',
                    width: { ideal: 1280 },
                    height: { ideal: 720 }
                }
            });

            const video = elements.faceAttendanceVideo;

            video.muted = true;
            video.autoplay = true;
            video.playsInline = true;
            video.srcObject = faceCameraStream;

            await video.play();

            const frame = await waitForVideoFrame(video);

            faceScanCount = 0;
            faceAutoScanning = true;

            elements.captureFaceAttendanceButton.disabled = true;
            elements.captureFaceAttendanceButton.textContent =
                'Đang quét tự động...';

            elements.faceAttendanceCameraMessage.textContent =
                `Camera ${frame.width} × ${frame.height} | Đang tự động quét khuôn mặt`;

            showFaceMessage(
                'Camera đã bật. Hệ thống đang tự động quét khuôn mặt sinh viên.',
                'success'
            );

            runAutoFaceScan();

        } catch (error) {
            console.error('Lỗi mở webcam điểm danh:', error);

            stopFaceAttendanceCamera();

            elements.faceAttendanceCameraPanel.classList.add('hidden');

            let message = 'Không thể mở webcam. Vui lòng thử lại.';

            if (
                error.name === 'NotAllowedError' ||
                error.name === 'PermissionDeniedError'
            ) {
                message = 'Bạn chưa cấp quyền sử dụng webcam.';
            } else if (error.name === 'NotFoundError') {
                message = 'Không tìm thấy webcam trên thiết bị.';
            } else if (error.name === 'NotReadableError') {
                message = 'Webcam đang được sử dụng bởi ứng dụng khác.';
            } else {
                message = error.message || message;
            }

            showFaceMessage(message, 'error');

        } finally {
            faceCameraStarting = false;
            elements.startFaceAttendanceCameraButton.disabled = false;
        }
    }

    async function captureAndRecognizeFace() {
        if (faceRecognizing || !faceAutoScanning) return;

        const video = elements.faceAttendanceVideo;
        const canvas = elements.faceAttendanceCanvas;

        if (!faceCameraStream || !video || !canvas) {
            showFaceMessage('Vui lòng mở webcam trước khi nhận diện.', 'error');
            stopFaceAttendanceCamera();
            return;
        }

        try {
            const formValues = validateFaceAttendanceForm();

            const liveTrack = faceCameraStream
                .getVideoTracks()
                .find(track => track.readyState === 'live');

            if (!liveTrack) {
                throw new Error('Webcam đã dừng. Vui lòng mở lại camera.');
            }

            const frame = await waitForVideoFrame(video);

            canvas.width = frame.width;
            canvas.height = frame.height;

            const context = canvas.getContext('2d', {
                alpha: false
            });

            if (!context) {
                throw new Error('Không thể khởi tạo Canvas.');
            }

            context.drawImage(video, 0, 0, frame.width, frame.height);

            const videoBlob = await new Promise((resolve, reject) => {
                canvas.toBlob(blob => {
                    if (!blob || blob.size === 0) {
                        reject(new Error('Không thể tạo ảnh từ webcam.'));
                        return;
                    }

                    resolve(blob);
                }, 'image/jpeg', 0.85);
            });

            if (videoBlob.size > MAX_IMAGE_SIZE) {
                throw new Error('Ảnh chụp vượt quá giới hạn 5 MB.');
            }

            faceRecognizing = true;
            faceScanCount++;

            elements.faceAttendanceCameraMessage.textContent =
                `Camera đang hoạt động | Lần quét: ${faceScanCount}`;

            showFaceMessage(
                `Đang quét khuôn mặt lần ${faceScanCount}...`,
                'info'
            );

            const formData = new FormData();

            formData.append('faceImage', videoBlob, 'attendance-face.jpg');
            formData.append('courseOfferingId', formValues.courseOfferingId);
            formData.append('sessionDate', formValues.sessionDate);
            formData.append('sessionNumber', String(formValues.sessionNumber));

            const response = await fetch(`${API_URL}/recognize`, {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${getToken()}`
                },
                body: formData
            });

            const result = await readResponse(response);

            if (response.status === 401) {
                stopFaceAttendanceCamera();
                handleUnauthorized();
                return;
            }

            if (response.status === 403) {
                stopFaceAttendanceCamera();

                throw new Error(
                    result.message ||
                    'Bạn không được phân công học phần này hoặc không thể điểm danh ngoài khung giờ quy định.'
                );
            }

            if (response.status === 409 && result.recognized) {
                showFaceAttendanceResult(
                    result.data || {},
                    'Đã điểm danh trước đó'
                );

                showFaceMessage(
                    result.message || 'Sinh viên đã được điểm danh trước đó.',
                    'info'
                );

                return;
            }

            if (!response.ok || !result.success) {
                throw new Error(
                    result.message || 'Không thể nhận diện khuôn mặt.'
                );
            }

            if (!result.recognized) {
                showFaceAttendanceResult(
                    result.data || {},
                    'Không nhận diện'
                );

                showFaceMessage(
                    result.message || 'Không tìm thấy sinh viên phù hợp.',
                    'info'
                );

                return;
            }

            const student = result.data?.student || {};

            showFaceAttendanceResult(
                result.data || {},
                result.duplicate ? 'Đã điểm danh trước đó' : 'Đã nhận diện'
            );

            if (result.duplicate) {
                showFaceMessage(
                    result.message || 'Sinh viên đã được điểm danh trước đó.',
                    'info'
                );

                return;
            }

            showFaceMessage(
                `${result.message || 'Nhận diện thành công.'} Sinh viên: ${student.fullName || ''} (${student.studentCode || ''}).`,
                'success'
            );

            await Promise.all([
                loadAttendances(),
                loadStatistics()
            ]);

        } catch (error) {
            console.error('Lỗi nhận diện điểm danh:', error);

            showFaceMessage(
                error.message || 'Không thể nhận diện khuôn mặt.',
                'error'
            );

        } finally {
            faceRecognizing = false;
        }
    }

    async function runAutoFaceScan() {
        if (!faceAutoScanning || !faceCameraStream) return;

        await captureAndRecognizeFace();

        if (!faceAutoScanning || !faceCameraStream) return;

        faceScanTimer = setTimeout(
            runAutoFaceScan,
            AUTO_SCAN_INTERVAL
        );
    }

    function bindFaceAttendanceEvents() {
        elements.startFaceAttendanceCameraButton.addEventListener(
            'click',
            event => {
                event.preventDefault();
                startFaceAttendanceCamera();
            }
        );

        elements.captureFaceAttendanceButton.addEventListener(
            'click',
            event => {
                event.preventDefault();

                if (faceAutoScanning) {
                    showFaceMessage(
                        'Hệ thống đang tự động quét khuôn mặt.',
                        'info'
                    );
                }
            }
        );

        elements.stopFaceAttendanceCameraButton.addEventListener(
            'click',
            event => {
                event.preventDefault();

                stopFaceAttendanceCamera();
                elements.faceAttendanceCameraPanel.classList.add('hidden');

                showFaceMessage('Đã tắt webcam điểm danh.', 'info');
            }
        );

        elements.faceSessionDate.value = getLocalDateValue();
        elements.faceSessionNumber.value = 1;

        elements.faceAttendanceCameraPanel.classList.add('hidden');
        elements.captureFaceAttendanceButton.disabled = true;
    }

    function bindEvents() {
        elements.searchButton.addEventListener('click', async () => {
            currentPage = 1;

            await Promise.all([
                loadAttendances(),
                loadStatistics()
            ]);
        });

        elements.resetButton.addEventListener('click', async () => {
            elements.studentFilter.value = '';
            elements.courseFilter.value = '';
            elements.attendanceStatusFilter.value = '';
            elements.recognitionStatusFilter.value = '';
            elements.sessionNumberFilter.value = '';

            currentPage = 1;

            await Promise.all([
                loadAttendances(),
                loadStatistics()
            ]);
        });

        elements.previousButton.addEventListener('click', async () => {
            if (currentPage > 1) {
                currentPage--;
                await loadAttendances();
            }
        });

        elements.nextButton.addEventListener('click', async () => {
            if (currentPage < totalPages) {
                currentPage++;
                await loadAttendances();
            }
        });

        elements.addAttendanceButton.addEventListener('click', () => {
            openModal();
        });

        elements.cancelButton.addEventListener('click', closeModal);
        elements.closeModalButton.addEventListener('click', closeModal);

        elements.attendanceForm.addEventListener(
            'submit',
            saveAttendance
        );

        elements.attendanceTableBody.addEventListener('click', event => {
            const button = event.target.closest('button[data-action]');

            if (!button) return;

            const id = button.dataset.id;
            const action = button.dataset.action;

            const record = currentRecords.find(item => item._id === id);

            if (action === 'edit' && record) {
                openModal(record);
                return;
            }

            if (action === 'review-present') {
                reviewAttendance(id, 'Present', button);
                return;
            }

            if (action === 'review-absent') {
                reviewAttendance(id, 'Absent', button);
            }
        });

        elements.attendanceModal.addEventListener('click', event => {
            if (
                event.target === elements.attendanceModal ||
                event.target === elements.modalOverlay
            ) {
                closeModal();
            }
        });

        bindFaceAttendanceEvents();
    }

    async function initialize() {
        try {
            if (!getToken()) {
                handleUnauthorized();
                return;
            }

            bindEvents();

            await Promise.all([
                loadStudents(),
                loadCourses()
            ]);

            await Promise.all([
                loadAttendances(),
                loadStatistics()
            ]);

        } catch (error) {
            showMessage(error.message);

            console.error(
                'Lỗi khởi tạo điểm danh giảng viên:',
                error
            );
        }
    }

    document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
            stopFaceAttendanceCamera();
        }
    });

    window.addEventListener('pagehide', () => {
        stopFaceAttendanceCamera();
    });

    initialize();
})();
