// SAT-ADCS Ground Control (web) - same JSON protocol as the desktop app, via Web Serial.
// SIM mode : actual angles come from a built-in motion simulation (labelled SIM).
// HW mode  : actual angles come ONLY from ESP32 / MPU9250 telemetry. Never mixed with simulation.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const $ = (id) => document.getElementById(id);
const AXN = ['roll', 'pitch', 'yaw'];
const AXT = ['ROLL (X-Axis)', 'PITCH (Y-Axis)', 'YAW (Z-Axis)'];
const AXC = ['#ff5f5f', '#4be07a', '#5b95ff'];
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const fmt = (v, d = 1) => (v >= 0 ? '+' : '') + v.toFixed(d);

// ---------------------------------------------------------------- state
const S = {
  mode: 'SIM',
  target: [0, 0, 0], sim: [0, 0, 0], simVel: [0, 0, 0], simVmax: 60, simAmax: 180,
  limSim: [[-90, 90], [-90, 90], [-90, 90]], limHw: [[-90, 90], [-90, 90], [-90, 90]],
  hw: null, cfg: null, needSync: false, dirty: false, pending: [null, null, null], mission: '',
};
const limits = () => (S.mode === 'SIM' ? S.limSim : S.limHw);
const maxSpeed = () => (S.mode === 'HW' && S.cfg ? S.cfg.max_speed : S.simVmax);
const actual = () => (S.mode === 'SIM' ? S.sim : S.hw ? [S.hw.roll, S.hw.pitch, S.hw.yaw] : null);

// ---------------------------------------------------------------- console
const con = $('console');
function log(kind, text) {
  const c = { TX: '#19d3ff', RX: '#2ee6a0', INFO: '#9fb8d0', ERR: '#ff6a5a' }[kind] || '#d6e6f5';
  const d = document.createElement('div');
  d.style.color = c;
  d.textContent = `${kind.padEnd(4)} ${text}`;
  con.appendChild(d);
  while (con.childNodes.length > 600) con.removeChild(con.firstChild);
  con.scrollTop = con.scrollHeight;
}
function notice(level, text) {
  const el = $('connMsg');
  el.textContent = text;
  el.style.color = level === 'error' ? '#ff6a5a' : level === 'warn' ? '#ffb020' : '';
  log(level === 'error' ? 'ERR' : 'INFO', text);
}

