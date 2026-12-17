import {
    HandLandmarker,
    FilesetResolver
} from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/+esm";

// ========================================
// HTML 요소 연결
// ========================================

const video = document.getElementById("webcam");
const outputCanvas = document.getElementById("outputCanvas");
const handCanvas = document.getElementById("handCanvas");

const outputCtx = outputCanvas.getContext("2d");
const handCtx = handCanvas.getContext("2d");

const status = document.getElementById("status");
const handStatus = document.getElementById("handStatus");
const handSide = document.getElementById("handSide");
const landmarkCount = document.getElementById("landmarkCount");
const fpsText = document.getElementById("fps");

const leftHandAngle = document.getElementById("leftHandAngle");
const rightHandAngle = document.getElementById("rightHandAngle");

const leftMovement = document.getElementById("leftMovement");
const rightMovement = document.getElementById("rightMovement");

const handDistance = document.getElementById("handDistance");

const detectedMotionText = document.getElementById("detectedMotion");
const currentMotionText = document.getElementById("currentMotion");
const bluetoothStatus = document.getElementById("bluetoothStatus");

const startBtn = document.getElementById("startBtn");
const stopBtn = document.getElementById("stopBtn");

// ========================================
// 기본 설정
// ========================================

let handLandmarker = null;
let stream = null;
let running = false;
let animationId = null;

let lastVideoTime = -1;
let lastFrameTime = 0;
let averageFps = 0;

const LEFT_COLOR = "#38bdf8";
const RIGHT_COLOR = "#f472b6";

const MOVEMENT_THRESHOLD = 0.025;
const MOVEMENT_WINDOW = 200;
const HISTORY_DURATION = 1500;

// 수신호 유지 시간
const MOTION_HOLD_TIME = 700;

// 각도 허용 범위
const VERTICAL_TOLERANCE = 25;
const POINTING_TOLERANCE = 35;

const CROSS_MIN_ANGLE = 25;
const CROSS_MAX_ANGLE = 70;

// ========================================
// 모션 상태 관리
// ========================================

const MOTION_NAMES = {
    IDLE: "대기 중",
    ALIGN: "정렬",
    EMERGENCY_STOP: "비상 정지",
    TURN_LEFT: "좌회전",
    TURN_RIGHT: "우회전"
};

let candidateMotion = null;
let candidateStartTime = 0;

let currentMotion = "IDLE";

let requestInProgress = false;
let lastRequestTime = 0;

const handHistory = {
    Left: [],
    Right: []
};

// ========================================
// 손 관절 연결 구조
// ========================================

const connections = [
    [0, 1], [1, 2], [2, 3], [3, 4],
    [0, 5], [5, 6], [6, 7], [7, 8],
    [5, 9], [9, 10], [10, 11], [11, 12],
    [9, 13], [13, 14], [14, 15], [15, 16],
    [13, 17], [17, 18], [18, 19], [19, 20],
    [0, 17]
];

// ========================================
// AI 모델 초기화
// ========================================

async function initializeAI() {

    if (handLandmarker) return;

    status.textContent = "AI 모델 로딩 중...";

    const vision = await FilesetResolver.forVisionTasks(
        "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm"
    );

    handLandmarker = await HandLandmarker.createFromOptions(
        vision,
        {
            baseOptions: {
                modelAssetPath:
                    "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task"
            },

            runningMode: "VIDEO",
            numHands: 2,

            minHandDetectionConfidence: 0.6,
            minHandPresenceConfidence: 0.6,
            minTrackingConfidence: 0.6
        }
    );

    status.textContent = "AI 모델 준비 완료";
}

// ========================================
// 카메라 시작
// ========================================

async function startCamera() {

    if (running || startBtn.disabled) return;

    startBtn.disabled = true;
    stopBtn.disabled = true;

    try {

        await initializeAI();

        stream = await navigator.mediaDevices.getUserMedia({
            video: {
                width: { ideal: 640 },
                height: { ideal: 480 },
                frameRate: { ideal: 30 }
            },
            audio: false
        });

        video.srcObject = stream;

        await video.play();

        outputCanvas.width = video.videoWidth;
        outputCanvas.height = video.videoHeight;

        running = true;

        lastVideoTime = -1;
        lastFrameTime = 0;
        averageFps = 0;

        resetHistory();
        resetCandidate();

        status.textContent = "수신호 인식 중";

        predict();

    } catch (error) {

        stopCamera();

        status.textContent = "오류: " + error.message;

        console.error(error);

    } finally {

        startBtn.disabled = running;
        stopBtn.disabled = !running;
    }
}

