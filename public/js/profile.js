
const token = localStorage.getItem('token');

if (!token) {
    window.location.replace('/login.html');
}

function setText(id, value) {
    const element = document.getElementById(id);

    if (element) {
        element.textContent = value || '--';
    }
}

function formatDate(value) {
    if (!value) return '--';

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return '--';

    return date.toLocaleDateString('vi-VN');
}

function handleUnauthorized() {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    window.location.replace('/login.html');
}

function showError(message) {
    const element = document.getElementById('errorMessage');

    if (element) {
        element.textContent = message;
        element.classList.remove('hidden');
    }
}

async function loadProfile() {
    try {
        const response = await fetch('/api/students/me', {
            method: 'GET',
            headers: {
                Authorization: `Bearer ${token}`
            }
        });

        const result = await response.json();

        if (response.status === 401) {
            handleUnauthorized();
            return;
        }

        if (!response.ok || !result.success) {
            throw new Error(
                result.message || 'Không thể tải thông tin sinh viên.'
            );
        }

        const student = result.data;
        const studentClass = student.classId || {};

        setText('headerName', student.fullName);
        setText('fullName', student.fullName);
        setText('studentCode', `Mã sinh viên: ${student.studentCode}`);
        setText('className', `Lớp: ${studentClass.className}`);
        setText('academicYear', student.academicYear);

        setText('infoStudentCode', student.studentCode);
        setText('infoFullName', student.fullName);
        setText('dateOfBirth', formatDate(student.dateOfBirth));
        setText('gender', student.gender);

        setText('email', student.email);
        setText('phone', student.phone);
        setText('address', student.address);

        setText('classCode', studentClass.classCode);
        setText('classNameDetail', studentClass.className);
        setText('academicYearDetail', student.academicYear);
        setText('statusDetail', student.status);

        const statusNames = {
            Active: 'Đang học',
            Inactive: 'Ngừng học',
            Graduated: 'Đã tốt nghiệp'
        };

        setText(
            'studentStatus',
            statusNames[student.status] || student.status
        );

        const avatar = document.getElementById('avatar');
        const avatarText = document.getElementById('avatarText');

        if (student.avatar && avatar && avatarText) {
            avatar.style.backgroundImage = `url("${student.avatar}")`;
            avatar.style.backgroundSize = 'cover';
            avatar.style.backgroundPosition = 'center';
            avatarText.textContent = '';
        } else if (avatarText) {
            const initials = (student.fullName || '')
                .split(' ')
                .filter(Boolean)
                .slice(-2)
                .map(word => word.charAt(0))
                .join('')
                .toUpperCase();

            setText('avatarText', initials || 'SV');
        }

    } catch (error) {
        console.error('Lỗi tải thông tin sinh viên:', error);
        showError(error.message);
    }
}

const logoutButton = document.getElementById('logoutButton');

if (logoutButton) {
    logoutButton.addEventListener('click', () => {
        const confirmed = confirm(
            'Bạn có chắc chắn muốn đăng xuất không?'
        );

        if (!confirmed) return;

        localStorage.removeItem('token');
        localStorage.removeItem('user');

        window.location.replace('/login.html');
    });
}

const changePasswordButton = document.getElementById(
    'changePasswordButton'
);

const changePasswordModal = document.getElementById(
    'changePasswordModal'
);

const changePasswordForm = document.getElementById(
    'changePasswordForm'
);

const passwordMessage = document.getElementById(
    'passwordMessage'
);

const submitPasswordButton = document.getElementById(
    'submitPasswordButton'
);

function showPasswordMessage(message, type) {
    if (!passwordMessage) return;

    passwordMessage.textContent = message;
    passwordMessage.className = `password-message ${type}`;
}