// ---------------------------------------------------------------- serial link
const NACK = {
  NOT_ARMED: 'Servo ยังไม่ ARM', SERVO_NOT_CALIBRATED: 'ยังไม่ผ่านการ Calibrate Servo', ESTOP_LATCHED: 'Emergency Stop ถูกล็อก (ต้อง ARM ใหม่)',
  BAD_ARG: 'พารามิเตอร์ไม่ถูกต้อง', BAD_JSON: 'บอร์ดอ่าน JSON ไม่ได้', UNKNOWN_CMD: 'บอร์ดไม่รู้จักคำสั่ง', IMU_FAIL: 'ไม่พบ MPU9250',
};
const link = {
  state: 'DISCONNECTED', port: null, writer: null, running: false, seq: 1, pending: new Map(), lastRx: 0, device: {}, hsStart: 0,
  stats: { rx: 0, tx: 0, bad: 0, timeouts: 0 }, silent: false, wq: Promise.resolve(), timer: null, ka: null,
  get connected() { return this.state === 'CONNECTED'; },

  async connect(baud) {
    if (!('serial' in navigator)) { notice('error', 'Web Serial ไม่รองรับในเบราว์เซอร์นี้'); return; }
    let port;
    try { port = await navigator.serial.requestPort(); } catch (e) { if (e.name !== 'NotFoundError') notice('error', `เลือกพอร์ตไม่ได้: ${e.message}`); return; }   // NotFoundError = user cancelled
    try { await port.open({ baudRate: baud }); } catch (e) { notice('error', `เปิดพอร์ตไม่ได้ / Cannot open port: ${e.message}`); return; }
    try { await port.setSignals({ dataTerminalReady: false, requestToSend: false }); } catch (e) { /* optional */ }
    this.port = port; this.writer = port.writable.getWriter(); this.running = true;
    this.stats = { rx: 0, tx: 0, bad: 0, timeouts: 0 }; this.pending.clear(); this.device = {};
    this.lastRx = 0; this.silent = false; this.hsStart = performance.now();
    this.setState('CONNECTING', `Handshake @ ${baud} …`);
    this.readLoop();
    this.timer = setInterval(() => this.tick(), 150);
    this.send('PING', {}, 0);
  },
  async disconnect(msg = 'Disconnected') {
    if (this.state === 'DISCONNECTED') return;
    this.running = false; clearInterval(this.timer); clearInterval(this.ka);
    try { this.writer.releaseLock(); } catch (e) { /* */ }
    try { await this.port.close(); } catch (e) { /* */ }
    this.port = null; this.writer = null; this.pending.clear();
    this.setState('DISCONNECTED', msg);
  },
  setState(st, msg) { this.state = st; log('INFO', `[${st}] ${msg}`); onLinkState(st, msg); },

  async readLoop() {
    const dec = new TextDecoder(); let buf = '';
    try {
      while (this.running && this.port && this.port.readable) {
        const reader = this.port.readable.getReader();
        try {
          for (;;) {
            const { value, done } = await reader.read();
            if (done) break;
            buf += dec.decode(value, { stream: true });
            let i;
            while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i).replace(/\r$/, ''); buf = buf.slice(i + 1); this.onLine(line); }
            if (buf.length > 4096) buf = '';
          }
        } finally { reader.releaseLock(); }
      }
    } catch (e) { if (this.running) this.disconnect(`สายหลุด / Serial error: ${e.message}`); }
  },

  send(cmd, fields = {}, retries = 2) {
    if (!this.writer) return 0;
    const seq = this.seq++;
    const line = JSON.stringify({ type: 'command', cmd, seq, ...fields }) + '\n';
    const data = new TextEncoder().encode(line);
    this.wq = this.wq.then(() => this.writer && this.writer.write(data)).catch(() => {});
    this.stats.tx++;
    if (!['PING', 'SET_ANGLE', 'GET_TELEMETRY'].includes(cmd) || this.state === 'CONNECTING') log('TX', line.trim());
    if (retries >= 0) this.pending.set(seq, { cmd, data, t: performance.now(), left: retries });
    return seq;
  },

  onLine(text) {
    if (!text.trim()) return;
    this.lastRx = performance.now();
    let m;
    try {
      if (!text.trimStart().startsWith('{')) throw new Error('not json');
      m = JSON.parse(text);
      if (!['ack', 'nack', 'pong', 'telemetry', 'config', 'event'].includes(m.type)) throw new Error('bad type');
      if (m.type === 'telemetry') for (const k of AXN) if (!Number.isFinite(m[k]) || Math.abs(m[k]) > 720) throw new Error('bad field ' + k);
    } catch (e) {
      if (text.trimStart().startsWith('{')) { this.stats.bad++; log('ERR', `bad frame: ${text.slice(0, 120)}`); } else log('INFO', text);
      return;
    }
    this.stats.rx++;
    if (this.silent) { this.silent = false; log('INFO', 'Link data resumed'); }
    this.pending.delete(m.seq);
    if (m.type === 'telemetry') return onTelemetry(m);
    if (m.type === 'pong') {
      if (this.state === 'CONNECTING') {
        this.device = m; this.setState('CONNECTED', `${m.device || 'ESP32'} fw ${m.fw || '?'}`);
        this.ka = setInterval(() => this.send('PING', {}, 0), 1000);
        onConnected();
      }
      return;
    }
    log('RX', text.trim());
    if (m.type === 'nack') notice('error', `${m.cmd}: ${NACK[m.err] || m.err}`);
    if (m.type === 'config') onConfig(m);
    if (m.type === 'event') notice(['estop', 'cal_failed'].includes(m.event) ? 'error' : 'info', `Board event: ${m.event} ${m.detail || ''}`);
    if (m.type === 'ack' || m.type === 'nack') onAck(m);
  },

  tick() {
    const now = performance.now();
    if (this.state === 'CONNECTING') {
      if (now - this.hsStart > 6000) { this.disconnect('บอร์ดไม่ตอบกลับ (No PONG) — ตรวจ firmware / baud rate / พอร์ต'); return; }
      if (Math.floor((now - this.hsStart) / 500) !== Math.floor((now - 150 - this.hsStart) / 500)) this.send('PING', {}, 0);
      return;
    }
    if (this.state !== 'CONNECTED') return;
    for (const [seq, p] of [...this.pending]) {
      if (now - p.t > 600) {
        if (p.left > 0) { p.left--; p.t = now; this.wq = this.wq.then(() => this.writer && this.writer.write(p.data)).catch(() => {}); }
        else { this.pending.delete(seq); this.stats.timeouts++; if (p.cmd !== 'PING') notice('error', `${p.cmd}: Timeout — บอร์ดไม่ตอบกลับ (no ACK)`); }
      }
    }
    if (!this.silent && now - this.lastRx > 3000) { this.silent = true; notice('error', 'ไม่ได้รับข้อมูลจากบอร์ดเกิน 3 วินาที'); }
  },
};

