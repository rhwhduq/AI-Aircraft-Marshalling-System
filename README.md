# AI Aircraft Marshalling System

AI 기반 실시간 항공기 유도 수신호 인식 및 제어 시스템

## 1. 프로젝트 개요

- 소속: 인덕대학교
- 과목: 스마트 임베디드 시스템
- 개발 연도: 2026년
- 개발 형태: 팀 프로젝트
- 담당 역할: 웹 시스템 개발 및 하드웨어 연동

## 2. 기획 배경

다양한 산업 분야에서 신호 전달 방식이 디지털화되고
있지만, 공항의 항공기 지상 유도 과정에서는 여전히
사람이 직접 수신호를 전달하는 방식이 사용되고 있습니다.

이에 AI 영상 인식 기술과 임베디드 시스템을 결합하여
수신호 전달 과정의 자동화 가능성을 확인하기 위한
교육용 프로토타입을 개발하였습니다.

## 3. 기술 스택

### Backend
- Java 21
- Spring Boot
- Gradle
- jSerialComm

### Frontend
- HTML5
- CSS3
- JavaScript
- Thymeleaf
- MediaPipe Hand Landmarker

### Embedded
- Arduino Mega2560
- C/C++
- 28BYJ-48 Stepper Motor
- ULN2003 Motor Driver
- 8×8 LED Dot Matrix
- HC-06 Bluetooth Module

### Development Tools
- IntelliJ IDEA
- Arduino IDE
- Git
- GitHub

## 4. 주요 기능

- 웹캠 기반 실시간 양손 인식
- 최대 42개 손 특징점 추출
- 네 가지 수신호 분류
- 0.7초 동작 유지 기반 명령 확정
- 중복 명령 전송 방지
- 실시간 웹 대시보드
- 시리얼 통신 기반 하드웨어 제어
- 양팔 스텝모터 독립 제어
- 도트 매트릭스 상태 표시
- 새로운 명령 수신 전까지 기존 동작 유지

## 5. 수신호 종류

| 명령 | 동작 | 도트 매트릭스 |
|---|---|---|
| ALIGN | 정렬 | II |
| TURN_LEFT | 좌회전 | ← |
| TURN_RIGHT | 우회전 | → |
| EMERGENCY_STOP | 비상 정지 수신호 | X |

## 6. 시스템 구성

사용자 수신호
→ 웹캠
→ MediaPipe 특징점 추출
→ JavaScript 수신호 분류
→ Spring Boot 서버
→ Serial Communication
→ Arduino Mega2560
→ Stepper Motor / Dot Matrix

## 7. 프로젝트 구조

    AI-Aircraft-Marshalling-System/
    ├── arduino/
    │   └── timeplay/
    │       └── timeplay.ino
    ├── src/
    │   └── main/
    │       ├── java/
    │       │   └── com.example.demo/
    │       │       ├── controller/
    │       │       ├── model/
    │       │       └── service/
    │       └── resources/
    │           ├── static/
    │           ├── templates/
    │           └── application.properties
    ├── build.gradle
    ├── settings.gradle
    └── README.md

## 8. 트러블 슈팅

### 수신호 인식 불안정

- 팔 전체 인식 방식에서 양손 특징점 기반 인식으로 변경
- 0.7초 동작 유지 조건을 적용하여 오인식 방지

### 중복 명령 전송

- 현재 수행 중인 동작과 새로운 인식 결과 비교
- 동일한 명령의 반복 전송 방지

### 하드웨어 동시 제어

- delay 함수 대신 micros 함수 활용
- 논블로킹 방식의 모터 및 도트 매트릭스 제어

### 블루투스 연결 제한

- 개발용 PC의 블루투스 기능 부재
- USB 시리얼 통신을 적용하여 통합 테스트 진행
- USB 및 블루투스 통신을 지원하도록 설계

## 9. 실행 방법

1. Arduino IDE에서 timeplay.ino 실행
2. Arduino Mega2560에 펌웨어 업로드
3. 아두이노와 PC 연결
4. Spring Boot 애플리케이션 실행
5. 브라우저에서 localhost:8080 접속
6. 시리얼 포트 연결
7. 웹캠 실행 및 수신호 인식

## 10. 프로젝트 시연

[YouTube 시연 영상](https://youtu.be/NFcrvNmtpxY)

## 11. 향후 개선 사항

- 블루투스 무선 통신 검증
- 인터럽트 기반 물리적 비상 정지 기능 구현
- 스텝모터 원점 감지 기능 추가
- 수신호 인식 정확도 및 응답 속도 측정
- 다양한 항공기 유도 수신호 추가

## 12. 프로젝트 성과

AI 영상 인식, 웹 서버, 임베디드 시스템을 연동하여
사용자의 수신호를 실제 하드웨어 동작으로 변환하는
통합 시스템을 구현하였습니다.

본 프로젝트는 실제 항공기 운용을 위한 장비가 아닌
교육 및 기술 검증 목적의 프로토타입입니다.