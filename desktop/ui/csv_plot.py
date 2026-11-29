"""Open a recorded CSV in a Matplotlib window for post-experiment analysis."""
import csv

from matplotlib.backends.backend_qtagg import FigureCanvasQTAgg, NavigationToolbar2QT
from matplotlib.figure import Figure
from PySide6.QtWidgets import QDialog, QVBoxLayout

_windows = []


def show_csv_plot(path: str):
    rows = []
    with open(path, newline="", encoding="utf-8") as f:
        lines = [l for l in f if not l.startswith("#")]
    rows = list(csv.DictReader(lines))
    if not rows:
        raise ValueError("CSV has no data rows")
    t = [float(r["t_s"]) for r in rows]
    fig = Figure(figsize=(9, 7), facecolor="#0c1a2d", dpi=96)
    mode = rows[0].get("mode", "")
    for i, ax_name in enumerate(["roll", "pitch", "yaw"]):
        ax = fig.add_subplot(3, 1, i + 1)
        ax.set_facecolor("#081322")
        ax.plot(t, [float(r[f"target_{ax_name}"]) for r in rows], "--", color="#19d3ff", label="Target")
        ax.plot(t, [float(r[f"actual_{ax_name}"]) for r in rows], color="#2ee6a0" if mode == "HW" else "#ffb020", label=f"Actual ({mode})")
        ax.set_ylabel(f"{ax_name.title()} [deg]", color="#d6e6f5")
        ax.grid(True, color="#1d3a5c", alpha=0.6)
        ax.tick_params(colors="#9fb8d0")
        for s in ax.spines.values():
            s.set_color("#1d3a5c")
        if i == 0:
            ax.legend(facecolor="#0c1a2d", labelcolor="#d6e6f5", edgecolor="#1d3a5c")
            ax.set_title(path.split("/")[-1], color="#d6e6f5")
    ax.set_xlabel("time [s]", color="#d6e6f5")
    fig.tight_layout()
    dlg = QDialog()
    dlg.setWindowTitle("CSV analysis")
    lay = QVBoxLayout(dlg)
    canvas = FigureCanvasQTAgg(fig)
    lay.addWidget(NavigationToolbar2QT(canvas, dlg))
    lay.addWidget(canvas)
    dlg.resize(960, 740)
    _windows.append(dlg)
    dlg.show()
