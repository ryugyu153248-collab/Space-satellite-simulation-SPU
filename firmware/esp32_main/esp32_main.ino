// ============================================================================
//  3-Axis Satellite Attitude Simulator - ESP32 main firmware
//  Board : ESP32 DevKit V1          Protocol: JSON lines over USB Serial (115200)
//  Libs  : Wire, ESP32Servo, ArduinoJson (v7), Preferences (built-in)
//
//  หน้าที่: รับคำสั่งจาก PC -> ขับ Servo 3 แกน (Roll/Pitch/Yaw)
//           อ่าน MPU9250 -> Sensor fusion -> ส่ง Telemetry กลับ
//
//  ความปลอดภัย:
//   * Servo จะไม่ถูกขับ (ไม่ attach) จนกว่า  (1) Calibrate + Confirm แล้ว และ (2) สั่ง ARM
//   * STOP{emergency:true} = ตัดสัญญาณ Servo ทันที + latch จนกว่าจะ ARM ใหม่
//   * ไม่มีข้อความจาก PC > COMM_TIMEOUT_MS -> Servo หยุดนิ่ง (hold)
// ============================================================================
#include <Arduino.h>
#include <Wire.h>
#include <ESP32Servo.h>
#include <Preferences.h>
#include <ArduinoJson.h>

#include "config.h"
#include "ahrs_filter.h"
#include "mpu9250.h"
#include "servo_axis.h"

// ----------------------------------------------------------------------------
//  Persistent storage (NVS)
// ----------------------------------------------------------------------------
struct ImuCalBlob {
  uint32_t magic;
  float gyroBias[3];
  float magOff[3];
  float magScale[3];
  float yawZero;
  uint8_t gyroDone, magDone;
};
struct ServoCfgBlob {
  uint32_t magic;
  AxisCfg axis[3];
  float maxSpeed, maxAccel;
  uint8_t calibrated;
};
static const uint32_t MAGIC_IMU = 0x494D5531;
static const uint32_t MAGIC_SRV = 0x53565231;

Preferences prefs;
ImuCalBlob  imuCal;
ServoCfgBlob srvCfg;

// ----------------------------------------------------------------------------
//  Globals
// ----------------------------------------------------------------------------
MPU9250    imu;
AhrsFilter ahrs;
ServoAxis  axes[3];
const char* AXIS_NAME[3] = {"roll", "pitch", "yaw"};

bool armed = false;
bool estop = false;
bool commLost = false;
bool imuOk = false;
bool magValid = false;
float magRef = 0;
float rollDeg = 0, pitchDeg = 0, yawDeg = 0;     // หลังหัก yaw zero
float yawRaw = 0;
ImuSample lastSample = {};
uint32_t streamHz = DEFAULT_STREAM_HZ;
uint32_t lastTelMs = 0, lastHostMs = 0, lastLoopUs = 0, startMs = 0;

enum CalMode { CAL_NONE, CAL_GYRO, CAL_MAG };
CalMode calMode = CAL_NONE;
int   calCount = 0;
double calSum[3];
float magMin[3], magMax[3];
uint32_t calEndMs = 0;

char lineBuf[LINE_BUF_SIZE];
size_t lineLen = 0;
bool lineOverflow = false;

// ----------------------------------------------------------------------------
//  Helpers
// ----------------------------------------------------------------------------
static float wrap180(float a) {
  while (a > 180.0f) a -= 360.0f;
  while (a < -180.0f) a += 360.0f;
  return a;
}
static float r2(float v) { return roundf(v * 100.0f) / 100.0f; }

void sendDoc(JsonDocument& doc) {
  char buf[640];
  size_t n = serializeJson(doc, buf, sizeof(buf) - 1);
  buf[n++] = '\n';
  Serial.write((const uint8_t*)buf, n);
}

void sendAck(long seq, const char* cmd, bool ok, const char* err = nullptr) {
  JsonDocument d;
  d["type"] = ok ? "ack" : "nack";
  if (seq >= 0) d["seq"] = seq;
  d["cmd"] = cmd;
  d["ok"] = ok;
  if (err) d["err"] = err;
  sendDoc(d);
}

