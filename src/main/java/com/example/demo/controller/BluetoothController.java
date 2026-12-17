package com.example.demo.controller;

import com.example.demo.service.BluetoothService;
import com.example.demo.service.MotionService;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/bluetooth")
public class BluetoothController {

    private final BluetoothService bluetoothService;
    private final MotionService motionService;

    public BluetoothController(
            BluetoothService bluetoothService,
            MotionService motionService
    ) {

        this.bluetoothService = bluetoothService;
        this.motionService = motionService;
    }

    // 사용 가능한 COM 포트 목록
    @GetMapping("/ports")
    public List<String> getPorts() {

        return bluetoothService.getAvailablePorts();
    }

    // 블루투스 연결
    @PostMapping("/connect")
    public ResponseEntity<Map<String, Object>> connect(
            @RequestBody BluetoothRequest request
    ) {

        if (request.port() == null
                || request.port().isBlank()) {

            return ResponseEntity.badRequest().body(
                    Map.of(
                            "connected", false,
                            "message", "포트를 선택해주세요."
                    )
            );
        }

        if (!bluetoothService.getAvailablePorts()
                .contains(request.port())) {

            return ResponseEntity.badRequest().body(
                    Map.of(
                            "connected", false,
                            "message", "사용할 수 없는 포트입니다."
                    )
            );
        }

        motionService.resetMotion();

        boolean connected = bluetoothService.connect(
                request.port()
        );

        motionService.resetTransmission();

        if (connected) {

            motionService.resetMotion();
        }

        return ResponseEntity.ok(
                Map.of(
                        "connected", connected,
                        "port", bluetoothService.getConnectedPort(),
                        "message", connected
                                ? "블루투스 연결 성공"
                                : "블루투스 연결 실패"
                )
        );
    }

    // 블루투스 연결 해제
    @PostMapping("/disconnect")
    public Map<String, Object> disconnect() {

        motionService.resetMotion();

        bluetoothService.disconnect();

        motionService.resetTransmission();

        return Map.of(
                "connected", false,
                "message", "블루투스 연결 해제"
        );
    }

    // 블루투스 연결 상태 조회
    @GetMapping("/status")
    public Map<String, Object> getStatus() {

        return Map.of(
                "connected", bluetoothService.isConnected(),
                "port", bluetoothService.getConnectedPort()
        );
    }

    public record BluetoothRequest(String port) {
    }
}