"""Mission control + CSV recording."""
from __future__ import annotations

import os
import subprocess
import sys
from pathlib import Path

from PySide6.QtWidgets import (QCheckBox, QDoubleSpinBox, QFileDialog, QGridLayout, QHBoxLayout, QLabel, QPushButton,
                               QSpinBox)

from controllers.attitude_controller import AttitudeController
from controllers.mission import MissionRunner
from data.csv_logger import LOG_DIR, CsvLogger
from .widgets import Card, dim_label


class MissionPanel(Card):
    def __init__(self, ctrl: AttitudeController, mission: MissionRunner, logger: CsvLogger):
        super().__init__("Mission Control · ภารกิจหมุนอัตโนมัติ")
        self.ctrl, self.mission, self.logger = ctrl, mission, logger

        g = QGridLayout()
        g.setHorizontalSpacing(6)
        for c, h in enumerate(["Axis", "Start °", "End °"]):
            g.addWidget(dim_label(h), 0, c)
        self.start, self.end = [], []
        for r, name in enumerate(["Roll (X)", "Pitch (Y)", "Yaw (Z)"], 1):
            g.addWidget(QLabel(name), r, 0)
            s, e = QDoubleSpinBox(), QDoubleSpinBox()
            for w, v in ((s, -30), (e, 30)):
                w.setRange(-180, 180)
                w.setDecimals(1)
                w.setValue(v)
            g.addWidget(s, r, 1)
            g.addWidget(e, r, 2)
            self.start.append(s)
            self.end.append(e)
        g.addWidget(dim_label("Speed °/s"), 4, 0)
        self.speed = QDoubleSpinBox()
        self.speed.setRange(1, 180)
        self.speed.setValue(20)
        g.addWidget(self.speed, 4, 1)
        g.addWidget(dim_label("Repeat"), 4, 2)
        self.repeat = QSpinBox()
        self.repeat.setRange(1, 50)
        g.addWidget(self.repeat, 4, 3)
        self.body.addLayout(g)

        row = QHBoxLayout()
        self.btn_x, self.btn_y, self.btn_z = (QPushButton(t) for t in ("Rotate X Axis", "Rotate Y Axis", "Rotate Z Axis"))
        for b in (self.btn_x, self.btn_y, self.btn_z):
            row.addWidget(b)
        self.body.addLayout(row)
        self.btn_full = QPushButton("Full 3-Axis Rotation")
        self.btn_full.setObjectName("primary")
        self.btn_home = QPushButton("Return to Home Position")
        r2 = QHBoxLayout()
        r2.addWidget(self.btn_full)
        r2.addWidget(self.btn_home)
        self.body.addLayout(r2)
        self.btn_stop = QPushButton("STOP ALL MOTORS · หยุดมอเตอร์ทั้งหมด")
        self.btn_stop.setObjectName("danger")
        self.body.addWidget(self.btn_stop)
        self.lbl_prog = dim_label("Mission: idle")
        self.body.addWidget(self.lbl_prog)

        rec = QHBoxLayout()
        self.btn_rec = QPushButton("● Record CSV")
        self.btn_rec.setCheckable(True)
        self.btn_open = QPushButton("Open folder")
        self.btn_plot = QPushButton("Plot CSV…")
        rec.addWidget(self.btn_rec)
        rec.addWidget(self.btn_open)
        rec.addWidget(self.btn_plot)
        self.body.addLayout(rec)
        self.lbl_rec = dim_label("CSV: not recording")
        self.lbl_rec.setWordWrap(True)
        self.body.addWidget(self.lbl_rec)

        self.btn_x.clicked.connect(lambda: self._axis(0))
        self.btn_y.clicked.connect(lambda: self._axis(1))
        self.btn_z.clicked.connect(lambda: self._axis(2))
        self.btn_full.clicked.connect(self._full)
        self.btn_home.clicked.connect(lambda: mission.return_home(self.speed.value()))
        self.btn_stop.clicked.connect(self.stop_all)
        self.btn_rec.toggled.connect(self._toggle_rec)
        self.btn_open.clicked.connect(self._open_folder)
        self.btn_plot.clicked.connect(self._plot_csv)
        mission.progress.connect(self.lbl_prog.setText)
        ctrl.sample.connect(self._on_sample)

    def _axis(self, i: int):
        self.mission.rotate_axis(i, self.start[i].value(), self.end[i].value(), self.speed.value(), self.repeat.value())

    def _full(self):
        self.mission.full_rotation([s.value() for s in self.start], [e.value() for e in self.end],
                                   self.speed.value(), self.repeat.value())

    def stop_all(self):
        self.mission.abort("Stop All Motors")
        self.ctrl.stop()

    # ---------------------------------------------------------------- CSV
    def _toggle_rec(self, on: bool):
        if on:
            note = "mode=" + ("SIMULATION (simulated angles)" if self.ctrl.mode == "SIM" else "HARDWARE (IMU measured)")
            p = self.logger.start(mode_note=note)
            self.btn_rec.setText("■ Stop recording")
            self.lbl_rec.setText(f"Recording → {p}")
        else:
            self.logger.stop()
            self.btn_rec.setText("● Record CSV")
            self.lbl_rec.setText(f"Saved {self.logger.rows} rows → {self.logger.path}")

    def _on_sample(self, s: dict):
        if self.logger.active:
            self.logger.write(s)
            if self.logger.rows % 25 == 0:
                self.lbl_rec.setText(f"Recording… {self.logger.rows} rows → {self.logger.path.name}")

    def _open_folder(self):
        LOG_DIR.mkdir(parents=True, exist_ok=True)
        try:
            if sys.platform.startswith("win"):
                os.startfile(str(LOG_DIR))  # type: ignore[attr-defined]
            elif sys.platform == "darwin":
                subprocess.Popen(["open", str(LOG_DIR)])
            else:
                subprocess.Popen(["xdg-open", str(LOG_DIR)])
        except Exception as e:
            self.lbl_rec.setText(f"Cannot open folder: {e}  ({LOG_DIR})")

    def _plot_csv(self):
        path, _ = QFileDialog.getOpenFileName(self, "Open CSV", str(LOG_DIR), "CSV (*.csv)")
        if not path:
            return
        from .csv_plot import show_csv_plot
        try:
            show_csv_plot(path)
        except Exception as e:
            self.lbl_rec.setText(f"Plot failed: {e}")

    def set_idle(self, idle_blocked: bool):
        for b in (self.btn_x, self.btn_y, self.btn_z, self.btn_full, self.btn_home):
            b.setEnabled(not idle_blocked)
