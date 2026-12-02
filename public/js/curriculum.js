
const token = localStorage.getItem('token');

if (!token) {
    window.location.replace('/login.html');
}

let allCourses = [];
let electiveGroups = [];
let selectedSemester = 'all';

const elements = {
    headerName: document.getElementById('headerName'),
    logoutButton: document.getElementById('logoutButton'),
    errorMessage: document.getElementById('errorMessage'),
    programStatus: document.getElementById('programStatus'),
    programName: document.getElementById('programName'),
    majorName: document.getElementById('majorName'),
    majorType: document.getElementById('majorType'),
    academicSystem: document.getElementById('academicSystem'),
    cohort: document.getElementById('cohort'),
    programCode: document.getElementById('programCode'),
    totalCourses: document.getElementById('totalCourses'),
    totalCredits: document.getElementById('totalCredits'),
    requiredCourses: document.getElementById('requiredCourses'),
    electiveCourses: document.getElementById('electiveCourses'),
    searchInput: document.getElementById('searchInput'),
    courseTypeFilter: document.getElementById('courseTypeFilter'),
    semesterTabs: document.getElementById('semesterTabs'),
    resultCount: document.getElementById('resultCount'),
    selectedSemester: document.getElementById('selectedSemester'),
    courseTableBody: document.getElementById('courseTableBody'),
    emptyMessage: document.getElementById('emptyMessage'),
    electiveGroups: document.getElementById('electiveGroups')
};

function setText(element, value) {
    if (element) {
        element.textContent = value ?? '--';
    }
}