// ---------------------------------------------------------------- controller
function canDrive() {
  if (S.mode === 'SIM') return [true, ''];
  if (!link.connected) return [false, 'HARDWARE: ยังไม่ได้เชื่อมต่อ ESP32 (Not connected)'];
  if (!S.hw) return [false, 'HARDWARE: ยังไม่ได้รับ Telemetry จากบอร์ด'];
  if (S.hw.status === 'ESTOP') return [false, 'Emergency Stop ถูกล็อก — กด ARM SERVOS เพื่อปลดล็อก'];
  if (!S.hw.cal_servo) return [false, 'ยังไม่ผ่าน Servo Calibration (ปุ่ม Servo Calibration…)'];
  if (!S.hw.armed) return [false, 'Servo ยังไม่ ARM — กดปุ่ม ARM SERVOS'];
  return [true, ''];
}
function setTargets(vals, quiet = false) {
  const [ok, why] = canDrive();
  if (!ok) { if (!quiet) notice('warn', `คำสั่งถูกบล็อก: ${why}`); return false; }
  vals.forEach((v, i) => { if (v != null && Number.isFinite(v)) S.target[i] = clamp(v, ...limits()[i]); });
  if (S.mode === 'HW') S.dirty = true;
  return true;
}
function home() {
  const [ok, why] = canDrive();
  if (!ok) { notice('warn', `คำสั่งถูกบล็อก: ${why}`); return false; }
  S.target = [0, 0, 0];
  if (S.mode === 'HW') { S.dirty = false; link.send('HOME'); }
  return true;
}
function stopMotors() {
  mission.abort('Stop');
  if (S.mode === 'HW') { if (link.connected) link.send('STOP', {}, 3); if (S.hw) S.target = [S.hw.roll, S.hw.pitch, S.hw.yaw]; }
  else { S.target = [...S.sim]; S.simVel = [0, 0, 0]; }
  S.dirty = false;
}
function estop() {
  if (S.mode === 'HW' && link.connected) {
    link.send('STOP', { emergency: true }, 3); link.send('STOP', { emergency: true }, 3);
    notice('error', 'EMERGENCY STOP: ตัดสัญญาณ Servo แล้ว — ต้อง ARM ใหม่จึงจะขับได้อีก');
  } else notice('error', 'EMERGENCY STOP (Simulation)');
  stopMotors();
}
function setMode(mode, ask = true) {
  if (mode === S.mode) return syncModeButtons();
  if (mode === 'SIM' && link.state !== 'DISCONNECTED' && ask) {
    if (!confirm('โหมด Simulation จะตัดการเชื่อมต่อ ESP32 (ไม่ปะปนข้อมูลจำลองกับฮาร์ดแวร์)\nดำเนินการต่อ?')) return syncModeButtons();
    link.disconnect('Disconnected (switched to Simulation)');
  }
  mission.abort('mode change');
  S.mode = mode; S.target = [0, 0, 0]; S.dirty = false; S.pending = [null, null, null]; S.needSync = mode === 'HW';
  if (mode === 'SIM') S.hw = null;
  graph.clear(); buildAxisRanges(); syncModeButtons();
}
function syncModeButtons() {
  $('btnSim').classList.toggle('active', S.mode === 'SIM');
  $('btnHw').classList.toggle('active', S.mode === 'HW');
  const n = $('modeNote');
  n.textContent = S.mode === 'SIM' ? '● SIMULATION — ข้อมูลทั้งหมดเป็นค่าจำลอง' : '● HARDWARE — ข้อมูลจากเซนเซอร์จริง';
  n.style.color = S.mode === 'SIM' ? '#7fd6ff' : '#2ee6a0';
}
// simulation physics (same profile as firmware)
function simStep(dt) {
  if (S.mode !== 'SIM') return;
  const vmax = S.simVmax, amax = S.simAmax;
  for (let i = 0; i < 3; i++) {
    const d = S.target[i] - S.sim[i];
    let vd = Math.min(vmax, Math.sqrt(2 * amax * Math.abs(d))); if (d < 0) vd = -vd;
    S.simVel[i] += clamp(vd - S.simVel[i], -amax * dt, amax * dt);
    S.sim[i] += S.simVel[i] * dt;
    if (Math.abs(S.target[i] - S.sim[i]) < 0.05 && Math.abs(S.simVel[i]) < 2) { S.sim[i] = S.target[i]; S.simVel[i] = 0; }
  }
}
let lastSample = 0;
function emitSample(extra = {}) {
  const a = actual(); if (!a) return;
  const t = performance.now() / 1000;
  graph.add(t, S.target, a);
  if (rec.active) rec.write({ t, mode: S.mode, mission: S.mission, target: [...S.target], actual: [...a], ...extra });
}
// hardware events
function onConnected() {
  S.needSync = true; S.hw = null;
  link.send('GET_CONFIG', {}, 3); link.send('STREAM', { hz: 20 }, 3);
}
function onTelemetry(m) {
  if (S.mode !== 'HW') return;
  S.hw = m;
  if (S.needSync) { S.target = (m.target || [0, 0, 0]).slice(0, 3).map(Number); S.needSync = false; }
  emitSample({ acc: m.acc, gyr: m.gyr, mag: m.mag, status: m.status });
}
function onConfig(c) {
  S.cfg = c;
  try { S.limHw = c.axes.slice(0, 3).map((a) => [Number(a.lim_min), Number(a.lim_max)]); buildAxisRanges(); } catch (e) { /* */ }
  fillCal();
}
function onAck(m) { if (m.cmd === 'SET_CONFIG') $('calStatus').textContent = m.ok ? '✔ บอร์ดรับค่าแล้ว' : `✖ ถูกปฏิเสธ: ${m.err}`; }
function onLinkState(st, msg) {
  $('led').className = 'led ' + ({ DISCONNECTED: '', CONNECTING: 'busy', CONNECTED: 'ok' }[st]);
  $('connState').textContent = { DISCONNECTED: 'Disconnected', CONNECTING: 'Connecting…', CONNECTED: 'Connected' }[st];
  $('btnConnect').textContent = st === 'DISCONNECTED' ? 'CONNECT · เลือก COM Port' : 'DISCONNECT · ตัดการเชื่อมต่อ';
  $('btnConnect').className = (st === 'DISCONNECTED' ? 'primary' : 'danger') + ' grow';
  if (st === 'CONNECTED') $('devInfo').textContent = `Device: ${link.device.device || 'ESP32'} · fw ${link.device.fw || '?'}`;
  if (st === 'DISCONNECTED') { $('devInfo').textContent = 'Device: -'; S.hw = null; S.cfg = null; S.limHw = [[-90, 90], [-90, 90], [-90, 90]]; buildAxisRanges(); }
  if (msg) notice(st === 'DISCONNECTED' && /ไม่|Cannot|error/i.test(msg) ? 'error' : 'info', msg);
  for (const id of ['btnArm', 'btnDisarm', 'btnServoCal', 'calGyro', 'calMag', 'calZero']) $(id).disabled = st !== 'CONNECTED';
}
// throttled SET_ANGLE
setInterval(() => {
  if (S.mode !== 'HW' || !S.dirty) return;
  S.dirty = false;
  if (canDrive()[0]) link.send('SET_ANGLE', { roll: +S.target[0].toFixed(2), pitch: +S.target[1].toFixed(2), yaw: +S.target[2].toFixed(2) }, 1);
}, 50);

