
(function () {
    'use strict';

    const features = [
        {
            id: 'dashboard',
            page: 'dashboard.html',
            url: '/dashboard.html',
            icon: '⌂',
            label: 'Tổng quan',
            roles: ['Admin', 'Teacher'],
            group: 'Tổng quan',
            dashboard: false
        },
        {
            id: 'students',
            page: 'students.html',
            url: '/students.html',
            icon: '♙',
            label: 'Quản lý sinh viên',
            roles: ['Admin'],
            group: 'Quản lý đào tạo',
            dashboard: true
        },
        {
            id: 'teacher-students',
            page: 'students.html',
            url: '/students.html',
            icon: '♙',
            label: 'Sinh viên',
            roles: ['Teacher'],
            group: 'Giảng dạy',
            dashboard: true
        },
        {
            id: 'classes',
            page: 'classes.html',
            url: '/classes.html',
            icon: '▦',
            label: 'Quản lý lớp học',
            roles: ['Admin'],
            group: 'Quản lý đào tạo',
            dashboard: true
        },
        {
            id: 'teachers',
            page: 'teachers.html',
            url: '/teachers.html',
            icon: '♟',
            label: 'Quản lý giảng viên',
            roles: ['Admin'],
            group: 'Quản lý đào tạo',
            dashboard: true
        },
        {
            id: 'subjects',
            page: 'subjects.html',
            url: '/subjects.html',
            icon: '▤',
            label: 'Quản lý môn học',
            roles: ['Admin'],
            group: 'Quản lý đào tạo',
            dashboard: true
        },
        {
            id: 'semesters',
            page: 'semesters.html',
            url: '/semesters.html',
            icon: '▧',
            label: 'Quản lý học kỳ',
            roles: ['Admin'],
            group: 'Quản lý đào tạo',
            dashboard: true
        },
        {
            id: 'course-offerings',
            page: 'course-offerings.html',
            url: '/course-offerings.html',
            icon: '▣',
            label: 'Lớp học phần',
            roles: ['Admin'],
            group: 'Quản lý đào tạo',
            dashboard: true
        },
        {
            id: 'enrollments',
            page: 'enrollments.html',
            url: '/enrollments.html',
            icon: '＋',
            label: 'Đăng ký học phần',
            roles: ['Admin'],
            group: 'Quản lý đào tạo',
            dashboard: true
        },
        {
            id: 'admin-grades',
            page: 'admin-grades.html',
            url: '/admin-grades.html',
            icon: '▥',
            label: 'Quản lý điểm',
            roles: ['Admin'],
            group: 'Quản lý kết quả',
            dashboard: true
        },
        {
            id: 'admin-exam-schedules',
            page: 'admin-exam-schedules.html',
            url: '/admin-exam-schedules.html',
            icon: '▧',
            label: 'Quản lý lịch thi',
            roles: ['Admin'],
            group: 'Quản lý kết quả',
            dashboard: true
        },
        {
            id: 'admin-conduct-scores',
            page: 'admin-conduct-scores.html',
            url: '/admin-conduct-scores.html',
            icon: '★',
            label: 'Quản lý điểm rèn luyện',
            roles: ['Admin'],
            group: 'Quản lý kết quả',
            dashboard: true
        },
        {
            id: 'admin-attendance',
            page: 'admin-attendance.html',
            url: '/admin-attendance.html',
            icon: '◷',
            label: 'Quản lý điểm danh',
            roles: ['Admin'],
            group: 'Quản lý kết quả',
            dashboard: true
        },
        {
            id: 'admin-tuition',
            page: 'admin-tuition.html',
            url: '/admin-tuition.html',
            icon: '₫',
            label: 'Quản lý học phí',
            roles: ['Admin'],
            group: 'Quản lý kết quả',
            dashboard: true
        },
        {
            id: 'admin-academic-warnings',
            page: 'admin-academic-warnings.html',
            url: '/admin-academic-warnings.html',
            icon: '!',
            label: 'Quản lý cảnh báo học vụ',
            roles: ['Admin'],
            group: 'Quản lý kết quả',
            dashboard: true
        },
        {
            id: 'admin-feedback',
            page: 'admin-feedback.html',
            url: '/admin-feedback.html',
            icon: '✉',
            label: 'Quản lý phản hồi',
            roles: ['Admin'],
            group: 'Quản lý kết quả',
            dashboard: true
        },
        {
            id: 'teacher-courses',
            page: 'teacher-courses.html',
            url: '/teacher-courses.html',
            icon: '▣',
            label: 'Học phần giảng dạy',
            roles: ['Teacher'],
            group: 'Giảng dạy',
            dashboard: true
        },
        {
            id: 'teacher-grades',
            page: 'teacher-grades.html',
            url: '/teacher-grades.html',
            icon: '▥',
            label: 'Quản lý điểm',
            roles: ['Teacher'],
            group: 'Giảng dạy',
            dashboard: true
        },
        {
            id: 'teacher-attendance',
            page: 'teacher-attendance.html',
            url: '/teacher-attendance.html',
            icon: '◷',
            label: 'Điểm danh',
            roles: ['Teacher'],
            group: 'Giảng dạy',
            dashboard: true
        },
        {
            id: 'profile',
            page: 'profile.html',
            url: '/profile.html',
            icon: '♙',
            label: 'Thông tin sinh viên',
            roles: ['Student'],
            group: 'Học tập',
            dashboard: true
        },
        {
            id: 'curriculum',
            page: 'curriculum.html',
            url: '/curriculum.html',
            icon: '▤',
            label: 'Chương trình đào tạo',
            roles: ['Student'],
            group: 'Học tập',
            dashboard: true
        },
        {
            id: 'grades',
            page: 'grades.html',
            url: '/grades.html',
            icon: '▥',
            label: 'Điểm học tập',
            roles: ['Student'],
            group: 'Học tập',
            dashboard: true
        },
        {
            id: 'conduct-scores',
            page: 'conduct-scores.html',
            url: '/conduct-scores.html',
            icon: '★',
            label: 'Điểm rèn luyện',
            roles: ['Student'],
            group: 'Học tập',
            dashboard: true
        },
        {
            id: 'schedule',
            page: 'schedule.html',
            url: '/schedule.html',
            icon: '▦',
            label: 'Lịch học',
            roles: ['Student'],
            group: 'Học tập',
            dashboard: true
        },
        {
            id: 'exam-schedule',
            page: 'exam-schedule.html',
            url: '/exam-schedule.html',
            icon: '▧',
            label: 'Lịch thi',
            roles: ['Student'],
            group: 'Học tập',
            dashboard: true
        },
        {
            id: 'tuition',
            page: 'tuition.html',
            url: '/tuition.html',
            icon: '₫',
            label: 'Học phí',
            roles: ['Student'],
            group: 'Tiện ích',
            dashboard: true
        },
        {
            id: 'academic-warnings',
            page: 'academic-warnings.html',
            url: '/academic-warnings.html',
            icon: '!',
            label: 'Cảnh báo học vụ',
            roles: ['Student'],
            group: 'Tiện ích',
            dashboard: true
        },
        {
            id: 'feedback',
            page: 'feedback.html',
            url: '/feedback.html',
            icon: '✉',
            label: 'Phản hồi nhà trường',
            roles: ['Student'],
            group: 'Tiện ích',
            dashboard: true
        }
    ];

    function getFeatures(role) {
        return features.filter(feature =>
            feature.roles.includes(role)
        );
    }

    function getDashboardFeatures(role) {
        return getFeatures(role).filter(feature =>
            feature.dashboard === true
        );
    }

    function getFeatureByPage(role, page) {
        return getFeatures(role).find(feature =>
            feature.page === page
        ) || null;
    }

    window.NTU_FEATURE_REGISTRY = Object.freeze({
        getFeatures,
        getDashboardFeatures,
        getFeatureByPage
    });
})();
