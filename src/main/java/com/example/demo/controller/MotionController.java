package com.example.demo.controller;

import com.example.demo.model.MotionType;
import com.example.demo.service.MotionService;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Locale;
import java.util.Map;

@RestController
@RequestMapping("/api/motion")
public class MotionController {

    private final MotionService motionService;

    public MotionController(MotionService motionService) {

        this.motionService = motionService;
    }

    // 수신호 명령 전달
    @PostMapping
    public ResponseEntity<Map<String, Object>> receiveMotion(
            @RequestBody MotionRequest request
    ) {

        if (request.motion() == null
                || request.motion().isBlank()) {

            return ResponseEntity.badRequest().body(
                    Map.of(
                            "success", false,
                            "message", "모션 값이 없습니다."
                    )
            );
        }

        try {

            MotionType motion = MotionType.valueOf(
                    request.motion()
                            .trim()
                            .toUpperCase(Locale.ROOT)
            );

            return ResponseEntity.ok(
                    motionService.processMotion(motion)
            );

        } catch (IllegalArgumentException e) {

            return ResponseEntity.badRequest().body(
                    Map.of(
                            "success", false,
                            "message", "지원하지 않는 수신호입니다."
                    )
            );
        }
    }

    // 현재 실행 명령 조회
    @GetMapping
    public Map<String, Object> getCurrentMotion() {

        return motionService.getCurrentMotion();
    }

    // 모션 초기화
    @PostMapping("/reset")
    public Map<String, Object> resetMotion() {

        return motionService.resetMotion();
    }

    // JavaScript 요청 데이터
    public record MotionRequest(String motion) {
    }
}