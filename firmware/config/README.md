# Firmware configuration

* **Pins / timing / safety defaults:** `../esp32_main/config.h` (kept next to the sketch so the Arduino IDE finds it).
* **Servo calibration (min/max pulse, direction, offset, limits, speed):** stored in the ESP32's flash.
  Edit from the app: *Hardware Connection → Servo Calibration…*. `default_servo_config.json` shows the format.
