# คู่มือติดตั้ง · Installation

## 1) โปรแกรม Desktop (Python)

ต้องการ **Python 3.10+** (Windows / macOS / Linux)

```bash
cd desktop
python -m venv .venv
# Windows:  .venv\Scripts\activate        macOS/Linux:  source .venv/bin/activate
pip install -r requirements.txt
python main.py
```

| Package | ใช้ทำอะไร |
|---|---|
| PySide6 | หน้าตาโปรแกรม (Qt) |
| pyqtgraph + PyOpenGL | โมเดล 3D (OpenGL) |
| pyserial | USB Serial ไปยัง ESP32 |
| matplotlib | กราฟ Telemetry / วิเคราะห์ CSV |
| numpy | คำนวณ |

ปัญหาที่พบบ่อย: ถ้า OpenGL ไม่ทำงานบน Linux ให้ติดตั้ง `libgl1` และ driver การ์ดจอ (`sudo apt install libgl1 libegl1`)

## 2) USB Driver ของ ESP32 DevKit V1

* บอร์ดส่วนใหญ่ใช้ชิป **CP2102 (Silicon Labs)** หรือ **CH340** — ติดตั้ง driver ถ้า Windows/macOS ไม่เห็นพอร์ต
* Windows: ดูพอร์ตใน Device Manager → *Ports (COM & LPT)* (เช่น `COM5`)
* Linux: เพิ่มสิทธิ์ `sudo usermod -aG dialout $USER` แล้ว log in ใหม่ (พอร์ต `/dev/ttyUSB0`)
* ใช้สาย USB แบบ **มีสายข้อมูล** (ไม่ใช่สายชาร์จอย่างเดียว)

## 3) Firmware (ESP32)

### Arduino IDE
1. Boards Manager → ติดตั้ง **esp32 by Espressif Systems**
2. Library Manager → ติดตั้ง **ESP32Servo** และ **ArduinoJson (เวอร์ชัน 7.x)**
3. เปิด `firmware/esp32_main/esp32_main.ino`
4. Tools → Board: **ESP32 Dev Module**, Upload Speed 921600 (หรือ 115200 ถ้า upload ไม่ผ่าน)
5. เลือก Port → **Upload** (ถ้าค้างที่ "Connecting…" ให้กดปุ่ม **BOOT** ค้างไว้จนเริ่มอัปโหลด)
6. เปิด Serial Monitor 115200 → ควรเห็น
   `# ESP32-ADCS-MAIN fw 1.0.0 boot. IMU:OK MAG:OK servoCal:0 imuCal:0`
   (ปิด Serial Monitor ก่อนใช้โปรแกรม Desktop — พอร์ตใช้ร่วมกันไม่ได้)

### arduino-cli
```bash
cd firmware/libraries && ./install_libraries.sh
arduino-cli compile --fqbn esp32:esp32:esp32 ../esp32_main
arduino-cli upload  --fqbn esp32:esp32:esp32 -p /dev/ttyUSB0 ../esp32_main
```

ปรับ pin / ค่าเริ่มต้นได้ที่ `firmware/esp32_main/config.h`

## 4) เว็บเวอร์ชัน (Vercel)

โฟลเดอร์ `web/` เป็น static site (three.js + Web Serial) — เปิดด้วย **Chrome / Edge บนคอมพิวเตอร์** เท่านั้น
สำหรับเชื่อมต่อ ESP32 (Firefox / Safari ไม่รองรับ Web Serial) ทดสอบในเครื่อง:

```bash
cd web && python -m http.server 8000     # เปิด http://localhost:8000
```

## 5) รันเทสต์อัตโนมัติ (ไม่ต้องมีฮาร์ดแวร์)

```bash
tools/run_tests.sh
```
