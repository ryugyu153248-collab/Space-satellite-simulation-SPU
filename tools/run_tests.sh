#!/usr/bin/env bash
# Runs every automated test (no hardware needed).
set -e
cd "$(dirname "$0")/.."
echo "== 1/3 firmware sensor-fusion (host build) =="
g++ -O2 -Ifirmware/esp32_main firmware/tests/test_fusion.cpp -o /tmp/test_fusion && /tmp/test_fusion
echo "== 2/3 desktop <-> fake ESP32 end-to-end (protocol, safety gates, mission) =="
(cd desktop && QT_QPA_PLATFORM=offscreen python3 tests/e2e_fake_device.py)
echo "== 3/3 web app syntax =="
node --check web/app.js && echo OK
