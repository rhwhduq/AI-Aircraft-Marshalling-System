// ========================================
// 핀 설정
// ========================================

const byte leftPins[4] = {22, 24, 26, 28};
const byte rightPins[4] = {30, 32, 34, 36};

const byte rowPins[8] = {
  38, 39, 40, 41, 42, 43, 44, 45
};

const byte colPins[8] = {
  46, 47, 48, 49, 50, 51, 52, 53
};

// ========================================
// 스텝모터 설정
// ========================================

const byte stepSequence[8][4] = {
  {1, 0, 0, 0},
  {1, 1, 0, 0},
  {0, 1, 0, 0},
  {0, 1, 1, 0},
  {0, 0, 1, 0},
  {0, 0, 1, 1},
  {0, 0, 0, 1},
  {1, 0, 0, 1}
};

const int STEPS_PER_REV = 4096;
const unsigned long MOTOR_INTERVAL = 2500;

int leftPosition = 0;
int rightPosition = 0;

int leftTarget = 0;
int rightTarget = 0;

int leftPhase = 0;
int rightPhase = 0;

unsigned long lastMotorTime = 0;

int angleToSteps(int angle) {
  return (long)angle * STEPS_PER_REV / 360;
}

// ========================================
// 동작 상태
// ========================================

enum Motion {
  IDLE,
  ALIGN,
  EMERGENCY_STOP,
  TURN_LEFT,
  TURN_RIGHT
};

Motion currentMotion = IDLE;

bool swingUp = true;

// ========================================
// 도트 매트릭스 패턴
// ========================================

// 대기
const byte patternIdle[8] = {
  B00000000,
  B00000000,
  B00000000,
  B00000000,
  B00000000,
  B00000000,
  B00000000,
  B00000000
};

// 정렬 II
const byte patternAlign[8] = {
  B00100100,
  B00100100,
  B00100100,
  B00100100,
  B00100100,
  B00100100,
  B00100100,
  B00100100
};

// 비상 정지 X
const byte patternStop[8] = {
  B10000001,
  B01000010,
  B00100100,
  B00011000,
  B00011000,
  B00100100,
  B01000010,
  B10000001
};

// 좌회전
const byte patternLeft[8] = {
  B00010000,
  B00110000,
  B01100000,
  B11111111,
  B11111111,
  B01100000,
  B00110000,
  B00010000
};

// 우회전
const byte patternRight[8] = {
  B00001000,
  B00001100,
  B00000110,
  B11111111,
  B11111111,
  B00000110,
  B00001100,
  B00001000
};

const byte* currentPattern = patternIdle;

byte currentRow = 0;
byte currentCol = 0;

unsigned long lastDotTime = 0;
const unsigned long DOT_INTERVAL = 100;

// ========================================
// 통신 버퍼
// ========================================

String usbBuffer = "";
String bluetoothBuffer = "";

// ========================================
// 초기 설정
// ========================================

void setup() {

  // USB 및 블루투스 통신
  Serial.begin(9600);
  Serial1.begin(9600);

  usbBuffer.reserve(32);
  bluetoothBuffer.reserve(32);

  // 스텝모터 초기화
  for (int i = 0; i < 4; i++) {

    pinMode(leftPins[i], OUTPUT);
    pinMode(rightPins[i], OUTPUT);

    digitalWrite(
      leftPins[i],
      stepSequence[leftPhase][i]
    );

    digitalWrite(
      rightPins[i],
      stepSequence[rightPhase][i]
    );
  }

  // 도트 매트릭스 초기화
  for (int i = 0; i < 8; i++) {

    digitalWrite(rowPins[i], LOW);
    digitalWrite(colPins[i], HIGH);

    pinMode(rowPins[i], OUTPUT);
    pinMode(colPins[i], OUTPUT);
  }

  Serial.println("SYSTEM READY");
  Serial1.println("SYSTEM READY");
}

// ========================================
// 메인 반복
// ========================================

void loop() {

  readCommand(Serial, usbBuffer);
  readCommand(Serial1, bluetoothBuffer);

  updateMotion();
  updateMotors();
  updateDotMatrix();
}

// ========================================
// USB / 블루투스 명령 수신
// ========================================

void readCommand(Stream &port, String &buffer) {

  while (port.available()) {

    char data = port.read();

    if (data == '\n') {

      buffer.trim();

      if (buffer.length() > 0) {

        if (processCommand(buffer)) {
          port.print("ACK: ");
        } else {
          port.print("ERROR: ");
        }

        port.println(buffer);
      }

      buffer = "";
    }

    else if (data != '\r') {

      if (buffer.length() < 32) {
        buffer += data;
      }
    }
  }
}

