
const ort = require('onnxruntime-node');
const sharp = require('sharp');
const path = require('path');

const DETECTION_MODEL = path.join(
    __dirname,
    'public/models/face/face_detection_yunet_2023mar.onnx'
);

const RECOGNITION_MODEL = path.join(
    __dirname,
    'public/models/face/face_recognition_sface_2021dec.onnx'
);

const IMAGE_PATHS = [
    path.join(__dirname, 'public/images/test-face.jpg'),
    path.join(__dirname, 'public/images/test-face-same.jpg'),
    path.join(__dirname, 'public/images/test-face-different.jpg')
];

const INPUT_SIZE = 640;
const FACE_SIZE = 112;
const STRIDES = [8, 16, 32];
const SCORE_THRESHOLD = 0.8;
const NMS_THRESHOLD = 0.3;

const TEMPLATE = [
    { x: 38.2946, y: 51.6963 },
    { x: 73.5318, y: 51.5014 },
    { x: 56.0252, y: 71.7366 },
    { x: 41.5493, y: 92.3655 },
    { x: 70.7299, y: 92.2041 }
];

async function prepareImage(imagePath) {
    const metadata = await sharp(imagePath).metadata();

    const scale = Math.min(
        INPUT_SIZE / metadata.width,
        INPUT_SIZE / metadata.height
    );

    const width = Math.round(metadata.width * scale);
    const height = Math.round(metadata.height * scale);

    const padLeft = Math.floor((INPUT_SIZE - width) / 2);
    const padTop = Math.floor((INPUT_SIZE - height) / 2);

    const { data } = await sharp(imagePath)
        .removeAlpha()
        .resize(width, height)
        .extend({
            top: padTop,
            bottom: INPUT_SIZE - height - padTop,
            left: padLeft,
            right: INPUT_SIZE - width - padLeft,
            background: { r: 0, g: 0, b: 0 }
        })
        .raw()
        .toBuffer({ resolveWithObject: true });

    const imageData = new Uint8Array(
        INPUT_SIZE * INPUT_SIZE * 3
    );

    for (let i = 0; i < INPUT_SIZE * INPUT_SIZE; i++) {
        imageData[i * 3] = data[i * 3 + 2];
        imageData[i * 3 + 1] = data[i * 3 + 1];
        imageData[i * 3 + 2] = data[i * 3];
    }

    return {
        imageData,
        scale,
        padLeft,
        padTop
    };
}

function createDetectionTensor(imageData) {
    const tensorData = new Float32Array(
        3 * INPUT_SIZE * INPUT_SIZE
    );

    const area = INPUT_SIZE * INPUT_SIZE;

    for (let i = 0; i < area; i++) {
        tensorData[i] = imageData[i * 3];
        tensorData[area + i] = imageData[i * 3 + 1];
        tensorData[area * 2 + i] = imageData[i * 3 + 2];
    }

    return new ort.Tensor(
        'float32',
        tensorData,
        [1, 3, INPUT_SIZE, INPUT_SIZE]
    );
}

function calculateIoU(a, b) {
    const x1 = Math.max(a.x, b.x);
    const y1 = Math.max(a.y, b.y);
    const x2 = Math.min(a.x + a.width, b.x + b.width);
    const y2 = Math.min(a.y + a.height, b.y + b.height);

    const intersection = Math.max(0, x2 - x1) *
        Math.max(0, y2 - y1);

    const areaA = a.width * a.height;
    const areaB = b.width * b.height;

    return intersection / (areaA + areaB - intersection);
}

function nonMaximumSuppression(faces) {
    const sorted = [...faces].sort(
        (a, b) => b.score - a.score
    );

    const selected = [];

    while (sorted.length) {
        const current = sorted.shift();
        selected.push(current);

        for (let i = sorted.length - 1; i >= 0; i--) {
            if (
                calculateIoU(current, sorted[i]) >
                NMS_THRESHOLD
            ) {
                sorted.splice(i, 1);
            }
        }
    }

    return selected;
}

async function detectFaces(imageData, session) {
    const input = createDetectionTensor(imageData);

    const outputs = await session.run({
        [session.inputNames[0]]: input
    });

    const faces = [];

    for (const stride of STRIDES) {
        const gridSize = INPUT_SIZE / stride;

        const cls = outputs[`cls_${stride}`].data;
        const obj = outputs[`obj_${stride}`].data;
        const bbox = outputs[`bbox_${stride}`].data;
        const kps = outputs[`kps_${stride}`].data;

        for (let row = 0; row < gridSize; row++) {
            for (let col = 0; col < gridSize; col++) {
                const index = row * gridSize + col;

                const score = Math.sqrt(
                    Math.max(0, cls[index] * obj[index])
                );

                if (score < SCORE_THRESHOLD) continue;

                const cx = (col + bbox[index * 4]) * stride;
                const cy = (row + bbox[index * 4 + 1]) * stride;

                const width = Math.exp(
                    bbox[index * 4 + 2]
                ) * stride;

                const height = Math.exp(
                    bbox[index * 4 + 3]
                ) * stride;

                const landmarks = [];

                for (let point = 0; point < 5; point++) {
                    landmarks.push({
                        x: (
                            kps[index * 10 + point * 2] + col
                        ) * stride,
                        y: (
                            kps[index * 10 + point * 2 + 1] + row
                        ) * stride
                    });
                }

                faces.push({
                    score,
                    x: cx - width / 2,
                    y: cy - height / 2,
                    width,
                    height,
                    landmarks
                });
            }
        }
    }

    return nonMaximumSuppression(faces);
}