// ========================================
// 카메라 종료
// ========================================

function stopCamera() {

    running = false;

    if (animationId !== null) {

        cancelAnimationFrame(animationId);
        animationId = null;
    }

    if (stream) {

        stream.getTracks().forEach(track => track.stop());

        stream = null;
    }

    video.srcObject = null;

    outputCtx.clearRect(
        0, 0,
        outputCanvas.width,
        outputCanvas.height
    );

    resetHistory();
    resetCandidate();
    resetInfo();
    drawGrid();

    status.textContent = "카메라 종료";

    startBtn.disabled = false;
    stopBtn.disabled = true;

    // 기존 실행 모션은 유지
}

// ========================================
// 인식 정보 초기화
// ========================================

function resetHistory() {

    handHistory.Left = [];
    handHistory.Right = [];
}

function resetCandidate() {

    candidateMotion = null;
    candidateStartTime = 0;
}

function resetInfo() {

    handStatus.textContent = "미인식";
    handSide.textContent = "0 / 2";
    landmarkCount.textContent = "0 / 42";

    leftHandAngle.textContent = "-°";
    rightHandAngle.textContent = "-°";

    leftMovement.textContent = "-";
    rightMovement.textContent = "-";

    handDistance.textContent = "-";
    fpsText.textContent = "0";

    detectedMotionText.textContent = "미분류";
}

// ========================================
// 실시간 양손 인식
// ========================================

function predict() {

    if (!running) return;

    try {

        if (
            video.readyState >= 2 &&
            video.currentTime !== lastVideoTime
        ) {

            lastVideoTime = video.currentTime;

            const now = performance.now();

            // 프레임이 장시간 끊긴 경우 후보 초기화
            if (
                lastFrameTime > 0 &&
                now - lastFrameTime > 300
            ) {

                resetCandidate();
            }

            const result = handLandmarker.detectForVideo(
                video,
                now
            );

            outputCtx.clearRect(
                0, 0,
                outputCanvas.width,
                outputCanvas.height
            );

            drawGrid();

            processHands(result, now);

            updateFps(now);
        }

        animationId = requestAnimationFrame(predict);

    } catch (error) {

        stopCamera();

        status.textContent = "인식 오류: " + error.message;

        console.error(error);
    }
}

// ========================================
// 양손 인식 결과 처리
// ========================================

function processHands(result, now) {

    const hands = result.landmarks ?? [];

    const detectedHands = {
        Left: null,
        Right: null
    };

    hands.forEach((landmarks, index) => {

        const handedness =
            result.handedness?.[index]?.[0];

        const side = handedness?.categoryName;

        if (side !== "Left" && side !== "Right") {
            return;
        }

        const confidence = handedness.score ?? 0;

        if (
            detectedHands[side] &&
            detectedHands[side].confidence > confidence
        ) {

            return;
        }

        detectedHands[side] = {
            landmarks,
            confidence
        };
    });

    let recognizedCount = 0;

    ["Left", "Right"].forEach(side => {

        const hand = detectedHands[side];

        if (!hand) {

            handHistory[side] = [];

            updateMissingHand(side);

            return;
        }

        recognizedCount++;

        const landmarks = hand.landmarks;

        const color = side === "Left"
            ? LEFT_COLOR
            : RIGHT_COLOR;

        const center = calculatePalmCenter(landmarks);

        const angle = calculateHandAngle(landmarks);

        updateHistory(side, center, now);

        const movement = calculateMovement(side);

        updateHandInfo(side, angle, movement);

        drawSkeleton(
            outputCtx,
            landmarks,
            cameraTransform,
            color,
            3,
            4
        );

        drawMovementTrail(side, color);

        drawSkeleton(
            handCtx,
            landmarks,
            modelTransform,
            color,
            3,
            4
        );
    });

    handSide.textContent =
        hands.length + " / 2";

    landmarkCount.textContent =
        hands.length * 21 + " / 42";

    // 실제 감지된 양손을 기준으로 모션 분류
    if (hands.length === 2) {

        handStatus.textContent = "양손 인식";

        updateHandDistance(
            hands[0],
            hands[1]
        );

        const motion = classifyMotion(
            hands[0],
            hands[1]
        );

        processDetectedMotion(motion, now);

    } else if (hands.length === 1) {

        handStatus.textContent = detectedHands.Left
            ? "왼손 인식"
            : detectedHands.Right
                ? "오른손 인식"
                : "한 손 인식";

        handDistance.textContent = "-";

        processDetectedMotion(null, now);

    } else {

        handStatus.textContent = "미인식";
        handDistance.textContent = "-";

        processDetectedMotion(null, now);
    }
}