function escapeHTML(value) {
    return String(value ?? '').replace(/[&<>"']/g, character => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    })[character]);
}

function showError(message) {
    elements.errorMessage.textContent = message;
    elements.errorMessage.classList.remove('hidden');
}

function hideError() {
    elements.errorMessage.classList.add('hidden');
    elements.errorMessage.textContent = '';
}

async function loadCurriculum() {
    try {
        const response = await fetch('/api/curriculum', {
            method: 'GET',
            headers: {
                Authorization: `Bearer ${token}`
            }
        });

        const result = await response.json();

        if (response.status === 401) {
            localStorage.removeItem('token');
            localStorage.removeItem('user');
            window.location.replace('/login.html');
            return;
        }

        if (!response.ok || !result.success) {
            throw new Error(result.message || 'Không thể tải chương trình đào tạo');
        }

        const program = result.data.program;

        allCourses = result.data.courses || [];
        electiveGroups = result.data.electiveGroups || [];

        setText(elements.programName, program.programName);
        setText(elements.majorName, `Chuyên ngành: ${program.major}`);
        setText(elements.majorType, program.majorType);
        setText(elements.academicSystem, program.academicSystem);
        setText(elements.cohort, program.cohort);
        setText(elements.programCode, program.programCode);
        setText(elements.programStatus, 'Đang áp dụng');
        setText(elements.headerName, program.major);

        updateStatistics();
        renderElectiveGroups();
        renderCourses();

    } catch (error) {
        console.error('Lỗi tải chương trình đào tạo:', error);
        showError(error.message);

        elements.courseTableBody.innerHTML = `
            <tr>
                <td colspan="12" class="loading-cell">
                    Không thể tải dữ liệu chương trình đào tạo.
                </td>
            </tr>
        `;

        elements.programStatus.textContent = 'Chưa tải được dữ liệu';
        elements.emptyMessage.classList.add('hidden');
        elements.resultCount.textContent = 'Không thể tải danh sách học phần';
    }
}

function updateStatistics() {
    const totalCredits = allCourses.reduce(
        (total, course) => total + Number(course.credits || 0),
        0
    );

    const requiredCourses = allCourses.filter(
        course => course.isRequired
    ).length;

    const electiveCourses = allCourses.filter(
        course => course.isElective
    ).length;

    setText(elements.totalCourses, allCourses.length);
    setText(elements.totalCredits, totalCredits);
    setText(elements.requiredCourses, requiredCourses);
    setText(elements.electiveCourses, electiveCourses);
}

function renderCourses() {
    const keyword = elements.searchInput.value.trim().toLowerCase();
    const courseType = elements.courseTypeFilter.value;

    let filteredCourses = [...allCourses];

    if (selectedSemester !== 'all') {
        filteredCourses = filteredCourses.filter(
            course => Number(course.semesterNumber) === Number(selectedSemester)
        );
    }

    if (keyword) {
        filteredCourses = filteredCourses.filter(course =>
            String(course.courseCode || '').toLowerCase().includes(keyword) ||
            String(course.courseName || '').toLowerCase().includes(keyword)
        );
    }

    if (courseType === 'required') {
        filteredCourses = filteredCourses.filter(course => course.isRequired);
    }

    if (courseType === 'elective') {
        filteredCourses = filteredCourses.filter(course => course.isElective);
    }

    filteredCourses.sort((a, b) => {
        if (a.semesterNumber !== b.semesterNumber) {
            return a.semesterNumber - b.semesterNumber;
        }

        return String(a.courseCode).localeCompare(
            String(b.courseCode),
            'vi'
        );
    });

    setText(elements.resultCount, `Tìm thấy ${filteredCourses.length} học phần`);

    setText(
        elements.selectedSemester,
        selectedSemester === 'all'
            ? 'Tất cả các kỳ'
            : `Học kỳ ${selectedSemester}`
    );

    if (filteredCourses.length === 0) {
        elements.courseTableBody.innerHTML = '';
        elements.emptyMessage.classList.remove('hidden');
        return;
    }

    elements.emptyMessage.classList.add('hidden');

    elements.courseTableBody.innerHTML = filteredCourses.map((course, index) => {
        const courseTypeLabel = course.isRequired
            ? '<span class="course-type required">Bắt buộc</span>'
            : course.isElective
                ? '<span class="course-type elective">Tự chọn</span>'
                : '<span class="no-syllabus">Chưa phân loại</span>';

        const syllabus = course.syllabusUrl
            ? `<a class="syllabus-link" href="${escapeHTML(course.syllabusUrl)}" target="_blank" rel="noopener noreferrer">Xem đề cương</a>`
            : '<span class="no-syllabus">Chưa cập nhật</span>';

        return `
            <tr>
                <td>${index + 1}</td>
                <td>${escapeHTML(course.courseCode)}</td>
                <td>${escapeHTML(course.courseName)}</td>
                <td>${escapeHTML(course.knowledgeBlock || '--')}</td>
                <td>${escapeHTML(course.semesterNumber)}</td>
                <td>${escapeHTML(course.credits)}</td>
                <td>${escapeHTML(course.periods)}</td>
                <td>${escapeHTML(course.prerequisite || 'Không có')}</td>
                <td>${courseTypeLabel}</td>
                <td>${course.electiveGroup ? escapeHTML(course.electiveGroup) : '--'}</td>
                <td>${escapeHTML(course.note || '--')}</td>
                <td>${syllabus}</td>
            </tr>
        `;
    }).join('');
}

function renderElectiveGroups() {
    if (!electiveGroups.length) {
        elements.electiveGroups.innerHTML = `
            <div class="elective-placeholder">
                Chưa có thông tin nhóm học phần tự chọn.
            </div>
        `;
        return;
    }

    const sortedGroups = [...electiveGroups].sort(
        (a, b) => a.groupNumber - b.groupNumber
    );

    elements.electiveGroups.innerHTML = sortedGroups.map(group => `
        <div class="elective-card">
            <strong>Nhóm ${escapeHTML(group.groupNumber)}</strong>
            <span>Số học phần: ${escapeHTML(group.totalOptions)}</span>
            <span>Cần chọn: ${escapeHTML(group.requiredSelections)}</span>
        </div>
    `).join('');
}

elements.searchInput.addEventListener('input', renderCourses);

elements.courseTypeFilter.addEventListener('change', renderCourses);

elements.semesterTabs.addEventListener('click', event => {
    const button = event.target.closest('[data-semester]');

    if (!button) return;

    selectedSemester = button.dataset.semester;

    elements.semesterTabs.querySelectorAll('.semester-tab').forEach(tab => {
        tab.classList.toggle('active', tab === button);
    });

    renderCourses();
});

elements.logoutButton.addEventListener('click', () => {
    const confirmed = confirm('Bạn có chắc chắn muốn đăng xuất không?');

    if (!confirmed) return;

    localStorage.removeItem('token');
    localStorage.removeItem('user');

    window.location.replace('/login.html');
});

if (token) {
    loadCurriculum();
}
