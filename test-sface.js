
const ort = require('onnxruntime-node');
const sharp = require('sharp');

const INPUT_SIZE = 640;
const FACE_SIZE = 112;

const STRIDES = [8, 16, 32];
const SCORE_THRESHOLD = 0.8;
const NMS_THRESHOLD = 0.3;

const YUNET_MODEL =
    'public/models/face/face_detection_yunet_2023mar.onnx';

const SFACE_MODEL =
    'public/models/face/face_recognition_sface_2021dec.onnx';

const IMAGE_PATH = 'public/images/test-face.jpg';

const TEMPLATE = [
    { x: 38.2946, y: 51.6963 },
    { x: 73.5318, y: 51.5014 },
    { x: 56.0252, y: 71.7366 },
    { x: 41.5493, y: 92.3655 },
    { x: 70.7299, y: 92.2041 }
];

function calculateIoU(a, b) {
    const x1 = Math.max(a.x, b.x);
    const y1 = Math.max(a.y, b.y);
    const x2 = Math.min(a.x + a.w, b.x + b.w);
    const y2 = Math.min(a.y + a.h, b.y + b.h);

    const intersection =
        Math.max(0, x2 - x1) * Math.max(0, y2 - y1);

    const union = a.w * a.h + b.w * b.h - intersection;

    return union > 0 ? intersection / union : 0;
}

function applyNMS(faces) {
    const sorted = [...faces].sort((a, b) => b.score - a.score);
    const selected = [];

    while (sorted.length > 0) {
        const current = sorted.shift();
        selected.push(current);

        for (let i = sorted.length - 1; i >= 0; i--) {
            if (calculateIoU(current, sorted[i]) > NMS_THRESHOLD) {
                sorted.splice(i, 1);
            }
        }
    }

    return selected;
}

async function prepareImage(imagePath) {
    const metadata = await sharp(imagePath).metadata();

    const originalWidth = metadata.width;
    const originalHeight = metadata.height;

    const scale = Math.min(
        INPUT_SIZE / originalWidth,
        INPUT_SIZE / originalHeight
    );

    const resizedWidth = Math.round(originalWidth * scale);
    const resizedHeight = Math.round(originalHeight * scale);

    const padLeft = Math.floor(
        (INPUT_SIZE - resizedWidth) / 2
    );

    const padTop = Math.floor(
        (INPUT_SIZE - resizedHeight) / 2
    );

    const resized = await sharp(imagePath)
        .resize(resizedWidth, resizedHeight, { fit: 'fill' })
        .removeAlpha()
        .raw()
        .toBuffer();

    const imageData = Buffer.alloc(
        INPUT_SIZE * INPUT_SIZE * 3,
        0
    );

    for (let y = 0; y < resizedHeight; y++) {
        for (let x = 0; x < resizedWidth; x++) {
            const sourceIndex = (y * resizedWidth + x) * 3;

            const targetIndex =
                ((y + padTop) * INPUT_SIZE + x + padLeft) * 3;

            imageData[targetIndex] = resized[sourceIndex];
            imageData[targetIndex + 1] = resized[sourceIndex + 1];
            imageData[targetIndex + 2] = resized[sourceIndex + 2];
        }
    }

    return {
        imageData,
        originalWidth,
        originalHeight,
        scale,
        padLeft,
        padTop
    };
}