// ========================================
// 손바닥 중심 계산
// ========================================

function calculatePalmCenter(landmarks) {

    const indexes = [0, 5, 9, 13, 17];

    let x = 0;
    let y = 0;

    indexes.forEach(index => {

        x += landmarks[index].x;
        y += landmarks[index].y;
    });

    return {
        x: x / indexes.length,
        y: y / indexes.length
    };
}

// ========================================
// 방향 벡터 계산
// ========================================

function getDirection(start, end) {

    const aspect =
        video.videoWidth / video.videoHeight || 4 / 3;

    // 좌우 반전 화면 기준
    const dx = -(end.x - start.x) * aspect;
    const dy = end.y - start.y;

    const length = Math.hypot(dx, dy);

    if (length < 0.0001) {

        return null;
    }

    return {
        x: dx / length,
        y: dy / length
    };
}

// 손목에서 중지 시작 관절까지의 방향
function calculateDirection(landmarks) {

    return getDirection(
        landmarks[0],
        landmarks[9]
    );
}

// ========================================
// 손 방향 각도 계산
// 아래 0도 / 수평 90도 / 위 180도
// ========================================

function calculateHandAngle(landmarks) {

    const direction = calculateDirection(landmarks);

    if (!direction) return null;

    const cosine = Math.max(
        -1,
        Math.min(1, direction.y)
    );

    return Math.round(
        Math.acos(cosine) * 180 / Math.PI
    );
}

// ========================================
// 관절 사이 거리 계산
// ========================================

function landmarkDistance(a, b) {

    const aspect =
        video.videoWidth / video.videoHeight || 4 / 3;

    return Math.hypot(
        (a.x - b.x) * aspect,
        a.y - b.y
    );
}

// ========================================
// 손가락 관절 각도 계산
// ========================================

function calculateJointAngle(a, b, c) {

    const aspect =
        video.videoWidth / video.videoHeight || 4 / 3;

    const ax = (a.x - b.x) * aspect;
    const ay = a.y - b.y;

    const bx = (c.x - b.x) * aspect;
    const by = c.y - b.y;

    const lengthA = Math.hypot(ax, ay);
    const lengthB = Math.hypot(bx, by);

    if (lengthA < 0.0001 || lengthB < 0.0001) {

        return 0;
    }

    const cosine =
        (ax * bx + ay * by) /
        (lengthA * lengthB);

    return Math.acos(
        Math.max(-1, Math.min(1, cosine))
    ) * 180 / Math.PI;
}

// ========================================
// 손가락 펼침 여부
// ========================================

function isFingerExtended(
    landmarks,
    mcp,
    pip,
    dip,
    tip
) {

    const pipAngle = calculateJointAngle(
        landmarks[mcp],
        landmarks[pip],
        landmarks[dip]
    );

    const dipAngle = calculateJointAngle(
        landmarks[pip],
        landmarks[dip],
        landmarks[tip]
    );

    const tipDistance = landmarkDistance(
        landmarks[0],
        landmarks[tip]
    );

    const pipDistance = landmarkDistance(
        landmarks[0],
        landmarks[pip]
    );

    return (
        pipAngle >= 150 &&
        dipAngle >= 145 &&
        tipDistance > pipDistance
    );
}

// ========================================
// 손가락 접힘 여부
// ========================================

function isFingerFolded(
    landmarks,
    mcp,
    pip,
    tip
) {

    const angle = calculateJointAngle(
        landmarks[mcp],
        landmarks[pip],
        landmarks[tip]
    );

    const tipDistance = landmarkDistance(
        landmarks[0],
        landmarks[tip]
    );

    const pipDistance = landmarkDistance(
        landmarks[0],
        landmarks[pip]
    );

    return (
        angle < 140 ||
        tipDistance < pipDistance
    );
}

// ========================================
// 수직 방향 판별
// ========================================

function isUp(direction) {

    if (!direction) return false;

    return direction.y <=
        -Math.cos(VERTICAL_TOLERANCE * Math.PI / 180);
}

