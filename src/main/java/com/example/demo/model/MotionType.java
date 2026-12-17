package com.example.demo.model;

public enum MotionType {

    IDLE("대기 중"),
    ALIGN("정렬"),
    EMERGENCY_STOP("비상 정지"),
    TURN_LEFT("좌회전"),
    TURN_RIGHT("우회전");

    private final String description;

    MotionType(String description) {
        this.description = description;
    }

    public String getDescription() {
        return description;
    }
}