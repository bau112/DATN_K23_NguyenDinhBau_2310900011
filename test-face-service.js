
const fs = require('fs');
const path = require('path');

const {
    initializeFaceRecognition,
    extractFaceEmbedding
} = require('./src/services/faceRecognitionService');

async function main() {
    console.log('Đang khởi tạo Face Recognition Service...');

    await initializeFaceRecognition();

    console.log('Đã tải YuNet và SFace.');

    const imagePath = path.join(
        __dirname,
        'public/images/test-face.jpg'
    );

    if (!fs.existsSync(imagePath)) {
        throw new Error('Không tìm thấy ảnh kiểm thử.');
    }

    const imageBuffer = fs.readFileSync(imagePath);

    console.log('Đang trích xuất embedding...');

    const result = await extractFaceEmbedding(imageBuffer);

    console.log('\nKẾT QUẢ KIỂM THỬ SERVICE');
    console.log('Độ tin cậy:', result.confidence);
    console.log('Model version:', result.modelVersion);
    console.log('Số chiều embedding:', result.embedding.length);
    console.log(
        'Độ dài vector:',
        Math.sqrt(
            result.embedding.reduce(
                (sum, value) => sum + value * value,
                0
            )
        )
    );

    console.log('\nSERVICE HOẠT ĐỘNG THÀNH CÔNG.');
}

main().catch(error => {
    console.error('\nLỖI:', error.message);
    process.exitCode = 1;
});
