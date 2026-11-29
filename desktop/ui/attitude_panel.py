"""3-axis attitude control panel (Roll / Pitch / Yaw)."""
from __future__ import annotations

from PySide6.QtCore import Qt
from PySide6.QtWidgets import (QCheckBox, QDoubleSpinBox, QFrame, QGridLayout, QHBoxLayout, QLabel, QPushButton,
                               QSlider, QVBoxLayout, QWidget)

from controllers.attitude_controller import HW, AttitudeController
from .widgets import Card, dim_label

AXIS_TITLES = ["ROLL  (X-Axis)", "PITCH  (Y-Axis)", "YAW  (Z-Axis)"]
AXIS_COLORS = ["#ff5f5f", "#4be07a", "#5b95ff"]


class AxisRow(QFrame):
    def __init__(self, idx: int, panel: "AttitudePanel"):
        super().__init__()
        self.idx, self.panel = idx, panel
        self._busy = False
        lay = QVBoxLayout(self)
        lay.setContentsMargins(0, 2, 0, 2)
        lay.setSpacing(3)
        head = QHBoxLayout()
        t = QLabel(AXIS_TITLES[idx])
        t.setStyleSheet(f"color:{AXIS_COLORS[idx]};font-weight:800;letter-spacing:1px;")
        head.addWidget(t)
        head.addStretch()
        self.lbl_target = QLabel("Target: +0.0°")
        self.lbl_actual = QLabel("Actual: --")
        self.lbl_target.setObjectName("mono")
        self.lbl_actual.setObjectName("mono")
        head.addWidget(self.lbl_target)
        head.addSpacing(8)
        head.addWidget(self.lbl_actual)
        lay.addLayout(head)

        row = QHBoxLayout()
        self.btn_minus = QPushButton("−")
        self.btn_plus = QPushButton("+")
        for b in (self.btn_minus, self.btn_plus):
            b.setObjectName("step")
        self.slider = QSlider(Qt.Horizontal)
        self.slider.setRange(-90, 90)
        self.slider.setTickPosition(QSlider.NoTicks)
        self.spin = QDoubleSpinBox()
        self.spin.setRange(-90, 90)
        self.spin.setDecimals(1)
        self.spin.setSingleStep(1.0)
        self.spin.setSuffix("°")
        self.spin.setKeyboardTracking(False)
        self.spin.setFixedWidth(84)
        self.btn_reset = QPushButton("Reset")
        self.btn_reset.setToolTip("กลับไป 0° (Reset)")
        row.addWidget(self.btn_minus)
        row.addWidget(self.slider, 1)
        row.addWidget(self.btn_plus)
        row.addWidget(self.spin)
        row.addWidget(self.btn_reset)
        lay.addLayout(row)

        self.slider.valueChanged.connect(lambda v: self._edited(float(v)))
        self.spin.valueChanged.connect(self._edited)
        self.btn_minus.clicked.connect(lambda: self._edited(self.spin.value() - panel.step.value()))
        self.btn_plus.clicked.connect(lambda: self._edited(self.spin.value() + panel.step.value()))
        self.btn_reset.clicked.connect(lambda: self._edited(0.0))

    def set_range(self, lo: float, hi: float):
        self._busy = True
        self.slider.setRange(int(round(lo)), int(round(hi)))
        self.spin.setRange(lo, hi)
        self._busy = False

    def show_value(self, v: float):
        self._busy = True
        self.slider.setValue(int(round(v)))
        self.spin.setValue(v)
        self._busy = False

    def _edited(self, v: float):
        if self._busy:
            return
        lo, hi = self.spin.minimum(), self.spin.maximum()
        v = max(lo, min(hi, v))
        self.show_value(v)
        self.panel.axis_edited(self.idx, v)


