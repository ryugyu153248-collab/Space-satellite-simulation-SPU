// ============================================================================
//  ahrs_filter.h - Mahony nonlinear complementary filter (9-DOF MARG)
//  Header-only, ไม่พึ่ง Arduino -> ทดสอบบน PC ได้ (firmware/tests)
//
//  Frame convention (right-handed, Z up):
//    X = Roll axis, Y = Pitch axis, Z = Yaw axis
//    วางบอร์ดราบ: accelerometer อ่าน +1 g ที่แกน Z
//    yaw = 0 เมื่อแกน X ชี้ทิศเหนือแม่เหล็ก, yaw บวกเมื่อหมุนทวนเข็ม (มองจากด้านบน)
//    Euler แบบ ZYX:  R = Rz(yaw) * Ry(pitch) * Rx(roll)
// ============================================================================
#pragma once
#include <math.h>

class AhrsFilter {
public:
  float q0 = 1, q1 = 0, q2 = 0, q3 = 0;
  float kp = 2.0f, ki = 0.02f;

  void reset() { q0 = 1; q1 = q2 = q3 = 0; ix = iy = iz = 0; }

  // gx,gy,gz : rad/s    a : any unit (normalised)   m : any unit (normalised)
  void update(float gx, float gy, float gz,
              float ax, float ay, float az,
              float mx, float my, float mz,
              bool useAcc, bool useMag, float dt, float kpScale = 1.0f) {
    if (useAcc) {
      float n = sqrtf(ax * ax + ay * ay + az * az);
      if (n < 1e-6f) useAcc = false; else { ax /= n; ay /= n; az /= n; }
    }
    if (useMag) {
      float n = sqrtf(mx * mx + my * my + mz * mz);
      if (n < 1e-6f) useMag = false; else { mx /= n; my /= n; mz /= n; }
    }
    if (useAcc) {
      float q0q0 = q0 * q0, q0q1 = q0 * q1, q0q2 = q0 * q2, q0q3 = q0 * q3;
      float q1q1 = q1 * q1, q1q2 = q1 * q2, q1q3 = q1 * q3;
      float q2q2 = q2 * q2, q2q3 = q2 * q3, q3q3 = q3 * q3;
      // estimated gravity direction in sensor frame
      float vx = 2.0f * (q1q3 - q0q2);
      float vy = 2.0f * (q0q1 + q2q3);
      float vz = q0q0 - q1q1 - q2q2 + q3q3;
      float ex = ay * vz - az * vy;
      float ey = az * vx - ax * vz;
      float ez = ax * vy - ay * vx;
      if (useMag) {
        // reference direction of earth's magnetic field
        float hx = 2.0f * (mx * (0.5f - q2q2 - q3q3) + my * (q1q2 - q0q3) + mz * (q1q3 + q0q2));
        float hy = 2.0f * (mx * (q1q2 + q0q3) + my * (0.5f - q1q1 - q3q3) + mz * (q2q3 - q0q1));
        float hz = 2.0f * (mx * (q1q3 - q0q2) + my * (q2q3 + q0q1) + mz * (0.5f - q1q1 - q2q2));
        float bx = sqrtf(hx * hx + hy * hy);
        float bz = hz;
        float wx = 2.0f * (bx * (0.5f - q2q2 - q3q3) + bz * (q1q3 - q0q2));
        float wy = 2.0f * (bx * (q1q2 - q0q3) + bz * (q0q1 + q2q3));
        float wz = 2.0f * (bx * (q0q2 + q1q3) + bz * (0.5f - q1q1 - q2q2));
        ex += my * wz - mz * wy;
        ey += mz * wx - mx * wz;
        ez += mx * wy - my * wx;
      }
      if (ki > 0.0f) {
        ix += ki * ex * dt; iy += ki * ey * dt; iz += ki * ez * dt;
        gx += ix; gy += iy; gz += iz;
      }
      float k = kp * kpScale;
      gx += k * ex; gy += k * ey; gz += k * ez;
    }
    gx *= 0.5f * dt; gy *= 0.5f * dt; gz *= 0.5f * dt;
    float qa = q0, qb = q1, qc = q2;
    q0 += -qb * gx - qc * gy - q3 * gz;
    q1 += qa * gx + qc * gz - q3 * gy;
    q2 += qa * gy - qb * gz + q3 * gx;
    q3 += qa * gz + qb * gy - qc * gx;
    float n = sqrtf(q0 * q0 + q1 * q1 + q2 * q2 + q3 * q3);
    q0 /= n; q1 /= n; q2 /= n; q3 /= n;
  }

  // degrees
  void euler(float& roll, float& pitch, float& yaw) const {
    const float R2D = 57.29577951308232f;
    roll  = atan2f(2.0f * (q0 * q1 + q2 * q3), 1.0f - 2.0f * (q1 * q1 + q2 * q2)) * R2D;
    float s = 2.0f * (q0 * q2 - q3 * q1);
    if (s > 1) s = 1;
    if (s < -1) s = -1;
    pitch = asinf(s) * R2D;
    yaw   = atan2f(2.0f * (q0 * q3 + q1 * q2), 1.0f - 2.0f * (q2 * q2 + q3 * q3)) * R2D;
  }

private:
  float ix = 0, iy = 0, iz = 0;
};