// ---------------------------------------------------------------- mission
const mission = {
  running: false, wps: [], i: 0, cur: [0, 0, 0], speed: 20, t: 0, name: '', timer: null,
  start(name, wps, speed) {
    const [ok, why] = canDrive();
    if (!ok) { notice('warn', `Mission '${name}' ถูกบล็อก: ${why}`); return false; }
    this.abort('new mission');
    this.name = name; S.mission = name;
    this.wps = wps.map((w) => w.map((v, i) => clamp(v, ...limits()[i])));
    this.i = 0; this.cur = [...S.target]; this.speed = clamp(speed, 1, maxSpeed()); this.t = performance.now();
    this.running = true; this.timer = setInterval(() => this.tick(), 50);
    return true;
  },
  abort(reason) {
    if (!this.running) return;
    clearInterval(this.timer); this.running = false; S.mission = '';
    $('mProg').textContent = `Mission aborted (${reason})`;
  },
  tick() {
    const now = performance.now(), dt = (now - this.t) / 1000; this.t = now;
    const wp = this.wps[this.i];
    const delta = wp.map((v, k) => v - this.cur[k]);
    const dist = Math.max(...delta.map(Math.abs)), step = this.speed * dt;
    if (dist <= step || dist < 1e-6) { this.cur = [...wp]; this.i++; }
    else { const f = step / dist; this.cur = this.cur.map((v, k) => v + delta[k] * f); }
    if (!setTargets(this.cur, true)) return this.abort('hardware not ready');
    $('mProg').textContent = `${this.name}: waypoint ${Math.min(this.i + 1, this.wps.length)}/${this.wps.length}`;
    if (this.i >= this.wps.length) { clearInterval(this.timer); this.running = false; S.mission = ''; $('mProg').textContent = `${this.name}: completed`; }
  },
};
const val = (id) => parseFloat($(id).value);
function sweep(a, b, rep) { const w = [a]; for (let r = 0; r < Math.max(1, rep); r++) w.push(b, ...(rep > 1 ? [a] : [])); return w; }
function rotateAxis(ax) {
  const a = [...S.target], b = [...S.target]; a[ax] = val('s' + ax); b[ax] = val('e' + ax);
  mission.start(`Rotate ${'XYZ'[ax]} Axis`, sweep(a, b, val('mRep')), val('mSpeed'));
}

// ---------------------------------------------------------------- CSV
const rec = {
  active: false, rows: [], t0: null, start() { this.rows = []; this.t0 = null; this.active = true; },
  write(s) {
    if (this.t0 == null) this.t0 = s.t;
    const f = (v, d = 2) => v.toFixed(d), b = ['', '', ''];
    const row = [f(s.t - this.t0, 3), s.mode, s.mission || '', ...s.target.map((v) => f(v)), ...s.actual.map((v) => f(v)), ...s.target.map((v, i) => f(v - s.actual[i])),
      ...(s.acc || b).map((v) => (v === '' ? v : f(v, 3))), ...(s.gyr || b).map((v) => (v === '' ? v : f(v, 3))), ...(s.mag || b).map((v) => (v === '' ? v : f(v, 3))), s.status || (s.mode === 'SIM' ? 'SIM' : '')];
    this.rows.push(row.join(','));
  },
  csv() {
    const head = 't_s,mode,mission,target_roll,target_pitch,target_yaw,actual_roll,actual_pitch,actual_yaw,err_roll,err_pitch,err_yaw,acc_x_g,acc_y_g,acc_z_g,gyr_x_dps,gyr_y_dps,gyr_z_dps,mag_x_uT,mag_y_uT,mag_z_uT,status';
    return `# Satellite Attitude Simulator (web) log ${new Date().toISOString()} | mode=${S.mode === 'SIM' ? 'SIMULATION (simulated angles)' : 'HARDWARE (IMU measured)'}\n${head}\n${this.rows.join('\n')}\n`;
  },
};

