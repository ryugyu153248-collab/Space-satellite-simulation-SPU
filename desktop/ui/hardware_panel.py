"""Hardware status: every device used in the rig and what we can honestly say about it."""
from __future__ import annotations

from PySide6.QtCore import Qt
from PySide6.QtWidgets import QGridLayout, QLabel

from controllers.attitude_controller import HW, AttitudeController
from communication.serial_link import SerialLink
from .widgets import Card

ROWS = [("esp1", "ESP32 #1 (main) · USB Serial"), ("imu", "MPU9250 IMU · I²C 21/22"), ("mag", "Magnetometer AK8963"),
        ("sv0", "Servo 1 · ROLL · MG996R · GPIO25"), ("sv1", "Servo 2 · PITCH · MG996R · GPIO26"),
        ("sv2", "Servo 3 · YAW · MG996R · GPIO27"), ("pwr", "Servo power · battery / ext. 5–6 V"),
        ("esp2", "ESP32 #2 + NRF24L01+PA+LNA")]
KIND = {"ok": ("#2ee6a0", "#06301f", "#0b6b44"), "bad": ("#ff8a8a", "#3a0a12", "#7a1a26"),
        "warn": ("#ffb020", "#3a2a05", "#6b4a0b"), "off": ("#7f9bb8", "#0a1626", "#243d5a")}


def pill(text: str, kind: str) -> str:
    c, bg, bd = KIND[kind]
    return f"<span style='color:{c};background:{bg};border:1px solid {bd};padding:1px 6px'> {text} </span>"


class HardwarePanel(Card):
    def __init__(self, ctrl: AttitudeController, link: SerialLink):
        super().__init__("Hardware · อุปกรณ์ที่ใช้")
        self.ctrl, self.link = ctrl, link
        g = QGridLayout()
        g.setHorizontalSpacing(8)
        g.setVerticalSpacing(5)
        self.cells = {}
        for r, (k, name) in enumerate(ROWS):
            g.addWidget(QLabel(name), r, 0)
            c = QLabel("")
            c.setTextFormat(Qt.RichText)
            c.setAlignment(Qt.AlignRight | Qt.AlignVCenter)
            g.addWidget(c, r, 1)
            self.cells[k] = c
        g.setColumnStretch(0, 1)
        self.body.addLayout(g)

    def _servo(self, i: int):
        t, cfg = self.ctrl.hw, self.ctrl.hw_cfg
        if not t or not cfg or i >= len(cfg.get("axes", [])) or i >= len(t.cmd_pos):
            return None
        a = cfg["axes"][i]
        sd = max(5.0, min(175.0, a["offset"] + a["dir"] * t.cmd_pos[i]))
        us = a["min_us"] + sd / 180.0 * (a["max_us"] - a["min_us"])
        return f"<span style='font-family:monospace'>{sd:.1f}° · {us:.0f} µs</span> "

    def refresh(self):
        t, sim = self.ctrl.hw, self.ctrl.mode != HW
        na = pill("ไม่มีฮาร์ดแวร์ (SIM)" if sim else "รอข้อมูล", "off")
        c = self.cells
        if self.link.connected:
            c["esp1"].setText(pill(f"Connected · {self.link.device.get('device', '')}", "ok"))
        else:
            c["esp1"].setText(pill("Connecting…" if self.link.state == "CONNECTING" else "Not connected", "off"))
        c["imu"].setText(pill("OK" if t.imu_ok else "FAIL", "ok" if t.imu_ok else "bad") if t else na)
        c["mag"].setText(pill("OK" if t.mag_ok else "DISTURBED", "ok" if t.mag_ok else "warn") if t else na)
        for i in range(3):
            if not t:
                c[f"sv{i}"].setText(na)
                continue
            if t.status == "ESTOP":
                st = pill("E-STOP", "bad")
            elif not t.cal_servo:
                st = pill("NOT CAL", "warn")
            else:
                st = pill("ARMED", "ok") if t.armed else pill("DISARMED", "off")
            c[f"sv{i}"].setText((self._servo(i) or "") + st)
        c["pwr"].setText(pill("วัดแรงดันไม่ได้ (ไม่มีเซนเซอร์)", "off"))
        c["esp2"].setText(pill("ยังไม่รองรับ (reserved)", "off"))
