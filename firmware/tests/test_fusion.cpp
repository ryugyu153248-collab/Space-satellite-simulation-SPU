// Host-side test for ahrs_filter.h :  g++ -O2 -I../esp32_main test_fusion.cpp -o test_fusion && ./test_fusion
// สร้างค่า sensor สังเคราะห์จากมุมจริงที่รู้ แล้วตรวจว่า filter ลู่เข้ามุมเดิม (และ convention ถูกต้อง)
#include <cstdio>
#include <cmath>
#include "ahrs_filter.h"
static const double D2R = M_PI / 180.0;

// R = Rz(yaw) Ry(pitch) Rx(roll)  (sensor -> earth).  sensor-frame vector = R^T * earth vector
static void sensorVec(double r, double p, double y, const double e[3], double out[3]) {
  double cr = cos(r), sr = sin(r), cp = cos(p), sp = sin(p), cy = cos(y), sy = sin(y);
  double R[3][3] = {{cy * cp, cy * sp * sr - sy * cr, cy * sp * cr + sy * sr},
                    {sy * cp, sy * sp * sr + cy * cr, sy * sp * cr - cy * sr},
                    {-sp, cp * sr, cp * cr}};
  for (int i = 0; i < 3; i++) out[i] = R[0][i] * e[0] + R[1][i] * e[1] + R[2][i] * e[2];
}

static int fails = 0;
static void check(const char* name, double got, double want, double tol) {
  bool ok = fabs(got - want) <= tol;
  printf("%-28s got %8.3f want %8.3f %s\n", name, got, want, ok ? "OK" : "FAIL");
  if (!ok) fails++;
}

static void runCase(double rd, double pd, double yd) {
  AhrsFilter f;
  const double up[3] = {0, 0, 1};
  const double north[3] = {cos(60 * D2R), 0, -sin(60 * D2R)};   // inclination 60 deg (ทิศเหนือ +X, ลง -Z)
  double a[3], m[3];
  sensorVec(rd * D2R, pd * D2R, yd * D2R, up, a);
  sensorVec(rd * D2R, pd * D2R, yd * D2R, north, m);
  for (int i = 0; i < 1000; i++) f.update(0, 0, 0, a[0], a[1], a[2], m[0] * 45, m[1] * 45, m[2] * 45, true, true, 0.01f, i < 200 ? 10.0f : 1.0f);
  float r, p, y; f.euler(r, p, y);
  char n[64];
  snprintf(n, sizeof n, "roll  (%g,%g,%g)", rd, pd, yd); check(n, r, rd, 0.5);
  snprintf(n, sizeof n, "pitch (%g,%g,%g)", rd, pd, yd); check(n, p, pd, 0.5);
  snprintf(n, sizeof n, "yaw   (%g,%g,%g)", rd, pd, yd); check(n, y, yd, 0.5);
}

int main() {
  runCase(0, 0, 0);
  runCase(30, 0, 0);
  runCase(0, 45, 0);
  runCase(0, 0, 90);
  runCase(20, -30, 120);
  runCase(-40, 25, -70);

  // gyro integration: หมุนรอบ Z ด้วย 30 deg/s นาน 3 s (ไม่ใช้ accel/mag) -> yaw = +90
  AhrsFilter g;
  for (int i = 0; i < 300; i++) g.update(0, 0, 30 * D2R, 0, 0, 1, 1, 0, 0, false, false, 0.01f);
  float r, p, y; g.euler(r, p, y);
  check("gyro-only yaw +90", y, 90, 0.5);
  // mag ถูกตัดออก: yaw ต้องไม่เปลี่ยนจาก mag ที่ผิดปกติ แต่ roll/pitch ยังถูกต้อง
  AhrsFilter h; double a[3], up[3] = {0, 0, 1}; sensorVec(25 * D2R, 10 * D2R, 0, up, a);
  for (int i = 0; i < 1000; i++) h.update(0, 0, 0, a[0], a[1], a[2], 0, 0, 0, true, false, 0.01f, i < 200 ? 10.0f : 1.0f);
  h.euler(r, p, y);
  check("acc-only roll", r, 25, 0.5); check("acc-only pitch", p, 10, 0.5);
  printf(fails ? "FAILED (%d)\n" : "ALL PASSED\n", fails);
  return fails ? 1 : 0;
}