// ---------------------------------------------------------------- graph (canvas)
const graph = {
  t: [], tg: [[], [], []], ac: [[], [], []], t0: null, paused: false,
  add(t, tg, ac) {
    if (this.paused) return;
    if (this.t0 == null) this.t0 = t;
    this.t.push(t - this.t0); for (let i = 0; i < 3; i++) { this.tg[i].push(tg[i]); this.ac[i].push(ac[i]); }
    if (this.t.length > 6000) { this.t.shift(); for (let i = 0; i < 3; i++) { this.tg[i].shift(); this.ac[i].shift(); } }
  },
  clear() { this.t = []; this.tg = [[], [], []]; this.ac = [[], [], []]; this.t0 = null; },
  draw() {
    const cv = $('graph'); if (!cv.offsetParent) return;
    const dpr = window.devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight;
    if (cv.width !== w * dpr || cv.height !== h * dpr) { cv.width = w * dpr; cv.height = h * dpr; }
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    $('graphSrc').textContent = S.mode === 'SIM' ? 'Source: SIMULATION (simulated)' : 'Source: HARDWARE (IMU measured)';
    $('graphSrc').style.color = S.mode === 'SIM' ? '#7fd6ff' : '#2ee6a0';
    const win = parseFloat($('win').value), n = this.t.length, ph = h / 3;
    const t1 = n ? this.t[n - 1] : 0, t0 = Math.max(0, t1 - win), x0 = 46, x1 = w - 8;
    g.font = '10px sans-serif';
    for (let a = 0; a < 3; a++) {
      const top = a * ph + 6, bot = (a + 1) * ph - 14;
      let lo = 0, hi = 0, any = false;
      for (let k = 0; k < n; k++) if (this.t[k] >= t0) { lo = any ? Math.min(lo, this.tg[a][k], this.ac[a][k]) : Math.min(this.tg[a][k], this.ac[a][k]); hi = any ? Math.max(hi, this.tg[a][k], this.ac[a][k]) : Math.max(this.tg[a][k], this.ac[a][k]); any = true; }
      if (!any) { lo = -10; hi = 10; }
      const pad = Math.max(8, (hi - lo) * 0.15); lo -= pad; hi += pad;
      const X = (t) => x0 + ((t - t0) / Math.max(win, t1 - t0)) * (x1 - x0), Y = (v) => bot - ((v - lo) / (hi - lo)) * (bot - top);
      g.strokeStyle = '#1d3a5c'; g.fillStyle = '#9fb8d0'; g.lineWidth = 1; g.strokeRect(x0, top, x1 - x0, bot - top);
      for (let k = 0; k <= 4; k++) { const v = lo + ((hi - lo) * k) / 4, y = Y(v); g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.strokeStyle = 'rgba(29,58,92,.5)'; g.stroke(); g.fillText(v.toFixed(0), 6, y + 3); }
      g.fillStyle = AXC[a]; g.fillText(['Roll', 'Pitch', 'Yaw'][a] + ' [°]', x0 + 6, top + 11);
      const line = (arr, col, dash) => { g.beginPath(); g.setLineDash(dash); g.strokeStyle = col; g.lineWidth = dash.length ? 1.2 : 1.8; let f = true; for (let k = 0; k < n; k++) if (this.t[k] >= t0) { const x = X(this.t[k]), y = Y(arr[k]); if (f) { g.moveTo(x, y); f = false; } else g.lineTo(x, y); } g.stroke(); g.setLineDash([]); };
      line(this.tg[a], '#19d3ff', [5, 4]); line(this.ac[a], AXC[a], []);
      if (a === 2) { g.fillStyle = '#9fb8d0'; for (let k = 0; k <= 5; k++) { const t = t0 + (Math.max(win, t1 - t0) * k) / 5; g.fillText(t.toFixed(0) + 's', X(t) - 8, h - 2); } }
    }
  },
};

// ---------------------------------------------------------------- UI: axis rows
const axisUI = [];
function buildAxes() {
  const host = $('axes');
  for (let i = 0; i < 3; i++) {
    const el = document.createElement('div'); el.className = 'axis';
    el.innerHTML = `<div class="head"><span style="color:${AXC[i]}">${AXT[i]}</span><span class="vals"><span class="t">Target: --</span><span class="a">Actual: --</span></span></div>
      <div class="ctl"><button class="step">−</button><input type="range" step="1"><button class="step">+</button><input type="number" class="num" step="0.1"><button class="rst">Reset</button></div>`;
    host.appendChild(el);
    const [minus, plus] = el.querySelectorAll('button.step'), sl = el.querySelector('input[type=range]'), nm = el.querySelector('input.num'), rst = el.querySelector('.rst');
    const edit = (v) => { if (!Number.isFinite(v)) return; v = clamp(v, ...limits()[i]); sl.value = nm.value = v; if ($('auto').checked) { if (!setTargets(axisArr(i, v))) { sl.value = nm.value = S.target[i]; } } else S.pending[i] = v; };
    sl.oninput = () => edit(+sl.value); nm.onchange = () => edit(+nm.value);
    minus.onclick = () => edit(+nm.value - val('step')); plus.onclick = () => edit(+nm.value + val('step')); rst.onclick = () => edit(0);
    axisUI.push({ el, sl, nm, t: el.querySelector('.t'), a: el.querySelector('.a') });
  }
  buildAxisRanges();
}
const axisArr = (i, v) => { const a = [null, null, null]; a[i] = v; return a; };
function buildAxisRanges() { axisUI.forEach((u, i) => { const [lo, hi] = limits()[i]; u.sl.min = u.nm.min = lo; u.sl.max = u.nm.max = hi; }); S.pending = [null, null, null]; }

