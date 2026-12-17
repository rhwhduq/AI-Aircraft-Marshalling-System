package com.example.demo.service;

import com.example.demo.model.MotionType;
import org.springframework.stereotype.Service;

import java.util.Map;

@Service
public class MotionService {

    private final BluetoothService bluetoothService;

    // 현재 웹에서 선택된 모션
    private MotionType currentMotion = MotionType.IDLE;

    // 마지막으로 전송에 성공한 모션
    private MotionType lastSentMotion = null;

    public MotionService(BluetoothService bluetoothService) {

        this.bluetoothService = bluetoothService;
    }

    // 새로운 수신호 처리
    public synchronized Map<String, Object> processMotion(
            MotionType newMotion
    ) {

        boolean changed = currentMotion != newMotion;

        if (changed) {

            currentMotion = newMotion;

            System.out.println(
                    "모션 변경: " + newMotion.name()
            );
        }

        boolean transmitted = false;

        // 블루투스 연결 상태에서만 명령 전송
        if (bluetoothService.isConnected()) {

            // 동일한 명령 중복 전송 방지
            if (lastSentMotion != newMotion) {

                transmitted = bluetoothService.sendCommand(
                        newMotion.name()
                );

                if (transmitted) {

                    lastSentMotion = newMotion;
                }
            }
        }

        return Map.of(
                "motion", currentMotion.name(),
                "description", currentMotion.getDescription(),
                "changed", changed,
                "transmitted", transmitted,
                "bluetoothConnected",
                bluetoothService.isConnected()
        );
    }

    // 현재 모션 상태 조회
    public synchronized Map<String, Object> getCurrentMotion() {

        return Map.of(
                "motion", currentMotion.name(),
                "description", currentMotion.getDescription(),
                "lastSentMotion",
                lastSentMotion == null
                        ? "NONE"
                        : lastSentMotion.name(),
                "bluetoothConnected",
                bluetoothService.isConnected()
        );
    }

    // 현재 모션 초기화
    public synchronized Map<String, Object> resetMotion() {

        return processMotion(MotionType.IDLE);
    }

    // 블루투스 재연결 시 상태 초기화
    public synchronized void resetTransmission() {

        currentMotion = MotionType.IDLE;
        lastSentMotion = null;
    }
}