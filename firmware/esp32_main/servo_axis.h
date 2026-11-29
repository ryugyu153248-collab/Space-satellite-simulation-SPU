// ============================================================================
//  servo_axis.h - 1 แกน Servo: แปลง Attitude(deg) -> ตำแหน่ง Servo + จำกัดความเร็ว/ความเร่ง
//
//   servo_deg = offset + dir * attitude_deg           (ห้ามสมมติ servo = attitude)
//   pulse_us  = min_us + servo_deg/180 * (max_us - min_us)
//   attitude ถูกจำกัดด้วย [lim_min, lim_max] และ servo_deg ถูกจำกัดด้วย [5, 175]
// ============================================================================
#pragma once
#include <Arduino.h>
#include <ESP32Servo.h>
#include "config.h"

struct AxisCfg {
  float dir;      // +1 / -1
  float offset;   // servo deg at attitude 0
  float minUs;    // pulse @ 0 deg
  float maxUs;    // pulse @ 180 deg
  float limMin;   // attitude limit (deg)
  float limMax;
};

static inline float clampf(float v, float lo, float hi) { return v < lo ? lo : (v > hi ? hi : v); }

class ServoAxis {
public:
  float pos = 0;       // attitude ที่สั่งอยู่ตอนนี้ (หลัง slew limit)
  float vel = 0;       // deg/s
  float target = 0;
  bool  attached = false;
  bool  bypassLimits = false;  // ใช้เฉพาะ SERVO_TEST

  void init(int p, AxisCfg* c) { pin = p; cfg = c; }

  void attach() {
    if (attached) return;
    servo.setPeriodHertz(50);
    servo.attach(pin, SERVO_PWM_MIN_US, SERVO_PWM_MAX_US);
    pos = 0; vel = 0; target = 0; bypassLimits = false;
    attached = true;
    writeOut();
  }
  void detach() {
    if (!attached) return;
    servo.detach();
    attached = false; vel = 0;
  }
  void hold() { target = pos; vel = 0; }

  void setTarget(float att) {
    bypassLimits = false;
    target = clampf(att, cfg->limMin, cfg->limMax);
  }
  // ใช้ตอน Calibrate: สั่งมุม Servo ตรง ๆ (จำกัด 10..170)
  void setTargetServoDeg(float sd) {
    bypassLimits = true;
    sd = clampf(sd, 10.0f, 170.0f);
    target = (sd - cfg->offset) / cfg->dir;
  }

  // ขั้นตอนเคลื่อนที่: trapezoidal-like (จำกัด v และ a, เบรกตามระยะ)
  void update(float dt, float vmax, float amax) {
    if (!attached) return;
    float d = target - pos;
    float vDes = sqrtf(2.0f * amax * fabsf(d));
    if (vDes > vmax) vDes = vmax;
    if (d < 0) vDes = -vDes;
    float dv = clampf(vDes - vel, -amax * dt, amax * dt);
    vel += dv;
    pos += vel * dt;
    if (fabsf(target - pos) < 0.05f && fabsf(vel) < 2.0f) { pos = target; vel = 0; }
    writeOut();
  }

  float servoDeg() const { return clampf(cfg->offset + cfg->dir * pos, SERVO_DEG_MIN, SERVO_DEG_MAX); }

private:
  int pin = -1;
  AxisCfg* cfg = nullptr;
  Servo servo;

  void writeOut() {
    float sd = servoDeg();
    float us = cfg->minUs + (sd / 180.0f) * (cfg->maxUs - cfg->minUs);
    servo.writeMicroseconds((int)(us + 0.5f));
  }
};
