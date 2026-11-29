#!/usr/bin/env bash
# Installs the ESP32 core + libraries with arduino-cli (https://arduino.github.io/arduino-cli/)
set -euo pipefail
arduino-cli config init --overwrite >/dev/null 2>&1 || true
arduino-cli config add board_manager.additional_urls https://espressif.github.io/arduino-esp32/package_esp32_index.json
arduino-cli core update-index
arduino-cli core install esp32:esp32
arduino-cli lib install "ESP32Servo" "ArduinoJson@7"
echo "Done. Compile:  arduino-cli compile --fqbn esp32:esp32:esp32 ../esp32_main"
echo "Upload:         arduino-cli upload  --fqbn esp32:esp32:esp32 -p <PORT> ../esp32_main"
