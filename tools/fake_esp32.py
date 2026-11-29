#!/usr/bin/env python3
"""FAKE ESP32 (development / CI tool) - speaks the same JSON protocol as the real firmware over a
pseudo-terminal, so the desktop app and protocol can be tested without hardware.

    python tools/fake_esp32.py            # prints e.g.  /dev/pts/3   (also symlink /tmp/ttyFAKE_ESP32)
    -> in the desktop app: HARDWARE mode, choose that port, Connect.

Telemetry produced here is SYNTHETIC. The device name is "ESP32-FAKE-SIM" so it can never be
mistaken for real hardware. It mirrors the firmware's safety logic (calibration gate, ARM, E-STOP,
comm watchdog) for protocol testing only.
"""
import json
import math
import os
import pty
import random
import select
import sys
import time

LINK = "/tmp/ttyFAKE_ESP32"


class Fake:
    def __init__(self, fd):
        self.fd = fd
        self.buf = b""
        self.t0 = time.monotonic()
        self.pos = [0.0, 0.0, 0.0]
        self.vel = [0.0, 0.0, 0.0]
        self.target = [0.0, 0.0, 0.0]
        self.cfg = {"axes": [{"name": n, "dir": 1, "offset": 90, "min_us": 600, "max_us": 2400, "lim_min": -60, "lim_max": 60}
                             for n in ("roll", "pitch", "yaw")], "max_speed": 40, "max_accel": 120}
        self.cal_servo = False
        self.armed = False
        self.estop = False
        self.comm_lost = False
        self.stream_hz = 20
        self.last_host = time.monotonic()
        self.last_tel = 0.0
        self.last_step = time.monotonic()
        self.noise = True

    def send(self, d):
        os.write(self.fd, (json.dumps(d, separators=(",", ":")) + "\n").encode())

    def ack(self, seq, cmd, ok=True, err=None):
        d = {"type": "ack" if ok else "nack", "cmd": cmd, "ok": ok}
        if seq is not None:
            d["seq"] = seq
        if err:
            d["err"] = err
        self.send(d)

    def telemetry(self, seq=None):
        now = time.monotonic() - self.t0
        n = (lambda: random.gauss(0, 0.05)) if self.noise else (lambda: 0)
        d = {"type": "telemetry", "t": int(now * 1000),
             "roll": round(self.pos[0] + n(), 2), "pitch": round(self.pos[1] + n(), 2), "yaw": round(self.pos[2] + n(), 2),
             "status": "ESTOP" if self.estop else "COMM_LOST" if self.comm_lost else "OK",
             "target": [round(x, 2) for x in self.target], "cmd_pos": [round(x, 2) for x in self.pos],
             "acc": [round(math.sin(math.radians(self.pos[1])), 3), round(-math.sin(math.radians(self.pos[0])), 3), 0.99],
             "gyr": [round(v, 2) for v in self.vel], "mag": [22.0, -3.0, -38.0],
             "armed": self.armed, "cal_servo": self.cal_servo, "cal_imu": True, "imu_ok": True, "mag_ok": True}
        if seq is not None:
            d["seq"] = seq
        self.send(d)

    def handle(self, m):
        self.last_host = time.monotonic()
        self.comm_lost = False
        seq, cmd = m.get("seq"), str(m.get("cmd", "")).upper()
        if not cmd and any(k in m for k in ("roll", "pitch", "yaw")):
            cmd = "SET_ANGLE"
        if cmd == "PING":
            self.send({"type": "pong", "seq": seq, "device": "ESP32-FAKE-SIM", "fw": "fake-1.0", "proto": 1, "imu_ok": True})
        elif cmd == "GET_TELEMETRY":
            self.telemetry(seq)
        elif cmd == "GET_CONFIG":
            self.send({"type": "config", "seq": seq, **self.cfg, "cal_servo": self.cal_servo})
        elif cmd == "STREAM":
            self.stream_hz = int(m.get("hz", 20)); self.ack(seq, cmd)
        elif cmd == "STOP":
            if m.get("emergency"):
                self.armed, self.estop = False, True
                self.send({"type": "event", "event": "estop", "detail": "servos detached"})
            self.target = list(self.pos); self.ack(seq, cmd)
        elif cmd == "ARM":
            if not self.cal_servo:
                return self.ack(seq, cmd, False, "SERVO_NOT_CALIBRATED")
            self.estop, self.armed = False, True; self.ack(seq, cmd)
        elif cmd == "DISARM":
            self.armed = False; self.ack(seq, cmd)
        elif cmd in ("SET_ANGLE", "HOME"):
            if self.estop: return self.ack(seq, cmd, False, "ESTOP_LATCHED")
            if not self.cal_servo: return self.ack(seq, cmd, False, "SERVO_NOT_CALIBRATED")
            if not self.armed: return self.ack(seq, cmd, False, "NOT_ARMED")
            if cmd == "HOME":
                self.target = [0.0, 0.0, 0.0]
            else:
                for i, k in enumerate(("roll", "pitch", "yaw")):
                    if k in m:
                        a = self.cfg["axes"][i]
                        self.target[i] = max(a["lim_min"], min(a["lim_max"], float(m[k])))
            self.ack(seq, cmd)
        elif cmd == "SET_CONFIG":
            for i, a in enumerate(m.get("axes", [])[:3]):
                self.cfg["axes"][i].update(a)
            for k in ("max_speed", "max_accel"):
                if k in m: self.cfg[k] = m[k]
            self.cal_servo = bool(m.get("confirm"))
            if not self.cal_servo: self.armed = False
            self.ack(seq, cmd); self.send({"type": "config", **self.cfg, "cal_servo": self.cal_servo})
        elif cmd == "SERVO_TEST":
            self.ack(seq, cmd)
        elif cmd == "CALIBRATE":
            self.ack(seq, cmd)
            self.send({"type": "event", "event": "cal_done", "detail": str(m.get("what"))})
        else:
            self.ack(seq, cmd, False, "UNKNOWN_CMD")

    def step(self):
        now = time.monotonic()
        dt = now - self.last_step
        self.last_step = now
        if self.armed and not self.comm_lost and now - self.last_host > 3.0:
            self.comm_lost = True
            self.target = list(self.pos)
            self.send({"type": "event", "event": "comm_lost", "detail": "holding position"})
        if self.armed:
            vmax, amax = self.cfg["max_speed"], self.cfg["max_accel"]
            for i in range(3):
                d = self.target[i] - self.pos[i]
                vd = min(vmax, math.sqrt(2 * amax * abs(d))) * (1 if d >= 0 else -1)
                self.vel[i] += max(-amax * dt, min(amax * dt, vd - self.vel[i]))
                self.pos[i] += self.vel[i] * dt
        if self.stream_hz and now - self.last_tel >= 1.0 / self.stream_hz:
            self.last_tel = now
            self.telemetry()

    def run(self):
        while True:
            r, _, _ = select.select([self.fd], [], [], 0.01)
            if r:
                try:
                    data = os.read(self.fd, 4096)
                except OSError:
                    time.sleep(0.05); continue
                self.buf += data
                while b"\n" in self.buf:
                    line, self.buf = self.buf.split(b"\n", 1)
                    line = line.strip()
                    if not line: continue
                    try:
                        self.handle(json.loads(line))
                    except json.JSONDecodeError:
                        self.send({"type": "nack", "cmd": "", "ok": False, "err": "BAD_JSON"})
            self.step()


def main():
    master, slave = pty.openpty()
    name = os.ttyname(slave)
    try:
        os.remove(LINK)
    except OSError:
        pass
    os.symlink(name, LINK)
    print(f"Fake ESP32 listening on {name}  (symlink {LINK})", flush=True)
    Fake(master).run()


if __name__ == "__main__":
    main()
