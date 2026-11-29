# Firmware libraries

| Library | Version | Install |
|---|---|---|
| **ESP32Servo** (Kevin Harrington / John K. Bennett) | ≥ 3.0 | Library Manager → "ESP32Servo" |
| **ArduinoJson** (Benoit Blanchon) | **7.x** | Library Manager → "ArduinoJson" |
| Wire, Preferences | built into the ESP32 Arduino core | – |

Board package: **esp32 by Espressif Systems** (≥ 2.0.14 or 3.x) → board **"ESP32 Dev Module"** (= ESP32 DevKit V1).

Command line (arduino-cli):

```bash
./install_libraries.sh
```

The sensor driver (`mpu9250.h`) and sensor fusion (`ahrs_filter.h`) are written in this project and
live in `firmware/esp32_main/` — no extra IMU library is needed (only `Wire`).
