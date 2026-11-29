"""End-to-end test: desktop SerialLink + AttitudeController  <->  fake ESP32 (pty).
Run (headless):  QT_QPA_PLATFORM=offscreen python tests/e2e_fake_device.py
"""
import os, subprocess, sys, time
os.environ.setdefault("QT_QPA_PLATFORM", "offscreen")
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from PySide6.QtWidgets import QApplication
from communication.serial_link import SerialLink
from controllers.attitude_controller import AttitudeController, HW
from controllers.mission import MissionRunner

app = QApplication([])
fake = subprocess.Popen([sys.executable, os.path.join(os.path.dirname(__file__), "..", "..", "tools", "fake_esp32.py")],
                        stdout=subprocess.PIPE, text=True)
fake.stdout.readline()
fails = []
def spin(sec, until=None):
    t = time.time()
    while time.time() - t < sec:
        app.processEvents(); time.sleep(0.005)
        if until and until(): return True
    return until() if until else True
def check(name, cond):
    print(("PASS " if cond else "FAIL ") + name)
    if not cond: fails.append(name)

link = SerialLink(); ctrl = AttitudeController(link); mission = MissionRunner(ctrl)
notices = []; ctrl.notice.connect(lambda l, t: notices.append(t))
try:
    ctrl.set_mode(HW)
    check("blocked while disconnected", ctrl.set_targets([10, 0, 0]) is False)
    link.connect_port("/tmp/ttyFAKE_ESP32", 115200)
    check("handshake -> CONNECTED", spin(5, lambda: link.connected))
    check("device name reported", link.device.get("device") == "ESP32-FAKE-SIM")
    check("telemetry received", spin(2, lambda: ctrl.hw is not None))
    check("config received (limits)", spin(2, lambda: ctrl.hw_cfg is not None) and ctrl.limits_hw[0] == (-60.0, 60.0))
    check("blocked: servo not calibrated", ctrl.set_targets([10, 0, 0]) is False and ctrl.can_drive()[1].startswith("ยังไม่ผ่าน"))
    link.send("ARM"); spin(0.5)
    check("ARM refused when uncalibrated", ctrl.hw is not None and not ctrl.hw.armed)
    link.send("SET_CONFIG", axes=[{"lim_min": -50, "lim_max": 50}] * 3, max_speed=60, confirm=True); 
    check("calibration confirmed", spin(2, lambda: ctrl.hw and ctrl.hw.cal_servo))
    ctrl.arm(); check("armed", spin(2, lambda: ctrl.hw and ctrl.hw.armed))
    check("limits updated from board", ctrl.limits_hw[1] == (-50.0, 50.0))
    check("command accepted", ctrl.set_targets([30, -20, 10]))
    check("hardware reaches target", spin(6, lambda: ctrl.hw and abs(ctrl.hw.roll - 30) < 1 and abs(ctrl.hw.pitch + 20) < 1))
    ctrl.set_targets([999, 0, 0]); check("target clamped to limit", ctrl.target[0] == 50)
    check("mission runs", mission.rotate_axis(0, -10, 10, 60, 1))
    check("mission completes", spin(8, lambda: not mission.running))
    ctrl.home(); check("home", spin(6, lambda: ctrl.hw and abs(ctrl.hw.roll) < 1))
    ctrl.emergency_stop()
    check("e-stop latches", spin(2, lambda: ctrl.hw and ctrl.hw.status == "ESTOP" and not ctrl.hw.armed))
    check("commands blocked after e-stop", ctrl.set_targets([5, 0, 0]) is False)
    check("no bad frames", link.stats["bad"] == 0)
    link.disconnect_port(); check("disconnect", link.state == "DISCONNECTED")
finally:
    fake.terminate()
print("RESULT:", "ALL PASSED" if not fails else f"{len(fails)} FAILED: {fails}")
sys.exit(1 if fails else 0)
