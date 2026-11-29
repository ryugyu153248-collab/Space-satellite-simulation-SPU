"""Servo calibration: pulse range, direction, offset, limits -> saved in the ESP32."""
from __future__ import annotations

from PySide6.QtCore import Qt, QTimer
from PySide6.QtWidgets import (QCheckBox, QComboBox, QDialog, QDoubleSpinBox, QGridLayout, QHBoxLayout, QLabel,
                               QMessageBox, QPushButton, QSlider, QVBoxLayout)

from communication.serial_link import SerialLink

AX = ["Roll (Servo 1)", "Pitch (Servo 2)", "Yaw (Servo 3)"]
HELP = (
    "<b>ขั้นตอน Calibrate Servo</b><br>"
    "1) ใช้ไฟเลี้ยง Servo ภายนอก 5–6 V (GND ร่วมกับ ESP32) และ <b>ถอดโหลด/ใบพัดที่อาจชน</b> ก่อนทดสอบครั้งแรก<br>"
    "2) ติ๊ก “ฉันเข้าใจ…” แล้วเลื่อน Test slider ทีละน้อย เพื่อหา <b>Offset</b> (มุม Servo ที่กลไกอยู่ตรงกลาง = Attitude 0°)<br>"
    "3) ถ้ากลไกหมุนกลับทิศ ให้เปลี่ยน <b>Direction</b> เป็น −1<br>"
    "4) ตั้ง <b>Limit min/max</b> เป็นมุมสูงสุดที่กลไกหมุนได้จริง (MG996R ≈ 120° ไม่ใช่ 360°)<br>"
    "5) กด <b>Send</b> เพื่อทดสอบ แล้วกด <b>Confirm &amp; Save</b> — บอร์ดจึงจะยอมให้ ARM และขับ Servo"
)