void sendEvent(const char* ev, const char* detail = "") {
  JsonDocument d;
  d["type"] = "event";
  d["event"] = ev;
  d["detail"] = detail;
  d["t"] = millis() - startMs;
  sendDoc(d);
}

bool servoCalibrated() { return srvCfg.calibrated != 0; }
bool imuCalibrated() { return imuCal.gyroDone && imuCal.magDone; }

const char* statusString() {
  if (estop) return "ESTOP";
  if (!imuOk) return "IMU_FAIL";
  if (commLost) return "COMM_LOST";
  if (calMode != CAL_NONE) return "CALIBRATING";
  return "OK";
}

// ----------------------------------------------------------------------------
//  NVS load / save
// ----------------------------------------------------------------------------
void defaultServoCfg() {
  srvCfg.magic = MAGIC_SRV;
  for (int i = 0; i < 3; i++) {
    srvCfg.axis[i] = {DEF_DIR, DEF_OFFSET_DEG, DEF_MIN_US, DEF_MAX_US, DEF_LIM_MIN, DEF_LIM_MAX};
  }
  srvCfg.maxSpeed = DEF_MAX_SPEED;
  srvCfg.maxAccel = DEF_MAX_ACCEL;
  srvCfg.calibrated = 0;
}
void defaultImuCal() {
  memset(&imuCal, 0, sizeof(imuCal));
  imuCal.magic = MAGIC_IMU;
  for (int i = 0; i < 3; i++) imuCal.magScale[i] = 1.0f;
}
void loadStorage() {
  prefs.begin("adcs", false);
  defaultServoCfg();
  defaultImuCal();
  ServoCfgBlob s;
  if (prefs.getBytes("servo", &s, sizeof(s)) == sizeof(s) && s.magic == MAGIC_SRV) srvCfg = s;
  ImuCalBlob c;
  if (prefs.getBytes("imu", &c, sizeof(c)) == sizeof(c) && c.magic == MAGIC_IMU) imuCal = c;
}
void saveServoCfg() { prefs.putBytes("servo", &srvCfg, sizeof(srvCfg)); }
void saveImuCal() { prefs.putBytes("imu", &imuCal, sizeof(imuCal)); }

// ----------------------------------------------------------------------------
//  Servo control
// ----------------------------------------------------------------------------
void detachAll() {
  for (int i = 0; i < 3; i++) axes[i].detach();
  armed = false;
}
void holdAll() {
  for (int i = 0; i < 3; i++) axes[i].hold();
}

// ----------------------------------------------------------------------------
//  IMU processing
// ----------------------------------------------------------------------------
void stepImu(float dt) {
  ImuSample s;
  if (!imu.read(s)) {
    static uint8_t fails = 0;
    if (++fails > 20) imuOk = false;
    return;
  }
  imuOk = true;
  // --- raw (aligned) mag for calibration ---
  if (calMode == CAL_MAG && s.magFresh) {
    float m[3] = {s.mx, s.my, s.mz};
    for (int i = 0; i < 3; i++) {
      if (m[i] < magMin[i]) magMin[i] = m[i];
      if (m[i] > magMax[i]) magMax[i] = m[i];
    }
  }
  if (calMode == CAL_GYRO) {
    calSum[0] += s.gx; calSum[1] += s.gy; calSum[2] += s.gz;
    calCount++;
  }
  // --- apply calibration ---
  s.gx -= imuCal.gyroBias[0]; s.gy -= imuCal.gyroBias[1]; s.gz -= imuCal.gyroBias[2];
  s.mx = (s.mx - imuCal.magOff[0]) * imuCal.magScale[0];
  s.my = (s.my - imuCal.magOff[1]) * imuCal.magScale[1];
  s.mz = (s.mz - imuCal.magOff[2]) * imuCal.magScale[2];
  lastSample = s;

  // --- validity gates ---
  float an = sqrtf(s.ax * s.ax + s.ay * s.ay + s.az * s.az);
  bool useAcc = an > ACC_VALID_MIN_G && an < ACC_VALID_MAX_G;
  float mn = sqrtf(s.mx * s.mx + s.my * s.my + s.mz * s.mz);
  if (s.magFresh && mn > 1e-3f) {
    if (magRef <= 0) magRef = mn;
    magValid = fabsf(mn - magRef) < MAG_VALID_TOL * magRef;
    if (magValid) magRef += 0.002f * (mn - magRef);
  }
  bool useMag = imu.magOk && magValid;

  const float D2R = 0.017453292519943295f;
  float boost = (millis() - startMs < AHRS_BOOST_MS) ? 10.0f : 1.0f;
  ahrs.update(s.gx * D2R, s.gy * D2R, s.gz * D2R, s.ax, s.ay, s.az, s.mx, s.my, s.mz,
              useAcc, useMag, dt, boost);
  ahrs.euler(rollDeg, pitchDeg, yawRaw);
  yawDeg = wrap180(yawRaw - imuCal.yawZero);
}

