"""Main window - Ground Control Station layout."""
from __future__ import annotations

from PySide6.QtCore import Qt, QTimer
from PySide6.QtGui import QKeySequence, QShortcut
from PySide6.QtWidgets import (QButtonGroup, QHBoxLayout, QLabel, QMainWindow, QMessageBox, QPushButton, QScrollArea,
                               QSplitter, QTabWidget, QVBoxLayout, QWidget)

from communication.serial_link import SerialLink
from controllers.attitude_controller import HW, SIM, AttitudeController
from controllers.mission import MissionRunner
from data.csv_logger import CsvLogger
from visualization.satellite_view import SatelliteView
from version import version_label, version_tooltip
from . import theme
from .attitude_panel import AttitudePanel
from .connection_panel import ConnectionPanel
from .console_panel import ConsolePanel
from .graph_panel import GraphPanel
from .hardware_panel import HardwarePanel
from .mission_panel import MissionPanel
from .sensor_panel import SensorPanel
from .servo_calibration_dialog import ServoCalibrationDialog


def _scroll(w: QWidget, width: int) -> QScrollArea:
    s = QScrollArea()
    s.setWidgetResizable(True)
    s.setWidget(w)
    s.setFixedWidth(width)
    s.setHorizontalScrollBarPolicy(Qt.ScrollBarAlwaysOff)
    return s


