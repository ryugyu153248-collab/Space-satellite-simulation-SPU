// ============================================================================
//  mpu9250.h - MPU9250 (accel+gyro) + AK8963 (magnetometer via I2C bypass)
//  ใช้เพียง Wire library ตามข้อกำหนด
//  Output: accel [g], gyro [deg/s], mag [uT] ในกรอบแกนเดียวกับ accel/gyro
// ============================================================================
#pragma once
#include <Arduino.h>
#include <Wire.h>

struct ImuSample {
  float ax, ay, az;   // g
  float gx, gy, gz;   // deg/s
  float mx, my, mz;   // uT (aligned to accel frame)
  bool  magFresh;     // true = ค่า mag ใหม่ในรอบนี้
};

class MPU9250 {
public:
  bool    ok = false;
  bool    magOk = false;
  uint8_t whoami = 0;

  bool begin(TwoWire& w = Wire) {
    wire = &w;
    ok = false; magOk = false;
    addr = 0x68;
    if (!readRegs(addr, 0x75, &whoami, 1)) { addr = 0x69; if (!readRegs(addr, 0x75, &whoami, 1)) return false; }
    if (whoami == 0x00 || whoami == 0xFF) return false;      // 0x71 = MPU9250, 0x73 = MPU9255, clone อื่น ๆ ยอมรับ
    writeReg(addr, 0x6B, 0x80); delay(100);                  // reset
    writeReg(addr, 0x6B, 0x01); delay(50);                   // clock = PLL
    writeReg(addr, 0x1A, 0x03);                              // gyro DLPF 41 Hz
    writeReg(addr, 0x19, 0x04);                              // sample rate 200 Hz
    writeReg(addr, 0x1B, 0x08);                              // gyro  +-500 dps
    writeReg(addr, 0x1C, 0x00);                              // accel +-2 g
    writeReg(addr, 0x1D, 0x03);                              // accel DLPF 44 Hz
    writeReg(addr, 0x6A, 0x00);                              // I2C master off
    writeReg(addr, 0x37, 0x02);                              // bypass -> เข้าถึง AK8963 ตรง ๆ
    delay(10);

    uint8_t wia = 0;
    if (readRegs(0x0C, 0x00, &wia, 1) && wia == 0x48) {
      writeReg(0x0C, 0x0A, 0x00); delay(10);
      writeReg(0x0C, 0x0A, 0x0F); delay(10);                 // Fuse ROM access
      uint8_t asa[3];
      if (readRegs(0x0C, 0x10, asa, 3)) {
        for (int i = 0; i < 3; i++) magAdj[i] = ((float)asa[i] - 128.0f) / 256.0f + 1.0f;
      }
      writeReg(0x0C, 0x0A, 0x00); delay(10);
      writeReg(0x0C, 0x0A, 0x16); delay(10);                 // 16-bit, 100 Hz continuous
      magOk = true;
    }
    ok = true;
    return true;
  }

  bool read(ImuSample& s) {
    uint8_t b[14];
    if (!readRegs(addr, 0x3B, b, 14)) return false;
    auto i16 = [&](int i) { return (int16_t)((b[i] << 8) | b[i + 1]); };
    s.ax = i16(0) / 16384.0f;  s.ay = i16(2) / 16384.0f;  s.az = i16(4) / 16384.0f;
    s.gx = i16(8) / 65.5f;     s.gy = i16(10) / 65.5f;    s.gz = i16(12) / 65.5f;
    s.magFresh = false;
    if (magOk) {
      uint8_t m[8];                                          // ST1, HXL..HZH, ST2
      if (readRegs(0x0C, 0x02, m, 8) && (m[0] & 0x01) && !(m[7] & 0x08)) {
        int16_t rx = (int16_t)((m[2] << 8) | m[1]);
        int16_t ry = (int16_t)((m[4] << 8) | m[3]);
        int16_t rz = (int16_t)((m[6] << 8) | m[5]);
        const float k = 0.15f;                               // uT/LSB @16-bit
        float fx = rx * k * magAdj[0], fy = ry * k * magAdj[1], fz = rz * k * magAdj[2];
        // AK8963 -> accel/gyro frame:  (x,y,z) = (my, mx, -mz)
        lastMx = fy; lastMy = fx; lastMz = -fz;
        s.magFresh = true;
      }
    }
    s.mx = lastMx; s.my = lastMy; s.mz = lastMz;
    return true;
  }

private:
  TwoWire* wire = &Wire;
  uint8_t  addr = 0x68;
  float    magAdj[3] = {1, 1, 1};
  float    lastMx = 0, lastMy = 0, lastMz = 0;

  bool writeReg(uint8_t a, uint8_t reg, uint8_t val) {
    wire->beginTransmission(a); wire->write(reg); wire->write(val);
    return wire->endTransmission() == 0;
  }
  bool readRegs(uint8_t a, uint8_t reg, uint8_t* buf, uint8_t n) {
    wire->beginTransmission(a); wire->write(reg);
    if (wire->endTransmission(false) != 0) return false;
    if (wire->requestFrom((int)a, (int)n) != (int)n) return false;
    for (uint8_t i = 0; i < n; i++) buf[i] = wire->read();
    return true;
  }
};