void stepCalibration() {
  if (calMode == CAL_GYRO && calCount >= GYRO_CAL_SAMPLES) {
    for (int i = 0; i < 3; i++) imuCal.gyroBias[i] += (float)(calSum[i] / calCount);
    imuCal.gyroDone = 1;
    saveImuCal();
    calMode = CAL_NONE;
    ahrs.reset();
    sendEvent("cal_done", "gyro");
  } else if (calMode == CAL_MAG && (int32_t)(millis() - calEndMs) >= 0) {
    float half[3], avg = 0;
    bool good = true;
    for (int i = 0; i < 3; i++) { half[i] = (magMax[i] - magMin[i]) / 2.0f; avg += half[i] / 3.0f; if (half[i] < 5.0f) good = false; }
    calMode = CAL_NONE;
    if (!good) { sendEvent("cal_failed", "mag: rotate board through all orientations"); return; }
    for (int i = 0; i < 3; i++) {
      imuCal.magOff[i] = (magMax[i] + magMin[i]) / 2.0f;
      imuCal.magScale[i] = avg / half[i];
    }
    imuCal.magDone = 1;
    saveImuCal();
    magRef = 0;
    sendEvent("cal_done", "mag");
  }
}

void startGyroCal() {
  // เริ่มจาก bias เดิม=0 เพื่อให้ได้ค่าสะสมถูกต้อง: ค่า sample ดิบถูกสะสมก่อนหัก bias
  imuCal.gyroBias[0] = imuCal.gyroBias[1] = imuCal.gyroBias[2] = 0;
  calSum[0] = calSum[1] = calSum[2] = 0;
  calCount = 0;
  calMode = CAL_GYRO;
}
void startMagCal() {
  // ใช้ค่าดิบ: ล้าง offset/scale ชั่วคราว
  imuCal.magOff[0] = imuCal.magOff[1] = imuCal.magOff[2] = 0;
  imuCal.magScale[0] = imuCal.magScale[1] = imuCal.magScale[2] = 1.0f;
  for (int i = 0; i < 3; i++) { magMin[i] = 1e9f; magMax[i] = -1e9f; }
  calEndMs = millis() + MAG_CAL_MS;
  calMode = CAL_MAG;
}

// ----------------------------------------------------------------------------
//  Telemetry / config messages
// ----------------------------------------------------------------------------
void sendTelemetry(long seq = -1) {
  JsonDocument d;
  d["type"] = "telemetry";
  if (seq >= 0) d["seq"] = seq;
  d["t"] = millis() - startMs;
  d["roll"] = r2(rollDeg);
  d["pitch"] = r2(pitchDeg);
  d["yaw"] = r2(yawDeg);
  d["status"] = statusString();
  JsonArray tg = d["target"].to<JsonArray>();
  JsonArray cm = d["cmd_pos"].to<JsonArray>();
  for (int i = 0; i < 3; i++) { tg.add(r2(axes[i].target)); cm.add(r2(axes[i].pos)); }
  JsonArray a = d["acc"].to<JsonArray>();
  a.add(r2(lastSample.ax * 1000) / 1000); a.add(r2(lastSample.ay * 1000) / 1000); a.add(r2(lastSample.az * 1000) / 1000);
  JsonArray g = d["gyr"].to<JsonArray>();
  g.add(r2(lastSample.gx)); g.add(r2(lastSample.gy)); g.add(r2(lastSample.gz));
  JsonArray m = d["mag"].to<JsonArray>();
  m.add(r2(lastSample.mx)); m.add(r2(lastSample.my)); m.add(r2(lastSample.mz));
  d["armed"] = armed;
  d["cal_servo"] = servoCalibrated();
  d["cal_imu"] = imuCalibrated();
  d["imu_ok"] = imuOk;
  d["mag_ok"] = imu.magOk && magValid;
  sendDoc(d);
}