function calculateTransform(sourcePoints, targetPoints) {
    const sourceMean = { x: 0, y: 0 };
    const targetMean = { x: 0, y: 0 };

    for (let i = 0; i < 5; i++) {
        sourceMean.x += sourcePoints[i].x / 5;
        sourceMean.y += sourcePoints[i].y / 5;
        targetMean.x += targetPoints[i].x / 5;
        targetMean.y += targetPoints[i].y / 5;
    }

    let numeratorA = 0;
    let numeratorB = 0;
    let denominator = 0;

    for (let i = 0; i < 5; i++) {
        const sx = sourcePoints[i].x - sourceMean.x;
        const sy = sourcePoints[i].y - sourceMean.y;

        const tx = targetPoints[i].x - targetMean.x;
        const ty = targetPoints[i].y - targetMean.y;

        numeratorA += sx * tx + sy * ty;
        numeratorB += sx * ty - sy * tx;
        denominator += sx * sx + sy * sy;
    }

    const a = numeratorA / denominator;
    const b = numeratorB / denominator;

    return {
        a,
        b,
        tx: targetMean.x - a * sourceMean.x + b * sourceMean.y,
        ty: targetMean.y - b * sourceMean.x - a * sourceMean.y
    };
}

function sampleBilinear(imageData, x, y) {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);

    const x1 = x0 + 1;
    const y1 = y0 + 1;

    const dx = x - x0;
    const dy = y - y0;

    const result = [0, 0, 0];

    for (let channel = 0; channel < 3; channel++) {
        const get = (px, py) => {
            if (
                px < 0 ||
                py < 0 ||
                px >= INPUT_SIZE ||
                py >= INPUT_SIZE
            ) {
                return 0;
            }

            return imageData[
                (py * INPUT_SIZE + px) * 3 + channel
            ];
        };

        const top = get(x0, y0) * (1 - dx) +
            get(x1, y0) * dx;

        const bottom = get(x0, y1) * (1 - dx) +
            get(x1, y1) * dx;

        result[channel] = top * (1 - dy) + bottom * dy;
    }

    return result;
}

function alignFace(imageData, landmarks) {
    const transform = calculateTransform(
        landmarks,
        TEMPLATE
    );

    const aligned = new Uint8Array(
        FACE_SIZE * FACE_SIZE * 3
    );

    const denominator =
        transform.a * transform.a +
        transform.b * transform.b;

    for (let y = 0; y < FACE_SIZE; y++) {
        for (let x = 0; x < FACE_SIZE; x++) {
            const dx = x - transform.tx;
            const dy = y - transform.ty;

            const sourceX = (
                transform.a * dx +
                transform.b * dy
            ) / denominator;

            const sourceY = (
                -transform.b * dx +
                transform.a * dy
            ) / denominator;

            const pixel = sampleBilinear(
                imageData,
                sourceX,
                sourceY
            );

            const index = (y * FACE_SIZE + x) * 3;

            aligned[index] = pixel[0];
            aligned[index + 1] = pixel[1];
            aligned[index + 2] = pixel[2];
        }
    }

    return aligned;
}


async function extractEmbedding(
    alignedImage,
    recognitionSession
) {
    const area = FACE_SIZE * FACE_SIZE;

    const tensorData = new Float32Array(area * 3);

    for (let i = 0; i < area; i++) {
        const pixelIndex = i * 3;

        tensorData[i] = alignedImage[pixelIndex + 2];
        tensorData[area + i] = alignedImage[pixelIndex + 1];
        tensorData[area * 2 + i] = alignedImage[pixelIndex];
    }

    const input = new ort.Tensor(
        'float32',
        tensorData,
        [1, 3, FACE_SIZE, FACE_SIZE]
    );

    const outputs = await recognitionSession.run({
        [recognitionSession.inputNames[0]]: input
    });

    const embedding = Array.from(
        outputs[recognitionSession.outputNames[0]].data
    );

    if (embedding.length !== 128) {
        throw new Error(
            `Embedding không hợp lệ: ${embedding.length} chiều.`
        );
    }

    const magnitude = Math.sqrt(
        embedding.reduce(
            (sum, value) => sum + value * value,
            0
        )
    );

    if (!Number.isFinite(magnitude) || magnitude === 0) {
        throw new Error('Không thể chuẩn hóa embedding.');
    }

    const normalizedEmbedding = embedding.map(
        value => value / magnitude
    );

    console.log('SỐ CHIỀU EMBEDDING:', normalizedEmbedding.length);
    console.log(
        'ĐỘ DÀI VECTOR SAU CHUẨN HÓA:',
        Math.sqrt(
            normalizedEmbedding.reduce(
                (sum, value) => sum + value * value,
                0
            )
        )
    );

    return normalizedEmbedding;
}