function clearPasswordForm() {
    if (changePasswordForm) {
        changePasswordForm.reset();
    }

    if (passwordMessage) {
        passwordMessage.textContent = '';
        passwordMessage.className = 'password-message hidden';
    }

    if (submitPasswordButton) {
        submitPasswordButton.disabled = false;
        submitPasswordButton.textContent = 'Cập nhật mật khẩu';
    }
}

function openPasswordModal() {
    if (!changePasswordModal) return;

    clearPasswordForm();

    changePasswordModal.classList.remove('hidden');
    document.body.style.overflow = 'hidden';

    document.getElementById('currentPassword')?.focus();
}

function closePasswordModal() {
    if (!changePasswordModal) return;

    changePasswordModal.classList.add('hidden');
    document.body.style.overflow = '';

    clearPasswordForm();
}

if (changePasswordButton) {
    changePasswordButton.addEventListener(
        'click',
        openPasswordModal
    );
}

document.getElementById('closePasswordModal')?.addEventListener(
    'click',
    closePasswordModal
);

document.getElementById('cancelPasswordButton')?.addEventListener(
    'click',
    closePasswordModal
);

document.getElementById('cancelPasswordButtonBottom')?.addEventListener(
    'click',
    closePasswordModal
);

document.addEventListener('keydown', event => {
    if (
        event.key === 'Escape' &&
        changePasswordModal &&
        !changePasswordModal.classList.contains('hidden')
    ) {
        closePasswordModal();
    }
});

