#!/usr/bin/env python3
"""Generates docs/wiring_diagram/wiring.svg"""
import os
W, H = 1220, 860
o = []
def r(x, y, w, h, fill, stroke, rx=8, dash=None, sw=2):
    o.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}"' + (f' stroke-dasharray="{dash}"' if dash else '') + '/>')
def t(x, y, s, size=14, fill="#e8f1fa", anchor="start", weight="normal"):
    o.append(f'<text x="{x}" y="{y}" font-size="{size}" fill="{fill}" text-anchor="{anchor}" font-weight="{weight}" font-family="Segoe UI,Arial,sans-serif">{s}</text>')
def wire(pts, col, sw=3, dash=None):
    o.append('<polyline fill="none" stroke="%s" stroke-width="%d" stroke-linejoin="round"%s points="%s"/>' % (col, sw, f' stroke-dasharray="{dash}"' if dash else '', " ".join(f"{a},{b}" for a, b in pts)))
def dot(x, y, col): o.append(f'<circle cx="{x}" cy="{y}" r="5" fill="{col}"/>')

o.append(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}">')
o.append(f'<rect width="{W}" height="{H}" fill="#07101e"/>')
t(30, 40, "Wiring Diagram — 3-Axis Satellite Attitude Simulator", 24, "#19d3ff", weight="bold")
t(30, 64, "ESP32 DevKit V1 #1 (main) · MPU9250 · 3× MG996R · external servo supply", 14, "#7f9bb8")

# ESP32 #1
r(470, 110, 210, 430, "#0e2238", "#19d3ff")
t(575, 138, "ESP32 DevKit V1 #1", 16, "#19d3ff", "middle", "bold")
t(575, 158, "(main: servo + IMU)", 12, "#7f9bb8", "middle")
left_pins = [("3V3", 200), ("GND", 240), ("GPIO21 (SDA)", 280), ("GPIO22 (SCL)", 320)]
right_pins = [("GPIO25", 200), ("GPIO26", 260), ("GPIO27", 320), ("GND", 400), ("USB (power + serial)", 500)]
for n, y in left_pins:
    dot(470, y, "#ffd24a"); t(484, y + 5, n, 13)
for n, y in right_pins:
    dot(680, y, "#ffd24a"); t(666, y + 5, n, 13, anchor="end")

# MPU9250
r(60, 170, 220, 190, "#102a3f", "#2ee6a0")
t(170, 198, "MPU9250 (GY-9250)", 15, "#2ee6a0", "middle", "bold")
mp = [("VCC", 200), ("GND", 240), ("SDA", 280), ("SCL", 320)]
for n, y in mp:
    dot(280, y, "#ffd24a"); t(266, y + 5, n, 13, anchor="end")
t(170, 345, "AD0 → GND (addr 0x68) · INT: not used", 11, "#7f9bb8", "middle")
wire([(280, 200), (470, 200)], "#ff5a5a"); t(375, 192, "3.3 V", 11, "#ff9a9a", "middle")
wire([(280, 240), (470, 240)], "#9aa7b5"); t(375, 232, "GND", 11, "#c0cad6", "middle")
wire([(280, 280), (470, 280)], "#3aa0ff"); t(375, 272, "SDA", 11, "#8ec6ff", "middle")
wire([(280, 320), (470, 320)], "#ffd24a"); t(375, 312, "SCL", 11, "#ffe38a", "middle")

# Servos
names = [("Servo 1 — ROLL (X)", 100, 25), ("Servo 2 — PITCH (Y)", 250, 26), ("Servo 3 — YAW (Z)", 400, 27)]
sig_y = {25: 200, 26: 260, 27: 320}
for i, (n, y, g) in enumerate(names):
    r(860, y, 260, 120, "#1a2234", "#ffb020")
    t(990, y + 26, f"MG996R {n}", 14, "#ffb020", "middle", "bold")
    t(876, y + 55, "Signal (orange)", 12); t(876, y + 76, "V+ = red wire", 12); t(876, y + 97, "GND = brown wire", 12)
    dot(860, y + 51, "#ff9a1f"); dot(1120, y + 72, "#ff4040"); dot(1120, y + 93, "#8b5a2b")
    t(1104, y + 76, "V+", 11, anchor="end"); t(1104, y + 97, "GND", 11, anchor="end")
    sy = y + 51
    wire([(680, sig_y[g]), (770 + i * 20, sig_y[g]), (770 + i * 20, sy), (860, sy)], "#ff9a1f")
    t(780 + i * 20, sig_y[g] - 6, f"GPIO{g}", 11, "#ffc77a")

