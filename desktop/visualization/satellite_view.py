"""3D CubeSat view (pyqtgraph.opengl).

 * mouse drag = rotate camera, wheel = zoom, "Reset view" = default camera
 * fixed world axes (dim) + body axes (rotate with the satellite) labelled X/Y/Z
 * gimbal reference rings: Yaw ring (fixed), Pitch ring (follows yaw), Roll ring (follows yaw+pitch)
 * cyan wireframe "ghost" = TARGET attitude, solid satellite = ACTUAL (simulated or measured)
"""
from __future__ import annotations

import numpy as np
import pyqtgraph as pg
import pyqtgraph.opengl as gl
from PySide6.QtCore import Qt
from PySide6.QtGui import QColor, QMatrix4x4
from PySide6.QtWidgets import QLabel, QPushButton, QVBoxLayout, QWidget

from .math3d import euler_to_matrix, matrix4, rot_y, rot_z

GOLD = (0.95, 0.72, 0.15, 1.0)
PANEL = (0.12, 0.38, 0.95, 1.0)
CYAN = (0.0, 0.85, 1.0, 1.0)
AXIS_COL = {"x": (1.0, 0.25, 0.25, 1), "y": (0.25, 0.9, 0.35, 1), "z": (0.3, 0.55, 1.0, 1)}


def _box(size, center, color, edge=(0, 0, 0, 0.25)):
    sx, sy, sz = (s / 2 for s in size)
    v = np.array([[x, y, z] for x in (-sx, sx) for y in (-sy, sy) for z in (-sz, sz)], float) + np.array(center, float)
    f = np.array([[0, 1, 3], [0, 3, 2], [4, 6, 7], [4, 7, 5], [0, 4, 5], [0, 5, 1],
                  [2, 3, 7], [2, 7, 6], [0, 2, 6], [0, 6, 4], [1, 5, 7], [1, 7, 3]])
    shade = np.repeat([0.70, 0.85, 0.75, 0.90, 0.55, 1.00], 2)          # per-face brightness (fake lighting)
    cols = np.array([[color[0] * k, color[1] * k, color[2] * k, color[3]] for k in shade])
    md = gl.MeshData(vertexes=v, faces=f, faceColors=cols)
    it = gl.GLMeshItem(meshdata=md, smooth=False, drawEdges=True, edgeColor=edge, shader=None, glOptions="opaque")
    return it


def _box_wire(size):
    s = size / 2
    c = np.array([[x, y, z] for x in (-s, s) for y in (-s, s) for z in (-s, s)], float)
    edges = [(0, 1), (2, 3), (4, 5), (6, 7), (0, 2), (1, 3), (4, 6), (5, 7), (0, 4), (1, 5), (2, 6), (3, 7)]
    pts = np.array([c[i] for e in edges for i in e])
    return pts


def _circle(radius, plane, n=96):
    t = np.linspace(0, 2 * np.pi, n)
    a, b = radius * np.cos(t), radius * np.sin(t)
    z = np.zeros_like(t)
    return {"xy": np.c_[a, b, z], "xz": np.c_[a, z, b], "yz": np.c_[z, a, b]}[plane]


