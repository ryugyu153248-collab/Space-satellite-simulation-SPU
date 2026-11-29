"""Communication protocol: JSON lines (one JSON object per '\\n') over USB Serial.

PC -> ESP32 : {"type":"command","cmd":"SET_ANGLE","seq":12,"roll":30,"pitch":45,"yaw":90}
ESP32 -> PC : {"type":"ack","seq":12,"cmd":"SET_ANGLE","ok":true}
              {"type":"nack","seq":12,"cmd":"SET_ANGLE","ok":false,"err":"NOT_ARMED"}
              {"type":"pong", ...}  {"type":"telemetry", ...}  {"type":"config", ...}  {"type":"event", ...}
"""
from __future__ import annotations

import json
import math

COMMANDS = {
    "PING", "SET_ANGLE", "HOME", "STOP", "GET_TELEMETRY", "CALIBRATE",   # required set
    "ARM", "DISARM", "GET_CONFIG", "SET_CONFIG", "SERVO_TEST", "STREAM",  # extensions
}
MSG_TYPES = {"ack", "nack", "pong", "telemetry", "config", "event"}

NACK_TEXT = {
    "NOT_ARMED": "Servo ยังไม่ ARM (กดปุ่ม ARM SERVOS ก่อน)",
    "SERVO_NOT_CALIBRATED": "ยังไม่ผ่านการ Calibrate Servo (เปิด Servo Calibration แล้วกด Confirm)",
    "ESTOP_LATCHED": "Emergency Stop ถูกล็อกอยู่ (ต้อง ARM ใหม่)",
    "BAD_ARG": "ค่าพารามิเตอร์ไม่ถูกต้อง",
    "BAD_JSON": "บอร์ดอ่าน JSON ไม่ได้ (ข้อมูลเสียหาย)",
    "UNKNOWN_CMD": "บอร์ดไม่รู้จักคำสั่งนี้ (firmware เวอร์ชันไม่ตรง?)",
    "IMU_FAIL": "ไม่พบ MPU9250 (ตรวจสาย I2C)",
    "MAG_FAIL": "ไม่พบ Magnetometer (AK8963)",
    "BAD_PULSE_RANGE": "ช่วงพัลส์ไม่ถูกต้อง (500-2500 us และ min<max)",
    "BAD_OFFSET": "Offset ต้องอยู่ระหว่าง 0-180",
    "BAD_LIMITS": "Limit ไม่ถูกต้อง",
    "BAD_MOTION_LIMITS": "ความเร็ว/ความเร่งไม่ถูกต้อง",
    "LINE_TOO_LONG": "ข้อความยาวเกินไป",
}


class ProtocolError(ValueError):
    pass


def encode(cmd: str, seq: int | None = None, **fields) -> bytes:
    cmd = cmd.upper()
    if cmd not in COMMANDS:
        raise ProtocolError(f"unknown command {cmd}")
    msg: dict = {"type": "command", "cmd": cmd}
    if seq is not None:
        msg["seq"] = seq
    msg.update(fields)
    return (json.dumps(msg, separators=(",", ":")) + "\n").encode("utf-8")


def _finite(v) -> bool:
    return isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v)


def decode(line: str) -> dict:
    """Parse + validate one received line. Raises ProtocolError on bad data."""
    line = line.strip()
    if not line.startswith("{"):
        raise ProtocolError("not a JSON line")
    try:
        msg = json.loads(line)
    except json.JSONDecodeError as e:
        raise ProtocolError(f"bad JSON: {e}") from e
    if not isinstance(msg, dict) or msg.get("type") not in MSG_TYPES:
        raise ProtocolError("missing/unknown 'type'")
    if msg["type"] == "telemetry":
        for k in ("roll", "pitch", "yaw"):
            if not _finite(msg.get(k)) or abs(msg[k]) > 720:
                raise ProtocolError(f"telemetry field '{k}' invalid")
        for k in ("acc", "gyr", "mag"):
            v = msg.get(k)
            if v is not None and not (isinstance(v, list) and len(v) == 3 and all(_finite(x) for x in v)):
                raise ProtocolError(f"telemetry field '{k}' invalid")
    return msg
