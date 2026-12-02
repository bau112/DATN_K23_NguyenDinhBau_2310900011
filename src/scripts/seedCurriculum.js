
const mongoose = require('mongoose');
const Curriculum = require('../models/Curriculum');
require('dotenv').config();

const courses = [
    ['FL01-J101', 'Tiếng Nhật Sơ cấp 1.1', 1, 3, 45, '', false, true, 10],
    ['FL01-J102', 'Tiếng Nhật Sơ cấp 1.2', 1, 3, 45, '', false, true, 2],
    ['FL01-E101', 'Tiếng Anh Sơ cấp 1.1', 1, 3, 45, '', false, true, 10],
    ['FL01-E102', 'Tiếng Anh Sơ cấp 1.2', 1, 3, 45, '', false, true, 2],
    ['FL01-C101', 'Tiếng Trung Sơ cấp 1.1', 1, 3, 45, '', false, true, 10],
    ['FL01-C102', 'Tiếng Trung Sơ cấp 1.2', 1, 3, 45, '', false, true, 2],
    ['FL01-G101', 'Tiếng Đức Sơ cấp 1.1', 1, 3, 45, '', false, true, 10],
    ['FL01-G102', 'Tiếng Đức Sơ cấp 1.2', 1, 3, 45, '', false, true, 2],
    ['FL01-K102', 'Tiếng Hàn Sơ cấp 1.2', 1, 3, 45, '', false, true, 2],
    ['FL01-K101', 'Tiếng Hàn Sơ cấp 1.1', 1, 3, 45, '', false, true, 10],
    ['ĐCN01', 'Đại cương ngành Công nghệ thông tin', 1, 3, 45, '', true, false, null],
    ['LAW-01', 'Pháp luật đại cương', 1, 2, 30, '', true, false, null],
    ['CSN26', 'Tin học cơ bản', 1, 2, 75, '', true, false, null],
    ['CSN27', 'Kỹ thuật lập trình C', 1, 3, 75, 'Tiên quyết : Toán cao cấp 1&2', true, false, null],

    ['MILED 02', 'Giáo dục Quốc phòng - An ninh 2', 2, 2, 30, '', true, false, null],
    ['MILED 03', 'Giáo dục Quốc phòng - An ninh 3', 2, 2, 30, '', true, false, null],
    ['MILED 04', 'Giáo dục Quốc phòng - An ninh 4', 2, 2, 30, '', true, false, null],
    ['PHED 01', 'Giáo dục thể chất 1', 2, 1, 0, '', true, false, null],
    ['PHED 02', 'Giáo dục thể chất 2', 2, 1, 0, '', true, false, null],
    ['PHED 03', 'Giáo dục thể chất 3', 2, 1, 0, '', true, false, null],
    ['FL01-G103', 'Tiếng Đức Sơ cấp 1.3', 2, 3, 45, '', false, true, 3],
    ['FL01-G201', 'Tiếng Đức Sơ cấp 2.1', 2, 3, 45, '', false, true, 4],
    ['FL01-C103', 'Tiếng Trung Sơ cấp 1.3', 2, 3, 45, '', false, true, 3],
    ['FL01-C201', 'Tiếng Trung Sơ cấp 2.1', 2, 3, 45, '', false, true, 4],
    ['FL01-E103', 'Tiếng Anh Sơ cấp 1.3', 2, 3, 45, '', false, true, 3],
    ['FL01-E201', 'Tiếng Anh Sơ cấp 2.1', 2, 3, 45, '', false, true, 4],
    ['FL01-J103', 'Tiếng Nhật Sơ cấp 1.3', 2, 3, 45, '', false, true, 3],
    ['FL01-J201', 'Tiếng Nhật Sơ cấp 2.1', 2, 3, 45, '', false, true, 4],
    ['FL01-K103', 'Tiếng Hàn Sơ cấp 1.3', 2, 3, 45, '', false, true, 3],
    ['FL01-K201', 'Tiếng Hàn Sơ cấp 2.1', 2, 3, 45, '', false, true, 4],
    ['MILED 01', 'Giáo dục Quốc phòng - An ninh 1', 2, 2, 30, '', true, false, null],
    ['CSN25', 'Toán cao cấp 1&2', 2, 3, 45, '', true, false, null],
    ['CSN31', 'Thiết kế và Quản trị cơ sở dữ liệu', 2, 3, 75, 'Tiên quyết : Kỹ thuật lập trình C', true, false, null],
    ['CSN33', 'Thiết kế Web', 2, 3, 75, 'Tiên quyết : Hệ Quản trị cơ sở dữ liệu SQL Server', true, false, null],
    ['CN36', 'Lập trình ứng dụng Web thương mại điện tử', 2, 3, 75, 'Tiên quyết : Thiết kế Web', true, false, null],

    ['FL01-E202', 'Tiếng Anh Sơ cấp 2.2', 3, 3, 45, '', false, true, 5],
    ['FL01-E203', 'Tiếng Anh Sơ cấp 2.3', 3, 3, 45, '', false, true, 6],
    ['FL01-J202', 'Tiếng Nhật Sơ cấp 2.2', 3, 3, 45, '', false, true, 5],
    ['FL01-J203', 'Tiếng Nhật Sơ cấp 2.3', 3, 3, 45, '', false, true, 6],
    ['FL01-C202', 'Tiếng Trung Sơ cấp 2.2', 3, 3, 45, '', false, true, 5],
    ['FL01-C203', 'Tiếng Trung Sơ cấp 2.3', 3, 3, 45, '', false, true, 6],
    ['FL01-G202', 'Tiếng Đức Sơ cấp 2.2', 3, 3, 45, '', false, true, 5],
    ['FL01-G203', 'Tiếng Đức Sơ cấp 2.3', 3, 3, 45, '', false, true, 6],
    ['FL01-K203', 'Tiếng Hàn Sơ cấp 2.3', 3, 3, 45, '', false, true, 6],
    ['FL01-K202', 'Tiếng Hàn Sơ cấp 2.2', 3, 3, 45, '', false, true, 5],
    ['CSN28', 'Lập trình ứng dụng với Windows Forms C#', 3, 3, 75, 'Tiên quyết : Kỹ thuật lập trình C', true, false, null],
    ['CSN32', 'Hệ Quản trị cơ sở dữ liệu SQL Server', 3, 3, 75, 'Tiên quyết : Thiết kế và Quản trị cơ sở dữ liệu', true, false, null],
    ['CN49', 'Project 1', 3, 3, 75, 'Tiên quyết : Thiết kế Web', true, false, null],

    ['FLE-301', 'Tiếng Anh - Trung cấp 1.1', 4, 3, 45, '', false, true, 7],
    ['FLE-302', 'Tiếng Anh - Trung cấp 1.2', 4, 3, 45, '', false, true, 8],
    ['FLE-303', 'Tiếng Anh - Trung cấp 1.3', 4, 3, 45, '', false, true, 9],
    ['FL01-G301', 'Tiếng Đức Trung cấp 1.1', 4, 3, 45, '', false, true, 7],
    ['FL01-G302', 'Tiếng Đức Trung cấp 1.2', 4, 3, 45, '', false, true, 8],
    ['FL01-C301', 'Tiếng Trung Trung cấp 1.1', 4, 3, 45, '', false, true, 7],
    ['FL01-C302', 'Tiếng Trung Trung cấp 1.2', 4, 3, 45, '', false, true, 8],
    ['FL01-J301', 'Tiếng Nhật Trung cấp 1.1', 4, 3, 45, '', false, true, 7],
    ['FL01-J302', 'Tiếng Nhật Trung cấp 1.2', 4, 3, 45, '', false, true, 8],
    ['FL01-K301', 'Tiếng Hàn Trung cấp 1.1', 4, 3, 45, '', false, true, 7],
    ['FL01-K302', 'Tiếng Hàn Trung cấp 1.2', 4, 3, 45, '', false, true, 8],
    ['CN34', 'Thiết kế và Lập trình giao diện WEB nâng cao', 4, 3, 75, 'Tiên quyết : Thiết kế Web', true, false, null],
    ['CN39', 'Phát triển ứng dụng WEB với công nghệ .NET', 4, 3, 75, 'Tiên quyết : Lập trình ứng dụng với Windows Forms C#', true, false, null],
    ['PRO02', 'Lập trình hướng đối tượng Java', 4, 3, 0, '', true, false, null, 'Học phần, module khối kiến thức ngành'],

    ['POT-02', 'Kinh tế chính trị Mác-Lênin', 5, 2, 30, '', true, false, null],
    ['FL01-K303', 'Tiếng Hàn Trung cấp 1.3', 5, 3, 45, '', false, true, 9],
    ['POT 01', 'Triết học Mác - Lênin', 5, 3, 45, '', true, false, null],
    ['FL01-J303', 'Tiếng Nhật Trung cấp 1.3', 5, 3, 45, '', false, true, 9],
    ['FL01-C303', 'Tiếng Trung Trung cấp 1.3', 5, 3, 45, '', false, true, 9],
    ['FL01-G303', 'Tiếng Đức Trung cấp 1.3', 5, 3, 45, '', false, true, 9],
    ['11CN16', 'Thực tập chuyên đề + Đồ án 2', 5, 3, 45, '', true, false, null],
    ['11CN20', 'Thực tập chuyên đề + Đồ án 3', 5, 3, 45, '', true, false, null],
    ['CSN30', 'Mạng máy tính và Wireless LAN', 5, 3, 75, '', true, false, null],
    ['CN37', 'Phát triển ứng dụng Web với công nghệ Java', 5, 3, 75, '', true, false, null],
    ['PRO03', 'Lập trình di động Android', 5, 3, 75, '', true, false, null],

    ['POT 04', 'Tư tưởng Hồ Chí Minh', 6, 2, 30, 'Tiên quyết : Chủ nghĩa xã hội khoa học', true, false, null],
    ['POT 03', 'Chủ nghĩa xã hội khoa học', 6, 2, 30, 'Tiên quyết : Kinh tế chính trị Mác - Lênin', true, false, null],
    ['11KN01', 'Kỹ năng mềm', 6, 2, 0, '', true, false, null],
    ['CN49.1', 'Thực tập chuyên đề + Project 4', 6, 3, 0, '', true, false, null],
    ['POT 05', 'Lịch sử Đảng cộng sản Việt Nam', 6, 2, 30, 'Tiên quyết : Đường lối cách mạng của Đảng cộng sản Việt Nam', true, false, null],
    ['CN35', 'Hệ điều hành Window Server', 6, 2, 55, 'Tiên quyết : Mạng máy tính và Wireless LAN', true, false, null],
    ['APP02', 'Ảo hóa máy chủ (Server virtualization)', 6, 2, 50, 'Tiên quyết : Hệ điều hành Window Server', true, false, null],
    ['CN41', 'Kiểm thử phần mềm', 6, 3, 75, 'Tiên quyết : Hệ Quản trị cơ sở dữ liệu SQL Server', true, false, null],
    ['DAT04', 'Công nghệ xử lý Big Data', 6, 2, 50, 'Tiên quyết : Hệ Quản trị cơ sở dữ liệu SQL Server', true, false, null],
    ['CN44', 'Phân tích và thiết kế hệ thống thông tin', 6, 3, 75, 'Tiên quyết : Hệ Quản trị cơ sở dữ liệu SQL Server', true, false, null],
    ['CN45', 'Phát triển ứng dụng dịch vụ (WebAPI, Restfull API)', 6, 3, 75, 'Tiên quyết : Phát triển ứng dụng WEB với công nghệ .NET', true, false, null],
    ['CN46', 'An toàn và bảo mật hệ thống thông tin', 6, 2, 50, 'Tiên quyết : Ảo hóa máy chủ (Server virtualization)', true, false, null],

    ['TTTNCNTT', 'Thực tập tốt nghiệp', 7, 5, 0, '', true, false, null],
    ['APP09', 'Trí tuệ nhân tạo - AI', 7, 2, 50, 'Tiên quyết : Kỹ thuật lập trình C', true, false, null],
    ['KLTNTKĐH', 'Đồ án tốt nghiệp', 7, 9, 135, '', true, false, null],
    ['CĐRNN', 'Chuẩn đầu ra ngoại ngữ', 7, 1, 0, '', true, false, null, 'Học phần, module chứng chỉ, điều kiện'],
    ['CĐRTH', 'Chuẩn đầu ra tin học và năng lực số', 7, 1, 0, '', true, false, null, 'Học phần, module chứng chỉ, điều kiện']
];