async function processImage(imagePath, detectionSession, recognitionSession) {
    console.log(`\nĐang xử lý: ${path.basename(imagePath)}`);

    const prepared = await prepareImage(imagePath);

    const faces = await detectFaces(
        prepared.imageData,
        detectionSession
    );

    console.log('Số khuôn mặt phát hiện:', faces.length);

    faces.forEach((face, index) => {
        console.log(`\nKHUÔN MẶT ${index + 1}`);
        console.log('Độ tin cậy:', face.score.toFixed(6));
        console.log('Tọa độ:', {
            x: Number(face.x.toFixed(2)),
            y: Number(face.y.toFixed(2)),
            width: Number(face.width.toFixed(2)),
            height: Number(face.height.toFixed(2))
        });
        console.log('Landmarks:', face.landmarks);
    });

    if (faces.length !== 1) {
        throw new Error(
            `${path.basename(imagePath)} phát hiện ${faces.length} khuôn mặt. Cần kiểm tra kết quả YuNet.`
        );
    }

    const face = faces[0];

    console.log(
        '\nĐộ tin cậy khuôn mặt:',
        face.score.toFixed(6)
    );

    const aligned = alignFace(
        prepared.imageData,
        face.landmarks
    );

    const alignedPath = imagePath.replace(
        /\.([^.]+)$/,
        '-aligned.$1'
    );

    const alignedRgb = Buffer.alloc(aligned.length);

for (let i = 0; i < FACE_SIZE * FACE_SIZE; i++) {
    alignedRgb[i * 3] = aligned[i * 3 + 2];
    alignedRgb[i * 3 + 1] = aligned[i * 3 + 1];
    alignedRgb[i * 3 + 2] = aligned[i * 3];
}

await sharp(alignedRgb, {
    raw: {
        width: FACE_SIZE,
        height: FACE_SIZE,
        channels: 3
    }
}).jpeg({ quality: 95 }).toFile(alignedPath);
    console.log('Đã lưu ảnh căn chỉnh:', alignedPath);

    return extractEmbedding(
        aligned,
        recognitionSession
    );
}


function cosineSimilarity(a, b) {
    let dot = 0;
    let normA = 0;
    let normB = 0;

    for (let i = 0; i < a.length; i++) {
        dot += a[i] * b[i];
        normA += a[i] * a[i];
        normB += b[i] * b[i];
    }

    return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

async function main() {
    console.log('ĐANG KHỞI TẠO MÔ HÌNH...');

    const detectionSession = await ort.InferenceSession.create(
        DETECTION_MODEL
    );

    const recognitionSession = await ort.InferenceSession.create(
        RECOGNITION_MODEL
    );

    console.log('Đã tải YuNet và SFace.');

    const embeddings = [];

    for (const imagePath of IMAGE_PATHS) {
        const embedding = await processImage(
            imagePath,
            detectionSession,
            recognitionSession
        );

        embeddings.push(embedding);
    }

    const samePerson = cosineSimilarity(
        embeddings[0],
        embeddings[1]
    );

    const differentPerson = cosineSimilarity(
        embeddings[0],
        embeddings[2]
    );

    console.log('\n================================');
    console.log('KẾT QUẢ SO SÁNH KHUÔN MẶT');
    console.log('================================');

    console.log(
        'Ảnh 1 và ảnh 2 - Cùng người:',
        samePerson.toFixed(6)
    );

    console.log(
        'Ảnh 1 và ảnh 3 - Khác người:',
        differentPerson.toFixed(6)
    );

    console.log('================================');

    if (samePerson > differentPerson) {
        console.log(
            'KẾT QUẢ: Mô hình đang cho độ tương đồng cao hơn với cặp ảnh cùng người.'
        );
    } else {
        console.log(
            'CẢNH BÁO: Cặp ảnh cùng người chưa có độ tương đồng cao hơn cặp ảnh khác người.'
        );
    }

    console.log(
        '\nChưa kết luận ngưỡng nhận diện từ một lần kiểm thử.'
    );
}

main().catch(error => {
    console.error('\nLỖI KIỂM THỬ:', error.message);
    process.exitCode = 1;
});