# PSU
r(740, 620, 380, 150, "#1b1b2b", "#ff5a5a")
t(930, 648, "External servo supply 5–6 V, ≥ 5 A", 15, "#ff7a7a", "middle", "bold")
t(930, 670, "(3× MG996R: stall current up to ~2.5 A each — size the supply with margin)", 11, "#7f9bb8", "middle")
# power rails (right side): red = V+, brown = GND
for y in (100, 250, 400):
    wire([(1120, y + 72), (1160, y + 72)], "#ff4040", 3)
    wire([(1120, y + 93), (1190, y + 93)], "#8b5a2b", 3)
wire([(1160, 172), (1160, 690), (1120, 690)], "#ff4040", 3)
wire([(1190, 193), (1190, 730), (1120, 730)], "#8b5a2b", 3)
dot(1160, 322, "#ff4040"); dot(1160, 472, "#ff4040"); dot(1190, 343, "#8b5a2b"); dot(1190, 493, "#8b5a2b")
dot(1120, 690, "#ff4040"); t(1108, 694, "+ 5–6 V", 13, anchor="end")
dot(1120, 730, "#9aa7b5"); t(1108, 734, "− GND", 13, anchor="end")
# common GND ESP32 <-> PSU (-)
wire([(680, 400), (712, 400), (712, 730), (740, 730)], "#9aa7b5", 3, "6,4")
dot(740, 730, "#9aa7b5"); t(752, 734, "− GND (common)", 12)
t(690, 392, "common GND (REQUIRED)", 11, "#c0cad6")
# capacitor note
r(740, 790, 380, 50, "#13202f", "#7f9bb8", 6, "5,4", 1)
t(930, 810, "1000 µF / 10 V electrolytic across servo V+ / GND (close to servos)", 12, "#c0cad6", "middle")
t(930, 826, "Never power servos from the ESP32 3V3 / VIN pin", 12, "#ff9a9a", "middle", "bold")

# USB
r(470, 580, 210, 56, "#12202f", "#7f9bb8", 6)
t(575, 604, "PC (USB cable)", 14, "#d6e6f5", "middle", "bold")
t(575, 624, "Serial 115200 · JSON lines", 12, "#7f9bb8", "middle")
wire([(575, 540), (575, 580)], "#d6e6f5", 4)

# ESP32 #2 + NRF24
r(40, 520, 400, 300, "#0b1626", "#7f9bb8", 10, "8,6", 1)
t(60, 548, "OPTIONAL — ESP32 #2 + NRF24L01+PA+LNA (wireless, future / not used by current firmware)", 12, "#9fb8d0", weight="bold")
r(60, 570, 150, 170, "#0e2238", "#7f9bb8"); t(135, 594, "ESP32 DevKit V1 #2", 12, "#9fb8d0", "middle")
r(270, 570, 150, 170, "#102a3f", "#7f9bb8"); t(345, 594, "NRF24L01+PA+LNA", 12, "#9fb8d0", "middle")
pairs = [("3V3", "VCC (+10µF)"), ("GND", "GND"), ("GPIO4", "CE"), ("GPIO5", "CSN"), ("GPIO18", "SCK"), ("GPIO23", "MOSI"), ("GPIO19", "MISO")]
for k, (a, b) in enumerate(pairs):
    y = 618 + 17 * k
    t(205, y, a, 11, anchor="end"); t(276, y, b, 11)
    wire([(210, y - 4), (270, y - 4)], ["#ff5a5a", "#9aa7b5", "#3aa0ff", "#3aa0ff", "#ffd24a", "#ffd24a", "#ffd24a"][k], 2)
t(240, 765, "IRQ not used · use the 3.3 V adapter board", 11, "#7f9bb8", "middle")
t(240, 785, "PA+LNA modules draw up to ~115 mA: big cap near VCC", 11, "#7f9bb8", "middle")
t(240, 805, "ESP32 #2 is powered by its own USB cable", 11, "#7f9bb8", "middle")
o.append('</svg>')
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "docs", "wiring_diagram", "wiring.svg")
open(out, "w").write("\n".join(o))
print("wrote", out)