// ========================================
// 명령 처리
// ========================================

bool processCommand(String command) {

  Motion nextMotion;

  if (command == "IDLE") {
    nextMotion = IDLE;
  }

  else if (command == "ALIGN") {
    nextMotion = ALIGN;
  }

  else if (command == "EMERGENCY_STOP") {
    nextMotion = EMERGENCY_STOP;
  }

  else if (command == "TURN_LEFT") {
    nextMotion = TURN_LEFT;
  }

  else if (command == "TURN_RIGHT") {
    nextMotion = TURN_RIGHT;
  }

  else {
    return false;
  }

  // 동일한 명령이면 기존 동작 유지
  if (currentMotion == nextMotion) {
    return true;
  }

  currentMotion = nextMotion;
  swingUp = true;

  switch (currentMotion) {

    // 대기
    case IDLE:

      leftTarget = angleToSteps(0);
      rightTarget = angleToSteps(0);
      currentPattern = patternIdle;

      break;

    // 정렬
    case ALIGN:

      leftTarget = angleToSteps(180);
      rightTarget = angleToSteps(180);
      currentPattern = patternAlign;

      break;

    // 비상 정지 수신호
    case EMERGENCY_STOP:

      leftTarget = angleToSteps(135);
      rightTarget = angleToSteps(135);
      currentPattern = patternStop;

      break;

    // 좌회전
    case TURN_LEFT:

      leftTarget = angleToSteps(45);
      rightTarget = angleToSteps(180);
      currentPattern = patternLeft;

      break;

    // 우회전
    case TURN_RIGHT:

      leftTarget = angleToSteps(180);
      rightTarget = angleToSteps(45);
      currentPattern = patternRight;

      break;
  }

  return true;
}

// ========================================
// 좌회전 / 우회전 반복 동작
// ========================================

void updateMotion() {

  if (currentMotion == TURN_LEFT) {

    if (leftPosition == leftTarget) {

      if (swingUp) {
        leftTarget = angleToSteps(135);
      } else {
        leftTarget = angleToSteps(45);
      }

      swingUp = !swingUp;
    }
  }

  else if (currentMotion == TURN_RIGHT) {

    if (rightPosition == rightTarget) {

      if (swingUp) {
        rightTarget = angleToSteps(135);
      } else {
        rightTarget = angleToSteps(45);
      }

      swingUp = !swingUp;
    }
  }
}

// ========================================
// 스텝모터 제어
// ========================================

void updateMotors() {

  unsigned long now = micros();

  if (now - lastMotorTime < MOTOR_INTERVAL) {
    return;
  }

  lastMotorTime = now;

  moveMotor(
    leftPins,
    leftPosition,
    leftTarget,
    leftPhase,
    1
  );

  moveMotor(
    rightPins,
    rightPosition,
    rightTarget,
    rightPhase,
    -1
  );
}

void moveMotor(
  const byte pins[],
  int &position,
  int target,
  int &phase,
  int motorDirection
) {

  // 목표 각도에 도달하면 위치 유지
  if (position == target) {
    return;
  }

  int direction;

  if (target > position) {
    direction = 1;
  } else {
    direction = -1;
  }

  phase = (
    phase + direction * motorDirection + 8
  ) % 8;

  for (int i = 0; i < 4; i++) {

    digitalWrite(
      pins[i],
      stepSequence[phase][i]
    );
  }

  position += direction;
}

// ========================================
// 도트 매트릭스 출력
// ========================================

void updateDotMatrix() {

  unsigned long now = micros();

  if (now - lastDotTime < DOT_INTERVAL) {
    return;
  }

  lastDotTime = now;

  // 기존 LED 끄기
  digitalWrite(rowPins[currentRow], LOW);
  digitalWrite(colPins[currentCol], HIGH);

  // 다음 LED 선택
  currentCol++;

  if (currentCol >= 8) {

    currentCol = 0;
    currentRow++;
  }

  if (currentRow >= 8) {
    currentRow = 0;
  }

  // 패턴에 해당하는 LED만 점등
  if (
    currentPattern[currentRow]
    & (0x80 >> currentCol)
  ) {

    digitalWrite(colPins[currentCol], LOW);
    digitalWrite(rowPins[currentRow], HIGH);
  }
}