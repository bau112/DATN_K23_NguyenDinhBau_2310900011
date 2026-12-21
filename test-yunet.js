
const ort = require('onnxruntime-node');
const sharp = require('sharp');

const INPUT_SIZE = 640;
const STRIDES = [8, 16, 32];
const SCORE_THRESHOLD = 0.8;
const NMS_THRESHOLD = 0.3;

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

async function main() {
    const imagePath = 'public/images/test-face.jpg';
    const modelPath = 'public/models/face/face_detection_yunet_2023mar.onnx';

    const metadata = await sharp(imagePath).metadata();

    const originalWidth = metadata.width;
    const originalHeight = metadata.height;

    const scale = Math.min(
        INPUT_SIZE / originalWidth,
        INPUT_SIZE / originalHeight
    );

    const resizedWidth = Math.round(originalWidth * scale);
    const resizedHeight = Math.round(originalHeight * scale);

    const padLeft = Math.floor((INPUT_SIZE - resizedWidth) / 2);
    const padTop = Math.floor((INPUT_SIZE - resizedHeight) / 2);

    const resized = await sharp(imagePath)
        .resize(resizedWidth, resizedHeight, {
            fit: 'fill'
        })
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

    const session = await ort.InferenceSession.create(modelPath);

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

                const score = Math.sqrt(
                    Math.max(0, Math.min(1, cls[index])) *
                    Math.max(0, Math.min(1, obj[index]))
                );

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
                    stride,
                    landmarks
                });
            }
        }
    }

    const detectedFaces = applyNMS(faces);

    const mappedFaces = detectedFaces.map(face => ({
        x: (face.x - padLeft) / scale,
        y: (face.y - padTop) / scale,
        w: face.w / scale,
        h: face.h / scale,
        score: face.score,
        landmarks: face.landmarks.map(point => ({
            x: (point.x - padLeft) / scale,
            y: (point.y - padTop) / scale
        }))
    }));

    console.log('KÍCH THƯỚC ẢNH:', originalWidth, originalHeight);
    console.log('TỶ LỆ SCALE:', scale);
    console.log('PADDING:', { padLeft, padTop });
    console.log('SỐ KHUÔN MẶT:', mappedFaces.length);
    console.log('\nKẾT QUẢ:', JSON.stringify(mappedFaces, null, 2));

    if (mappedFaces.length === 1) {
        const face = mappedFaces[0];

        const svg = `
        <svg width="${originalWidth}" height="${originalHeight}"
             xmlns="http://www.w3.org/2000/svg">
            <rect
                x="${face.x}"
                y="${face.y}"
                width="${face.w}"
                height="${face.h}"
                fill="none"
                stroke="red"
                stroke-width="5"
            />
            ${face.landmarks.map(point => `
                <circle
                    cx="${point.x}"
                    cy="${point.y}"
                    r="7"
                    fill="lime"
                    stroke="black"
                    stroke-width="2"
                />
            `).join('')}
        </svg>`;

        await sharp(imagePath)
            .composite([{ input: Buffer.from(svg) }])
            .jpeg()
            .toFile('public/images/test-face-result.jpg');

        console.log('Đã tạo ảnh kiểm tra: public/images/test-face-result.jpg');
    }
}

main().catch(error => {
    console.error('LỖI:', error);
});
