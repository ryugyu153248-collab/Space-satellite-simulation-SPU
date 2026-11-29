"""CSV experiment recorder."""
from __future__ import annotations

import csv
import datetime as _dt
from pathlib import Path

LOG_DIR = Path(__file__).resolve().parent / "logs"
COLUMNS = [
    "t_s", "mode", "mission",
    "target_roll", "target_pitch", "target_yaw",
    "actual_roll", "actual_pitch", "actual_yaw",
    "err_roll", "err_pitch", "err_yaw",
    "acc_x_g", "acc_y_g", "acc_z_g", "gyr_x_dps", "gyr_y_dps", "gyr_z_dps", "mag_x_uT", "mag_y_uT", "mag_z_uT",
    "status",
]


def default_path() -> Path:
    LOG_DIR.mkdir(parents=True, exist_ok=True)
    return LOG_DIR / f"run_{_dt.datetime.now():%Y%m%d_%H%M%S}.csv"


class CsvLogger:
    def __init__(self):
        self._f = None
        self._w = None
        self.path: Path | None = None
        self.rows = 0
        self._t0 = None

    @property
    def active(self) -> bool:
        return self._f is not None

    def start(self, path: Path | str | None = None, mode_note: str = "") -> Path:
        self.stop()
        self.path = Path(path) if path else default_path()
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self._f = open(self.path, "w", newline="", encoding="utf-8")
        self._f.write(f"# Satellite Attitude Simulator log, started {_dt.datetime.now().isoformat(timespec='seconds')}"
                      f"{' | ' + mode_note if mode_note else ''}\n")
        self._w = csv.writer(self._f)
        self._w.writerow(COLUMNS)
        self.rows = 0
        self._t0 = None
        return self.path

    def write(self, s: dict):
        """s: dict with t, mode, mission, target[3], actual[3], optional acc/gyr/mag, status."""
        if not self._w:
            return
        if self._t0 is None:
            self._t0 = s["t"]
        t, a = s["target"], s["actual"]
        blank = ["", "", ""]
        row = [f"{s['t'] - self._t0:.3f}", s["mode"], s.get("mission", "")]
        row += [f"{v:.2f}" for v in t] + [f"{v:.2f}" for v in a] + [f"{t[i] - a[i]:.2f}" for i in range(3)]
        for k in ("acc", "gyr", "mag"):
            v = s.get(k)
            row += [f"{x:.3f}" for x in v] if v else blank
        row.append(s.get("status", ""))
        self._w.writerow(row)
        self.rows += 1

    def stop(self):
        if self._f:
            self._f.close()
        self._f = self._w = None
