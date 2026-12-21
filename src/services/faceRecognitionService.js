
const ort = require('onnxruntime-node');
const sharp = require('sharp');
const path = require('path');

const DETECTION_MODEL_PATH = path.join(
    __dirname,
    '../../public/models/face/face_detection_yunet_2023mar.onnx'
);

const RECOGNITION_MODEL_PATH = path.join(
    __dirname,
    '../../public/models/face/face_recognition_sface_2021dec.onnx'
);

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

const configuredThreshold = Number(
    process.env.FACE_SIMILARITY_THRESHOLD ?? 0.363
);

const DEFAULT_SIMILARITY_THRESHOLD =
    Number.isFinite(configuredThreshold) &&
    configuredThreshold >= 0 &&
    configuredThreshold <= 1
        ? configuredThreshold
        : 0.363;

let sessionsPromise = null;

async function initializeFaceRecognition() {
    if (!sessionsPromise) {
        sessionsPromise = Promise.all([
            ort.InferenceSession.create(DETECTION_MODEL_PATH),
            ort.InferenceSession.create(RECOGNITION_MODEL_PATH)
        ])
            .then(([detectionSession, recognitionSession]) => {
                return {
                    detectionSession,
                    recognitionSession
                };
            })
            .catch(error => {
                sessionsPromise = null;
                throw error;
            });
    }

    return sessionsPromise;
}

async function prepareImage(imageBuffer) {
    if (
        !Buffer.isBuffer(imageBuffer) &&
        !(imageBuffer instanceof Uint8Array)
    ) {
        throw new Error('Dữ liệu ảnh không hợp lệ.');
    }

    if (!imageBuffer.length) {
        throw new Error('Ảnh đầu vào đang trống.');
    }

    const { data, info } = await sharp(imageBuffer)
        .rotate()
        .flatten({
            background: {
                r: 0,
                g: 0,
                b: 0
            }
        })
        .toColourspace('srgb')
        .resize(INPUT_SIZE, INPUT_SIZE, {
            fit: 'contain',
            position: 'centre',
            background: {
                r: 0,
                g: 0,
                b: 0
            }
        })
        .removeAlpha()
        .raw()
        .toBuffer({
            resolveWithObject: true
        });

    if (
        info.width !== INPUT_SIZE ||
        info.height !== INPUT_SIZE ||
        info.channels !== 3
    ) {
        throw new Error('Không thể chuẩn hóa kích thước ảnh.');
    }

    const imageData = new Uint8Array(
        INPUT_SIZE * INPUT_SIZE * 3
    );

    const pixelCount = INPUT_SIZE * INPUT_SIZE;

    for (let i = 0; i < pixelCount; i++) {
        imageData[i * 3] = data[i * 3 + 2];
        imageData[i * 3 + 1] = data[i * 3 + 1];
        imageData[i * 3 + 2] = data[i * 3];
    }

    return imageData;
}

function createDetectionTensor(imageData) {
    const area = INPUT_SIZE * INPUT_SIZE;

    const tensorData = new Float32Array(area * 3);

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

    const union = areaA + areaB - intersection;

    return union > 0 ? intersection / union : 0;
}