class AttitudePanel(Card):
    def __init__(self, ctrl: AttitudeController):
        super().__init__("3-Axis Attitude Control · ควบคุมการหมุน")
        self.ctrl = ctrl
        self.pending: list[float | None] = [None, None, None]
        self.banner = QLabel("")
        self.banner.setObjectName("banner")
        self.banner.setWordWrap(True)
        self.body.addWidget(self.banner)

        self.box = QWidget()
        bl = QVBoxLayout(self.box)
        bl.setContentsMargins(0, 0, 0, 0)
        bl.setSpacing(4)
        top = QHBoxLayout()
        self.auto = QCheckBox("Auto-apply (สั่งทันที)")
        self.auto.setChecked(True)
        self.auto.setToolTip("ปิด = ปรับค่าได้ทั้ง 3 แกนก่อน แล้วกด APPLY ALL เพื่อสั่งหมุนพร้อมกัน")
        self.step = QDoubleSpinBox()
        self.step.setRange(0.5, 45)
        self.step.setValue(5)
        self.step.setSuffix("° step")
        self.step.setDecimals(1)
        top.addWidget(self.auto)
        top.addStretch()
        top.addWidget(self.step)
        bl.addLayout(top)
        self.rows = [AxisRow(i, self) for i in range(3)]
        for i, r in enumerate(self.rows):
            if i:
                sep = QFrame()
                sep.setFrameShape(QFrame.HLine)
                sep.setStyleSheet("color:#16304f;")
                bl.addWidget(sep)
            bl.addWidget(r)
        btns = QHBoxLayout()
        self.btn_apply = QPushButton("APPLY ALL AXES · สั่งหมุนพร้อมกัน")
        self.btn_apply.setObjectName("primary")
        self.btn_home = QPushButton("HOME ALL · กลับตำแหน่งเริ่มต้น")
        btns.addWidget(self.btn_apply)
        btns.addWidget(self.btn_home)
        bl.addLayout(btns)
        self.body.addWidget(self.box)

        self.btn_apply.clicked.connect(self.apply_all)
        self.btn_home.clicked.connect(self.home_all)
        self.auto.toggled.connect(self._auto_toggled)
        self.btn_apply.setEnabled(False)
        ctrl.limitsChanged.connect(self.update_limits)
        ctrl.modeChanged.connect(lambda _m: self.update_limits())
        self.update_limits()

    # ------------------------------------------------------------------ logic
    def update_limits(self):
        for i, r in enumerate(self.rows):
            lo, hi = self.ctrl.limits[i]
            r.set_range(lo, hi)
        self.pending = [None, None, None]

    def axis_edited(self, i: int, v: float):
        if self.auto.isChecked():
            if not self.ctrl.set_target(i, v):
                self.rows[i].show_value(self.ctrl.target[i])
        else:
            self.pending[i] = v

    def apply_all(self):
        vals = [p if p is not None else self.ctrl.target[i] for i, p in enumerate(self.pending)]
        if self.ctrl.set_targets(vals):
            self.pending = [None, None, None]

    def home_all(self):
        self.pending = [None, None, None]
        self.ctrl.home()

    def _auto_toggled(self, on: bool):
        self.btn_apply.setEnabled(not on)
        if on:
            self.pending = [None, None, None]

    # ---------------------------------------------------------------- refresh
    def refresh(self):
        ok, why = self.ctrl.can_drive()
        self.box.setEnabled(ok)
        if ok:
            self.banner.setVisible(self.ctrl.mode == HW and False)
        else:
            self.banner.setText("⚠ " + why)
            self.banner.setObjectName("banner")
            self.banner.setVisible(True)
        act = self.ctrl.actual
        tag = "SIM" if self.ctrl.mode != HW else "IMU"
        for i, r in enumerate(self.rows):
            if self.pending[i] is None:
                r.show_value(self.ctrl.target[i])
            r.lbl_target.setText(f"Target: {self.ctrl.target[i]:+6.1f}°")
            r.lbl_actual.setText(f"Actual({tag}): {act[i]:+6.1f}°" if act else f"Actual({tag}): --")
            r.lbl_actual.setStyleSheet("color:#2ee6a0;" if tag == "IMU" else "color:#7fd6ff;")
