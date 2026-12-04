// ============================================================================
//  config.h  -  Hardware pin map & default parameters (ESP32 DevKit V1)
//  แก้ไขค่าที่นี่ถ้าต่อสายต่างจาก docs/wiring_diagram
// ============================================================================
#pragma once

#define FW_VERSION      "1.0.0"
#define DEVICE_NAME     "ESP32-ADCS-MAIN"
#define PROTOCOL_VER    1

// ---- Serial ----------------------------------------------------------------
#define SERIAL_BAUD         115200
#define SERIAL_TX_BUFFER    2048     // กันไม่ให้ Serial.write บล็อกลูป IMU
#define LINE_BUF_SIZE       512      // ความยาวสูงสุดของ 1 บรรทัดคำสั่ง

// ---- Servo pins (MG996R signal wire) --------------------------------------
#define PIN_SERVO_ROLL      25       // Servo 1 = Roll  (X axis)
#define PIN_SERVO_PITCH     26       // Servo 2 = Pitch (Y axis)
#define PIN_SERVO_YAW       27       // Servo 3 = Yaw   (Z axis)

// ---- I2C (MPU9250) ---------------------------------------------------------
#define PIN_I2C_SDA         21
#define PIN_I2C_SCL         22
#define I2C_CLOCK_HZ        400000

// ---- Timing ----------------------------------------------------------------
#define LOOP_HZ             100      // IMU filter + servo motion update rate
#define DEFAULT_STREAM_HZ   20       // Telemetry rate (0 = off)
#define MAX_STREAM_HZ       50
#define COMM_TIMEOUT_MS     3000     // ไม่มีข้อความจาก PC เกินนี้ -> หยุดนิ่ง (hold)

// ---- Servo defaults (ปลอดภัยไว้ก่อน ต้อง Calibrate + Confirm จึงจะ ARM ได้) --
#define DEF_DIR             1.0f     // +1 / -1
#define DEF_OFFSET_DEG      90.0f    // มุมของ Servo (0..180) ที่ตรงกับ Attitude = 0
#define DEF_MIN_US          600.0f   // พัลส์ที่มุม Servo 0 องศา
#define DEF_MAX_US          2400.0f  // พัลส์ที่มุม Servo 180 องศา
#define DEF_LIM_MIN         -90.0f   // ขอบเขต Attitude (องศา)
#define DEF_LIM_MAX         90.0f
#define DEF_MAX_SPEED       40.0f    // deg/s
#define DEF_MAX_ACCEL       120.0f   // deg/s^2  (ลดการกระชาก)
#define SERVO_PWM_MIN_US    500      // ขอบเขตสูงสุดของ ESP32Servo
#define SERVO_PWM_MAX_US    2500
#define SERVO_DEG_MIN       0.0f     // ขับได้ถึงปลายสุดของ servo (±90° จากกลาง) — ต้อง Calibrate pulse ให้ 0°/180° ตรงปลายจริงก่อน
#define SERVO_DEG_MAX       180.0f

// ---- Sensor fusion ---------------------------------------------------------
#define AHRS_KP             2.0f     // Mahony proportional gain
#define AHRS_KI             0.02f
#define AHRS_BOOST_MS       2000     // เร่ง gain ช่วงเริ่มต้นให้ลู่เข้าเร็ว
#define ACC_VALID_MIN_G     0.8f     // ใช้ Accelerometer เฉพาะเมื่อ |a| ใกล้ 1 g
#define ACC_VALID_MAX_G     1.2f
#define MAG_VALID_TOL       0.25f    // ตัด Magnetometer ถ้าขนาดเปลี่ยน > 25% (โลหะ/แม่เหล็กรบกวน)
#define GYRO_CAL_SAMPLES    400
#define MAG_CAL_MS          20000
