"""3D view of the whole hardware rig (pyqtgraph.opengl).

Kinematics (same as the real gimbal):  Yaw servo (base) -> U-frame + Pitch servos -> bracket + Roll servo -> CubeSat
    R = Rz(yaw) . Ry(pitch) . Rx(roll)
Groups:  static | yaw | pitch | roll   (each item = geometry + base matrix; final = group matrix @ base)

 * mouse drag = rotate camera, wheel = zoom, "Reset view" = default camera
 * cyan wireframe "ghost" = TARGET attitude, solid satellite = ACTUAL (simulated or measured)
"""
from __future__ import annotations

import numpy as np
import pyqtgraph as pg
import pyqtgraph.opengl as gl
from PySide6.QtGui import QColor, QFont, QMatrix4x4
from PySide6.QtWidgets import QCheckBox, QHBoxLayout, QLabel, QPushButton, QVBoxLayout, QWidget

from .math3d import euler_to_matrix

CYAN = (0.0, 0.85, 1.0, 1.0)
AXIS_COL = {"x": (1.0, 0.25, 0.25, 1), "y": (0.25, 0.9, 0.35, 1), "z": (0.3, 0.55, 1.0, 1)}
SHADE = np.repeat([0.70, 0.85, 0.75, 0.90, 0.55, 1.00], 2)
EYE = np.eye(4)


def _T(x, y, z):
    m = np.eye(4)
    m[:3, 3] = (x, y, z)
    return m


def _R4(R):
    m = np.eye(4)
    m[:3, :3] = R
    return m


def _rgb(h: int):
    return ((h >> 16) & 255) / 255.0, ((h >> 8) & 255) / 255.0, (h & 255) / 255.0, 1.0


def _box_item(size, color, edge=(0, 0, 0, 0.25)):
    sx, sy, sz = (s / 2 for s in size)
    v = np.array([[x, y, z] for x in (-sx, sx) for y in (-sy, sy) for z in (-sz, sz)], float)
    f = np.array([[0, 1, 3], [0, 3, 2], [4, 6, 7], [4, 7, 5], [0, 4, 5], [0, 5, 1],
                  [2, 3, 7], [2, 7, 6], [0, 2, 6], [0, 6, 4], [1, 5, 7], [1, 7, 3]])
    cols = np.array([[color[0] * k, color[1] * k, color[2] * k, color[3]] for k in SHADE])
    md = gl.MeshData(vertexes=v, faces=f, faceColors=cols)
    return gl.GLMeshItem(meshdata=md, smooth=False, drawEdges=True, edgeColor=edge, shader=None, glOptions="opaque")


def _cyl_item(r, length, color):
    md = gl.MeshData.cylinder(rows=1, cols=20, radius=[r, r], length=length)
    cols = np.tile(np.array(color), (md.faceCount(), 1))
    md.setFaceColors(cols)
    return gl.GLMeshItem(meshdata=md, smooth=False, drawEdges=False, shader=None, glOptions="opaque")