if (changePasswordForm) {
    changePasswordForm.addEventListener('submit', async event => {
        event.preventDefault();

        const currentPassword = document.getElementById(
            'currentPassword'
        ).value;

        const newPassword = document.getElementById(
            'newPassword'
        ).value;

        const confirmPassword = document.getElementById(
            'confirmPassword'
        ).value;

        if (!currentPassword || !newPassword || !confirmPassword) {
            showPasswordMessage(
                'Vui lòng nhập đầy đủ thông tin.',
                'error'
            );
            return;
        }

        if (newPassword.length < 8) {
            showPasswordMessage(
                'Mật khẩu mới phải có ít nhất 8 ký tự.',
                'error'
            );
            return;
        }

        if (newPassword !== confirmPassword) {
            showPasswordMessage(
                'Mật khẩu xác nhận không khớp.',
                'error'
            );
            return;
        }

        if (currentPassword === newPassword) {
            showPasswordMessage(
                'Mật khẩu mới phải khác mật khẩu hiện tại.',
                'error'
            );
            return;
        }

        try {
            if (submitPasswordButton) {
                submitPasswordButton.disabled = true;
                submitPasswordButton.textContent = 'Đang cập nhật...';
            }

            const response = await fetch(
                '/api/auth/change-password',
                {
                    method: 'PUT',
                    headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${token}`
                    },
                    body: JSON.stringify({
                        currentPassword,
                        newPassword,
                        confirmPassword
                    })
                }
            );

            const result = await response.json();

            if (response.status === 401) {
                handleUnauthorized();
                return;
            }

            if (!response.ok || !result.success) {
                throw new Error(
                    result.message || 'Không thể đổi mật khẩu.'
                );
            }

            showPasswordMessage(
                'Đổi mật khẩu thành công! Vui lòng đăng nhập lại bằng mật khẩu mới.',
                'success'
            );

            if (submitPasswordButton) {
                submitPasswordButton.textContent = 'Đã cập nhật';
            }

            setTimeout(() => {
                localStorage.removeItem('token');
                localStorage.removeItem('user');
                window.location.replace('/login.html');
            }, 1800);

        } catch (error) {
            showPasswordMessage(error.message, 'error');

            if (submitPasswordButton) {
                submitPasswordButton.disabled = false;
                submitPasswordButton.textContent = 'Cập nhật mật khẩu';
            }
        }
    });
}

/* Đăng ký khuôn mặt */

const faceStatusText = document.getElementById('faceStatusText');

const faceStatusDescription = document.getElementById(
    'faceStatusDescription'
);

const faceStatusBadge = document.getElementById('faceStatusBadge');

const faceConsentCheckbox = document.getElementById(
    'faceConsentCheckbox'
);

const faceCameraPanel =
    document.getElementById('faceCameraPanel') ||
    document.querySelector('.face-camera-panel');

const faceVideo = document.getElementById('faceVideo');

const faceCanvas = document.getElementById('faceCanvas');

const faceCameraPlaceholder = document.getElementById(
    'faceCameraPlaceholder'
);

const faceCameraMessage = document.getElementById(
    'faceCameraMessage'
);

const captureFaceButton = document.getElementById(
    'captureFaceButton'
);

const stopFaceCameraButton = document.getElementById(
    'stopFaceCameraButton'
);

const facePreviewPanel = document.getElementById(
    'facePreviewPanel'
);

const facePreviewImage = document.getElementById(
    'facePreviewImage'
);

const retakeFaceButton = document.getElementById(
    'retakeFaceButton'
);

const submitFaceButton = document.getElementById(
    'submitFaceButton'
);

const startFaceCameraButton = document.getElementById(
    'startFaceCameraButton'
);

const faceRegistrationMessage = document.getElementById(
    'faceRegistrationMessage'
);

let faceCameraStream = null;
let capturedFaceBlob = null;
let capturedFaceUrl = null;
let cameraStarting = false;
let faceCapturing = false;

function toggleHidden(element, hidden) {
    if (!element) return;

    element.classList.toggle('hidden', hidden);
}

function showFaceMessage(message, type = 'info') {
    if (!faceRegistrationMessage) return;

    faceRegistrationMessage.textContent = message;
    faceRegistrationMessage.className =
        `face-registration-message ${type}`;

    faceRegistrationMessage.classList.remove('hidden');
}

function hideFaceMessage() {
    if (!faceRegistrationMessage) return;

    faceRegistrationMessage.textContent = '';
    faceRegistrationMessage.className =
        'face-registration-message hidden';
}

function setFaceStatus(status, description) {
    const statusInfo = {
        Active: {
            label: 'Đã đăng ký',
            className: 'active'
        },
        Pending: {
            label: 'Đang chờ xác nhận',
            className: 'pending'
        },
        Inactive: {
            label: 'Đã ngừng sử dụng',
            className: 'inactive'
        },
        None: {
            label: 'Chưa đăng ký',
            className: 'pending'
        }
    };

    const info = statusInfo[status] || statusInfo.None;

    if (faceStatusText) {
        faceStatusText.textContent = info.label;
    }

    if (faceStatusBadge) {
        faceStatusBadge.textContent = info.label;
        faceStatusBadge.className =
            `face-status-badge ${info.className}`;
    }

    if (faceStatusDescription) {
        faceStatusDescription.textContent = description;
    }
}

async function loadFaceProfile() {
    try {
        const response = await fetch(
            '/api/face-profiles/me',
            {
                method: 'GET',
                headers: {
                    Authorization: `Bearer ${token}`
                }
            }
        );

        const result = await response.json();

        if (response.status === 401) {
            handleUnauthorized();
            return;
        }

        if (!response.ok || !result.success) {
            throw new Error(
                result.message || 'Không thể tải trạng thái khuôn mặt.'
            );
        }

        const profile = result.data;

        if (!profile.registered) {
            setFaceStatus(
                'None',
                'Bạn chưa đăng ký khuôn mặt. Hãy đọc thông báo đồng ý và thực hiện đăng ký.'
            );
            return;
        }

        if (profile.status === 'Active') {
            setFaceStatus(
                'Active',
                `Khuôn mặt đã được đăng ký thành công. Cập nhật gần nhất: ${formatDate(profile.updatedAt)}.`
            );
            return;
        }

        if (profile.status === 'Pending') {
            setFaceStatus(
                'Pending',
                'Hồ sơ khuôn mặt đang chờ xử lý.'
            );
            return;
        }

        setFaceStatus(
            'Inactive',
            'Hồ sơ khuôn mặt hiện không được sử dụng cho điểm danh.'
        );

    } catch (error) {
        console.error('Lỗi tải trạng thái khuôn mặt:', error);
        showFaceMessage(error.message, 'error');
    }
}

function waitForCameraFrame(video, timeoutMs = 10000) {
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
                new Error('Không thể nhận dữ liệu hình ảnh từ camera.')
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
                new Error(
                    'Camera chưa truyền được hình ảnh. Vui lòng tắt và mở lại camera.'
                )
            );
        }, timeoutMs);

        checkFrame();
    });
}

function stopFaceCamera() {
    if (faceCameraStream) {
        faceCameraStream.getTracks().forEach(track => {
            track.stop();
        });

        faceCameraStream = null;
    }

    if (faceVideo) {
        faceVideo.pause();
        faceVideo.srcObject = null;
    }

    if (captureFaceButton) {
        captureFaceButton.disabled = true;
    }
}

function resetFacePreview() {
    capturedFaceBlob = null;

    if (capturedFaceUrl) {
        URL.revokeObjectURL(capturedFaceUrl);
        capturedFaceUrl = null;
    }

    if (facePreviewImage) {
        facePreviewImage.removeAttribute('src');
    }

    toggleHidden(facePreviewPanel, true);
}

async function startFaceCamera() {
    if (cameraStarting) return;

    if (!faceConsentCheckbox?.checked) {
        showFaceMessage(
            'Bạn cần đọc thông báo và tích xác nhận đồng ý trước khi mở camera.',
            'error'
        );
        return;
    }

    const missingElements = [];

    if (!faceCameraPanel) {
        missingElements.push('faceCameraPanel');
    }

    if (!faceVideo) {
        missingElements.push('faceVideo');
    }

    if (!captureFaceButton) {
        missingElements.push('captureFaceButton');
    }

    if (missingElements.length > 0) {
        console.error(
            'Thiếu thành phần HTML:',
            missingElements
        );

        showFaceMessage(
            `Không tìm thấy thành phần: ${missingElements.join(', ')}.`,
            'error'
        );

        return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
        showFaceMessage(
            'Trình duyệt không hỗ trợ camera hoặc trang chưa chạy bằng HTTPS/localhost.',
            'error'
        );
        return;
    }

    cameraStarting = true;

    try {
        hideFaceMessage();
        resetFacePreview();
        stopFaceCamera();

        if (startFaceCameraButton) {
            startFaceCameraButton.disabled = true;
        }

        toggleHidden(faceCameraPanel, false);
        toggleHidden(faceCameraPlaceholder, false);

        if (faceCameraMessage) {
            faceCameraMessage.textContent = 'Đang kết nối camera...';
            toggleHidden(faceCameraMessage, false);
        }

        faceCameraStream = await navigator.mediaDevices.getUserMedia({
            audio: false,
            video: {
                facingMode: 'user',
                width: {
                    ideal: 1280
                },
                height: {
                    ideal: 720
                }
            }
        });

        faceVideo.muted = true;
        faceVideo.autoplay = true;
        faceVideo.playsInline = true;

        faceVideo.setAttribute('autoplay', '');
        faceVideo.setAttribute('muted', '');
        faceVideo.setAttribute('playsinline', '');

        faceVideo.srcObject = faceCameraStream;

        await faceVideo.play();

        const frame = await waitForCameraFrame(faceVideo);

        toggleHidden(faceCameraPlaceholder, true);

        if (faceCameraMessage) {
            faceCameraMessage.textContent =
                `Camera đang hoạt động (${frame.width} × ${frame.height}). Hãy nhìn thẳng vào camera.`;

            toggleHidden(faceCameraMessage, false);
        }

        captureFaceButton.disabled = false;

        console.log('CAMERA SẴN SÀNG:', frame);

    } catch (error) {
        console.error('Lỗi mở camera:', error);

        stopFaceCamera();
        toggleHidden(faceCameraPanel, true);

        let message = 'Không thể mở camera. Vui lòng thử lại.';

        if (
            error.name === 'NotAllowedError' ||
            error.name === 'PermissionDeniedError'
        ) {
            message =
                'Bạn chưa cấp quyền sử dụng camera. Hãy cho phép camera trong trình duyệt.';
        } else if (error.name === 'NotFoundError') {
            message = 'Không tìm thấy camera trên thiết bị.';
        } else if (error.name === 'NotReadableError') {
            message =
                'Camera đang được sử dụng bởi ứng dụng khác.';
        } else if (error.name === 'OverconstrainedError') {
            message = 'Camera không hỗ trợ độ phân giải yêu cầu.';
        } else {
            message = error.message || message;
        }

        showFaceMessage(message, 'error');

    } finally {
        cameraStarting = false;

        if (startFaceCameraButton) {
            startFaceCameraButton.disabled =
                !faceConsentCheckbox?.checked;
        }
    }
}

async function captureFace(event) {
    event?.preventDefault();

    if (faceCapturing) return;

    if (!faceVideo || !faceCanvas || !faceCameraStream) {
        showFaceMessage(
            'Camera chưa được bật. Vui lòng mở camera trước.',
            'error'
        );
        return;
    }

    faceCapturing = true;

    if (captureFaceButton) {
        captureFaceButton.disabled = true;
        captureFaceButton.textContent = 'Đang chụp...';
    }

    try {
        const videoTrack = faceCameraStream
            .getVideoTracks()
            .find(track => track.readyState === 'live');

        if (!videoTrack) {
            throw new Error(
                'Luồng camera đã dừng. Vui lòng mở lại camera.'
            );
        }

        const frame = await waitForCameraFrame(faceVideo);

        const width = frame.width;
        const height = frame.height;

        faceCanvas.width = width;
        faceCanvas.height = height;

        const context = faceCanvas.getContext('2d', {
            alpha: false
        });

        if (!context) {
            throw new Error('Không thể khởi tạo Canvas.');
        }

        context.drawImage(
            faceVideo,
            0,
            0,
            width,
            height
        );

        const blob = await new Promise((resolve, reject) => {
            faceCanvas.toBlob(
                result => {
                    if (!result || result.size === 0) {
                        reject(
                            new Error('Không thể tạo ảnh chụp từ camera.')
                        );
                        return;
                    }

                    resolve(result);
                },
                'image/jpeg',
                0.92
            );
        });

        capturedFaceBlob = blob;

        if (capturedFaceUrl) {
            URL.revokeObjectURL(capturedFaceUrl);
        }

        capturedFaceUrl = URL.createObjectURL(blob);

        if (facePreviewImage) {
            facePreviewImage.src = capturedFaceUrl;
        }

        stopFaceCamera();

        toggleHidden(faceCameraPanel, true);
        toggleHidden(facePreviewPanel, false);

        showFaceMessage(
            'Chụp ảnh thành công. Vui lòng kiểm tra ảnh trước khi đăng ký.',
            'success'
        );

        console.log('CHỤP ẢNH THÀNH CÔNG:', {
            width,
            height,
            size: blob.size,
            type: blob.type
        });

    } catch (error) {
        console.error('Lỗi chụp ảnh:', error);

        showFaceMessage(
            error.message || 'Không thể chụp ảnh khuôn mặt.',
            'error'
        );

        if (faceCameraStream && captureFaceButton) {
            captureFaceButton.disabled = false;
        }

    } finally {
        faceCapturing = false;

        if (captureFaceButton) {
            captureFaceButton.textContent = 'Chụp ảnh đăng ký';

            if (!faceCameraStream) {
                captureFaceButton.disabled = true;
            }
        }
    }
}

async function submitFaceRegistration() {
    if (!faceConsentCheckbox?.checked) {
        showFaceMessage(
            'Bạn cần xác nhận đồng ý trước khi đăng ký.',
            'error'
        );
        return;
    }

    if (!capturedFaceBlob) {
        showFaceMessage(
            'Vui lòng mở camera và chụp ảnh khuôn mặt trước.',
            'error'
        );
        return;
    }

    try {
        if (submitFaceButton) {
            submitFaceButton.disabled = true;
            submitFaceButton.textContent = 'Đang xử lý khuôn mặt...';
        }

        showFaceMessage(
            'Đang gửi ảnh đến hệ thống để kiểm tra và đăng ký...',
            'info'
        );

        const formData = new FormData();

        formData.append(
            'faceImage',
            capturedFaceBlob,
            'face-registration.jpg'
        );

        formData.append('consentGiven', 'true');

        const response = await fetch(
            '/api/face-profiles/register',
            {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${token}`
                },
                body: formData
            }
        );

        const result = await response.json();

        if (response.status === 401) {
            handleUnauthorized();
            return;
        }

        if (!response.ok || !result.success) {
            throw new Error(
                result.message || 'Đăng ký khuôn mặt thất bại.'
            );
        }

        stopFaceCamera();
        resetFacePreview();

        await loadFaceProfile();

        showFaceMessage(
            'Đăng ký khuôn mặt thành công! Thông tin đã được lưu vào hệ thống.',
            'success'
        );

    } catch (error) {
        console.error('Lỗi đăng ký khuôn mặt:', error);

        showFaceMessage(
            error.message || 'Không thể đăng ký khuôn mặt.',
            'error'
        );

    } finally {
        if (submitFaceButton) {
            submitFaceButton.disabled = false;
            submitFaceButton.textContent = 'Xác nhận đăng ký';
        }
    }
}

if (startFaceCameraButton) {
    startFaceCameraButton.addEventListener('click', event => {
        event.preventDefault();
        startFaceCamera();
    });
}

if (captureFaceButton) {
    captureFaceButton.addEventListener('click', captureFace);
}

if (stopFaceCameraButton) {
    stopFaceCameraButton.addEventListener('click', event => {
        event.preventDefault();

        stopFaceCamera();

        toggleHidden(faceCameraPanel, true);
        toggleHidden(faceCameraPlaceholder, false);

        showFaceMessage('Đã tắt camera.', 'info');
    });
}

if (retakeFaceButton) {
    retakeFaceButton.addEventListener('click', event => {
        event.preventDefault();
        startFaceCamera();
    });
}

if (submitFaceButton) {
    submitFaceButton.addEventListener('click', event => {
        event.preventDefault();
        submitFaceRegistration();
    });
}

if (faceConsentCheckbox) {
    faceConsentCheckbox.addEventListener('change', () => {
        if (startFaceCameraButton) {
            startFaceCameraButton.disabled =
                !faceConsentCheckbox.checked;
        }

        if (!faceConsentCheckbox.checked) {
            stopFaceCamera();
            resetFacePreview();

            toggleHidden(faceCameraPanel, true);

            showFaceMessage(
                'Bạn đã bỏ xác nhận đồng ý. Camera đã được tắt.',
                'info'
            );
        } else {
            hideFaceMessage();
        }
    });
}

if (captureFaceButton) {
    captureFaceButton.disabled = true;
}

if (startFaceCameraButton) {
    startFaceCameraButton.disabled =
        !faceConsentCheckbox?.checked;
}

toggleHidden(faceCameraPanel, true);
toggleHidden(facePreviewPanel, true);

document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
        stopFaceCamera();
    }
});

window.addEventListener('pagehide', () => {
    stopFaceCamera();

    if (capturedFaceUrl) {
        URL.revokeObjectURL(capturedFaceUrl);
        capturedFaceUrl = null;
    }
});

if (token) {
    loadProfile();
    loadFaceProfile();
}