void sendConfig(long seq = -1) {
  JsonDocument d;
  d["type"] = "config";
  if (seq >= 0) d["seq"] = seq;
  JsonArray arr = d["axes"].to<JsonArray>();
  for (int i = 0; i < 3; i++) {
    JsonObject o = arr.add<JsonObject>();
    o["name"] = AXIS_NAME[i];
    o["dir"] = srvCfg.axis[i].dir;
    o["offset"] = srvCfg.axis[i].offset;
    o["min_us"] = srvCfg.axis[i].minUs;
    o["max_us"] = srvCfg.axis[i].maxUs;
    o["lim_min"] = srvCfg.axis[i].limMin;
    o["lim_max"] = srvCfg.axis[i].limMax;
  }
  d["max_speed"] = srvCfg.maxSpeed;
  d["max_accel"] = srvCfg.maxAccel;
  d["cal_servo"] = servoCalibrated();
  sendDoc(d);
}

// ----------------------------------------------------------------------------
//  Command handling
// ----------------------------------------------------------------------------
bool applyConfig(JsonDocument& d, const char** err) {
  AxisCfg tmp[3];
  for (int i = 0; i < 3; i++) tmp[i] = srvCfg.axis[i];
  float ms = srvCfg.maxSpeed, ma = srvCfg.maxAccel;
  JsonArray arr = d["axes"];
  if (!arr.isNull()) {
    int i = 0;
    for (JsonObject o : arr) {
      if (i >= 3) break;
      if (!o["dir"].isNull())     tmp[i].dir = (o["dir"].as<float>() < 0) ? -1.0f : 1.0f;
      if (!o["offset"].isNull())  tmp[i].offset = o["offset"].as<float>();
      if (!o["min_us"].isNull())  tmp[i].minUs = o["min_us"].as<float>();
      if (!o["max_us"].isNull())  tmp[i].maxUs = o["max_us"].as<float>();
      if (!o["lim_min"].isNull()) tmp[i].limMin = o["lim_min"].as<float>();
      if (!o["lim_max"].isNull()) tmp[i].limMax = o["lim_max"].as<float>();
      i++;
    }
  }
  if (!d["max_speed"].isNull()) ms = d["max_speed"].as<float>();
  if (!d["max_accel"].isNull()) ma = d["max_accel"].as<float>();
  for (int i = 0; i < 3; i++) {
    if (tmp[i].minUs < SERVO_PWM_MIN_US || tmp[i].maxUs > SERVO_PWM_MAX_US || tmp[i].minUs >= tmp[i].maxUs) { *err = "BAD_PULSE_RANGE"; return false; }
    if (tmp[i].offset < 0 || tmp[i].offset > 180) { *err = "BAD_OFFSET"; return false; }
    if (tmp[i].limMin >= tmp[i].limMax || tmp[i].limMin < -180 || tmp[i].limMax > 180) { *err = "BAD_LIMITS"; return false; }
  }
  if (ms < 1 || ms > 180 || ma < 5 || ma > 1000) { *err = "BAD_MOTION_LIMITS"; return false; }
  for (int i = 0; i < 3; i++) srvCfg.axis[i] = tmp[i];
  srvCfg.maxSpeed = ms;
  srvCfg.maxAccel = ma;
  return true;
}