// ========================================
// 수직 손바닥 자세 판별 : I
// ========================================

function isVerticalPalm(landmarks) {

    const direction = calculateDirection(landmarks);

    if (!isUp(direction)) {

        return false;
    }

    const indexExtended = isFingerExtended(
        landmarks, 5, 6, 7, 8
    );

    const middleExtended = isFingerExtended(
        landmarks, 9, 10, 11, 12
    );

    const ringExtended = isFingerExtended(
        landmarks, 13, 14, 15, 16
    );

    const pinkyExtended = isFingerExtended(
        landmarks, 17, 18, 19, 20
    );

    const extendedCount = [
        indexExtended,
        middleExtended,
        ringExtended,
        pinkyExtended
    ].filter(Boolean).length;

    // 손가락 4개 중 최소 3개 펼침
    return extendedCount >= 3;
}

// ========================================
// 검지 방향 판별 : ← 또는 →
// ========================================

function getPointingDirection(landmarks) {

    // 검지가 펼쳐져 있는지 확인
    const indexExtended = isFingerExtended(
        landmarks, 5, 6, 7, 8
    );

    if (!indexExtended) {

        return null;
    }

    // 중지, 약지, 소지 접힘 여부
    const middleFolded = isFingerFolded(
        landmarks, 9, 10, 12
    );

    const ringFolded = isFingerFolded(
        landmarks, 13, 14, 16
    );

    const pinkyFolded = isFingerFolded(
        landmarks, 17, 18, 20
    );

    const foldedCount = [
        middleFolded,
        ringFolded,
        pinkyFolded
    ].filter(Boolean).length;

    // 최소 2개 이상의 손가락이 접혀야 함
    if (foldedCount < 2) {

        return null;
    }

    // 검지 시작 관절 → 검지 끝
    const indexDirection = getDirection(
        landmarks[5],
        landmarks[8]
    );

    if (!indexDirection) {

        return null;
    }

    // 검지 수평 방향 허용 범위
    const horizontalThreshold =
        Math.cos(POINTING_TOLERANCE * Math.PI / 180);

    if (
        Math.abs(indexDirection.x) <
        horizontalThreshold
    ) {

        return null;
    }

    // 엄지 방향 확인
    const thumbDirection = getDirection(
        landmarks[2],
        landmarks[4]
    );

    if (!thumbDirection) {

        return null;
    }

    const thumbAngle = calculateJointAngle(
        landmarks[2],
        landmarks[3],
        landmarks[4]
    );

    // 엄지가 위쪽으로 펼쳐져 있어야 함
    const thumbUp =
        thumbDirection.y < -0.4 &&
        thumbAngle >= 135;

    if (!thumbUp) {

        return null;
    }

    // 화면 기준 검지가 가리키는 방향
    return indexDirection.x > 0
        ? "RIGHT"
        : "LEFT";
}

// ========================================
// 대각선 방향 판별
// ========================================

function isDiagonalUpRight(direction) {

    if (
        !direction ||
        direction.x <= 0 ||
        direction.y >= 0
    ) {

        return false;
    }

    const angle = Math.atan2(
        Math.abs(direction.x),
        Math.abs(direction.y)
    ) * 180 / Math.PI;

    return (
        angle >= CROSS_MIN_ANGLE &&
        angle <= CROSS_MAX_ANGLE
    );
}

function isDiagonalUpLeft(direction) {

    if (
        !direction ||
        direction.x >= 0 ||
        direction.y >= 0
    ) {

        return false;
    }

    const angle = Math.atan2(
        Math.abs(direction.x),
        Math.abs(direction.y)
    ) * 180 / Math.PI;

    return (
        angle >= CROSS_MIN_ANGLE &&
        angle <= CROSS_MAX_ANGLE
    );
}

// ========================================
// X자 수신호 판별
// ========================================