function nonMaximumSuppression(faces) {
    const sorted = [...faces].sort(
        (a, b) => b.score - a.score
    );

    const selected = [];

    while (sorted.length > 0) {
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

        const cls = outputs[`cls_${stride}`]?.data;
        const obj = outputs[`obj_${stride}`]?.data;
        const bbox = outputs[`bbox_${stride}`]?.data;
        const kps = outputs[`kps_${stride}`]?.data;

        if (!cls || !obj || !bbox || !kps) {
            throw new Error(
                `Thiếu đầu ra YuNet tại stride ${stride}.`
            );
        }

        for (let row = 0; row < gridSize; row++) {
            for (let col = 0; col < gridSize; col++) {
                const index = row * gridSize + col;

                const score = Math.sqrt(
                    Math.max(0, cls[index] * obj[index])
                );

                if (score < SCORE_THRESHOLD) {
                    continue;
                }

                const cx = (
                    col + bbox[index * 4]
                ) * stride;

                const cy = (
                    row + bbox[index * 4 + 1]
                ) * stride;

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
    if (
        !Array.isArray(sourcePoints) ||
        sourcePoints.length !== 5 ||
        !Array.isArray(targetPoints) ||
        targetPoints.length !== 5
    ) {
        throw new Error('Cần đủ 5 điểm landmark để căn chỉnh.');
    }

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

    if (denominator <= 0) {
        throw new Error('Landmark không hợp lệ.');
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

        const top =
            get(x0, y0) * (1 - dx) +
            get(x1, y0) * dx;

        const bottom =
            get(x0, y1) * (1 - dx) +
            get(x1, y1) * dx;

        result[channel] =
            top * (1 - dy) +
            bottom * dy;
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

    if (!Number.isFinite(denominator) || denominator < 1e-12) {
        throw new Error('Không thể căn chỉnh khuôn mặt.');
    }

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

    const output = outputs[
        recognitionSession.outputNames[0]
    ];

    if (!output || output.data.length !== 128) {
        throw new Error(
            'SFace không trả về embedding 128 chiều hợp lệ.'
        );
    }

    const embedding = Array.from(output.data);

    const magnitude = Math.sqrt(
        embedding.reduce(
            (sum, value) => sum + value * value,
            0
        )
    );

    if (!Number.isFinite(magnitude) || magnitude === 0) {
        throw new Error('Không thể chuẩn hóa embedding khuôn mặt.');
    }

    return embedding.map(value => value / magnitude);
}

async function extractFaceEmbedding(imageBuffer) {
    try {
        const {
            detectionSession,
            recognitionSession
        } = await initializeFaceRecognition();

        const imageData = await prepareImage(imageBuffer);

        const faces = await detectFaces(
            imageData,
            detectionSession
        );

        if (faces.length === 0) {
            throw new Error(
                'Không phát hiện được khuôn mặt trong ảnh.'
            );
        }

        if (faces.length > 1) {
            throw new Error(
                'Ảnh phải chứa đúng một khuôn mặt.'
            );
        }

        const face = faces[0];

        const alignedImage = alignFace(
            imageData,
            face.landmarks
        );

        const embedding = await extractEmbedding(
            alignedImage,
            recognitionSession
        );

        return {
            embedding,
            confidence: face.score,
            modelVersion: 'yunet-sface-v1',
            face: {
                x: face.x,
                y: face.y,
                width: face.width,
                height: face.height
            }
        };
    } catch (error) {
        if (
            error.message &&
            (
                error.message.includes('khuôn mặt') ||
                error.message.includes('embedding') ||
                error.message.includes('landmark') ||
                error.message.includes('căn chỉnh') ||
                error.message.includes('YuNet') ||
                error.message.includes('SFace') ||
                error.message.includes('ảnh')
            )
        ) {
            throw error;
        }

        throw new Error(
            `Không thể xử lý khuôn mặt: ${error.message}`
        );
    }
}

function validateEmbedding(embedding, name) {
    if (
        !Array.isArray(embedding) ||
        embedding.length !== 128 ||
        !embedding.every(Number.isFinite)
    ) {
        throw new Error(
            `${name} phải là vector 128 chiều hợp lệ.`
        );
    }
}

function cosineSimilarity(embeddingA, embeddingB) {
    validateEmbedding(embeddingA, 'Embedding thứ nhất');
    validateEmbedding(embeddingB, 'Embedding thứ hai');

    let dot = 0;
    let normA = 0;
    let normB = 0;

    for (let i = 0; i < 128; i++) {
        dot += embeddingA[i] * embeddingB[i];

        normA += embeddingA[i] * embeddingA[i];
        normB += embeddingB[i] * embeddingB[i];
    }

    if (normA === 0 || normB === 0) {
        throw new Error('Embedding không được là vector 0.');
    }

    return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

function compareEmbeddings(
    embeddingA,
    embeddingB,
    threshold = DEFAULT_SIMILARITY_THRESHOLD
) {
    if (
        !Number.isFinite(threshold) ||
        threshold < 0 ||
        threshold > 1
    ) {
        throw new Error('Ngưỡng so sánh không hợp lệ.');
    }

    const similarity = cosineSimilarity(
        embeddingA,
        embeddingB
    );

    return {
        similarity,
        threshold,
        matched: similarity >= threshold
    };
}

module.exports = {
    initializeFaceRecognition,
    extractFaceEmbedding,
    cosineSimilarity,
    compareEmbeddings,
    DEFAULT_SIMILARITY_THRESHOLD
};