class MainWindow(QMainWindow):
    def __init__(self):
        super().__init__()
        self.setWindowTitle(f"Satellite Attitude Simulator · Ground Control Station · {version_label()}")
        self.resize(1560, 940)
        self.setMinimumSize(1180, 720)

        self.link = SerialLink(self)
        self.ctrl = AttitudeController(self.link, self)
        self.mission = MissionRunner(self.ctrl, self)
        self.logger = CsvLogger()
        self._dirty = True

        root = QWidget()
        root.setObjectName("root")
        self.setCentralWidget(root)
        v = QVBoxLayout(root)
        v.setContentsMargins(0, 0, 0, 0)
        v.setSpacing(0)
        v.addWidget(self._topbar())

        body = QHBoxLayout()
        body.setContentsMargins(10, 10, 10, 6)
        body.setSpacing(10)
        v.addLayout(body, 1)

        # left column
        self.conn = ConnectionPanel(self.link, self.ctrl)
        self.att = AttitudePanel(self.ctrl)
        left = QWidget()
        ll = QVBoxLayout(left)
        ll.setContentsMargins(0, 0, 6, 0)
        ll.addWidget(self.att)
        ll.addWidget(self.conn)
        ll.addStretch()
        body.addWidget(_scroll(left, 430))

        # center
        self.view = SatelliteView()
        self.graphs = GraphPanel(self.ctrl)
        self.console = ConsolePanel(self.link)
        tabs = QTabWidget()
        tabs.addTab(self.graphs, "Telemetry Graphs")
        tabs.addTab(self.console, "Serial Console")
        split = QSplitter(Qt.Vertical)
        split.addWidget(self.view)
        split.addWidget(tabs)
        split.setStretchFactor(0, 3)
        split.setStretchFactor(1, 2)
        split.setSizes([700, 250])
        body.addWidget(split, 1)

        # right column
        self.sens = SensorPanel(self.ctrl)
        self.hwp = HardwarePanel(self.ctrl, self.link)
        self.miss = MissionPanel(self.ctrl, self.mission, self.logger)
        right = QWidget()
        rl = QVBoxLayout(right)
        rl.setContentsMargins(0, 0, 6, 0)
        rl.addWidget(self.sens)
        rl.addWidget(self.hwp)
        rl.addWidget(self.miss)
        rl.addStretch()
        body.addWidget(_scroll(right, 380))

        # status bar
        self.msg = QLabel("Ready")
        self.statusBar().addWidget(self.msg, 1)
        self.ctrl.notice.connect(self._notice)
        self.link.stateChanged.connect(self._link_state)
        self.conn.calibrateServoRequested.connect(self._servo_cal)
        self.conn.connectRequested.connect(lambda: self.set_mode(HW, ask=False))
        self.ctrl.updated.connect(lambda: setattr(self, "_dirty", True))
        self.ctrl.modeChanged.connect(lambda _m: self._mode_changed())
        QShortcut(QKeySequence("Esc"), self, activated=self.ctrl.emergency_stop)

        self.timer = QTimer(self)
        self.timer.setInterval(33)
        self.timer.timeout.connect(self.refresh)
        self.timer.start()
        self._mode_changed()

    # ---------------------------------------------------------------- top bar
    def _topbar(self) -> QWidget:
        bar = QWidget()
        bar.setObjectName("topbar")
        h = QHBoxLayout(bar)
        h.setContentsMargins(14, 8, 14, 8)
        t = QLabel("SAT-ADCS  ·  GROUND CONTROL")
        t.setObjectName("appTitle")
        h.addWidget(t)
        h.addSpacing(24)
        self.btn_sim = QPushButton("SIMULATION · จำลอง")
        self.btn_hw = QPushButton("HARDWARE · ฮาร์ดแวร์")
        grp = QButtonGroup(self)
        for b in (self.btn_sim, self.btn_hw):
            b.setObjectName("mode")
            b.setCheckable(True)
            grp.addButton(b)
            h.addWidget(b)
        self.btn_sim.setChecked(True)
        self.btn_sim.clicked.connect(lambda: self.set_mode(SIM))
        self.btn_hw.clicked.connect(lambda: self.set_mode(HW))
        h.addSpacing(20)
        self.lbl_top = QLabel("")
        self.lbl_top.setObjectName("big")
        h.addWidget(self.lbl_top)
        h.addStretch()
        self.lbl_ver = QLabel(version_label())
        self.lbl_ver.setStyleSheet("color:#2ee6a0;border:1px solid #0b6b44;background:#06301f;border-radius:10px;padding:2px 10px;font-family:Consolas,monospace;")
        self.lbl_ver.setToolTip(version_tooltip())
        h.addWidget(self.lbl_ver)
        h.addSpacing(12)
        self.btn_estop = QPushButton("⛔  EMERGENCY STOP  (Esc)")
        self.btn_estop.setObjectName("estop")
        self.btn_estop.clicked.connect(self.ctrl.emergency_stop)
        h.addWidget(self.btn_estop)
        return bar

    # ----------------------------------------------------------------- modes
    def set_mode(self, mode: str, ask: bool = True):
        if mode == self.ctrl.mode:
            self._sync_mode_buttons()
            return
        if mode == SIM and self.link.state != "DISCONNECTED" and ask:
            if QMessageBox.question(self, "Switch to Simulation",
                                    "โหมด Simulation จะตัดการเชื่อมต่อ ESP32 (ไม่ปะปนข้อมูลจำลองกับฮาร์ดแวร์)\nต้องการดำเนินการต่อ?") != QMessageBox.Yes:
                self._sync_mode_buttons()
                return
            self.mission.abort("mode change")
            self.link.disconnect_port("Disconnected (switched to Simulation)")
        self.mission.abort("mode change")
        self.ctrl.set_mode(mode)

    def _sync_mode_buttons(self):
        self.btn_sim.setChecked(self.ctrl.mode == SIM)
        self.btn_hw.setChecked(self.ctrl.mode == HW)

    def _mode_changed(self):
        self._sync_mode_buttons()
        sim = self.ctrl.mode == SIM
        self.lbl_top.setText("● SIMULATION — ข้อมูลทั้งหมดเป็นค่าจำลอง" if sim else "● HARDWARE — ข้อมูลจากเซนเซอร์จริง")
        self.lbl_top.setStyleSheet(f"color:{theme.SIM_COLOR if sim else theme.HW_COLOR};")
        self._dirty = True

    # --------------------------------------------------------------- refresh
    def refresh(self):
        if not self._dirty:
            return
        self._dirty = False
        c = self.ctrl
        act = c.actual
        self.view.set_attitude(act, c.target)
        if c.mode == SIM:
            self.view.set_badge("SIMULATION · simulated attitude", theme.SIM_COLOR)
        elif act is None:
            self.view.set_badge("HARDWARE · NO DATA (not connected)", theme.AMBER)
        else:
            self.view.set_badge("HARDWARE · live IMU attitude", theme.HW_COLOR)
        self.att.refresh()
        self.sens.refresh()
        self.hwp.refresh()
        ok, _ = c.can_drive()
        self.miss.set_idle(not ok)
        a = self.conn
        a.btn_arm.setText("ARM SERVOS" if not (c.hw and c.hw.armed) else "ARMED ✔")

    def _notice(self, level: str, text: str):
        col = {"info": theme.TEXT, "warn": theme.AMBER, "error": theme.RED}.get(level, theme.TEXT)
        self.msg.setText(text)
        self.msg.setStyleSheet(f"color:{col};")
        self.console.add("INFO" if level != "error" else "ERR", text)

    def _link_state(self, st: str, msg: str):
        self._notice("info" if st != "DISCONNECTED" or not msg else "warn", msg or st)
        self._dirty = True

    def _servo_cal(self):
        dlg = ServoCalibrationDialog(self.link, self.ctrl.hw_cfg, self)
        dlg.exec()

    def closeEvent(self, e):
        try:
            self.mission.abort("closing")
            if self.link.connected:
                self.link.send("STOP", retries=0)          # hold position; firmware watchdog keeps holding
            self.logger.stop()
            self.link.disconnect_port("closing")
        finally:
            super().closeEvent(e)
