"""Hardware connection + board control + calibration launchers."""
from __future__ import annotations

from PySide6.QtCore import QTimer, Signal
from PySide6.QtWidgets import QComboBox, QGridLayout, QHBoxLayout, QLabel, QPushButton, QVBoxLayout

from communication.serial_link import BAUD_RATES, CONNECTED, CONNECTING, DEFAULT_BAUD, DISCONNECTED, SerialLink
from controllers.attitude_controller import HW, AttitudeController
from .widgets import Card, Led, dim_label


class ConnectionPanel(Card):
    calibrateServoRequested = Signal()
    connectRequested = Signal()          # main window switches to HW mode first

    def __init__(self, link: SerialLink, ctrl: AttitudeController):
        super().__init__("Hardware Connection · เชื่อมต่อ ESP32")
        self.link, self.ctrl = link, ctrl

        g = QGridLayout()
        g.setHorizontalSpacing(6)
        g.addWidget(dim_label("COM Port"), 0, 0)
        self.cmb_port = QComboBox()
        self.cmb_port.setMinimumWidth(150)
        self.btn_scan = QPushButton("Scan")
        g.addWidget(self.cmb_port, 0, 1)
        g.addWidget(self.btn_scan, 0, 2)
        g.addWidget(dim_label("Baud Rate"), 1, 0)
        self.cmb_baud = QComboBox()
        for b in BAUD_RATES:
            self.cmb_baud.addItem(str(b), b)
        self.cmb_baud.setCurrentIndex(BAUD_RATES.index(DEFAULT_BAUD))
        g.addWidget(self.cmb_baud, 1, 1, 1, 2)
        g.setColumnStretch(1, 1)
        self.body.addLayout(g)

        self.btn_connect = QPushButton("CONNECT · เชื่อมต่อ")
        self.btn_connect.setObjectName("primary")
        self.body.addWidget(self.btn_connect)

        st = QHBoxLayout()
        self.led = Led()
        self.lbl_state = QLabel("Disconnected")
        self.lbl_state.setObjectName("big")
        st.addWidget(self.led)
        st.addWidget(self.lbl_state)
        st.addStretch()
        self.body.addLayout(st)
        self.lbl_device = dim_label("Device: -")
        self.lbl_msg = dim_label("")
        self.lbl_msg.setWordWrap(True)
        self.lbl_link = dim_label("")
        self.body.addWidget(self.lbl_device)
        self.body.addWidget(self.lbl_msg)
        self.body.addWidget(self.lbl_link)

        row = QHBoxLayout()
        self.btn_arm = QPushButton("ARM SERVOS")
        self.btn_disarm = QPushButton("DISARM")
        row.addWidget(self.btn_arm)
        row.addWidget(self.btn_disarm)
        self.body.addLayout(row)
        self.btn_servo_cal = QPushButton("Servo Calibration… · ตั้งค่า/Calibrate Servo")
        self.body.addWidget(self.btn_servo_cal)
        cal = QHBoxLayout()
        self.btn_cal_gyro = QPushButton("Cal Gyro")
        self.btn_cal_gyro.setToolTip("วางบอร์ดนิ่ง ๆ ~4 วินาที")
        self.btn_cal_mag = QPushButton("Cal Mag")
        self.btn_cal_mag.setToolTip("หมุนบอร์ดรูปเลข 8 ทุกทิศทาง 20 วินาที")
        self.btn_zero = QPushButton("Set Zero")
        self.btn_zero.setToolTip("ตั้งทิศปัจจุบันเป็น Yaw = 0")
        for b in (self.btn_cal_gyro, self.btn_cal_mag, self.btn_zero):
            cal.addWidget(b)
        self.body.addLayout(cal)
        self.lbl_radio = dim_label("Wireless NRF24L01 (ESP32 #2): ยังไม่รองรับ / reserved for future")
        self.lbl_radio.setWordWrap(True)
        self.body.addWidget(self.lbl_radio)

        self.btn_scan.clicked.connect(self.scan)
        self.btn_connect.clicked.connect(self._toggle)
        self.btn_arm.clicked.connect(ctrl.arm)
        self.btn_disarm.clicked.connect(ctrl.disarm)
        self.btn_servo_cal.clicked.connect(self.calibrateServoRequested)
        self.btn_cal_gyro.clicked.connect(lambda: self._cal("gyro"))
        self.btn_cal_mag.clicked.connect(lambda: self._cal("mag"))
        self.btn_zero.clicked.connect(lambda: self._cal("zero"))
        link.stateChanged.connect(self._on_state)
        self._age = QTimer(self)
        self._age.setInterval(500)
        self._age.timeout.connect(self._update_age)
        self._age.start()
        self.scan()
        self._on_state(DISCONNECTED, "")

    def scan(self):
        cur = self.cmb_port.currentData()
        self.cmb_port.clear()
        ports = SerialLink.scan_ports()
        for dev, desc in ports:
            self.cmb_port.addItem(f"{dev}  {desc}".strip(), dev)
        if not ports:
            self.cmb_port.addItem("(no ports found)", None)
        idx = self.cmb_port.findData(cur)
        if idx >= 0:
            self.cmb_port.setCurrentIndex(idx)
        self.lbl_msg.setText(f"พบ {len(ports)} พอร์ต / {len(ports)} port(s) found")

    def _toggle(self):
        if self.link.state == DISCONNECTED:
            port = self.cmb_port.currentData()
            if not port:
                self.lbl_msg.setText("⚠ ไม่พบ COM Port - เสียบสาย USB แล้วกด Scan")
                self.lbl_msg.setStyleSheet("color:#ff3b4e;")
                return
            self.connectRequested.emit()
            self.link.connect_port(port, int(self.cmb_baud.currentData()))
        else:
            self.link.disconnect_port("Disconnected by user")

    def _cal(self, what: str):
        if not self.link.connected:
            self.lbl_msg.setText("⚠ ต้องเชื่อมต่อบอร์ดก่อน")
            return
        self.link.send("CALIBRATE", what=what, retries=3)

    def _on_state(self, st: str, msg: str):
        busy = st == CONNECTING
        self.cmb_port.setEnabled(st == DISCONNECTED)
        self.cmb_baud.setEnabled(st == DISCONNECTED)
        self.btn_scan.setEnabled(st == DISCONNECTED)
        self.btn_connect.setText("DISCONNECT · ตัดการเชื่อมต่อ" if st != DISCONNECTED else "CONNECT · เชื่อมต่อ")
        self.btn_connect.setObjectName("danger" if st != DISCONNECTED else "primary")
        self.btn_connect.setStyle(self.btn_connect.style())
        self.led.set({"DISCONNECTED": "off", "CONNECTING": "busy", "CONNECTED": "ok"}[st])
        self.lbl_state.setText({"DISCONNECTED": "Disconnected", "CONNECTING": "Connecting…", "CONNECTED": "Connected"}[st])
        ok = st == CONNECTED
        for b in (self.btn_arm, self.btn_disarm, self.btn_servo_cal, self.btn_cal_gyro, self.btn_cal_mag, self.btn_zero):
            b.setEnabled(ok)
        if st == CONNECTED:
            d = self.link.device
            self.lbl_device.setText(f"Device: {d.get('device', 'ESP32')}  ·  fw {d.get('fw', '?')}  ·  {self.link.port}")
            self.lbl_msg.setStyleSheet("")
            self.lbl_msg.setText("✔ บอร์ดตอบกลับ (PONG) · IMU: " + ("OK" if d.get("imu_ok") else "NOT FOUND ✖"))
        else:
            self.lbl_device.setText("Device: -")
            if msg:
                self.lbl_msg.setText(msg)
                self.lbl_msg.setStyleSheet("color:#ff3b4e;" if st == DISCONNECTED and ("ไม่" in msg or "Cannot" in msg or "error" in msg.lower()) else "")

    def _update_age(self):
        if self.link.connected:
            a = self.link.last_rx_age
            s = self.link.stats
            self.lbl_link.setText(f"Last RX {a:4.1f}s · RX {s['rx']} · TX {s['tx']} · bad {s['bad']} · timeout {s['timeouts']}")
            self.led.set("ok" if a < 1.5 else "warn" if a < 3 else "bad")
        else:
            self.lbl_link.setText("")
