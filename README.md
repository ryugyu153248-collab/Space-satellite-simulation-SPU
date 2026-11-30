# 🛰️ 3-Axis Satellite Attitude Simulator & Hardware Control System

Ground Control Station สำหรับจำลองและควบคุมดาวเทียมจำลอง 3 แกน (**Roll / Pitch / Yaw**) —
โมเดล 3D แบบ Real-time, ควบคุม Servo MG996R ผ่าน **ESP32**, อ่าน **MPU9250** กลับมาแสดงมุมจริง

| ส่วน | ที่อยู่ | เทคโนโลยี |
|---|---|---|
| 🖥️ Desktop App | [`desktop/`](desktop) | Python 3 · PySide6 · pyqtgraph(OpenGL) · PySerial · Matplotlib |
| 🔌 ESP32 Firmware | [`firmware/`](firmware) | Arduino framework · Wire · ESP32Servo · ArduinoJson |
| 🌐 Web version (Vercel) | [`web/`](web) | three.js · Web Serial API (Chrome/Edge) — โปรโตคอลเดียวกับ Desktop · มีหน้า **NAPA-2** (`napa2.html`) โมเดลดาวเทียมจริงขนาดจริง ภายใน/ภายนอก พร้อมแหล่งอ้างอิงและระดับความมั่นใจ · หน้า **Wiring** (`wiring.html`) แบบการต่อสาย 3 มิติแยกสี และหน้า **Orbit** (`orbit.html`) จำลองดาวเทียมโคจร + ลิงก์วิทยุ |
| 📚 Docs | [`docs/`](docs) | Wiring diagram · Installation · User manual |

## Modes
* **Simulation** — ไม่ต้องมีบอร์ด: โมเดล 3D + กราฟ + Mission + CSV (ข้อมูลติดป้าย *SIMULATION* เสมอ)
* **Hardware** — เลือก COM Port → ESP32 ขับ Servo จริง → MPU9250 ส่งมุมกลับ → โมเดล 3D แสดงมุมที่วัดได้
  (ไม่ปะปนค่าจำลอง; ถ้าไม่มีข้อมูลจะแสดง *NO DATA*)

## Quick start

```bash
# Desktop
cd desktop && pip install -r requirements.txt && python main.py

# Firmware: เปิด firmware/esp32_main/esp32_main.ino ใน Arduino IDE (ดู docs/installation/INSTALL.md)

# Web (local)
cd web && python -m http.server 8000
```

ทดลองโปรโตคอลโดยไม่มีฮาร์ดแวร์: `python tools/fake_esp32.py` แล้วเชื่อมต่อพอร์ต `/tmp/ttyFAKE_ESP32` (Linux/macOS)
— อุปกรณ์จำลองชื่อ `ESP32-FAKE-SIM` เพื่อไม่ให้สับสนกับของจริง

## Safety (บังคับทั้งใน firmware และโปรแกรม)
Connect → **Servo Calibration (Confirm)** → **ARM** จึงจะสั่งหมุนได้ · จำกัดมุม/ความเร็ว/ความเร่ง ·
**Emergency Stop** (Esc) · Watchdog 3 วินาที · Servo ไม่ได้รับสัญญาณจนกว่าจะ ARM

## Documentation
* [Wiring diagram](docs/wiring_diagram/README.md) · [Installation](docs/installation/INSTALL.md) · [User manual (Simulation / Hardware / Calibration / Protocol)](docs/user_manual/USER_MANUAL.md)
* ตัวอย่าง CSV: [`desktop/data/samples/sample_simulation_run.csv`](desktop/data/samples/sample_simulation_run.csv)

## Tests
`tools/run_tests.sh` — sensor-fusion (host build), end-to-end Desktop↔fake ESP32 (handshake, safety gates, ARM, mission, E-STOP), web syntax.

> สถานะ: ซอฟต์แวร์ทดสอบอัตโนมัติผ่านแล้ว แต่ **ยังไม่ได้ทดสอบกับฮาร์ดแวร์/กลไกจริง** — ทำ Calibration ตามคู่มือก่อนใช้งานเสมอ ·
> NRF24L01 / ESP32 ตัวที่ 2 ยังไม่รองรับ (reserved)

## Deploy (Vercel)
`vercel.json` ตั้ง `outputDirectory = web` (static, ไม่มี build) · Web Serial ต้องใช้ HTTPS (Vercel ให้อยู่แล้ว)

## Version
เวอร์ชัน/จำนวนรอบการพัฒนาอัปเดตอัตโนมัติ (`tools/gen_version.mjs` → `web/version.json`, ดูคู่มือข้อ 10)
