"""USB-Serial link to the ESP32.

* Reading/writing runs in a worker thread -> the UI never blocks on Serial I/O.
* Every command carries a sequence number; the board must answer with ACK/NACK/PONG.
  Unanswered commands are re-sent (retries) and finally reported as timeouts.
* Handshake (PING/PONG) verifies that the port really is our ESP32 firmware.
"""
from __future__ import annotations

import queue
import time
from itertools import count

import serial
import serial.tools.list_ports
from PySide6.QtCore import QObject, QThread, QTimer, Signal

from . import protocol

DISCONNECTED, CONNECTING, CONNECTED = "DISCONNECTED", "CONNECTING", "CONNECTED"
BAUD_RATES = [9600, 57600, 115200, 230400, 460800, 921600]
DEFAULT_BAUD = 115200


class _IoThread(QThread):
    line = Signal(str)
    failed = Signal(str)

    def __init__(self, ser: serial.Serial):
        super().__init__()
        self.ser = ser
        self.txq: "queue.Queue[bytes]" = queue.Queue()
        self._run = True

    def stop(self):
        self._run = False

    def run(self):
        buf = bytearray()
        ser = self.ser
        try:
            while self._run:
                try:
                    while True:
                        ser.write(self.txq.get_nowait())
                except queue.Empty:
                    pass
                data = ser.read(ser.in_waiting or 1)
                if data:
                    buf.extend(data)
                    while True:
                        i = buf.find(b"\n")
                        if i < 0:
                            break
                        raw = bytes(buf[:i])
                        del buf[: i + 1]
                        self.line.emit(raw.decode("utf-8", errors="replace").rstrip("\r"))
                    if len(buf) > 4096:       # garbage without newline
                        buf.clear()
        except (serial.SerialException, OSError) as e:
            self.failed.emit(str(e))
        finally:
            try:
                ser.close()
            except Exception:
                pass