const electiveGroups = [
    { groupNumber: 1, totalOptions: 9, requiredSelections: 3 },
    { groupNumber: 2, totalOptions: 5, requiredSelections: 1 },
    { groupNumber: 3, totalOptions: 5, requiredSelections: 1 },
    { groupNumber: 4, totalOptions: 5, requiredSelections: 1 },
    { groupNumber: 5, totalOptions: 5, requiredSelections: 1 },
    { groupNumber: 6, totalOptions: 5, requiredSelections: 1 },
    { groupNumber: 7, totalOptions: 5, requiredSelections: 1 },
    { groupNumber: 8, totalOptions: 5, requiredSelections: 1 },
    { groupNumber: 9, totalOptions: 5, requiredSelections: 1 },
    { groupNumber: 10, totalOptions: 5, requiredSelections: 1 }
];

const run = async () => {
    try {
        await mongoose.connect(process.env.MONGO_URI);

        const formattedCourses = courses.map(course => ({
            courseCode: course[0],
            courseName: course[1],
            semesterNumber: course[2],
            credits: course[3],
            periods: course[4],
            prerequisite: course[5],
            isRequired: course[6],
            isElective: course[7],
            electiveGroup: course[8],
            knowledgeBlock: course[9] || '',
            note: '',
            syllabusUrl: ''
        }));

        const curriculum = await Curriculum.findOneAndUpdate(
            { programCode: 'CNTT_2023' },
            {
                $set: {
                    programName: 'Chương trình đào tạo khung',
                    majorType: 'Chuyên Ngành Chính',
                    academicSystem: 'Đại học chính quy',
                    cohort: '2023',
                    major: 'Công nghệ thông tin',
                    courses: formattedCourses,
                    electiveGroups,
                    status: 'Active'
                }
            },
            {
                new: true,
                upsert: true,
                runValidators: true,
                setDefaultsOnInsert: true
            }
        );

        console.log('NHAP CHUONG TRINH DAO TAO THANH CONG');
        console.log('Ma chuong trinh:', curriculum.programCode);
        console.log('Tong hoc phan:', curriculum.courses.length);
        console.log('Tong nhom tu chon:', curriculum.electiveGroups.length);
        console.log('So hoc phan theo ky:');

        for (let semester = 1; semester <= 7; semester++) {
            const semesterCourses = curriculum.courses.filter(
                course => course.semesterNumber === semester
            );

            console.log(`Ky ${semester}: ${semesterCourses.length} hoc phan`);
        }
    } catch (error) {
        console.error('LOI NHAP CHUONG TRINH:', error.message);
        process.exitCode = 1;
    } finally {
        await mongoose.disconnect();
    }
};

run();