class SatelliteView(QWidget):
    def __init__(self, parent=None):
        super().__init__(parent)
        lay = QVBoxLayout(self)
        lay.setContentsMargins(0, 0, 0, 0)
        self.view = gl.GLViewWidget()
        self.view.setBackgroundColor(QColor(5, 10, 20))
        lay.addWidget(self.view)
        self._reset_camera()

        grid = gl.GLGridItem()
        grid.setSize(12, 12)
        grid.setSpacing(1, 1)
        grid.setColor((60, 110, 160, 70))
        grid.translate(0, 0, -3.2)
        self.view.addItem(grid)

        # --- satellite body (rotating) ---
        self.body_items = []
        body = _box((2, 2, 2), (0, 0, 0), GOLD)
        self.body_items.append(body)
        for sgn in (-1, 1):
            self.body_items.append(_box((1.8, 2.6, 0.07), (0, sgn * 2.45, 0), PANEL, edge=(0.4, 0.8, 1, 0.9)))
            self.body_items.append(_box((0.12, 0.5, 0.05), (0, sgn * 1.2, 0), (0.6, 0.6, 0.6, 1)))   # hinge arm
        self.body_items.append(_box((0.6, 0.6, 0.12), (0, 0, 1.06), (0.1, 0.15, 0.5, 1)))               # IMU board
        ant = gl.GLLinePlotItem(pos=np.array([[0, 0, 1.1], [0, 0, 2.3]]), color=(0.85, 0.85, 0.9, 1), width=3, antialias=True)
        self.body_items.append(ant)
        # body axes lines
        self._body_axes = {}
        L = 2.9
        for k, v in (("x", [L, 0, 0]), ("y", [0, L, 0]), ("z", [0, 0, L])):
            it = gl.GLLinePlotItem(pos=np.array([[0, 0, 0], v], float), color=AXIS_COL[k], width=3, antialias=True)
            self._body_axes[k] = (it, np.array(v, float))
            self.body_items.append(it)
        for it in self.body_items:
            self.view.addItem(it)
        self._body_labels = {}
        names = {"x": "X Roll", "y": "Y Pitch", "z": "Z Yaw"}
        for k, (it, v) in self._body_axes.items():
            lab = gl.GLTextItem(pos=v * 1.08, text=names[k], color=QColor.fromRgbF(*AXIS_COL[k]))
            self._body_labels[k] = lab
            self.view.addItem(lab)

        # --- target ghost ---
        self.ghost = gl.GLLinePlotItem(pos=_box_wire(2.2), mode="lines", color=CYAN, width=2, antialias=True)
        self.view.addItem(self.ghost)
        self.ghost_axes = gl.GLLinePlotItem(pos=np.array([[0, 0, 0], [3.4, 0, 0], [0, 0, 0], [0, 3.4, 0], [0, 0, 0], [0, 0, 3.4]], float),
                                            mode="lines", color=(0, 0.85, 1, 0.45), width=1)
        self.view.addItem(self.ghost_axes)

        # --- fixed world axes ---
        for k, v in (("x", [4.6, 0, 0]), ("y", [0, 4.6, 0]), ("z", [0, 0, 4.6])):
            c = tuple(0.55 * np.array(AXIS_COL[k][:3])) + (0.9,)
            self.view.addItem(gl.GLLinePlotItem(pos=np.array([[0, 0, 0], v], float), color=c, width=1.5, antialias=True))
            self.view.addItem(gl.GLTextItem(pos=np.array(v) * 1.04, text=k.upper(), color=QColor.fromRgbF(*c)))

        # --- gimbal rings ---
        self._ring_pts = {"yaw": _circle(3.7, "xy"), "pitch": _circle(3.35, "xz"), "roll": _circle(3.0, "yz")}
        ring_col = {"yaw": AXIS_COL["z"], "pitch": AXIS_COL["y"], "roll": AXIS_COL["x"]}
        self.rings = {}
        for k, pts in self._ring_pts.items():
            c = tuple(ring_col[k][:3]) + (0.75,)
            it = gl.GLLinePlotItem(pos=pts, color=c, width=2, antialias=True)
            self.rings[k] = it
            self.view.addItem(it)

        self.show_ghost = True
        self.has_data = True
        self._build_overlay()
        self.set_attitude([0, 0, 0], [0, 0, 0])

    # ---------------------------------------------------------------- overlay
    def _build_overlay(self):
        self.badge = QLabel(self.view)
        self.badge.move(12, 10)
        self.readout = QLabel(self.view)
        self.readout.setObjectName("viewReadout")
        self.hint = QLabel("ลากเมาส์ = หมุนกล้อง · ล้อเมาส์ = ซูม   |   ● ทึบ = Actual   ◌ ฟ้า = Target", self.view)
        self.hint.setObjectName("viewHint")
        self.reset_btn = QPushButton("Reset view", self.view)
        self.reset_btn.setObjectName("smallBtn")
        self.reset_btn.clicked.connect(self._reset_camera)
        self.badge.setStyleSheet("background:rgba(0,0,0,150);color:#7fe;padding:4px 10px;border-radius:4px;font-weight:bold;")
        self.readout.setStyleSheet("background:rgba(0,0,0,150);color:#cfe9ff;padding:6px 10px;border-radius:4px;"
                                   "font-family:Consolas,'DejaVu Sans Mono',monospace;font-size:13px;")
        self.hint.setStyleSheet("background:transparent;color:#6f8fb0;font-size:11px;")

    def resizeEvent(self, e):
        super().resizeEvent(e)
        h, w = self.view.height(), self.view.width()
        self.readout.adjustSize()
        self.readout.move(12, h - self.readout.height() - 30)
        self.hint.adjustSize()
        self.hint.move(12, h - 22)
        self.reset_btn.adjustSize()
        self.reset_btn.move(w - self.reset_btn.width() - 12, 10)

    def set_badge(self, text: str, color: str):
        self.badge.setText(text)
        self.badge.setStyleSheet(f"background:rgba(0,0,0,160);color:{color};padding:4px 10px;border-radius:4px;font-weight:bold;")
        self.badge.adjustSize()

    def _reset_camera(self):
        self.view.setCameraPosition(distance=15, elevation=22, azimuth=-55)

    # ---------------------------------------------------------------- updates
    @staticmethod
    def _tr(R):
        return QMatrix4x4(*matrix4(R))

    def set_attitude(self, actual, target):
        """actual: [roll,pitch,yaw] or None (no data) ; target: [roll,pitch,yaw]"""
        if actual is not None:
            R = euler_to_matrix(*actual)
            tr = pg.Transform3D(self._tr(R))
            for it in self.body_items:
                it.setTransform(tr)
            for k, (it, v) in self._body_axes.items():
                self._body_labels[k].setData(pos=R @ v * 1.08)
            # gimbal rings: yaw outermost, then pitch, then roll
            Rz = rot_z(actual[2])
            Rzy = Rz @ rot_y(actual[1])
            self.rings["yaw"].setData(pos=self._ring_pts["yaw"])
            self.rings["pitch"].setData(pos=self._ring_pts["pitch"] @ Rz.T)
            self.rings["roll"].setData(pos=self._ring_pts["roll"] @ Rzy.T)
            self.readout.setText(f"ACTUAL  R {actual[0]:+7.2f}°  P {actual[1]:+7.2f}°  Y {actual[2]:+7.2f}°\n"
                                 f"TARGET  R {target[0]:+7.2f}°  P {target[1]:+7.2f}°  Y {target[2]:+7.2f}°")
        else:
            self.readout.setText("ACTUAL  ---  (no hardware data)\n"
                                 f"TARGET  R {target[0]:+7.2f}°  P {target[1]:+7.2f}°  Y {target[2]:+7.2f}°")
        for it in self.body_items:
            it.setVisible(actual is not None)
        Rt = euler_to_matrix(*target)
        trt = pg.Transform3D(self._tr(Rt))
        self.ghost.setTransform(trt)
        self.ghost_axes.setTransform(trt)
        self.ghost.setVisible(self.show_ghost)
        self.ghost_axes.setVisible(self.show_ghost)
        self.readout.adjustSize()
        self.readout.move(12, self.view.height() - self.readout.height() - 30)

    def set_ghost_visible(self, v: bool):
        self.show_ghost = v
        self.ghost.setVisible(v)
        self.ghost_axes.setVisible(v)
