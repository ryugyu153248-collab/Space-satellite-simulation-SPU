"""Mission Control: automatic rotation profiles.

A mission is a list of waypoints (roll, pitch, yaw). A virtual target moves along straight
lines between waypoints at the requested speed (deg/s) and is fed to the AttitudeController,
so the *same* mission works in Simulation mode and Hardware mode.
"""
from __future__ import annotations

import math
import time

from PySide6.QtCore import QObject, QTimer, Signal

from .attitude_controller import AttitudeController


class MissionRunner(QObject):
    started = Signal(str)
    progress = Signal(str)
    finished = Signal(str, bool)       # name, completed (False = aborted)

    TICK_MS = 50

    def __init__(self, ctrl: AttitudeController, parent=None):
        super().__init__(parent)
        self.ctrl = ctrl
        self.name = ""
        self.running = False
        self._wps: list[list[float]] = []
        self._i = 0
        self._cur = [0.0, 0.0, 0.0]
        self._speed = 20.0
        self._t = time.monotonic()
        self._timer = QTimer(self)
        self._timer.setInterval(self.TICK_MS)
        self._timer.timeout.connect(self._tick)
        ctrl.modeChanged.connect(lambda _m: self.abort("mode changed"))

    # ---------------------------------------------------------------- builders
    def rotate_axis(self, axis: int, start: float, end: float, speed: float, repeats: int = 1) -> bool:
        base = list(self.ctrl.target)
        a, b = list(base), list(base)
        a[axis], b[axis] = start, end
        wps = [a]
        for _ in range(max(1, repeats)):
            wps += [b, a] if repeats > 1 else [b]
        name = f"Rotate {'XYZ'[axis]} Axis"
        return self._start(name, wps, speed)

    def full_rotation(self, starts, ends, speed: float, repeats: int = 1) -> bool:
        a, b = list(starts), list(ends)
        wps = [a]
        for _ in range(max(1, repeats)):
            wps += [b, a] if repeats > 1 else [b]
        return self._start("Full 3-Axis Rotation", wps, speed)

    def return_home(self, speed: float) -> bool:
        return self._start("Return to Home", [[0.0, 0.0, 0.0]], speed)

    def _start(self, name: str, wps, speed: float) -> bool:
        ok, why = self.ctrl.can_drive()
        if not ok:
            self.ctrl.notice.emit("warn", f"Mission '{name}' ถูกบล็อก: {why}")
            return False
        self.abort("new mission")
        self.name = name
        self.ctrl.mission_name = name
        self._wps = [[self.ctrl.clamp(i, v) for i, v in enumerate(w)] for w in wps]
        self._i = 0
        self._cur = list(self.ctrl.target)
        self._speed = max(1.0, min(float(speed), self.ctrl.max_speed))
        self._t = time.monotonic()
        self.running = True
        self._timer.start()
        self.started.emit(name)
        return True

    def abort(self, reason: str = "stopped"):
        if not self.running:
            return
        self._timer.stop()
        self.running = False
        self.ctrl.mission_name = ""
        self.finished.emit(self.name, False)
        self.progress.emit(f"Mission aborted ({reason})")

    # -------------------------------------------------------------------- tick
    def _tick(self):
        now = time.monotonic()
        dt = now - self._t
        self._t = now
        wp = self._wps[self._i]
        delta = [wp[k] - self._cur[k] for k in range(3)]
        dist = max(abs(d) for d in delta)
        step = self._speed * dt
        if dist <= step or dist < 1e-6:
            self._cur = list(wp)
            self._i += 1
        else:
            f = step / dist                       # ทุกแกนไปถึงพร้อมกัน
            self._cur = [self._cur[k] + delta[k] * f for k in range(3)]
        if not self.ctrl.set_targets(self._cur, source="mission", quiet=True):
            self.abort("hardware not ready")
            return
        self.progress.emit(f"{self.name}: waypoint {min(self._i + 1, len(self._wps))}/{len(self._wps)}")
        if self._i >= len(self._wps):
            self._timer.stop()
            self.running = False
            self.ctrl.mission_name = ""
            self.finished.emit(self.name, True)
            self.progress.emit(f"{self.name}: completed")