function refreshUI() {
  const [ok, why] = canDrive(), bb = $('blockBanner');
  bb.hidden = ok; bb.textContent = '⚠ ' + why;
  $('axes').style.opacity = ok ? 1 : 0.45; $('axes').style.pointerEvents = ok ? '' : 'none';
  ['btnApply', 'btnHome', 'mX', 'mY', 'mZ', 'mFull', 'mHome'].forEach((id) => { if (id !== 'btnApply') $(id).disabled = !ok; });
  $('btnApply').disabled = !ok || $('auto').checked;
  const a = actual(), tag = S.mode === 'SIM' ? 'SIM' : 'IMU';
  axisUI.forEach((u, i) => {
    if (S.pending[i] == null && document.activeElement !== u.nm) { u.sl.value = S.target[i]; u.nm.value = +S.target[i].toFixed(1); }
    u.t.textContent = `Target: ${fmt(S.target[i])}°`;
    u.a.textContent = a ? `Actual(${tag}): ${fmt(a[i])}°` : `Actual(${tag}): --`;
    u.a.style.color = tag === 'IMU' ? '#2ee6a0' : '#7fd6ff';
  });
  // sensors
  const h = S.hw, ids = ['acc', 'gyr', 'mag'];
  if (S.mode !== 'HW' || !h) {
    $('sensNote').textContent = S.mode !== 'HW' ? 'Simulation mode: ไม่มีข้อมูลเซนเซอร์จริง (no sensor data in simulation)' : 'Hardware mode: รอข้อมูลจากบอร์ด / waiting for telemetry…';
    ids.forEach((k) => [0, 1, 2].forEach((j) => ($(k + j).textContent = '--'))); [0, 1, 2].forEach((j) => ($('ang' + j).textContent = '--')); $('flags').innerHTML = '';
  } else {
    $('sensNote').textContent = '';
    [['acc', 3], ['gyr', 1], ['mag', 1]].forEach(([k, d]) => [0, 1, 2].forEach((j) => ($(k + j).textContent = fmt(h[k][j], d))));
    [h.roll, h.pitch, h.yaw].forEach((v, j) => ($('ang' + j).textContent = fmt(v) + '°'));
    const fl = (n, okv, g, b, c = 'bad') => `<span class="dim">${n}:</span> <b class="${okv ? 'ok' : c}">${okv ? g : b}</b>`;
    $('flags').innerHTML = [fl('IMU', h.imu_ok, 'OK', 'FAIL'), fl('MAG', h.mag_ok, 'OK', 'DISTURBED', 'warn'), fl('IMU CAL', h.cal_imu, 'DONE', 'TODO', 'warn'), fl('SERVO CAL', h.cal_servo, 'DONE', 'TODO', 'warn'), fl('ARMED', h.armed, 'YES', 'NO', 'warn'),
      `<span class="dim">STATUS:</span> <b class="${h.status === 'OK' ? 'ok' : 'warn'}">${h.status}</b>`].join(' ');
  }
  $('btnArm').textContent = h && h.armed ? 'ARMED ✔' : 'ARM SERVOS';
  if (link.connected) { const age = (performance.now() - link.lastRx) / 1000, s = link.stats; $('linkStats').textContent = `Last RX ${age.toFixed(1)}s · RX ${s.rx} · TX ${s.tx} · bad ${s.bad} · timeout ${s.timeouts}`; $('led').className = 'led ' + (age < 1.5 ? 'ok' : age < 3 ? 'warn' : 'bad'); } else $('linkStats').textContent = '';
  // badge
  const b = $('badge');
  if (S.mode === 'SIM') { b.textContent = 'SIMULATION · simulated attitude'; b.style.color = '#7fd6ff'; }
  else if (!a) { b.textContent = 'HARDWARE · NO DATA (not connected)'; b.style.color = '#ffb020'; }
  else { b.textContent = 'HARDWARE · live IMU attitude'; b.style.color = '#2ee6a0'; }
  $('readout').textContent = (a ? `ACTUAL  R ${fmt(a[0], 2)}°  P ${fmt(a[1], 2)}°  Y ${fmt(a[2], 2)}°` : 'ACTUAL  ---  (no hardware data)') + `\nTARGET  R ${fmt(S.target[0], 2)}°  P ${fmt(S.target[1], 2)}°  Y ${fmt(S.target[2], 2)}°`;
}