function isCrossGesture(firstHand, secondHand) {

    const firstWrist = firstHand[0];
    const secondWrist = secondHand[0];

    // 화면상 손목 위치 기준 좌우 정렬
    const leftHand =
        firstWrist.x > secondWrist.x
            ? firstHand
            : secondHand;

    const rightHand =
        firstWrist.x > secondWrist.x
            ? secondHand
            : firstHand;

    const leftDirection =
        calculateDirection(leftHand);

    const rightDirection =
        calculateDirection(rightHand);

    // 왼쪽 손 ↗ / 오른쪽 손 ↖
    if (
        !isDiagonalUpRight(leftDirection) ||
        !isDiagonalUpLeft(rightDirection)
    ) {

        return false;
    }

    const leftWrist = leftHand[0];
    const rightWrist = rightHand[0];

    const leftTip = leftHand[12];
    const rightTip = rightHand[12];

    const a = {
        x: 1 - leftWrist.x,
        y: leftWrist.y
    };

    const b = {
        x: 1 - leftTip.x,
        y: leftTip.y
    };

    const c = {
        x: 1 - rightWrist.x,
        y: rightWrist.y
    };

    const d = {
        x: 1 - rightTip.x,
        y: rightTip.y
    };

    const wristDistance =
        Math.abs(a.x - c.x);

    if (
        wristDistance < 0.025 ||
        wristDistance > 0.4
    ) {

        return false;
    }

    if (Math.abs(a.y - c.y) > 0.15) {

        return false;
    }

    return segmentsIntersect(a, b, c, d);
}

// ========================================
// 두 선분 교차 여부 계산
// ========================================

function segmentsIntersect(a, b, c, d) {

    function cross(p, q, r) {

        return (
            (q.x - p.x) * (r.y - p.y) -
            (q.y - p.y) * (r.x - p.x)
        );
    }

    const c1 = cross(a, b, c);
    const c2 = cross(a, b, d);

    const c3 = cross(c, d, a);
    const c4 = cross(c, d, b);

    return (
        c1 * c2 < 0 &&
        c3 * c4 < 0
    );
}

// ========================================
// 최종 수신호 분류
// ========================================

function classifyMotion(firstHand, secondHand) {

    // 1. 비상 정지 : X
    if (isCrossGesture(firstHand, secondHand)) {

        return "EMERGENCY_STOP";
    }

    const firstVertical =
        isVerticalPalm(firstHand);

    const secondVertical =
        isVerticalPalm(secondHand);

    const firstPointing =
        getPointingDirection(firstHand);

    const secondPointing =
        getPointingDirection(secondHand);

    // 2. 좌회전 : ← I
    if (
        (firstPointing === "LEFT" && secondVertical) ||
        (secondPointing === "LEFT" && firstVertical)
    ) {

        return "TURN_LEFT";
    }

    // 3. 우회전 : I →
    if (
        (firstPointing === "RIGHT" && secondVertical) ||
        (secondPointing === "RIGHT" && firstVertical)
    ) {

        return "TURN_RIGHT";
    }

    // 4. 정렬 : I I
    if (firstVertical && secondVertical) {

        const firstCenter =
            calculatePalmCenter(firstHand);

        const secondCenter =
            calculatePalmCenter(secondHand);

        const aspect =
            video.videoWidth / video.videoHeight || 4 / 3;

        const horizontalDistance =
            Math.abs(
                firstCenter.x - secondCenter.x
            ) * aspect;

        const verticalDistance =
            Math.abs(
                firstCenter.y - secondCenter.y
            );

        if (
            horizontalDistance > 0.08 &&
            verticalDistance < 0.20
        ) {

            return "ALIGN";
        }
    }

    return null;
}

// ========================================
// 수신호 유지 시간 및 명령 확정
// ========================================

function processDetectedMotion(motion, now) {

    // 미분류 자세는 기존 모션 유지
    if (!motion) {

        resetCandidate();

        detectedMotionText.textContent = "미분류";

        return;
    }

    // 새로운 후보 수신호
    if (candidateMotion !== motion) {

        candidateMotion = motion;
        candidateStartTime = now;
    }

    const holdTime =
        now - candidateStartTime;

    const progress = Math.min(
        100,
        Math.floor(
            holdTime / MOTION_HOLD_TIME * 100
        )
    );

    // 자세 유지 중
    if (holdTime < MOTION_HOLD_TIME) {

        detectedMotionText.textContent =
            MOTION_NAMES[motion] +
            " (" + progress + "%)";

        return;
    }

    // 수신호 확정
    detectedMotionText.textContent =
        MOTION_NAMES[motion];

    // 동일 명령 중복 전송 방지
    if (motion === currentMotion) {

        return;
    }

    if (requestInProgress) {

        return;
    }

    if (now - lastRequestTime < 500) {

        return;
    }

    lastRequestTime = now;

    sendMotion(motion);
}

// ========================================
// Java 서버로 수신호 전송
// ========================================