async function detectFaces(imageData, session) {
    const inputData = new Float32Array(
        3 * INPUT_SIZE * INPUT_SIZE
    );

    for (let i = 0; i < INPUT_SIZE * INPUT_SIZE; i++) {
        inputData[i] = imageData[i * 3 + 2];

        inputData[INPUT_SIZE * INPUT_SIZE + i] =
            imageData[i * 3 + 1];

        inputData[2 * INPUT_SIZE * INPUT_SIZE + i] =
            imageData[i * 3];
    }

    const outputs = await session.run({
        input: new ort.Tensor(
            'float32',
            inputData,
            [1, 3, INPUT_SIZE, INPUT_SIZE]
        )
    });

    const faces = [];

    for (const stride of STRIDES) {
        const cls = outputs[`cls_${stride}`].data;
        const obj = outputs[`obj_${stride}`].data;
        const bbox = outputs[`bbox_${stride}`].data;
        const kps = outputs[`kps_${stride}`].data;

        const cols = INPUT_SIZE / stride;
        const rows = INPUT_SIZE / stride;

        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                const index = r * cols + c;

                const clsScore = Math.max(
                    0,
                    Math.min(1, cls[index])
                );

                const objScore = Math.max(
                    0,
                    Math.min(1, obj[index])
                );

                const score = Math.sqrt(clsScore * objScore);

                if (score < SCORE_THRESHOLD) continue;

                const cx = (c + bbox[index * 4]) * stride;
                const cy = (r + bbox[index * 4 + 1]) * stride;

                const w = Math.exp(bbox[index * 4 + 2]) * stride;
                const h = Math.exp(bbox[index * 4 + 3]) * stride;

                const x = cx - w / 2;
                const y = cy - h / 2;

                if (
                    !Number.isFinite(x) ||
                    !Number.isFinite(y) ||
                    !Number.isFinite(w) ||
                    !Number.isFinite(h) ||
                    w <= 0 ||
                    h <= 0
                ) {
                    continue;
                }

                const landmarks = [];

                for (let n = 0; n < 5; n++) {
                    landmarks.push({
                        x: (kps[index * 10 + n * 2] + c) * stride,
                        y: (kps[index * 10 + n * 2 + 1] + r) * stride
                    });
                }

                faces.push({
                    x,
                    y,
                    w,
                    h,
                    score,
                    landmarks
                });
            }
        }
    }

    return applyNMS(faces);
}

function calculateTransform(sourcePoints, targetPoints) {
    const count = sourcePoints.length;

    const meanSource = {
        x: sourcePoints.reduce((sum, p) => sum + p.x, 0) / count,
        y: sourcePoints.reduce((sum, p) => sum + p.y, 0) / count
    };

    const meanTarget = {
        x: targetPoints.reduce((sum, p) => sum + p.x, 0) / count,
        y: targetPoints.reduce((sum, p) => sum + p.y, 0) / count
    };

    let denominator = 0;
    let numeratorA = 0;
    let numeratorB = 0;

    for (let i = 0; i < count; i++) {
        const sx = sourcePoints[i].x - meanSource.x;
        const sy = sourcePoints[i].y - meanSource.y;

        const tx = targetPoints[i].x - meanTarget.x;
        const ty = targetPoints[i].y - meanTarget.y;

        denominator += sx * sx + sy * sy;

        numeratorA += sx * tx + sy * ty;
        numeratorB += sx * ty - sy * tx;
    }

    if (denominator < 1e-8) {
        throw new Error('Không thể tính phép căn chỉnh khuôn mặt.');
    }

    const a = numeratorA / denominator;
    const b = numeratorB / denominator;

    const tx =
        meanTarget.x - a * meanSource.x + b * meanSource.y;

    const ty =
        meanTarget.y - b * meanSource.x - a * meanSource.y;

    return { a, b, tx, ty };
}

function sampleBilinear(imageData, x, y) {
    if (
        x < 0 ||
        y < 0 ||
        x >= INPUT_SIZE - 1 ||
        y >= INPUT_SIZE - 1
    ) {
        return [0, 0, 0];
    }

    const x0 = Math.floor(x);
    const y0 = Math.floor(y);

    const x1 = x0 + 1;
    const y1 = y0 + 1;

    const dx = x - x0;
    const dy = y - y0;

    const result = [];

    for (let channel = 0; channel < 3; channel++) {
        const p00 = imageData[
            (y0 * INPUT_SIZE + x0) * 3 + channel
        ];

        const p10 = imageData[
            (y0 * INPUT_SIZE + x1) * 3 + channel
        ];

        const p01 = imageData[
            (y1 * INPUT_SIZE + x0) * 3 + channel
        ];

        const p11 = imageData[
            (y1 * INPUT_SIZE + x1) * 3 + channel
        ];

        const top = p00 * (1 - dx) + p10 * dx;
        const bottom = p01 * (1 - dx) + p11 * dx;

        result.push(
            Math.round(top * (1 - dy) + bottom * dy)
        );
    }

    return result;
}

