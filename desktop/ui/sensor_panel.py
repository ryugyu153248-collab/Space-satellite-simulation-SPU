"""Sensor monitor: MPU9250 values + status flags (hardware only)."""
from __future__ import annotations

from PySide6.QtCore import Qt
from PySide6.QtWidgets import QGridLayout, QLabel

from controllers.attitude_controller import HW, AttitudeController
from .widgets import Card, dim_label, mono_label


class SensorPanel(Card):
    def __init__(self, ctrl: AttitudeController):
        super().__init__("Sensor Monitor · MPU9250")
        self.ctrl = ctrl
        self.note = QLabel("")
        self.note.setObjectName("dim")
        self.note.setWordWrap(True)
        self.body.addWidget(self.note)
        g = QGridLayout()
        g.setHorizontalSpacing(10)
        g.setVerticalSpacing(3)
        hdr = ["", "X", "Y", "Z"]
        for c, h in enumerate(hdr):
            l = dim_label(h)
            g.addWidget(l, 0, c)
        self.cells: dict[str, list[QLabel]] = {}
        rows = [("acc", "Accel [g]"), ("gyr", "Gyro [°/s]"), ("mag", "Mag [µT]")]
        for r, (k, name) in enumerate(rows, 1):
            g.addWidget(dim_label(name), r, 0)
            self.cells[k] = []
            for c in range(3):
                l = mono_label("--")
                g.addWidget(l, r, c + 1)
                self.cells[k].append(l)
        g.addWidget(dim_label("Angle [°]"), 4, 0)
        g.addWidget(dim_label("Roll / Pitch / Yaw(Heading)"), 4, 1, 1, 3)
        self.ang = [mono_label("--") for _ in range(3)]
        g.addWidget(dim_label(""), 5, 0)
        for c, l in enumerate(self.ang):
            g.addWidget(l, 5, c + 1)
        self.body.addLayout(g)
        self.flags = QLabel("")
        self.flags.setTextFormat(Qt.RichText)
        self.flags.setWordWrap(True)
        self.body.addWidget(self.flags)

    @staticmethod
    def _flag(name: str, ok: bool | None, good="OK", bad="NO") -> str:
        if ok is None:
            return f"<span style='color:#7f9bb8'>{name}: --</span>"
        c, t = ("#2ee6a0", good) if ok else ("#ff6a5a", bad)
        return f"<span style='color:#7f9bb8'>{name}:</span> <b style='color:{c}'>{t}</b>"

    def refresh(self):
        if self.ctrl.mode != HW:
            self.note.setText("Simulation mode: ไม่มีข้อมูลเซนเซอร์จริง (no sensor data in simulation)")
            self.note.setVisible(True)
            for k in self.cells:
                for l in self.cells[k]:
                    l.setText("--")
            for l in self.ang:
                l.setText("--")
            self.flags.setText(self._flag("Mode", None))
            return
        t = self.ctrl.hw
        if t is None:
            self.note.setText("Hardware mode: รอข้อมูลจากบอร์ด / waiting for telemetry…")
            self.note.setVisible(True)
            for k in self.cells:
                for l in self.cells[k]:
                    l.setText("--")
            for l in self.ang:
                l.setText("--")
            self.flags.setText("")
            return
        self.note.setVisible(False)
        for k, fmt in (("acc", "{:+.3f}"), ("gyr", "{:+.1f}"), ("mag", "{:+.1f}")):
            for i, l in enumerate(self.cells[k]):
                l.setText(fmt.format(getattr(t, k)[i]))
        for l, v in zip(self.ang, t.angles):
            l.setText(f"{v:+.1f}°")
        self.flags.setText("  ".join([
            self._flag("IMU", t.imu_ok, "OK", "FAIL"),
            self._flag("MAG", t.mag_ok, "OK", "DISTURBED"),
            self._flag("IMU CAL", t.cal_imu, "DONE", "TODO"),
            self._flag("SERVO CAL", t.cal_servo, "DONE", "TODO"),
            self._flag("ARMED", t.armed, "YES", "NO"),
            f"<span style='color:#7f9bb8'>STATUS:</span> <b style='color:{'#2ee6a0' if t.status == 'OK' else '#ffb020'}'>{t.status}</b>",
        ]))