void handleCommand(JsonDocument& d) {
  long seq = d["seq"] | -1L;
  const char* cmdC = d["cmd"] | "";
  String cmd(cmdC);
  cmd.toUpperCase();
  // รูปแบบย่อตามตัวอย่าง: {"type":"command","roll":30,...}
  if (cmd.length() == 0) {
    if (!d["roll"].isNull() || !d["pitch"].isNull() || !d["yaw"].isNull()) cmd = "SET_ANGLE";
    else { sendAck(seq, "", false, "NO_CMD"); return; }
  }
  const char* c = cmd.c_str();

  if (cmd == "PING") {
    JsonDocument r;
    r["type"] = "pong";
    if (seq >= 0) r["seq"] = seq;
    r["device"] = DEVICE_NAME;
    r["fw"] = FW_VERSION;
    r["proto"] = PROTOCOL_VER;
    r["uptime"] = millis() - startMs;
    r["imu_ok"] = imuOk;
    sendDoc(r);
  } else if (cmd == "GET_TELEMETRY") {
    sendTelemetry(seq);
  } else if (cmd == "GET_CONFIG") {
    sendConfig(seq);
  } else if (cmd == "STREAM") {
    int hz = d["hz"] | (int)DEFAULT_STREAM_HZ;
    if (hz < 0 || hz > MAX_STREAM_HZ) { sendAck(seq, c, false, "BAD_ARG"); return; }
    streamHz = hz;
    sendAck(seq, c, true);
  } else if (cmd == "STOP") {
    bool emergency = d["emergency"] | false;
    calMode = CAL_NONE;
    if (emergency) {
      detachAll();
      estop = true;
      sendEvent("estop", "servos detached");
    } else {
      holdAll();
    }
    sendAck(seq, c, true);
  } else if (cmd == "ARM") {
    if (!servoCalibrated()) { sendAck(seq, c, false, "SERVO_NOT_CALIBRATED"); return; }
    estop = false;
    for (int i = 0; i < 3; i++) axes[i].attach();
    armed = true;
    commLost = false;
    sendAck(seq, c, true);
  } else if (cmd == "DISARM") {
    detachAll();
    sendAck(seq, c, true);
  } else if (cmd == "SET_ANGLE" || cmd == "HOME") {
    if (estop) { sendAck(seq, c, false, "ESTOP_LATCHED"); return; }
    if (!servoCalibrated()) { sendAck(seq, c, false, "SERVO_NOT_CALIBRATED"); return; }
    if (!armed) { sendAck(seq, c, false, "NOT_ARMED"); return; }
    if (cmd == "HOME") {
      for (int i = 0; i < 3; i++) axes[i].setTarget(0);
    } else {
      float v[3]; bool has[3];
      for (int i = 0; i < 3; i++) {
        has[i] = !d[AXIS_NAME[i]].isNull();
        v[i] = has[i] ? d[AXIS_NAME[i]].as<float>() : 0;
        if (has[i] && (isnan(v[i]) || fabsf(v[i]) > 360.0f)) { sendAck(seq, c, false, "BAD_ARG"); return; }
      }
      for (int i = 0; i < 3; i++) if (has[i]) axes[i].setTarget(v[i]);
    }
    commLost = false;
    sendAck(seq, c, true);
  } else if (cmd == "SERVO_TEST") {
    if (estop) { sendAck(seq, c, false, "ESTOP_LATCHED"); return; }
    int ax = d["axis"] | -1;
    float deg = d["deg"] | -1.0f;
    if (ax < 0 || ax > 2 || deg < 0 || deg > 180) { sendAck(seq, c, false, "BAD_ARG"); return; }
    axes[ax].attach();
    axes[ax].setTargetServoDeg(deg);
    sendAck(seq, c, true);
  } else if (cmd == "SET_CONFIG") {
    const char* err = nullptr;
    if (!applyConfig(d, &err)) { sendAck(seq, c, false, err); return; }
    bool confirm = d["confirm"] | false;
    srvCfg.calibrated = confirm ? 1 : 0;      // แก้ค่าโดยไม่ยืนยัน = ต้อง Calibrate ใหม่
    saveServoCfg();
    if (!confirm) detachAll();                // ปลด Servo ถ้า config เปลี่ยนแต่ยังไม่ยืนยัน
    else for (int i = 0; i < 3; i++) axes[i].hold();
    sendAck(seq, c, true);
    sendConfig();
  } else if (cmd == "CALIBRATE") {
    String what = String((const char*)(d["what"] | ""));
    what.toLowerCase();
    if (what == "gyro") {
      if (!imuOk) { sendAck(seq, c, false, "IMU_FAIL"); return; }
      startGyroCal(); sendAck(seq, c, true);
    } else if (what == "mag") {
      if (!imuOk || !imu.magOk) { sendAck(seq, c, false, "MAG_FAIL"); return; }
      startMagCal(); sendAck(seq, c, true);
    } else if (what == "zero") {
      imuCal.yawZero = yawRaw;
      saveImuCal();
      sendAck(seq, c, true);
    } else if (what == "clear") {
      defaultImuCal(); saveImuCal(); magRef = 0;
      sendAck(seq, c, true);
    } else if (what == "cancel") {
      calMode = CAL_NONE; sendAck(seq, c, true);
    } else {
      sendAck(seq, c, false, "BAD_ARG");
    }
  } else {
    sendAck(seq, c, false, "UNKNOWN_CMD");
  }
}