function alignFace(imageData, landmarks) {
    const transform = calculateTransform(
        landmarks,
        TEMPLATE
    );

    const { a, b, tx, ty } = transform;

    const denominator = a * a + b * b;

    if (denominator < 1e-12) {
        throw new Error('Phép biến đổi căn chỉnh không hợp lệ.');
    }

    const aligned = Buffer.alloc(
        FACE_SIZE * FACE_SIZE * 3,
        0
    );

    for (let y = 0; y < FACE_SIZE; y++) {
        for (let x = 0; x < FACE_SIZE; x++) {
            const dx = x - tx;
            const dy = y - ty;

            const sourceX = (a * dx + b * dy) / denominator;
            const sourceY = (-b * dx + a * dy) / denominator;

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

    return {
        aligned,
        transform
    };
}

async function extractEmbedding(alignedImage, session) {
    const inputData = new Float32Array(
        3 * FACE_SIZE * FACE_SIZE
    );

    for (let i = 0; i < FACE_SIZE * FACE_SIZE; i++) {
        inputData[i] = alignedImage[i * 3 + 2];

        inputData[FACE_SIZE * FACE_SIZE + i] =
            alignedImage[i * 3 + 1];

        inputData[2 * FACE_SIZE * FACE_SIZE + i] =
            alignedImage[i * 3];
    }

    const outputs = await session.run({
        data: new ort.Tensor(
            'float32',
            inputData,
            [1, 3, FACE_SIZE, FACE_SIZE]
        )
    });

    const embedding = Array.from(outputs.fc1.data);

    if (
        embedding.length !== 128 ||
        !embedding.every(Number.isFinite)
    ) {
        throw new Error('Embedding SFace không hợp lệ.');
    }

    const magnitude = Math.sqrt(
        embedding.reduce(
            (sum, value) => sum + value * value,
            0
        )
    );

    if (magnitude < 1e-12) {
        throw new Error('Embedding có độ dài bằng 0.');
    }

    return {
        embedding,
        magnitude,
        normalizedEmbedding: embedding.map(
            value => value / magnitude
        )
    };
}

async function main() {
    console.log('Đang chuẩn bị ảnh...');

    const prepared = await prepareImage(IMAGE_PATH);

    console.log('Đang tải model YuNet...');

    const yunetSession =
        await ort.InferenceSession.create(YUNET_MODEL);

    console.log('Đang tải model SFace...');

    const sfaceSession =
        await ort.InferenceSession.create(SFACE_MODEL);

    console.log('Đang phát hiện khuôn mặt...');

    const faces = await detectFaces(
        prepared.imageData,
        yunetSession
    );

    console.log('SỐ KHUÔN MẶT:', faces.length);

    if (faces.length === 0) {
        throw new Error('Không tìm thấy khuôn mặt.');
    }

    if (faces.length !== 1) {
        throw new Error(
            'Ảnh phải có đúng một khuôn mặt để kiểm tra.'
        );
    }

    const face = faces[0];

    console.log('ĐỘ TIN CẬY:', face.score);
    console.log(
        '5 LANDMARKS:',
        JSON.stringify(face.landmarks, null, 2)
    );

    console.log('Đang căn chỉnh khuôn mặt...');

    const { aligned, transform } = alignFace(
        prepared.imageData,
        face.landmarks
    );

    console.log('PHÉP BIẾN ĐỔI:', transform);

    await sharp(aligned, {
        raw: {
            width: FACE_SIZE,
            height: FACE_SIZE,
            channels: 3
        }
    })
        .jpeg()
        .toFile('public/images/test-sface-aligned.jpg');

    console.log(
        'Đã lưu ảnh căn chỉnh: public/images/test-sface-aligned.jpg'
    );

    console.log('Đang trích xuất embedding...');

    const result = await extractEmbedding(
        aligned,
        sfaceSession
    );

    console.log('\nINPUT SFACE:', sfaceSession.inputNames);
    console.log('OUTPUT SFACE:', sfaceSession.outputNames);

    console.log(
        'SỐ CHIỀU EMBEDDING:',
        result.embedding.length
    );

    console.log(
        'ĐỘ DÀI VECTOR GỐC:',
        result.magnitude
    );

    console.log(
        'ĐỘ DÀI VECTOR SAU CHUẨN HÓA:',
        Math.sqrt(
            result.normalizedEmbedding.reduce(
                (sum, value) => sum + value * value,
                0
            )
        )
    );

    console.log(
        '\nEMBEDDING ĐÃ CHUẨN HÓA:',
        JSON.stringify(
            result.normalizedEmbedding,
            null,
            2
        )
    );

    console.log('\nHOÀN TẤT KIỂM TRA SFACE.');
}

main().catch(error => {
    console.error('\nLỖI:', error);
});