async function sendMotion(motion) {

    if (requestInProgress) return;

    requestInProgress = true;

    try {

        const response = await fetch("/api/motion", {

            method: "POST",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify({
                motion: motion
            }),

            signal: AbortSignal.timeout(3000)
        });

        if (!response.ok) {

            throw new Error(
                "HTTP 오류: " + response.status
            );
        }

        const data = await response.json();

        currentMotion = data.motion;

        currentMotionText.textContent =
            data.description ??
            MOTION_NAMES[currentMotion];

        updateBluetoothDisplay(
            data.bluetoothConnected
        );

        status.textContent =
            "명령 확정: " +
            MOTION_NAMES[currentMotion];

        console.log("모션 명령 전송:", motion);
        console.log("서버 응답:", data);

    } catch (error) {

        console.error("모션 전송 실패:", error);

        status.textContent = "명령 전송 실패";

    } finally {

        requestInProgress = false;
    }
}

// ========================================
// Java 서버의 현재 모션 조회
// ========================================

async function loadCurrentMotion() {

    if (requestInProgress) return;

    try {

        const response = await fetch("/api/motion", {

            cache: "no-store",
            signal: AbortSignal.timeout(3000)
        });

        if (!response.ok) {

            throw new Error("모션 조회 실패");
        }

        const data = await response.json();

        if (requestInProgress) return;

        currentMotion = data.motion;

        currentMotionText.textContent =
            data.description ??
            MOTION_NAMES[currentMotion];

        updateBluetoothDisplay(
            data.bluetoothConnected
        );

    } catch (error) {

        console.error(error);

        currentMotionText.textContent =
            "서버 연결 오류";
    }
}

// ========================================
// 블루투스 연결 상태 조회
// ========================================

async function checkBluetoothStatus() {

    try {

        const response = await fetch(
            "/api/bluetooth/status",
            {
                cache: "no-store",
                signal: AbortSignal.timeout(3000)
            }
        );

        if (!response.ok) {

            throw new Error("상태 조회 실패");
        }

        const data = await response.json();

        updateBluetoothDisplay(
            data.connected,
            data.port
        );

    } catch (error) {

        bluetoothStatus.textContent = "조회 실패";

        bluetoothStatus.style.color = "#ef4444";
    }
}

function updateBluetoothDisplay(connected, port = "") {

    if (connected) {

        bluetoothStatus.textContent = port
            ? "연결됨 (" + port + ")"
            : "연결됨";

        bluetoothStatus.style.color = "#4ade80";

    } else {

        bluetoothStatus.textContent = "미연결";

        bluetoothStatus.style.color = "#94a3b8";
    }
}

// ========================================
// 손 이동 기록
// ========================================

function updateHistory(side, center, now) {

    const history = handHistory[side];

    history.push({
        x: center.x,
        y: center.y,
        time: now
    });

    handHistory[side] = history.filter(
        point => now - point.time <= HISTORY_DURATION
    );
}

// ========================================
// 손 이동 방향 계산
// ========================================

function calculateMovement(side) {

    const history = handHistory[side];

    if (history.length < 2) {

        return "정지";
    }

    const current =
        history[history.length - 1];

    let previous = null;

    for (let i = history.length - 2; i >= 0; i--) {

        if (
            current.time - history[i].time
            >= MOVEMENT_WINDOW
        ) {

            previous = history[i];

            break;
        }
    }

    if (!previous) {

        return "정지";
    }

    const aspect =
        video.videoWidth / video.videoHeight || 4 / 3;

    const dx =
        -(current.x - previous.x) * aspect;

    const dy =
        current.y - previous.y;

    const distance =
        Math.hypot(dx, dy);

    if (distance < MOVEMENT_THRESHOLD) {

        return "정지";
    }

    if (Math.abs(dx) > Math.abs(dy)) {

        return dx > 0
            ? "오른쪽 이동 →"
            : "왼쪽 이동 ←";
    }

    return dy > 0
        ? "아래 이동 ↓"
        : "위 이동 ↑";
}

// ========================================
// 양손 사이 거리 계산
// ========================================

function updateHandDistance(left, right) {

    const leftCenter =
        calculatePalmCenter(left);

    const rightCenter =
        calculatePalmCenter(right);

    const distance = landmarkDistance(
        leftCenter,
        rightCenter
    );

    handDistance.textContent =
        distance.toFixed(2);
}

// ========================================
// 손별 정보 표시
// ========================================

