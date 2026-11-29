"""Real-time telemetry graphs (Matplotlib embedded in Qt).

Redraw is throttled to ~6 fps and uses set_data() on existing lines, so a continuous
serial stream never blocks the UI thread.
"""
from __future__ import annotations

from collections import deque

import numpy as np
from matplotlib.backends.backend_qtagg import FigureCanvasQTAgg
from matplotlib.figure import Figure
from PySide6.QtCore import QTimer
from PySide6.QtWidgets import QCheckBox, QComboBox, QHBoxLayout, QLabel, QPushButton, QTabWidget, QVBoxLayout, QWidget

from controllers.attitude_controller import AttitudeController

BGC, AXC, GRID, TXT = "#0c1a2d", "#081322", "#1d3a5c", "#b5cde4"
NAMES = ["Roll", "Pitch", "Yaw"]
COLS = ["#ff5f5f", "#4be07a", "#5b95ff"]


def _style(ax):
    ax.set_facecolor(AXC)
    ax.grid(True, color=GRID, alpha=0.7, linewidth=0.6)
    ax.tick_params(colors=TXT, labelsize=8)
    for s in ax.spines.values():
        s.set_color(GRID)


class GraphPanel(QWidget):
    def __init__(self, ctrl: AttitudeController):
        super().__init__()
        self.ctrl = ctrl
        self.t = deque(maxlen=8000)
        self.tgt = [deque(maxlen=8000) for _ in range(3)]
        self.act = [deque(maxlen=8000) for _ in range(3)]
        self._t0 = None
        self.paused = False

        lay = QVBoxLayout(self)
        lay.setContentsMargins(4, 4, 4, 4)
        bar = QHBoxLayout()
        bar.addWidget(QLabel("Time window:"))
        self.cmb = QComboBox()
        for s in (10, 30, 60, 120, 300):
            self.cmb.addItem(f"{s} s", s)
        self.cmb.setCurrentIndex(1)
        bar.addWidget(self.cmb)
        self.chk_pause = QCheckBox("Pause (หยุดบันทึกกราฟ)")
        self.btn_clear = QPushButton("Clear")
        self.src = QLabel("")
        bar.addWidget(self.chk_pause)
        bar.addWidget(self.btn_clear)
        bar.addStretch()
        bar.addWidget(self.src)
        lay.addLayout(bar)

        self.tabs = QTabWidget()
        lay.addWidget(self.tabs, 1)
        # --- tab 1: angle vs time
        self.fig1 = Figure(facecolor=BGC, dpi=96)
        self.cv1 = FigureCanvasQTAgg(self.fig1)
        self.axs, self.l_tgt, self.l_act = [], [], []
        for i in range(3):
            ax = self.fig1.add_subplot(3, 1, i + 1)
            _style(ax)
            ax.set_ylabel(f"{NAMES[i]} [°]", color=TXT, fontsize=8)
            lt, = ax.plot([], [], "--", color="#19d3ff", lw=1.2, label="Target")
            la, = ax.plot([], [], color=COLS[i], lw=1.6, label="Actual")
            self.axs.append(ax)
            self.l_tgt.append(lt)
            self.l_act.append(la)
        for ax in self.axs[:2]:
            ax.tick_params(labelbottom=False)
        self.axs[0].legend(loc="upper left", fontsize=7, facecolor=BGC, edgecolor=GRID, labelcolor=TXT, ncol=2)
        self.axs[2].set_xlabel("time [s]", color=TXT, fontsize=8)
        self.fig1.subplots_adjust(left=0.08, right=0.99, top=0.97, bottom=0.12, hspace=0.25)
        self.tabs.addTab(self.cv1, "Roll / Pitch / Yaw vs Time")
        # --- tab 2: target vs actual
        self.fig2 = Figure(facecolor=BGC, dpi=96)
        self.cv2 = FigureCanvasQTAgg(self.fig2)
        self.ax2 = self.fig2.add_subplot(1, 1, 1)
        _style(self.ax2)
        self.ax2.set_xlabel("Target angle [°]", color=TXT, fontsize=8)
        self.ax2.set_ylabel("Actual angle [°]", color=TXT, fontsize=8)
        self.diag, = self.ax2.plot([-180, 180], [-180, 180], color="#445a75", lw=1, ls=":")
        self.l_xy = [self.ax2.plot([], [], ".", ms=3, color=COLS[i], label=NAMES[i])[0] for i in range(3)]
        self.ax2.legend(fontsize=7, facecolor=BGC, edgecolor=GRID, labelcolor=TXT, loc="upper left")
        self.fig2.subplots_adjust(left=0.09, right=0.98, top=0.97, bottom=0.14)
        self.tabs.addTab(self.cv2, "Target vs Actual")

        self.btn_clear.clicked.connect(self.clear)
        self.chk_pause.toggled.connect(lambda v: setattr(self, "paused", v))
        ctrl.sample.connect(self.add_sample)
        ctrl.modeChanged.connect(lambda _m: self.clear())
        self.timer = QTimer(self)
        self.timer.setInterval(160)
        self.timer.timeout.connect(self.redraw)
        self.timer.start()

    def clear(self):
        self.t.clear()
        for d in self.tgt + self.act:
            d.clear()
        self._t0 = None
        self.redraw(force=True)

    def add_sample(self, s: dict):
        if self.paused:
            return
        if self._t0 is None:
            self._t0 = s["t"]
        self.t.append(s["t"] - self._t0)
        for i in range(3):
            self.tgt[i].append(s["target"][i])
            self.act[i].append(s["actual"][i])

    def redraw(self, force=False):
        if not self.isVisible():
            return
        mode = self.ctrl.mode
        self.src.setText("Source: SIMULATION (simulated)" if mode == "SIM" else "Source: HARDWARE (IMU measured)")
        self.src.setStyleSheet("color:#7fd6ff;" if mode == "SIM" else "color:#2ee6a0;")
        if not self.t:
            return
        t = np.fromiter(self.t, float)
        win = self.cmb.currentData()
        if self.tabs.currentIndex() == 0:
            t1 = t[-1]
            m = t >= t1 - win
            for i in range(3):
                tg = np.fromiter(self.tgt[i], float)
                ac = np.fromiter(self.act[i], float)
                self.l_tgt[i].set_data(t[m], tg[m])
                self.l_act[i].set_data(t[m], ac[m])
                ax = self.axs[i]
                ax.set_xlim(max(0.0, t1 - win), max(win, t1))
                lo, hi = min(tg[m].min(), ac[m].min()), max(tg[m].max(), ac[m].max())
                pad = max(8.0, (hi - lo) * 0.15)
                ax.set_ylim(lo - pad, hi + pad)
            self.cv1.draw_idle()
        else:
            m = t >= t[-1] - win
            lim = 10
            for i in range(3):
                tg = np.fromiter(self.tgt[i], float)[m]
                ac = np.fromiter(self.act[i], float)[m]
                self.l_xy[i].set_data(tg, ac)
                if len(tg):
                    lim = max(lim, np.abs(tg).max(), np.abs(ac).max())
            self.ax2.set_xlim(-lim * 1.1, lim * 1.1)
            self.ax2.set_ylim(-lim * 1.1, lim * 1.1)
            self.cv2.draw_idle()