def _wire_box(size):
    s = size / 2
    c = np.array([[x, y, z] for x in (-s, s) for y in (-s, s) for z in (-s, s)], float)
    edges = [(0, 1), (2, 3), (4, 5), (6, 7), (0, 2), (1, 3), (4, 6), (5, 7), (0, 4), (1, 5), (2, 6), (3, 7)]
    return np.array([c[i] for e in edges for i in e])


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
        lay.setSpacing(0)
        self.view = gl.GLViewWidget()
        self.view.setBackgroundColor(QColor(5, 10, 20))
        lay.addWidget(self.view, 1)
        self._reset_camera()

        self._items = []      # (item, base4x4, group)
        self._labels = []     # (GLTextItem, local_pos, group)
        self._rings = []      # (item, group)
        self._build_world()
        self._build_rig()
        self._build_ghost()
        self.opt_labels = self.opt_rings = self.opt_ghost = True
        self._build_overlay()
        self._build_options(lay)
        self._last = None
        self.set_attitude([0, 0, 0], [0, 0, 0])

    # ------------------------------------------------------------- geometry
    def _box(self, group, size, center, color, R=None, pre=None, edge=(0, 0, 0, 0.25)):
        it = _box_item(size, color, edge)
        base = (pre if pre is not None else EYE) @ _T(*center) @ (_R4(R) if R is not None else EYE)
        self._items.append((it, base, group))
        self.view.addItem(it)

    def _cyl(self, group, r, length, center, color, axis="z", pre=None):
        it = _cyl_item(r, length, color)
        Rax = {"z": EYE, "x": _R4(euler_to_matrix(0, 90, 0)), "y": _R4(euler_to_matrix(-90, 0, 0))}[axis]
        base = (pre if pre is not None else EYE) @ _T(*center) @ Rax @ _T(0, 0, -length / 2)
        self._items.append((it, base, group))
        self.view.addItem(it)

    def _line(self, group, pts, color, width=2, mode="line_strip"):
        it = gl.GLLinePlotItem(pos=np.asarray(pts, float), color=color, width=width, antialias=True, mode=mode)
        self._items.append((it, EYE, group))
        self.view.addItem(it)
        return it

    def _tag(self, group, text, pos, color):
        t = gl.GLTextItem(pos=np.array(pos, float), text=text, color=QColor.fromRgbF(*color), font=QFont("Arial", 9, QFont.Bold))
        self._labels.append((t, np.array(pos, float), group))
        self.view.addItem(t)

    def _servo(self, group, pos, R):
        """MG996R: output shaft along local +z, horn offset +0.4 in local x."""
        pre = _T(*pos) @ _R4(R)
        dark = _rgb(0x2F3444)
        self._box(group, (1.2, 0.6, 1.05), (0, 0, 0), dark, pre=pre, edge=(0.35, 0.4, 0.7, 0.6))
        self._box(group, (1.7, 0.6, 0.08), (0, 0, 0.3), dark, pre=pre, edge=(0.35, 0.4, 0.7, 0.6))
        self._box(group, (0.7, 0.03, 0.5), (0, 0.31, 0), _rgb(0xE8581C), pre=pre)
        self._cyl(group, 0.2, 0.12, (0.4, 0, 0.585), _rgb(0xE6E6EE), "z", pre=pre)

    def _build_world(self):
        grid = gl.GLGridItem()
        grid.setSize(14, 14)
        grid.setSpacing(1, 1)
        grid.setColor((60, 110, 160, 70))
        grid.translate(0, 0, -3.45)
        self.view.addItem(grid)
        for k, v in (("x", [5.2, 0, 0]), ("y", [0, 5.2, 0]), ("z", [0, 0, 5.2])):
            c = tuple(0.55 * np.array(AXIS_COL[k][:3])) + (0.9,)
            self.view.addItem(gl.GLLinePlotItem(pos=np.array([[0, 0, 0], v], float), color=c, width=1.5, antialias=True))
            self.view.addItem(gl.GLTextItem(pos=np.array(v) * 1.04, text=k.upper(), color=QColor.fromRgbF(*c)))

    def _build_rig(self):
        S, Y, P, R = "static", "yaw", "pitch", "roll"
        # --- static: base, yaw servo (Servo 3), breadboard + ESP32 #1, battery, ESP32 #2 + NRF24
        self._box(S, (9.2, 6.6, 0.2), (0, 0, -3.3), _rgb(0x2A3042), edge=(0.3, 0.35, 0.55, 0.7))
        self._servo(S, (-0.4, 0, -2.8), np.eye(3))
        self._tag(S, "Servo 3 YAW (GPIO27)", (0, -1.6, -2.7), (1, 0.69, 0.13))
        self._box(S, (1.3, 2.8, 0.25), (-3.5, 0, -3.075), _rgb(0xE9E9EE), edge=(0.5, 0.55, 0.65, 0.6))
        for k, c in enumerate([0xFF4040, 0x40A0FF, 0xFFD24A, 0x40E65A, 0xFF9A1F, 0xAAAAAA]):
            self._box(S, (0.05, 0.05, 0.02), (-3.2 - k * 0.1, -0.9 + k * 0.35, -2.94), _rgb(c), edge=(0, 0, 0, 0))
        self._box(S, (0.8, 1.9, 0.07), (-3.5, 0.3, -2.9), _rgb(0x1C2230), edge=(0.16, 0.48, 0.6, 0.8))
        self._box(S, (0.45, 0.55, 0.05), (-3.5, 0.05, -2.84), _rgb(0xB5B8C2))
        self._box(S, (0.3, 0.3, 0.12), (-3.5, -0.75, -2.84), _rgb(0xC9CCD4))
        self._line(S, [[-3.5, -0.9, -2.85], [-3.5, -2.4, -3.1], [-3.5, -3.3, -3.1]], (0.6, 0.65, 0.72, 1))
        self._tag(S, "ESP32 #1 (main) USB-PC", (-3.5, 1.9, -2.2), (0.18, 0.9, 0.63))
        self._tag(S, "Breadboard", (-3.5, -1.9, -2.55), (0.62, 0.72, 0.82))
        self._box(S, (1.7, 2.5, 0.35), (3.3, 1.0, -3.0), _rgb(0x353B50), edge=(0.35, 0.4, 0.6, 0.7))
        self._cyl(S, 0.34, 2.2, (2.95, 1.0, -2.78), _rgb(0x3A3F52), "y")
        self._cyl(S, 0.34, 2.2, (3.65, 1.0, -2.78), _rgb(0x3A3F52), "y")
        self._box(S, (0.3, 0.2, 0.12), (3.3, 2.0, -2.8), _rgb(0xD02020))
        self._tag(S, "Servo power: battery / ext 5-6V", (3.3, 1.0, -2.2), (1, 0.48, 0.48))
        self._box(S, (0.6, 1.3, 0.07), (3.4, -2.3, -3.1), _rgb(0x1C2230), edge=(0.16, 0.48, 0.6, 0.8))
        self._box(S, (0.4, 0.7, 0.06), (3.9, -1.5, -3.08), _rgb(0x2A6A3A))
        self._cyl(S, 0.05, 1.3, (4.2, -1.3, -2.5), _rgb(0x303038), "z")
        self._tag(S, "ESP32 #2 + NRF24 (reserved)", (3.4, -2.3, -2.5), (0.62, 0.72, 0.82))
        # --- yaw group: U-frame + pitch servos (Servo 2)
        uf = _rgb(0x3A4260)
        self._box(Y, (1.6, 5.6, 0.15), (0, 0, -2.3), uf, edge=(0.4, 0.46, 0.66, 0.7))
        self._box(Y, (1.6, 0.12, 2.9), (0, 2.6, -0.85), uf, edge=(0.4, 0.46, 0.66, 0.7))
        self._box(Y, (1.6, 0.12, 2.9), (0, -2.6, -0.85), uf, edge=(0.4, 0.46, 0.66, 0.7))
        self._cyl(Y, 0.22, 0.18, (0, 0, -2.37), _rgb(0xE6E6EE), "z")
        self._servo(Y, (-0.4, 1.98, 0), euler_to_matrix(90, 0, 0))
        self._servo(Y, (-0.4, -1.98, 0), euler_to_matrix(-90, 0, 0))
        self._tag(Y, "Servo 2 PITCH (GPIO26)", (0, 3.0, 0.9), (1, 0.69, 0.13))
        # --- pitch group: bracket + roll servo (Servo 1)
        br = _rgb(0x48507A)
        self._box(P, (3.34, 0.08, 2.0), (-0.63, 1.3, 0), br, edge=(0.4, 0.46, 0.66, 0.7))
        self._box(P, (3.34, 0.08, 2.0), (-0.63, -1.3, 0), br, edge=(0.4, 0.46, 0.66, 0.7))
        self._box(P, (0.08, 2.68, 2.0), (-2.3, 0, 0), br, edge=(0.4, 0.46, 0.66, 0.7))
        self._servo(P, (-1.655, 0, 0.4), euler_to_matrix(0, 90, 0))
        self._tag(P, "Servo 1 ROLL (GPIO25)", (-2.6, 0, 1.55), (1, 0.69, 0.13))
        # --- roll group: CubeSat, panels, MPU9250, antenna, body axes
        self._box(R, (2, 2, 2), (0, 0, 0), _rgb(0xF2B830))
        for s in (-1, 1):
            self._box(R, (1.9, 2.0, 0.07), (s * 2.2, 0, 0), _rgb(0x1F62F2), edge=(0.4, 0.8, 1, 0.9))
            self._box(R, (0.4, 0.15, 0.05), (s * 1.2, 0, 0), _rgb(0x999999))
            for k in range(1, 4):
                self._box(R, (1.9, 0.02, 0.09), (s * 2.2, -1 + k * 0.5, 0), _rgb(0xCFE4FF), edge=(0, 0, 0, 0))
        self._box(R, (0.7, 0.7, 0.08), (0, 0, 1.04), _rgb(0x1A3AA0), edge=(0.4, 0.8, 1, 0.8))
        self._box(R, (0.22, 0.22, 0.05), (0, 0, 1.1), _rgb(0x111118))
        self._cyl(R, 0.04, 1.3, (0.6, 0.5, 1.65), _rgb(0xD8D8E6), "z")
        self._tag(R, "MPU9250 (IMU) on CubeSat", (0, 0, 2.6), (0.18, 0.9, 0.63))
        for k, v, n in (("x", [3.6, 0, 0], "X Roll"), ("y", [0, 3.6, 0], "Y Pitch"), ("z", [0, 0, 3.6], "Z Yaw")):
            self._line(R, [[0, 0, 0], v], AXIS_COL[k], 3)
            self._tag(R, n, np.array(v) * 1.1, AXIS_COL[k][:3] + (1,))
        # --- gimbal reference rings (yaw fixed, pitch follows yaw, roll follows yaw+pitch)
        for r, plane, col, grp in ((4.2, "xy", AXIS_COL["z"], S), (3.15, "xz", AXIS_COL["y"], Y), (2.8, "yz", AXIS_COL["x"], P)):
            it = self._line(grp, _circle(r, plane), tuple(col[:3]) + (0.7,), 2)
            self._rings.append((it, grp))

    def _build_ghost(self):
        self.ghost = gl.GLLinePlotItem(pos=_wire_box(2.3), mode="lines", color=CYAN, width=2, antialias=True)
        self.ghost_axes = gl.GLLinePlotItem(pos=np.array([[0, 0, 0], [3.4, 0, 0], [0, 0, 0], [0, 3.4, 0], [0, 0, 0], [0, 0, 3.4]], float),
                                            mode="lines", color=(0, 0.85, 1, 0.45), width=1)
        self.view.addItem(self.ghost)
        self.view.addItem(self.ghost_axes)

    # -------------------------------------------------------------- overlay
    def _build_overlay(self):
        self.badge = QLabel(self.view)
        self.badge.move(12, 10)
        self.readout = QLabel(self.view)
        self.hint = QLabel("ลากเมาส์ = หมุนกล้อง · ล้อเมาส์ = ซูม   |   ● ทึบ = Actual   ◌ ฟ้า = Target", self.view)
        self.reset_btn = QPushButton("Reset view", self.view)
        self.reset_btn.setObjectName("smallBtn")
        self.reset_btn.clicked.connect(self._reset_camera)
        self.readout.setStyleSheet("background:rgba(0,0,0,150);color:#cfe9ff;padding:6px 10px;border-radius:4px;"
                                   "font-family:Consolas,'DejaVu Sans Mono',monospace;font-size:13px;")
        self.hint.setStyleSheet("background:transparent;color:#6f8fb0;font-size:11px;")
        self.set_badge("SIMULATION", "#7fd6ff")

    def _build_options(self, lay):
        bar = QWidget()
        h = QHBoxLayout(bar)
        h.setContentsMargins(8, 4, 8, 4)
        h.addWidget(QLabel("มุมมอง / View:"))
        for text, attr in (("ชื่ออุปกรณ์ (labels)", "labels"), ("วงแหวน Gimbal", "rings"), ("Target (กรอบฟ้า)", "ghost")):
            cb = QCheckBox(text)
            cb.setChecked(True)
            cb.toggled.connect(lambda on, a=attr: self._set_opt(a, on))
            h.addWidget(cb)
        h.addStretch()
        lay.addWidget(bar)

    def _set_opt(self, name, on):
        setattr(self, f"opt_{name}", on)
        self._last = None
        self.set_attitude(*self._args) if hasattr(self, "_args") else None

    def resizeEvent(self, e):
        super().resizeEvent(e)
        self._place()

    def _place(self):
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
        self.view.setCameraPosition(pos=pg.Vector(0, 0, -0.8), distance=17, elevation=24, azimuth=-52)

    # -------------------------------------------------------------- updates
    @staticmethod
    def _tr(M):
        return pg.Transform3D(QMatrix4x4(*M.flatten().tolist()))

    def set_attitude(self, actual, target):
        """actual: [roll,pitch,yaw] or None (no data) ; target: [roll,pitch,yaw]"""
        self._args = (actual, target)
        key = (None if actual is None else tuple(round(v, 2) for v in actual), tuple(round(v, 2) for v in target))
        if key == self._last:
            return
        self._last = key
        if actual is not None:
            Gy = _R4(euler_to_matrix(0, 0, actual[2]))
            Gp = Gy @ _R4(euler_to_matrix(0, actual[1], 0))
            Gr = Gp @ _R4(euler_to_matrix(actual[0], 0, 0))
            G = {"static": EYE, "yaw": Gy, "pitch": Gp, "roll": Gr}
            for it, base, grp in self._items:
                it.setVisible(True)
                it.setTransform(self._tr(G[grp] @ base))
            for t, pos, grp in self._labels:
                t.setVisible(self.opt_labels)
                t.setData(pos=(G[grp] @ np.append(pos, 1.0))[:3])
            self.readout.setText(f"ACTUAL  R {actual[0]:+7.2f}°  P {actual[1]:+7.2f}°  Y {actual[2]:+7.2f}°\n"
                                 f"TARGET  R {target[0]:+7.2f}°  P {target[1]:+7.2f}°  Y {target[2]:+7.2f}°")
        else:
            # HW without data: hide moving parts (never show a made-up pose); static hardware stays visible
            for it, base, grp in self._items:
                it.setVisible(grp == "static")
                it.setTransform(self._tr(base))
            for t, pos, grp in self._labels:
                t.setVisible(self.opt_labels and grp == "static")
            self.readout.setText("ACTUAL  ---  (no hardware data)\n"
                                 f"TARGET  R {target[0]:+7.2f}°  P {target[1]:+7.2f}°  Y {target[2]:+7.2f}°")
        for it, grp in self._rings:
            it.setVisible(self.opt_rings and (actual is not None or grp == "static"))
        trt = self._tr(_R4(euler_to_matrix(*target)))
        for g in (self.ghost, self.ghost_axes):
            g.setTransform(trt)
            g.setVisible(self.opt_ghost)
        self._place()
