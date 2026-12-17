package com.example.demo.service;

import com.fazecast.jSerialComm.SerialPort;
import jakarta.annotation.PreDestroy;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.List;

@Service
public class BluetoothService {

    private SerialPort serialPort;

    // 사용 가능한 COM 포트 조회
    public List<String> getAvailablePorts() {

        return Arrays.stream(SerialPort.getCommPorts())
                .map(SerialPort::getSystemPortName)
                .toList();
    }

    // 블루투스 연결
    public synchronized boolean connect(String portName) {

        disconnect();

        serialPort = SerialPort.getCommPort(portName);

        serialPort.setComPortParameters(
                9600,
                8,
                SerialPort.ONE_STOP_BIT,
                SerialPort.NO_PARITY
        );

        serialPort.setFlowControl(
                SerialPort.FLOW_CONTROL_DISABLED
        );

        serialPort.setComPortTimeouts(
                SerialPort.TIMEOUT_NONBLOCKING,
                0,
                0
        );

        boolean connected = serialPort.openPort();

        if (!connected) {

            serialPort = null;

            System.out.println("블루투스 연결 실패");

            return false;
        }

        System.out.println(
                "블루투스 연결 완료: " + portName
        );

        return true;
    }

    // 블루투스 연결 상태 확인
    public synchronized boolean isConnected() {

        return serialPort != null
                && serialPort.isOpen();
    }

    // 현재 연결된 포트
    public synchronized String getConnectedPort() {

        if (!isConnected()) {
            return "";
        }

        return serialPort.getSystemPortName();
    }

    // 아두이노에 명령 전송
    public synchronized boolean sendCommand(String command) {

        if (!isConnected()) {

            System.out.println(
                    "블루투스 미연결: " + command
            );

            return false;
        }

        String message = command + "\n";

        byte[] data = message.getBytes(
                StandardCharsets.UTF_8
        );

        int writtenBytes = serialPort.writeBytes(
                data,
                data.length
        );

        boolean success = writtenBytes == data.length;

        if (success) {

            System.out.println(
                    "아두이노 명령 전송: " + command
            );

        } else {

            System.out.println(
                    "명령 전송 실패: " + command
            );
        }

        return success;
    }

    // 블루투스 연결 해제
    public synchronized void disconnect() {

        if (serialPort != null) {

            if (serialPort.isOpen()) {

                serialPort.closePort();
            }

            serialPort = null;

            System.out.println("블루투스 연결 해제");
        }
    }

    // 서버 종료 시 연결 해제
    @PreDestroy
    public void shutdown() {

        disconnect();
    }
}