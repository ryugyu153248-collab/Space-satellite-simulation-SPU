"""Data models for hardware telemetry."""
from __future__ import annotations

from dataclasses import dataclass, field


@dataclass
class Telemetry:
    t_ms: int = 0
    roll: float = 0.0
    pitch: float = 0.0
    yaw: float = 0.0
    status: str = "OK"
    target: list = field(default_factory=lambda: [0.0, 0.0, 0.0])
    cmd_pos: list = field(default_factory=lambda: [0.0, 0.0, 0.0])
    acc: list = field(default_factory=lambda: [0.0, 0.0, 0.0])    # g
    gyr: list = field(default_factory=lambda: [0.0, 0.0, 0.0])    # deg/s
    mag: list = field(default_factory=lambda: [0.0, 0.0, 0.0])    # uT
    armed: bool = False
    cal_servo: bool = False
    cal_imu: bool = False
    imu_ok: bool = True
    mag_ok: bool = True

    @classmethod
    def from_msg(cls, m: dict) -> "Telemetry":
        g = m.get
        return cls(
            t_ms=int(g("t", 0)), roll=float(m["roll"]), pitch=float(m["pitch"]), yaw=float(m["yaw"]),
            status=str(g("status", "OK")),
            target=list(g("target", [0, 0, 0])), cmd_pos=list(g("cmd_pos", [0, 0, 0])),
            acc=list(g("acc", [0, 0, 0])), gyr=list(g("gyr", [0, 0, 0])), mag=list(g("mag", [0, 0, 0])),
            armed=bool(g("armed", False)), cal_servo=bool(g("cal_servo", False)),
            cal_imu=bool(g("cal_imu", False)), imu_ok=bool(g("imu_ok", True)), mag_ok=bool(g("mag_ok", True)),
        )

    @property
    def angles(self):
        return [self.roll, self.pitch, self.yaw]