class SerialLink(QObject):
    stateChanged = Signal(str, str)        # state, message
    deviceInfo = Signal(dict)              # pong payload
    telemetry = Signal(dict)
    config = Signal(dict)
    event = Signal(dict)
    ack = Signal(int, str, bool, str)      # seq, cmd, ok, err
    commandFailed = Signal(str, str)       # cmd, reason
    log = Signal(str, str)                 # direction (TX/RX/INFO/ERR), text
    badLine = Signal(str)

    HANDSHAKE_TIMEOUT_S = 6.0
    ACK_TIMEOUT_S = 0.6
    SILENCE_WARN_S = 3.0

    def __init__(self, parent=None):
        super().__init__(parent)
        self.state = DISCONNECTED
        self.port = ""
        self.baud = DEFAULT_BAUD
        self.device: dict = {}
        self._io: _IoThread | None = None
        self._seq = count(1)
        self._pending: dict[int, dict] = {}
        self._last_rx = 0.0
        self._silent = False
        self._hs_start = 0.0
        self._timer = QTimer(self)
        self._timer.setInterval(150)
        self._timer.timeout.connect(self._tick)
        self._ka = QTimer(self)
        self._ka.setInterval(1000)
        self._ka.timeout.connect(lambda: self.send("PING", retries=0))
        self.stats = {"rx": 0, "tx": 0, "bad": 0, "timeouts": 0}

    # ------------------------------------------------------------------ ports
    @staticmethod
    def scan_ports() -> list[tuple[str, str]]:
        return [(p.device, p.description or "") for p in sorted(serial.tools.list_ports.comports())]

    @property
    def connected(self) -> bool:
        return self.state == CONNECTED

    @property
    def last_rx_age(self) -> float:
        return (time.monotonic() - self._last_rx) if self._last_rx else float("inf")

    # --------------------------------------------------------------- lifecycle
    def connect_port(self, port: str, baud: int = DEFAULT_BAUD):
        if self.state != DISCONNECTED:
            return
        try:
            ser = serial.Serial()
            ser.port, ser.baudrate, ser.timeout, ser.write_timeout = port, baud, 0.02, 0.5
            ser.dtr = False          # พยายามไม่ให้ ESP32 รีเซ็ตตอนเปิดพอร์ต
            ser.rts = False
            ser.open()
        except (serial.SerialException, OSError, ValueError) as e:
            self.log.emit("ERR", f"Cannot open {port}: {e}")
            self.stateChanged.emit(DISCONNECTED, f"เปิดพอร์ตไม่ได้ / Cannot open {port}: {e}")
            return
        self.port, self.baud = port, baud
        self.device = {}
        self._pending.clear()
        self.stats = {"rx": 0, "tx": 0, "bad": 0, "timeouts": 0}
        self._io = _IoThread(ser)
        self._io.line.connect(self._on_line)
        self._io.failed.connect(self._on_failed)
        self._io.start()
        self._set_state(CONNECTING, f"Handshake on {port} @ {baud} ...")
        self._hs_start = time.monotonic()
        self._last_rx = 0.0
        self._silent = False
        self._timer.start()
        self.send("PING", retries=0)

    def disconnect_port(self, message: str = "Disconnected"):
        if self.state == DISCONNECTED:
            return
        self._timer.stop()
        self._ka.stop()
        if self._io:
            self._io.stop()
            self._io.wait(500)
            self._io = None
        self._pending.clear()
        self._set_state(DISCONNECTED, message)

    def _set_state(self, st: str, msg: str = ""):
        self.state = st
        self.log.emit("INFO", f"[{st}] {msg}")
        self.stateChanged.emit(st, msg)

    # ----------------------------------------------------------------- sending
    def send(self, cmd: str, retries: int = 2, **fields) -> int:
        """Queue a command. Returns the sequence number (0 if not sent)."""
        if self._io is None:
            return 0
        seq = next(self._seq)
        data = protocol.encode(cmd, seq, **fields)
        self._io.txq.put(data)
        self.stats["tx"] += 1
        if cmd not in ("PING", "SET_ANGLE", "GET_TELEMETRY") or self.state == CONNECTING:
            self.log.emit("TX", data.decode().strip())
        if retries >= 0:
            self._pending[seq] = {"cmd": cmd, "data": data, "t": time.monotonic(), "left": retries}
        return seq

    # --------------------------------------------------------------- receiving
    def _on_line(self, text: str):
        if not text.strip():
            return
        self._last_rx = time.monotonic()
        try:
            msg = protocol.decode(text)
        except protocol.ProtocolError as e:
            if text.lstrip().startswith("{"):
                self.stats["bad"] += 1
                self.badLine.emit(text)
                self.log.emit("ERR", f"bad frame ({e}): {text[:120]}")
            else:
                self.log.emit("INFO", text)          # boot log ของ ESP32 (# ...)
            return
        self.stats["rx"] += 1
        if self._silent:
            self._silent = False
            self.log.emit("INFO", "Link data resumed")
        t = msg["type"]
        seq = msg.get("seq")
        if seq in self._pending:
            self._pending.pop(seq, None)
        if t == "telemetry":
            self.telemetry.emit(msg)
            return
        if t == "pong":
            if self.state == CONNECTING:
                self.device = msg
                self._set_state(CONNECTED, f"{msg.get('device', 'ESP32')} fw {msg.get('fw', '?')}")
                self.deviceInfo.emit(msg)
                self._ka.start()
            return
        self.log.emit("RX", text.strip())
        if t in ("ack", "nack"):
            ok = t == "ack"
            err = msg.get("err", "")
            self.ack.emit(int(seq or 0), msg.get("cmd", ""), ok, err)
            if not ok:
                self.commandFailed.emit(msg.get("cmd", ""), protocol.NACK_TEXT.get(err, err))
        elif t == "config":
            self.config.emit(msg)
        elif t == "event":
            self.event.emit(msg)

    def _on_failed(self, err: str):
        self.log.emit("ERR", f"Serial error: {err}")
        self.disconnect_port(f"สายหลุด / Serial error: {err}")

    # ------------------------------------------------------------------ timers
    def _tick(self):
        now = time.monotonic()
        if self.state == CONNECTING:
            if now - self._hs_start > self.HANDSHAKE_TIMEOUT_S:
                self.disconnect_port("บอร์ดไม่ตอบกลับ (No PONG) - ตรวจสอบ firmware / baud rate / พอร์ต")
                return
            if int((now - self._hs_start) / 0.5) != int((now - 0.15 - self._hs_start) / 0.5):
                self.send("PING", retries=0)
            return
        if self.state != CONNECTED:
            return
        for seq, p in list(self._pending.items()):
            if now - p["t"] > self.ACK_TIMEOUT_S:
                if p["left"] > 0 and self._io:
                    p["left"] -= 1
                    p["t"] = now
                    self._io.txq.put(p["data"])
                else:
                    del self._pending[seq]
                    self.stats["timeouts"] += 1
                    if p["cmd"] != "PING":
                        self.commandFailed.emit(p["cmd"], "Timeout: บอร์ดไม่ตอบกลับ (no ACK)")
        if not self._silent and now - self._last_rx > self.SILENCE_WARN_S:
            self._silent = True
            self.commandFailed.emit("LINK", "ไม่ได้รับข้อมูลจากบอร์ดเกิน 3 วินาที")
