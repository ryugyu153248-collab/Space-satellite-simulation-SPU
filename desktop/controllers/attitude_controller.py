"""Central controller: owns target angles, simulated state and hardware telemetry.

SIM mode : "actual" angles come from a built-in motion simulation (same speed/accel limits
           as the firmware) -> always labelled SIM.
HW mode  : "actual" angles come ONLY from the MPU9250 telemetry of the ESP32.
           Nothing simulated is ever shown in HW mode.
"""
from __future__ import annotations

import math
import time

from PySide6.QtCore import QObject, QTimer, Signal

from communication.serial_link import SerialLink
from sensors.models import Telemetry

AXES = ("roll", "pitch", "yaw")
SIM, HW = "SIM", "HW"
DEFAULT_LIMITS = [(-90.0, 90.0)] * 3


class AttitudeController(QObject):
    updated = Signal()              # state changed (UI refresh, ~25 Hz max)
    modeChanged = Signal(str)
    limitsChanged = Signal()
    notice = Signal(str, str)       # level ("info"|"warn"|"error"), text
    sample = Signal(dict)           # one data point for graphs / CSV

    SIM_DT = 0.02
    SEND_INTERVAL_MS = 50

    def __init__(self, link: SerialLink, parent=None):
        super().__init__(parent)
        self.link = link
        self.mode = SIM
        self.target = [0.0, 0.0, 0.0]
        self.sim_actual = [0.0, 0.0, 0.0]
        self._sim_vel = [0.0, 0.0, 0.0]
        self.sim_max_speed = 60.0       # deg/s
        self.sim_max_accel = 180.0      # deg/s^2
        self.limits_sim = list(DEFAULT_LIMITS)
        self.limits_hw = list(DEFAULT_LIMITS)
        self.hw: Telemetry | None = None
        self.hw_cfg: dict | None = None
        self.mission_name = ""
        self._dirty = False
        self._need_sync = False
        self._last_tick = time.monotonic()
        self._sample_div = 0

        self._sim_timer = QTimer(self)
        self._sim_timer.setInterval(int(self.SIM_DT * 1000))
        self._sim_timer.timeout.connect(self._sim_step)
        self._sim_timer.start()
        self._send_timer = QTimer(self)
        self._send_timer.setInterval(self.SEND_INTERVAL_MS)
        self._send_timer.timeout.connect(self._flush)
        self._send_timer.start()

        link.telemetry.connect(self._on_telemetry)
        link.config.connect(self._on_config)
        link.stateChanged.connect(self._on_link_state)
        link.commandFailed.connect(lambda cmd, why: self.notice.emit("error", f"{cmd}: {why}"))
        link.event.connect(self._on_event)

    # ------------------------------------------------------------------ state
    @property
    def limits(self):
        return self.limits_sim if self.mode == SIM else self.limits_hw

    @property
    def actual(self):
        """Current actual angles or None (HW mode without data)."""
        if self.mode == SIM:
            return list(self.sim_actual)
        return self.hw.angles if self.hw else None

    @property
    def max_speed(self) -> float:
        if self.mode == HW and self.hw_cfg:
            return float(self.hw_cfg.get("max_speed", 40.0))
        return self.sim_max_speed

    def set_mode(self, mode: str):
        if mode == self.mode:
            return
        self.mode = mode
        self.hw = None if mode == SIM else self.hw
        self.target = [0.0, 0.0, 0.0]
        self._dirty = False
        self._need_sync = mode == HW
        self.mission_name = ""
        self.modeChanged.emit(mode)
        self.updated.emit()

    def can_drive(self) -> tuple[bool, str]:
        if self.mode == SIM:
            return True, ""
        if not self.link.connected:
            return False, "HARDWARE: ยังไม่ได้เชื่อมต่อ ESP32 (Not connected)"
        if self.hw is None:
            return False, "HARDWARE: ยังไม่ได้รับ Telemetry จากบอร์ด"
        if self.hw.status == "ESTOP":
            return False, "Emergency Stop ถูกล็อก - กด ARM SERVOS เพื่อปลดล็อก"
        if not self.hw.cal_servo:
            return False, "ยังไม่ผ่าน Servo Calibration (Hardware > Servo Calibration...)"
        if not self.hw.armed:
            return False, "Servo ยังไม่ ARM - กดปุ่ม ARM SERVOS"
        return True, ""

    # --------------------------------------------------------------- commands
    def clamp(self, axis: int, v: float) -> float:
        lo, hi = self.limits[axis]
        return max(lo, min(hi, float(v)))

    def set_targets(self, values, source: str = "ui", quiet: bool = False) -> bool:
        """values: 3 numbers (None = keep). Returns False if the command was blocked."""
        ok, why = self.can_drive()
        if not ok:
            if not quiet:
                self.notice.emit("warn", f"คำสั่งถูกบล็อก: {why}")
            return False
        for i, v in enumerate(values):
            if v is not None and math.isfinite(v):
                self.target[i] = self.clamp(i, v)
        if self.mode == HW:
            self._dirty = True
        self.updated.emit()
        return True

    def set_target(self, axis: int, value: float, source: str = "ui") -> bool:
        vals = [None, None, None]
        vals[axis] = value
        return self.set_targets(vals, source)

    def home(self) -> bool:
        ok, why = self.can_drive()
        if not ok:
            self.notice.emit("warn", f"คำสั่งถูกบล็อก: {why}")
            return False
        self.target = [0.0, 0.0, 0.0]
        if self.mode == HW:
            self._dirty = False
            self.link.send("HOME", retries=2)
        self.updated.emit()
        return True

    def stop(self):
        """Stop all motors: hold current position (not latched)."""
        if self.mode == HW:
            if self.link.connected:
                self.link.send("STOP", retries=3)
            if self.hw:
                self.target = list(self.hw.angles)
        else:
            self.target = list(self.sim_actual)
            self._sim_vel = [0.0, 0.0, 0.0]
        self._dirty = False
        self.updated.emit()

    def emergency_stop(self):
        if self.mode == HW and self.link.connected:
            for _ in range(2):                           # ส่งซ้ำเพื่อความแน่นอน
                self.link.send("STOP", retries=3, emergency=True)
            self.notice.emit("error", "EMERGENCY STOP: ตัดสัญญาณ Servo แล้ว - ต้อง ARM ใหม่จึงจะขับได้อีก")
        else:
            self.notice.emit("error", "EMERGENCY STOP (Simulation)")
        self.stop()

    def arm(self):
        if self.mode != HW or not self.link.connected:
            self.notice.emit("warn", "ARM ใช้ได้ในโหมด Hardware ที่เชื่อมต่อแล้วเท่านั้น")
            return
        if self.hw is not None and not self.hw.cal_servo:
            self.notice.emit("warn", "ยังไม่ผ่าน Servo Calibration - ARM ไม่ได้")
            return
        self.link.send("ARM", retries=3)
        self.target = [0.0, 0.0, 0.0]
        self.updated.emit()

    def disarm(self):
        if self.mode == HW and self.link.connected:
            self.link.send("DISARM", retries=3)

    # ------------------------------------------------------------- simulation
    def _sim_step(self):
        now = time.monotonic()
        dt = min(now - self._last_tick, 0.1)
        self._last_tick = now
        if self.mode != SIM:
            return
        vmax, amax = self.sim_max_speed, self.sim_max_accel
        for i in range(3):
            d = self.target[i] - self.sim_actual[i]
            vdes = min(vmax, math.sqrt(2 * amax * abs(d)))
            vdes = vdes if d >= 0 else -vdes
            dv = max(-amax * dt, min(amax * dt, vdes - self._sim_vel[i]))
            self._sim_vel[i] += dv
            self.sim_actual[i] += self._sim_vel[i] * dt
            if abs(self.target[i] - self.sim_actual[i]) < 0.05 and abs(self._sim_vel[i]) < 2.0:
                self.sim_actual[i] = self.target[i]
                self._sim_vel[i] = 0.0
        self._sample_div += 1
        if self._sample_div % 2 == 0:
            self.sample.emit({"t": now, "mode": "SIM", "mission": self.mission_name, "target": list(self.target),
                              "actual": list(self.sim_actual), "status": "SIM"})
            self.updated.emit()

    # --------------------------------------------------------------- hardware
    def _flush(self):
        if self.mode != HW or not self._dirty:
            return
        self._dirty = False
        ok, _ = self.can_drive()
        if ok:
            self.link.send("SET_ANGLE", retries=1, roll=round(self.target[0], 2),
                           pitch=round(self.target[1], 2), yaw=round(self.target[2], 2))

    def _on_telemetry(self, msg: dict):
        if self.mode != HW:
            return                                        # ไม่ปะปนกับ Simulation
        try:
            tel = Telemetry.from_msg(msg)
        except (KeyError, ValueError, TypeError):
            return
        self.hw = tel
        if self._need_sync:
            self.target = [float(x) for x in tel.target[:3]]
            self._need_sync = False
        self.sample.emit({"t": time.monotonic(), "mode": "HW", "mission": self.mission_name,
                          "target": list(self.target), "actual": tel.angles,
                          "acc": tel.acc, "gyr": tel.gyr, "mag": tel.mag, "status": tel.status})
        self.updated.emit()

    def _on_config(self, cfg: dict):
        self.hw_cfg = cfg
        try:
            self.limits_hw = [(float(a["lim_min"]), float(a["lim_max"])) for a in cfg["axes"][:3]]
        except (KeyError, TypeError, ValueError):
            return
        self.limitsChanged.emit()

    def _on_event(self, ev: dict):
        name = ev.get("event", "")
        lvl = "error" if name in ("estop", "cal_failed") else "info"
        self.notice.emit(lvl, f"Board event: {name} {ev.get('detail', '')}")

    def _on_link_state(self, state: str, msg: str):
        if state == "DISCONNECTED":
            self.hw = None
            self.hw_cfg = None
            self._dirty = False
            self.limits_hw = list(DEFAULT_LIMITS)
            self._need_sync = self.mode == HW
            self.limitsChanged.emit()
            self.updated.emit()
        elif state == "CONNECTED":
            self._need_sync = True
            self.link.send("GET_CONFIG", retries=3)
            self.link.send("STREAM", retries=3, hz=20)