class ServoCalibrationDialog(QDialog):
    def __init__(self, link: SerialLink, cfg: dict | None, parent=None):
        super().__init__(parent)
        self.setWindowTitle("Servo Calibration · ตั้งค่า Servo")
        self.link = link
        self.resize(760, 640)
        lay = QVBoxLayout(self)
        h = QLabel(HELP)
        h.setWordWrap(True)
        h.setObjectName("banner")
        lay.addWidget(h)

        g = QGridLayout()
        g.setHorizontalSpacing(8)
        heads = ["", "Direction", "Offset (servo°)", "Min pulse µs", "Max pulse µs", "Limit min °", "Limit max °", "Test servo° (10-170)"]
        for c, t in enumerate(heads):
            l = QLabel(t)
            l.setObjectName("dim")
            g.addWidget(l, 0, c)
        self.dir, self.off, self.pmin, self.pmax, self.lmin, self.lmax, self.test = [], [], [], [], [], [], []
        axes = (cfg or {}).get("axes") or [{}, {}, {}]
        for i in range(3):
            a = axes[i] if i < len(axes) else {}
            g.addWidget(QLabel(AX[i]), i + 1, 0)
            d = QComboBox()
            d.addItems(["+1", "-1"])
            d.setCurrentIndex(0 if a.get("dir", 1) >= 0 else 1)
            o = self._spin(0, 180, a.get("offset", 90), 1)
            mn = self._spin(500, 2500, a.get("min_us", 600), 0)
            mx = self._spin(500, 2500, a.get("max_us", 2400), 0)
            lm = self._spin(-180, 0, a.get("lim_min", -45), 1)
            lx = self._spin(0, 180, a.get("lim_max", 45), 1)
            s = QSlider(Qt.Horizontal)
            s.setRange(10, 170)
            s.setValue(int(a.get("offset", 90)))
            s.setEnabled(False)
            for c, w in enumerate((d, o, mn, mx, lm, lx, s), 1):
                g.addWidget(w, i + 1, c)
            self.dir.append(d); self.off.append(o); self.pmin.append(mn); self.pmax.append(mx)
            self.lmin.append(lm); self.lmax.append(lx); self.test.append(s)
            s.valueChanged.connect(lambda v, k=i: self._test(k, v))
        lay.addLayout(g)

        m = QGridLayout()
        m.addWidget(QLabel("Max speed °/s"), 0, 0)
        self.vmax = self._spin(1, 180, (cfg or {}).get("max_speed", 40), 0)
        m.addWidget(self.vmax, 0, 1)
        m.addWidget(QLabel("Max accel °/s²"), 0, 2)
        self.amax = self._spin(5, 1000, (cfg or {}).get("max_accel", 120), 0)
        m.addWidget(self.amax, 0, 3)
        lay.addLayout(m)

        self.chk = QCheckBox("ฉันเข้าใจว่า Servo จะขยับทันที (ถอดโหลดอันตรายแล้ว) · I understand the servos will move")
        self.chk.toggled.connect(lambda on: [s.setEnabled(on) for s in self.test])
        lay.addWidget(self.chk)
        self.status = QLabel("")
        self.status.setWordWrap(True)
        lay.addWidget(self.status)

        row = QHBoxLayout()
        self.btn_send = QPushButton("Send config (ทดสอบ / ยังไม่ยืนยัน)")
        self.btn_ok = QPushButton("Confirm && Save · ยืนยันว่า Calibrate แล้ว")
        self.btn_ok.setObjectName("primary")
        btn_close = QPushButton("Close")
        row.addWidget(self.btn_send)
        row.addWidget(self.btn_ok)
        row.addStretch()
        row.addWidget(btn_close)
        lay.addLayout(row)
        self.btn_send.clicked.connect(lambda: self._send(False))
        self.btn_ok.clicked.connect(self._confirm)
        btn_close.clicked.connect(self.accept)
        self._pending_test = {}
        self._tt = QTimer(self)
        self._tt.setInterval(80)
        self._tt.timeout.connect(self._flush_test)
        self._tt.start()
        link.ack.connect(self._on_ack)
        if not link.connected:
            self.status.setText("⚠ ยังไม่ได้เชื่อมต่อบอร์ด")

    @staticmethod
    def _spin(lo, hi, v, dec):
        s = QDoubleSpinBox()
        s.setRange(lo, hi)
        s.setDecimals(dec)
        s.setValue(float(v))
        return s

    def _payload(self, confirm: bool) -> dict:
        axes = [{"dir": -1 if self.dir[i].currentIndex() else 1, "offset": self.off[i].value(),
                 "min_us": self.pmin[i].value(), "max_us": self.pmax[i].value(),
                 "lim_min": self.lmin[i].value(), "lim_max": self.lmax[i].value()} for i in range(3)]
        return {"axes": axes, "max_speed": self.vmax.value(), "max_accel": self.amax.value(), "confirm": confirm}

    def _send(self, confirm: bool):
        if not self.link.connected:
            self.status.setText("⚠ ยังไม่ได้เชื่อมต่อบอร์ด")
            return
        self.status.setText("ส่งค่า…")
        self.link.send("SET_CONFIG", retries=3, **self._payload(confirm))

    def _confirm(self):
        if QMessageBox.question(self, "Confirm", "ยืนยันว่าตรวจสอบทิศทาง ออฟเซ็ต และขอบเขตการหมุนของกลไกจริงแล้ว?\n"
                                "หลังยืนยัน บอร์ดจะยอมให้ ARM และขับ Servo") == QMessageBox.Yes:
            self._send(True)

    def _test(self, axis: int, v: int):
        self._pending_test[axis] = v

    def _flush_test(self):
        if self._pending_test and self.link.connected:
            for k, v in self._pending_test.items():
                self.link.send("SERVO_TEST", retries=1, axis=k, deg=v)
            self._pending_test.clear()

    def _on_ack(self, seq, cmd, ok, err):
        if cmd == "SET_CONFIG":
            self.status.setText("✔ บอร์ดรับค่าแล้ว" if ok else f"✖ ถูกปฏิเสธ: {err}")