function updateHandInfo(side, angle, movement) {

    const angleText = angle === null
        ? "-°"
        : angle + "°";

    if (side === "Left") {

        leftHandAngle.textContent = angleText;
        leftMovement.textContent = movement;

    } else {

        rightHandAngle.textContent = angleText;
        rightMovement.textContent = movement;
    }
}

function updateMissingHand(side) {

    if (side === "Left") {

        leftHandAngle.textContent = "-°";
        leftMovement.textContent = "-";

    } else {

        rightHandAngle.textContent = "-°";
        rightMovement.textContent = "-";
    }
}

// ========================================
// 캔버스 좌표 변환
// ========================================

function cameraTransform(point) {

    return {
        x: point.x * outputCanvas.width,
        y: point.y * outputCanvas.height
    };
}

function modelTransform(point) {

    const aspect =
        video.videoWidth / video.videoHeight || 4 / 3;

    const scale = Math.min(
        handCanvas.width / aspect,
        handCanvas.height
    );

    const offsetX =
        (handCanvas.width - aspect * scale) / 2;

    const offsetY =
        (handCanvas.height - scale) / 2;

    return {
        x: offsetX + (1 - point.x) * aspect * scale,
        y: offsetY + point.y * scale
    };
}

// ========================================
// 손 이동 경로 그리기
// ========================================

function drawMovementTrail(side, color) {

    const history = handHistory[side];

    if (history.length < 2) return;

    handCtx.save();

    handCtx.strokeStyle = color;
    handCtx.lineWidth = 2;
    handCtx.globalAlpha = 0.45;

    handCtx.setLineDash([5, 5]);

    handCtx.beginPath();

    history.forEach((point, index) => {

        const p = modelTransform(point);

        if (index === 0) {

            handCtx.moveTo(p.x, p.y);

        } else {

            handCtx.lineTo(p.x, p.y);
        }
    });

    handCtx.stroke();

    handCtx.restore();
}

// ========================================
// 손 관절 및 연결선 출력
// ========================================

function drawSkeleton(
    ctx,
    landmarks,
    transform,
    color,
    lineWidth,
    radius
) {

    const points = landmarks.map(transform);

    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = "round";

    connections.forEach(([start, end]) => {

        ctx.beginPath();

        ctx.moveTo(
            points[start].x,
            points[start].y
        );

        ctx.lineTo(
            points[end].x,
            points[end].y
        );

        ctx.stroke();
    });

    points.forEach(point => {

        ctx.beginPath();

        ctx.arc(
            point.x,
            point.y,
            radius,
            0,
            Math.PI * 2
        );

        ctx.fillStyle = "#f8fafc";
        ctx.fill();

        ctx.strokeStyle = color;
        ctx.lineWidth = 2;

        ctx.stroke();
    });
}

// ========================================
// FPS 계산
// ========================================

function updateFps(now) {

    if (lastFrameTime > 0) {

        const currentFps =
            1000 / (now - lastFrameTime);

        averageFps = averageFps === 0
            ? currentFps
            : averageFps * 0.8 + currentFps * 0.2;

        fpsText.textContent =
            Math.round(averageFps);
    }

    lastFrameTime = now;
}

// ========================================
// 모형 배경 격자
// ========================================

function drawGrid() {

    handCtx.clearRect(
        0, 0,
        handCanvas.width,
        handCanvas.height
    );

    handCtx.strokeStyle = "#1e293b";
    handCtx.lineWidth = 1;

    for (let x = 0; x <= handCanvas.width; x += 30) {

        handCtx.beginPath();

        handCtx.moveTo(x, 0);
        handCtx.lineTo(x, handCanvas.height);

        handCtx.stroke();
    }

    for (let y = 0; y <= handCanvas.height; y += 30) {

        handCtx.beginPath();

        handCtx.moveTo(0, y);
        handCtx.lineTo(handCanvas.width, y);

        handCtx.stroke();
    }
}

// ========================================
// 이벤트 및 초기화
// ========================================

startBtn.addEventListener("click", startCamera);
stopBtn.addEventListener("click", stopCamera);

stopBtn.disabled = true;

resetInfo();
drawGrid();

loadCurrentMotion();
checkBluetoothStatus();

// 2초마다 블루투스 상태 확인
const bluetoothInterval = setInterval(
    checkBluetoothStatus,
    2000
);

window.addEventListener("pagehide", () => {

    stopCamera();

    clearInterval(bluetoothInterval);
});