void processLine(const char* line) {
  JsonDocument d;
  DeserializationError e = deserializeJson(d, line);
  if (e) {
    JsonDocument r;
    r["type"] = "nack";
    r["cmd"] = "";
    r["ok"] = false;
    r["err"] = "BAD_JSON";
    sendDoc(r);
    return;
  }
  lastHostMs = millis();
  commLost = false;
  const char* type = d["type"] | "command";
  if (strcmp(type, "command") != 0) { sendAck(d["seq"] | -1L, type, false, "BAD_TYPE"); return; }
  handleCommand(d);
}

void readSerial() {
  while (Serial.available()) {
    char ch = (char)Serial.read();
    if (ch == '\r') continue;
    if (ch == '\n') {
      if (lineOverflow) {
        JsonDocument r; r["type"] = "nack"; r["ok"] = false; r["err"] = "LINE_TOO_LONG"; sendDoc(r);
      } else if (lineLen > 0) {
        lineBuf[lineLen] = 0;
        processLine(lineBuf);
      }
      lineLen = 0; lineOverflow = false;
    } else if (lineLen < LINE_BUF_SIZE - 1) {
      lineBuf[lineLen++] = ch;
    } else {
      lineOverflow = true;
    }
  }
}

// ----------------------------------------------------------------------------
//  Setup / loop
// ----------------------------------------------------------------------------
void setup() {
  Serial.setTxBufferSize(SERIAL_TX_BUFFER);
  Serial.begin(SERIAL_BAUD);
  delay(200);
  startMs = millis();

  loadStorage();
  ESP32PWM::allocateTimer(0);
  ESP32PWM::allocateTimer(1);
  ESP32PWM::allocateTimer(2);
  axes[0].init(PIN_SERVO_ROLL, &srvCfg.axis[0]);
  axes[1].init(PIN_SERVO_PITCH, &srvCfg.axis[1]);
  axes[2].init(PIN_SERVO_YAW, &srvCfg.axis[2]);
  // หมายเหตุ: ยังไม่ attach Servo -> ไม่มีสัญญาณ PWM จนกว่าจะ ARM

  Wire.begin(PIN_I2C_SDA, PIN_I2C_SCL);
  Wire.setClock(I2C_CLOCK_HZ);
  imuOk = imu.begin(Wire);
  ahrs.kp = AHRS_KP;
  ahrs.ki = AHRS_KI;

  Serial.println();
  Serial.printf("# %s fw %s boot. IMU:%s MAG:%s servoCal:%d imuCal:%d\n", DEVICE_NAME, FW_VERSION,
                imuOk ? "OK" : "FAIL", imu.magOk ? "OK" : "FAIL", servoCalibrated(), imuCalibrated());
  lastLoopUs = micros();
  lastHostMs = millis();
}

void loop() {
  readSerial();

  uint32_t nowUs = micros();
  const uint32_t periodUs = 1000000UL / LOOP_HZ;
  if ((uint32_t)(nowUs - lastLoopUs) >= periodUs) {
    float dt = (nowUs - lastLoopUs) * 1e-6f;
    lastLoopUs = nowUs;
    if (dt > 0.05f) dt = 0.05f;
    if (imuOk || imu.whoami != 0) stepImu(dt);
    stepCalibration();
    for (int i = 0; i < 3; i++) axes[i].update(dt, srvCfg.maxSpeed, srvCfg.maxAccel);

    // watchdog: PC เงียบ -> หยุดนิ่ง
    if (armed && !commLost && (millis() - lastHostMs) > COMM_TIMEOUT_MS) {
      commLost = true;
      holdAll();
      sendEvent("comm_lost", "holding position");
    }
  }

  if (streamHz > 0 && (millis() - lastTelMs) >= (1000UL / streamHz)) {
    lastTelMs = millis();
    sendTelemetry();
  }
}