// ---------------------------------------------------------------- 3D
const cv = $('view3d');
const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x050a14);
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200); camera.up.set(0, 0, 1);
const controls = new OrbitControls(camera, cv); controls.enableDamping = true;
function resetCamera() { camera.position.set(9.5, -12, 7.5); controls.target.set(0, 0, 0); controls.update(); }
resetCamera();
scene.add(new THREE.AmbientLight(0xffffff, 0.75)); const dl = new THREE.DirectionalLight(0xffffff, 1.1); dl.position.set(6, -8, 10); scene.add(dl);
const grid = new THREE.GridHelper(12, 12, 0x2a5a80, 0x15304a); grid.rotation.x = Math.PI / 2; grid.position.z = -3.2; scene.add(grid);
const sat = new THREE.Group(); scene.add(sat);
const mat = (c) => new THREE.MeshLambertMaterial({ color: c });
function box(sx, sy, sz, c, pos, edge = 0x000000) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat(c)); m.position.set(...pos);
  m.add(new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), new THREE.LineBasicMaterial({ color: edge, transparent: true, opacity: 0.5 }))); return m;
}
sat.add(box(2, 2, 2, 0xf2b830, [0, 0, 0]));
for (const s of [-1, 1]) { sat.add(box(1.8, 2.6, 0.07, 0x1f62f2, [0, s * 2.45, 0], 0x66ccff)); sat.add(box(0.12, 0.5, 0.05, 0x999999, [0, s * 1.2, 0])); }
sat.add(box(0.6, 0.6, 0.12, 0x1a2680, [0, 0, 1.06]));
sat.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 1.1), new THREE.Vector3(0, 0, 2.3)]), new THREE.LineBasicMaterial({ color: 0xd8d8e6 })));
function label(text, color) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d'); g.font = 'bold 34px sans-serif'; g.fillStyle = color; g.textAlign = 'center'; g.fillText(text, 128, 44);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, transparent: true })); s.scale.set(1.6, 0.4, 1); return s;
}
const axCol = [0xff4040, 0x40e65a, 0x4d8cff], axName = ['X Roll', 'Y Pitch', 'Z Yaw'], axVec = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
axVec.forEach((v, i) => {
  const p = v.map((x) => x * 2.9);
  sat.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(...p)]), new THREE.LineBasicMaterial({ color: axCol[i] })));
  const l = label(axName[i], '#' + axCol[i].toString(16).padStart(6, '0')); l.position.set(...p.map((x) => x * 1.12)); sat.add(l);
  const wp = v.map((x) => x * 4.6);   // fixed world axes
  scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(...wp)]), new THREE.LineBasicMaterial({ color: axCol[i], transparent: true, opacity: 0.45 })));
  const wl = label('XYZ'[i], '#9fb8d0'); wl.position.set(...wp.map((x) => x * 1.05)); wl.scale.set(0.8, 0.2, 1); scene.add(wl);
});
const circle = (r, plane) => { const pts = []; for (let k = 0; k <= 96; k++) { const a = (k / 96) * Math.PI * 2, c = r * Math.cos(a), s = r * Math.sin(a); pts.push(plane === 'xy' ? new THREE.Vector3(c, s, 0) : plane === 'xz' ? new THREE.Vector3(c, 0, s) : new THREE.Vector3(0, c, s)); } return pts; };
const ring = (r, plane, col) => new THREE.Line(new THREE.BufferGeometry().setFromPoints(circle(r, plane)), new THREE.LineBasicMaterial({ color: col }));
scene.add(ring(3.7, 'xy', 0x4d8cff));                         // yaw ring (fixed)
const pitchG = new THREE.Group(); pitchG.add(ring(3.35, 'xz', 0x40e65a)); scene.add(pitchG);   // follows yaw
const rollG = new THREE.Group(); rollG.add(ring(3.0, 'yz', 0xff4040)); pitchG.add(rollG);       // follows yaw+pitch
const ghost = new THREE.Group();
ghost.add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(2.2, 2.2, 2.2)), new THREE.LineBasicMaterial({ color: 0x19d3ff })));
ghost.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints([[0, 0, 0], [3.4, 0, 0], [0, 0, 0], [0, 3.4, 0], [0, 0, 0], [0, 0, 3.4]].map((p) => new THREE.Vector3(...p))), new THREE.LineBasicMaterial({ color: 0x19d3ff, transparent: true, opacity: 0.5 })));
scene.add(ghost);
const D2R = Math.PI / 180;
function render3d() {
  const w = cv.parentElement.clientWidth, h = cv.parentElement.clientHeight;
  if (cv.width !== Math.floor(w * renderer.getPixelRatio()) || cv.height !== Math.floor(h * renderer.getPixelRatio())) { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  const a = actual();
  sat.visible = !!a;
  if (a) {
    sat.rotation.set(a[0] * D2R, a[1] * D2R, a[2] * D2R, 'ZYX');   // R = Rz(yaw) Ry(pitch) Rx(roll)
    pitchG.rotation.set(0, 0, a[2] * D2R); rollG.rotation.set(0, a[1] * D2R, 0);
  }
  ghost.rotation.set(S.target[0] * D2R, S.target[1] * D2R, S.target[2] * D2R, 'ZYX');
  controls.update(); renderer.render(scene, camera);
}

// ---------------------------------------------------------------- servo calibration dialog
const calRows = [];
function buildCal() {
  const t = $('calTable');
  t.innerHTML = '<tr><th></th><th>Direction</th><th>Offset (servo°)</th><th>Min µs</th><th>Max µs</th><th>Limit min °</th><th>Limit max °</th><th>Test servo° (10-170)</th></tr>';
  for (let i = 0; i < 3; i++) {
    const r = document.createElement('tr');
    r.innerHTML = `<td>${['Roll (Servo 1)', 'Pitch (Servo 2)', 'Yaw (Servo 3)'][i]}</td><td><select><option>+1</option><option>-1</option></select></td>` +
      ['90', '600', '2400', '-45', '45'].map((v) => `<td><input class="num" type="number" value="${v}"></td>`).join('') + '<td><input type="range" min="10" max="170" value="90" disabled></td>';
    t.appendChild(r);
    const [sel, ...ins] = [r.querySelector('select'), ...r.querySelectorAll('input.num')], rg = r.querySelector('input[type=range]');
    calRows.push({ sel, ins, rg });
    rg.oninput = () => { calTest[i] = +rg.value; };
  }
}
const calTest = {};
setInterval(() => { if (link.connected) for (const k of Object.keys(calTest)) { link.send('SERVO_TEST', { axis: +k, deg: calTest[k] }, 1); delete calTest[k]; } }, 80);
function fillCal() {
  if (!S.cfg) return;
  S.cfg.axes.slice(0, 3).forEach((a, i) => { const r = calRows[i]; r.sel.selectedIndex = a.dir < 0 ? 1 : 0; [a.offset, a.min_us, a.max_us, a.lim_min, a.lim_max].forEach((v, k) => (r.ins[k].value = v)); r.rg.value = a.offset; });
  $('cVmax').value = S.cfg.max_speed; $('cAmax').value = S.cfg.max_accel;
}
function sendCal(confirmed) {
  if (!link.connected) { $('calStatus').textContent = '⚠ ยังไม่ได้เชื่อมต่อบอร์ด'; return; }
  const axes = calRows.map((r) => ({ dir: r.sel.selectedIndex ? -1 : 1, offset: +r.ins[0].value, min_us: +r.ins[1].value, max_us: +r.ins[2].value, lim_min: +r.ins[3].value, lim_max: +r.ins[4].value }));
  $('calStatus').textContent = 'ส่งค่า…';
  link.send('SET_CONFIG', { axes, max_speed: +$('cVmax').value, max_accel: +$('cAmax').value, confirm: confirmed }, 3);
}

// ---------------------------------------------------------------- wiring of buttons
$('btnSim').onclick = () => setMode('SIM');
$('btnHw').onclick = () => setMode('HW');
$('btnEstop').onclick = estop;
window.addEventListener('keydown', (e) => { if (e.key === 'Escape') estop(); });
$('btnConnect').onclick = () => { if (link.state === 'DISCONNECTED') { setMode('HW', false); link.connect(+$('baud').value); } else link.disconnect('Disconnected by user'); };
$('btnArm').onclick = () => { if (S.mode !== 'HW' || !link.connected) return notice('warn', 'ARM ใช้ได้ในโหมด Hardware ที่เชื่อมต่อแล้วเท่านั้น'); if (S.hw && !S.hw.cal_servo) return notice('warn', 'ยังไม่ผ่าน Servo Calibration — ARM ไม่ได้'); link.send('ARM', {}, 3); S.target = [0, 0, 0]; };
$('btnDisarm').onclick = () => link.connected && link.send('DISARM', {}, 3);
for (const [id, what] of [['calGyro', 'gyro'], ['calMag', 'mag'], ['calZero', 'zero']]) $(id).onclick = () => link.connected && link.send('CALIBRATE', { what }, 3);
$('btnServoCal').onclick = () => { $('calStatus').textContent = ''; $('calDlg').showModal(); };
$('cUnderstand').onchange = (e) => calRows.forEach((r) => (r.rg.disabled = !e.target.checked));
$('cSend').onclick = () => sendCal(false);
$('cConfirm').onclick = () => { if (confirm('ยืนยันว่าตรวจสอบทิศทาง ออฟเซ็ต และขอบเขตการหมุนของกลไกจริงแล้ว?')) sendCal(true); };
$('auto').onchange = () => { S.pending = [null, null, null]; };
$('btnApply').onclick = () => { if (setTargets(S.pending.map((p, i) => (p != null ? p : S.target[i])))) S.pending = [null, null, null]; };
$('btnHome').onclick = () => { S.pending = [null, null, null]; home(); };
$('mX').onclick = () => rotateAxis(0); $('mY').onclick = () => rotateAxis(1); $('mZ').onclick = () => rotateAxis(2);
$('mFull').onclick = () => mission.start('Full 3-Axis Rotation', sweep([0, 1, 2].map((i) => val('s' + i)), [0, 1, 2].map((i) => val('e' + i)), val('mRep')), val('mSpeed'));
$('mHome').onclick = () => mission.start('Return to Home', [[0, 0, 0]], val('mSpeed'));
$('mStop').onclick = stopMotors;
$('btnRec').onclick = () => {
  if (!rec.active) { rec.start(); $('btnRec').textContent = '■ Stop recording'; $('btnDl').disabled = true; $('recInfo').textContent = 'Recording…'; }
  else { rec.active = false; $('btnRec').textContent = '● Record CSV'; $('btnDl').disabled = !rec.rows.length; $('recInfo').textContent = `Recorded ${rec.rows.length} rows — กด Download CSV`; }
};
$('btnDl').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([rec.csv()], { type: 'text/csv' })); a.download = `run_${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}.csv`; a.click(); };
$('btnResetView').onclick = resetCamera;
$('clearGraph').onclick = () => graph.clear();
$('pauseGraph').onchange = (e) => { graph.paused = e.target.checked; };
document.querySelectorAll('.tab').forEach((b) => (b.onclick = () => {
  document.querySelectorAll('.tab').forEach((x) => x.classList.toggle('active', x === b));
  $('tab-graphs').hidden = b.dataset.tab !== 'graphs'; $('tab-console').hidden = b.dataset.tab !== 'console';
}));
if (!('serial' in navigator)) $('serialWarn').hidden = false;
window.addEventListener('beforeunload', () => { if (link.connected) link.send('STOP', {}, -1); });

buildAxes(); buildCal(); syncModeButtons(); onLinkState('DISCONNECTED', '');
// main loop
let last = performance.now(), uiT = 0, smpT = 0;
function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.1); last = now;
  simStep(dt);
  smpT += dt; if (S.mode === 'SIM' && smpT >= 0.04) { smpT = 0; emitSample({ status: 'SIM' }); }
  uiT += dt; if (uiT > 0.1) { uiT = 0; refreshUI(); graph.draw(); }
  render3d(); requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
window.__sat = { S, link, mission, setMode, setTargets };   // for tests / console debugging
