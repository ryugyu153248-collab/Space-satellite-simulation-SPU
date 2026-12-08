// SAT-ADCS Ground Control (web) - same JSON protocol as the desktop app, via Web Serial.
// SIM mode : actual angles come from a built-in motion simulation (labelled SIM).
// HW mode  : actual angles come ONLY from ESP32 / MPU9250 telemetry. Never mixed with simulation.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const $ = (id) => document.getElementById(id);
fetch('version.json', { cache: 'no-store' }).then((r) => r.json()).then((v) => { const e = document.getElementById('ver'); e.textContent = `v${v.version} · รอบที่ ${v.build} · ${String(v.sha || '').slice(0, 7)}`; e.title = `${v.message || ''}\nbuild ${v.date || ''}`; }).catch(() => { document.getElementById('ver').textContent = 'v?'; });
const AXN = ['roll', 'pitch', 'yaw'];
const AXT = ['ROLL · X', 'PITCH · Y', 'YAW · Z'];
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
  n.textContent = S.mode === 'SIM' ? '● ข้อมูลทั้งหมดเป็นค่าจำลอง' : '● ข้อมูลจากเซนเซอร์จริง';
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
  $('btnConnect').textContent = st === 'DISCONNECTED' ? 'Connect · เลือกพอร์ต' : 'Disconnect · ตัดการเชื่อมต่อ';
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
    u.t.textContent = `Target ${fmt(S.target[i])}°`;
    u.a.textContent = a ? `Actual ${fmt(a[i])}°` : 'Actual --'; u.a.title = `Actual มาจาก ${tag === 'SIM' ? 'การจำลอง' : 'IMU จริง'}`;
    u.a.style.color = tag === 'IMU' ? '#2ee6a0' : '#7fd6ff';
  });
  // sensors
  const h = S.hw, ids = ['acc', 'gyr', 'mag'];
  if (S.mode !== 'HW' || !h) {
    $('sensNote').textContent = S.mode !== 'HW' ? 'Simulation: ไม่มีข้อมูลเซนเซอร์จริง' : 'Hardware: รอข้อมูลจากบอร์ด…';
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
  refreshHw();
  refreshSunUI();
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
const MOUNT = Math.PI / 2;      // the whole gimbal (and its attitude frame, Sun, rings, axes) is mounted turned +90 deg so that at yaw 0 the open front faces the viewer / laptop side
function resetCamera() { camera.position.set(11.5, -14, 8); controls.target.set(-1.5, 0, -1); controls.update(); }
resetCamera();
scene.add(new THREE.AmbientLight(0xffffff, 0.75)); const dl = new THREE.DirectionalLight(0xffffff, 1.1); dl.position.set(6, -8, 10); scene.add(dl);
const grid = new THREE.GridHelper(12, 12, 0x2a5a80, 0x15304a); grid.rotation.x = Math.PI / 2; grid.position.z = -3.45; scene.add(grid);
// ---- hardware rig: static base + yaw servo | yawG (U-frame, pitch servos) > pitchG (bracket, roll servo) > rollG (CubeSat)
// R = Rz(yaw) Ry(pitch) Rx(roll)  -> nested groups give exactly this order
const lam = (c) => new THREE.MeshLambertMaterial({ color: c });
function bx(parent, sx, sy, sz, c, pos, edge = 0x000000, op = 0.45) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), lam(c)); m.position.set(...pos);
  m.add(new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), new THREE.LineBasicMaterial({ color: edge, transparent: true, opacity: op })));
  parent.add(m); return m;
}
function cy(parent, r, len, c, pos, axis = 'y') {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 20), lam(c)); m.position.set(...pos);
  if (axis === 'x') m.rotation.z = Math.PI / 2; else if (axis === 'z') m.rotation.x = Math.PI / 2;
  parent.add(m); return m;
}
const hwLabels = [];
function tag(parent, text, pos, color = '#bfe9ff') {
  const c = document.createElement('canvas'); c.width = 640; c.height = 72; const g = c.getContext('2d');
  g.fillStyle = 'rgba(5,12,24,.8)'; g.fillRect(0, 8, 640, 56); g.strokeStyle = color; g.lineWidth = 2; g.strokeRect(1, 9, 638, 54);
  g.font = 'bold 30px sans-serif'; g.fillStyle = color; g.textAlign = 'center'; g.fillText(text, 320, 46);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, transparent: true }));
  s.scale.set(2.3, 0.26, 1); s.position.set(...pos); s.renderOrder = 10; parent.add(s); hwLabels.push(s); return s;
}
function servo(parent, pos, rot) {          // MG996R, output shaft along local +z, horn offset +0.4 in local x
  const g = new THREE.Group(); g.position.set(...pos); g.rotation.set(...rot);
  bx(g, 1.2, 0.6, 1.05, 0x2f3444, [0, 0, 0], 0x5566aa);
  bx(g, 1.7, 0.6, 0.08, 0x2f3444, [0, 0, 0.3], 0x5566aa);
  bx(g, 0.7, 0.03, 0.5, 0xe8581c, [0, 0.31, 0], 0xffffff, 0.2);
  cy(g, 0.2, 0.12, 0xe6e6ee, [0.288, 0, 0.64], 'z');
  g.scale.setScalar(0.72);                    // true size: MG996R ≈ 41 × 20 × 43 mm (1 unit = 50 mm)
  parent.add(g); return g;
}
let cubeMesh = null;
const rig = new THREE.Group(); scene.add(rig);
const yawG = new THREE.Group(); yawG.position.z = 0.6; scene.add(yawG);     // pitch axis 130 mm above the U floor (floor stays at the same world height)
const pitchG = new THREE.Group(); yawG.add(pitchG);
const rollG = new THREE.Group(); pitchG.add(rollG);

// --- device registry: every device of the Wiring page (same ids) -> the 3D objects that represent it on the rig
const DEVOBJ = {};
const reg = (id, ...o) => { (DEVOBJ[id] ||= []).push(...o); return o[0]; };
const grp = (parent, id) => { const g = new THREE.Group(); parent.add(g); reg(id, g); return g; };

// --- static (larger base): base plate, yaw servo (Servo 3), ESP32 #1 on breadboard (back-left), terminal strip + capacitor (front), battery pack (right), ESP32 #2 + NRF24 (back-right), laptop (left)
bx(rig, 13, 8.6, 0.2, 0x2a3042, [0, 0, -3.3], 0x4a5578, 0.7);
bx(rig, 1.1, 0.7, 0.36, 0x3a4260, [-0.207, 0, -3.02], 0x6a76a8, 0.7);                  // servo pedestal
reg('sv3', servo(rig, [-0.207, 0, -2.46], [0, 0, 0]));                      // yaw servo, shaft up (horn on the yaw axis)
tag(rig, 'Servo 3 · Yaw', [0, -1.4, -2.4], '#ffb020');
{ const g = grp(rig, 'esp1');
  bx(g, 1.3, 2.8, 0.25, 0xe9e9ee, [-4.2, 1.9, -3.075], 0x8890a8);           // breadboard
  for (let k = 0; k < 6; k++) bx(g, 0.05, 0.05, 0.02, [0xff4040, 0x40a0ff, 0xffd24a, 0x40e65a, 0xff9a1f, 0xaaaaaa][k], [-3.9 - k * 0.1, 1.0 + k * 0.35, -2.94], 0x000000, 0);
  bx(g, 0.8, 1.9, 0.07, 0x1c2230, [-4.2, 1.9, -2.9], 0x2a7a9a);              // ESP32 DevKit V1
  bx(g, 0.45, 0.55, 0.05, 0xb5b8c2, [-4.2, 2.2, -2.84], 0x000000, 0.3);     // ESP32 module shield
  bx(g, 0.3, 0.3, 0.12, 0xc9ccd4, [-4.2, 1.0, -2.84], 0x000000, 0.3); }      // micro-USB (points to the laptop)
tag(rig, 'ESP32 #1 · USB → PC', [-4.2, 1.9, -2.2], '#2ee6a0');
tag(rig, 'Breadboard', [-5.2, 3.3, -2.7], '#9fb8d0');
{ const g = grp(rig, 'strip');                                             // terminal strip: red (+) / black (−) rails
  bx(g, 2.5, 0.8, 0.28, 0x24324f, [-3.6, -3.5, -3.05], 0x5a6590);
  bx(g, 2.3, 0.3, 0.12, 0xb02024, [-3.6, -3.65, -2.86], 0x000000, 0.3); bx(g, 2.3, 0.3, 0.12, 0x1d1d22, [-3.6, -3.35, -2.86], 0x000000, 0.3);
  for (let k = 0; k < 7; k++) { cy(g, 0.07, 0.1, 0xcdd2da, [-4.6 + k * 0.33, -3.65, -2.78], 'z'); cy(g, 0.07, 0.1, 0xcdd2da, [-4.6 + k * 0.33, -3.35, -2.78], 'z'); } }
tag(rig, 'รางไฟ + / −', [-3.6, -4.0, -2.4], '#ffb27a');
{ const g = grp(rig, 'cap'); cy(g, 0.16, 0.55, 0x2a4fa0, [-1.6, -3.5, -2.9], 'z'); cy(g, 0.165, 0.5, 0x9aa4b4, [-1.6, -3.5, -2.9], 'z'); cy(g, 0.17, 0.04, 0x15161b, [-1.6, -3.5, -2.62], 'z'); }
tag(rig, 'C 1000 µF', [-1.6, -4.1, -2.5], '#9fc8ff');
{ const g = grp(rig, 'psu');
  bx(g, 1.7, 2.5, 0.35, 0x353b50, [4.8, -0.6, -3.0], 0x5a6590);              // battery holder
  cy(g, 0.34, 2.2, 0x3a3f52, [4.45, -0.6, -2.78], 'y'); cy(g, 0.34, 2.2, 0x3a3f52, [5.15, -0.6, -2.78], 'y');   // 2 cells
  bx(g, 0.3, 0.2, 0.12, 0xd02020, [4.8, 0.55, -2.8]); }                       // power switch
tag(rig, 'ไฟ Servo (แบตเตอรี่)', [4.8, -0.6, -2.2], '#ff7a7a');
{ const g = grp(rig, 'esp2'); bx(g, 0.6, 1.3, 0.07, 0x1c2230, [4.9, 3.0, -3.1], 0x2a7a9a); }                  // ESP32 #2
{ const g = grp(rig, 'nrf'); bx(g, 0.4, 0.7, 0.06, 0x2a6a3a, [5.6, 2.4, -3.08]); cy(g, 0.05, 1.3, 0x303038, [5.9, 2.6, -2.5], 'z'); }   // NRF24L01+PA+LNA + antenna
tag(rig, 'ESP32 #2 + NRF24 (สำรอง)', [5.0, 3.0, -2.5], '#9fb8d0');
{ const g = grp(rig, 'pc');                                                  // laptop on the table beside the base
  const LX = -11.2, LY = 0.4, LZ = -3.31;
  bx(g, 5.2, 3.4, 0.18, 0xb9c0cc, [LX, LY, LZ], 0x5a6590, 0.6);                                        // aluminium body
  bx(g, 4.5, 1.7, 0.02, 0x20242c, [LX, LY + 0.5, LZ + 0.1], 0x000000, 0.3);                           // keyboard well
  for (let r = 0; r < 4; r++) for (let c = 0; c < 12; c++) bx(g, 0.3, 0.3, 0.03, 0x39404d, [LX - 2.0 + c * 0.364, LY + 1.05 - r * 0.36, LZ + 0.12], 0x000000, 0);   // keys
  bx(g, 1.5, 0.9, 0.02, 0x8e97a8, [LX, LY - 1.05, LZ + 0.1], 0x000000, 0.3);                           // trackpad
  bx(g, 0.18, 0.5, 0.1, 0x111114, [LX + 2.6, LY - 0.3, LZ], 0x000000, 0.3);                           // USB port on the right side
  const hinge = new THREE.Group(); hinge.position.set(LX, LY + 1.7, LZ + 0.09); hinge.rotation.x = -0.3; g.add(hinge);   // open display (back edge)
  bx(hinge, 5.2, 0.1, 3.3, 0x2c313c, [0, 0, 1.65], 0x5a6590, 0.5);                                       // lid
  const cvs = document.createElement('canvas'); cvs.width = 640; cvs.height = 400; { const c = cvs.getContext('2d'); c.fillStyle = '#071426'; c.fillRect(0, 0, 640, 400); c.strokeStyle = '#19d3ff'; c.lineWidth = 3; c.strokeRect(14, 14, 612, 372); c.fillStyle = '#19d3ff'; c.font = 'bold 40px sans-serif'; c.fillText('SAT-ADCS', 40, 80); c.font = '26px sans-serif'; c.fillStyle = '#9fb8d0'; c.fillText('Ground Control', 40, 120); c.strokeStyle = '#2ee6a0'; c.beginPath(); for (let k = 0; k < 560; k++) { const y = 260 - 70 * Math.sin(k / 40) * Math.exp(-k / 400); k ? c.lineTo(40 + k, y) : c.moveTo(40, y); } c.stroke(); c.strokeStyle = '#ffb020'; c.beginPath(); for (let k = 0; k < 560; k++) { const y = 300 - 40 * Math.cos(k / 30); k ? c.lineTo(40 + k, y) : c.moveTo(40, y); } c.stroke(); }
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 3.0), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cvs) })); scr.rotation.x = Math.PI / 2; scr.position.set(0, -0.06, 1.65); hinge.add(scr); }
tag(rig, 'PC (USB)', [-11.2, 0.4, -2.3], '#bfe9ff');

// --- yawG: U-frame per the build plan (1 unit = 50 mm): outer 196, inner 184, strip 30, wall/floor 6, pitch axis 130 above the floor bottom, arms 155 high (lets the pitch swing +-85 deg).
//     Gaps from the carrier: servo side 22 (spline + horn), passive-pivot side 8 -> the strip is 7 mm off the yaw axis, which passes through the cube centre.
bx(yawG, 0.6, 3.92, 0.12, 0x3a4260, [0, 0.14, -2.54], 0x6a76a8, 0.7);       // floor 196 x 30 x 6
bx(yawG, 0.6, 0.12, 3.1, 0x3a4260, [0, 2.04, -1.05], 0x6a76a8, 0.7);        // arm on the servo side (servo body goes through a cut-out, ears flat on the inner face)
bx(yawG, 0.6, 0.12, 3.1, 0x3a4260, [0, -1.76, -1.05], 0x6a76a8, 0.7);       // arm on the passive-pivot side (M5 pivot bolt)
for (const sy of [-1.58, 1.86]) bx(yawG, 0.6, 0.24, 0.24, 0x3a4260, [0, sy, -2.36], 0x6a76a8, 0.5);   // inner corner fillets (12 mm)
cy(yawG, 0.16, 0.08, 0xe6e6ee, [0, 0, -2.64], 'z');                          // yaw horn on the yaw axis (O8 + 4 x O3 on O14)
{ cy(yawG, 0.16, 0.02, 0x050507, [0, 0.65, -2.475], 'z'); const gr = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.035, 8, 24), lam(0xe8821e)); gr.position.set(0, 0.65, -2.47); yawG.add(gr); tag(yawG, 'ช่องสายลอด Ø16 + ยางกันสาย', [0, -0.2, -2.15], '#ffb27a'); }
reg('sv2', servo(yawG, [0, 2.196, -0.207], [Math.PI / 2, 0, Math.PI / 2]));  // single pitch servo FIXED on the +y arm: body outside, spline + horn point at the carrier wall
tag(yawG, 'Servo 2 · Pitch (ติดที่แขน U)', [0, 2.9, 0.9], '#ffb020');
cy(yawG, 0.1, 0.03, 0x9aa4b4, [0, -1.89, 0], 'y');                            // nut + washers of the passive pivot bolt (outside the -y arm)
tag(yawG, 'สลักหมุนเปล่า M5', [0, -2.5, 0.7], '#9fb8d0');
// --- pitchG: carrier (inner 148 wide x 136 long, walls 3) around the cube. Horn of the pitch servo bolts on the +y wall; M5 pivot bolt through the -y wall.
//     Roll servo: body outside the back wall (ears flat on its inner face), spline + horn into the cube back; passive pin through the front wall. Full roll (corner r = 70.7 < 74).
const carrierWalls = [
  bx(pitchG, 2.8, 0.06, 1.8, 0x48507a, [0.1, 1.51, 0], 0x6a76a8, 0.7),          // side walls 140 x 90
  bx(pitchG, 2.8, 0.06, 1.8, 0x48507a, [0.1, -1.51, 0], 0x6a76a8, 0.7),
  bx(pitchG, 0.06, 3.08, 1.8, 0x48507a, [1.47, 0, 0], 0x6a76a8, 0.7)];          // back wall 154 x 90 (roll servo). NO front wall: the carrier is an open 3-sided U

cy(pitchG, 0.17, 0.04, 0xe6e6ee, [0, 1.47, 0], 'y');                          // pitch horn on the +y wall (screws go through the wall)
cy(pitchG, 0.055, 0.34, 0xc9ccd4, [0, -1.70, 0], 'y');                        // M5 pivot bolt through the -y arm
reg('sv1', servo(pitchG, [1.656, 0, -0.207], [0, -Math.PI / 2, 0]));   // roll servo on the far side (+x), shaft points back into the cube
tag(pitchG, 'Servo 1 · Roll', [2.2, 0, 1.55], '#ffb020');

// --- rollG: CubeSat 1U, antenna, MPU9250
cubeMesh = bx(rollG, 2, 2, 2, 0xf2b830, [0, 0, 0]);   // CubeSat 1U shell (see-through so the IMU inside is visible)
bx(rollG, 0.06, 1.2, 1.2, 0xb8bcc7, [1.04, 0, 0], 0x6a76a8, 0.6);   // 60 x 60 x 3 mm horn backing plate (cube is held from the back only)
bx(rollG, 1.9, 1.9, 0.02, 0xffe066, [0, 0, 1.01], 0x000000, 0);          // highlighted TOP face (the face that is aimed at the Sun)
{ const gi = grp(rollG, 'imu'); bx(gi, 0.7, 0.7, 0.08, 0x1a3aa0, [0, 0, 0.55], 0x66ccff, 0.8); bx(gi, 0.22, 0.22, 0.05, 0x111118, [0, 0, 0.61]); }   // MPU9250 mounted INSIDE the cube, flat, just under the TOP face   // MPU9250 breakout
tag(rollG, 'MPU9250 (อยู่ในกล่อง ใต้หน้า TOP)', [0, 0, 1.7], '#2ee6a0');
// --- live harness: wires with the same colours as the Wiring page. Each wire is a smooth spline: it lies flat on the base in its own lane,
//     converges at a clip on the yaw axis, then climbs the moving frames (clips on the U-frame and the bracket) with the right amount of slack.
const Y_AXIS = new THREE.Vector3(0, 1, 0), ZB = -3.04;
const P = (x, y, z) => () => new THREE.Vector3(x, y, z);
const LOC = (obj, x, y, z) => () => { obj.updateMatrixWorld(true); return obj.localToWorld(new THREE.Vector3(x, y, z)); };
const ESP_PIN = { D25: [-4.62, 2.35, -2.84], D26: [-4.62, 2.2, -2.84], D27: [-4.62, 2.05, -2.84], GNDL: [-4.62, 1.9, -2.84], '3V3': [-3.78, 2.5, -2.84], GNDR: [-3.78, 2.35, -2.84], D21: [-3.78, 2.2, -2.84], D22: [-3.78, 2.05, -2.84] };
const TP = (k) => [-4.6 + k * 0.33, -3.65, -2.78], TN = (k) => [-4.6 + k * 0.33, -3.35, -2.78];     // strip terminals (+ front, − back)
const cables = [], cabGeo = new THREE.CylinderGeometry(1, 1, 1, 6), cabMat = {};
function cable(pts, col, o = {}) {
  const r = (o.r || 0.05) * 0.48, n = o.n || 44; cabMat[col] ||= new THREE.MeshLambertMaterial({ color: col });
  const segs = []; for (let k = 0; k < n; k++) { const m = new THREE.Mesh(cabGeo, cabMat[col]); scene.add(m); segs.push(m); }
  cables.push({ pts, r, n, segs, dyn: !!o.dyn, done: false });
}
const _p0 = new THREE.Vector3(), _p1 = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Quaternion();
function updateCables(dynVisible) {
  scene.updateMatrixWorld(true);
  for (const c of cables) {
    const vis = !c.dyn || dynVisible; for (const m of c.segs) m.visible = vis; if (!vis || (!c.dyn && c.done)) continue;
    const curve = new THREE.CatmullRomCurve3(c.pts.map((f) => f()), false, 'centripetal');
    curve.getPoint(0, _p0);
    for (let k = 0; k < c.n; k++) {
      curve.getPoint((k + 1) / c.n, _p1); _d.copy(_p1).sub(_p0); const len = _d.length() || 1e-4, m = c.segs[k];
      m.position.copy(_p0).addScaledVector(_d, 0.5); m.scale.set(c.r, len, c.r); m.quaternion.copy(_q.setFromUnitVectors(Y_AXIS, _d.multiplyScalar(1 / len))); _p0.copy(_p1);
    }
    c.done = true;
  }
}
{
  const sv = (id) => DEVOBJ[id][0], CONN = (dy) => [-0.62, dy, 0.15], SC = { sv1: 0x40e65a, sv2: 0xffffff, sv3: 0xb066ff };
  let ai = 0;                                                       // running index -> position of the wire inside the bundle at the yaw-axis clip
  const slot = () => { const i = ai++, ax = ((i % 5) - 2) * 0.045, ay = (Math.floor(i / 5) - 1.5) * 0.045; return [ax, ay, i]; };
  const A = ([ax, ay]) => P(-(HY + ay), ax, -2.12), F = ([ax, ay]) => LOC(yawG, ax, HY + ay, -2.3);            // clip below the frame / clip on the frame floor (both on the yaw axis)
  const S = P;
  // signal wires: ESP32 left pins -> out of the board -> lane at the back -> under the frame -> yaw axis
  // main trunk: every wire from the board/strip runs together inside ONE black sleeve to the yaw axis (neat, and no loose wires to tangle)
  const HY = 0.65;                                                   // cable hole in the U-frame floor, 32 mm beside the yaw axis (the servo sits on the axis itself)
  const TRUNK = new THREE.CatmullRomCurve3([new THREE.Vector3(-3.0, -0.35, ZB + 0.25), new THREE.Vector3(-1.9, -0.6, ZB + 0.25), new THREE.Vector3(-0.8, -1.0, ZB + 0.25), new THREE.Vector3(0.8, 0.65, -2.95), new THREE.Vector3(-0.2, 0.65, -2.6), new THREE.Vector3(-0.62, 0.12, -2.35), new THREE.Vector3(-HY, 0, -2.12)], false, 'centripetal');
  { const m = new THREE.Mesh(new THREE.TubeGeometry(TRUNK, 48, 0.14, 14, false), new THREE.MeshLambertMaterial({ color: 0x16181d })); scene.add(m);
    for (const t of [0, 1]) { const c = TRUNK.getPoint(t), tg = TRUNK.getTangent(t), r = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.03, 8, 20), new THREE.MeshLambertMaterial({ color: 0x9aa4b4 })); r.position.copy(c); r.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tg); scene.add(r); } }
  const trunkPts = (sl) => [0.05, 0.3, 0.55, 0.8].map((t) => { const p = TRUNK.getPoint(t); return S(p.x, p.y + sl[0] * 0.8, p.z + sl[1] * 0.8); });
  const sigLane = { D25: 3.65, D26: 3.8, D27: 3.95 };
  const SS = (sl) => S(-3.0 + 0, -0.35 + sl[0] * 0.8, ZB + 0.25 + sl[1] * 0.8);      // where each bundled wire enters the short sleeve
  const lane = (pin, ly, sl) => { const Pp = ESP_PIN[pin]; return [S(...Pp), S(Pp[0] - 0.12, Pp[1], -2.9), S(-4.95, Pp[1] - 0.4, ZB), S(-4.95, -0.2 - 0.05 * sl[2], ZB), S(-3.7, -0.3, ZB + 0.1), SS(sl), ...trunkPts(sl), A(sl)]; };
  const pwr = (T, ly, sl, over) => [S(...T), S(T[0], T[1], -2.52), S(T[0], -2.4 - 0.1 * (sl[2] % 6), -2.8), S(-3.6, -1.7 - 0.05 * sl[2], ZB), S(-3.3, -0.7, ZB + 0.1), SS(sl), ...trunkPts(sl), A(sl)];
  // helper: the moving part of a wire = F clip, then a slack point, then the connector
  const droop = (p, q, dz) => () => { const a = p(), b = q(); return a.add(b).multiplyScalar(0.5).add(new THREE.Vector3(0, 0, dz)); };
  const front = [-1.2, -1.45, -1.7, -1.95, -2.2, -2.45, -2.7];
  // ---- Servo 3 (yaw, static on the base, close to the board): short direct wires, no sleeve
  { const g = sv('sv3'), cn = LOC(g, ...CONN(0));
    cable([S(...ESP_PIN.D27), S(-4.75, 2.0, -2.9), S(-4.9, 0.3, ZB), S(-3.2, -0.2, ZB), S(-1.4, -0.35, ZB), cn], SC.sv3);
    cable([S(...TP(2)), S(TP(2)[0], TP(2)[1], -2.52), S(TP(2)[0], -2.4, -2.8), S(-2.4, -1.6, ZB), S(-1.4, -0.55, ZB), LOC(g, -0.62, 0.07, 0.15)], 0xe02020, { r: 0.065 });
    cable([S(...TN(2)), S(TN(2)[0], TN(2)[1], -2.52), S(TN(2)[0], -2.2, -2.8), S(-2.5, -1.4, ZB), S(-1.4, -0.45, ZB), LOC(g, -0.62, -0.07, 0.15)], 0x1d1d22, { r: 0.065 }); }
  // ---- Servo 2 (the single pitch servo, on the +y carrier wall): floor clip -> clip on the +y arm -> servo connector (slack for the pitch swing)
  { const g = sv('sv2'), cn = (dy) => LOC(g, -0.62, dy, 0.15), armClip = (dz) => LOC(yawG, 0, 1.93, -1.9 + dz), floorClip = (dx) => LOC(yawG, dx, 1.5, -2.42), k = 1;
    const s0 = slot(), sp = slot(), sn = slot();
    cable([...lane('D26', sigLane.D26, s0), F(s0), floorClip(0.15), armClip(0.0), cn(0)], SC.sv2, { dyn: true });
    cable([...pwr(TP(k), front[2], sp, true), F(sp), floorClip(0.2), armClip(0.08), cn(0.07)], 0xe02020, { dyn: true, r: 0.065 });
    cable([...pwr(TN(k), front[3], sn, true), F(sn), floorClip(0.25), armClip(0.16), cn(-0.07)], 0x1d1d22, { dyn: true, r: 0.065 }); }
  // ---- Servo 1 (roll, on the carrier's back wall): from the floor clip up the back of the carrier
  { const g = sv('sv1'), s1 = slot(), s2 = slot(), s3 = slot(), up = (y, z) => [LOC(yawG, -0.0, y, -2.42), LOC(pitchG, 1.58, y, z)];
    cable([...lane('D25', sigLane.D25, s1), F(s1), ...up(0.0, -0.85), LOC(g, -0.62, 0, 0.15)], SC.sv1, { dyn: true });
    cable([...pwr(TP(0), front[0] - 0.35, s2, true), F(s2), ...up(0.1, -0.85), LOC(g, -0.62, 0.07, 0.15)], 0xe02020, { dyn: true, r: 0.065 });
    cable([...pwr(TN(0), front[1] - 0.35, s3, true), F(s3), ...up(-0.1, -0.85), LOC(g, -0.62, -0.07, 0.15)], 0x1d1d22, { dyn: true, r: 0.065 }); }
  // ---- MPU9250 on the cube top: 4 wires climb the back wall of the carrier, then cross the cube top
  { const gi = DEVOBJ.imu[0];
    [['3V3', 0xff9a1f, -0.15, 2.15], ['GNDR', 0x222228, -0.05, 2.3], ['D21', 0x3a7bff, 0.05, 2.45], ['D22', 0xffd24a, 0.15, 2.6]].forEach(([pin, col, dx], j) => {
      const s = slot(), y = (j - 1.5) * 0.12, Pp = ESP_PIN[pin];
      cable([S(...Pp), S(Pp[0] + 0.15, Pp[1], -2.9), S(Pp[0] + 0.45, Pp[1] - 0.3, ZB + 0.1), S(Pp[0] + 0.5, -0.1, ZB + 0.2), SS(s), ...trunkPts(s), A(s), F(s), LOC(yawG, 0, y, -2.42), LOC(pitchG, 1.58, y, -0.6), LOC(rollG, 1.08, y, -0.55), LOC(rollG, 0.75, y, -0.15), LOC(gi, dx, -0.3, 0.52)], col, { dyn: true });
    }); }
  // ---- static wires: PSU -> strip (along the front edge), GND common, capacitor, USB
  cable([P(4.6, -1.95, -2.8), P(4.6, -2.4, ZB), P(4.6, -4.0, ZB), P(-2.62, -4.0, ZB), P(-2.62, -3.9, -2.8), S(...TP(6))], 0xe02020, { r: 0.085 });
  cable([P(5.0, -1.95, -2.8), P(5.0, -2.4, ZB), P(5.0, -4.15, ZB), P(-2.55, -4.15, ZB), P(-2.55, -3.5, -2.75), S(...TN(6))], 0x1d1d22, { r: 0.085 });
  cable([S(...ESP_PIN.GNDL), S(-4.85, 1.7, -2.9), S(-5.0, 0.2, ZB), S(-5.0, -3.0, ZB), S(-4.6, -3.75, -2.9), S(...TN(5))], 0x1d1d22, {});
  cable([P(-1.55, -3.4, -2.58), P(-1.7, -3.7, -2.6), S(...TP(4))], 0xe02020, {}); cable([P(-1.65, -3.4, -2.58), P(-1.8, -3.1, -2.6), S(...TN(4))], 0x1d1d22, {});
  cable([P(-4.2, 1.0, -2.78), P(-4.2, 0.55, -2.98), P(-5.3, 0.3, ZB), P(-7.6, 0.2, ZB), P(-8.3, 0.1, ZB + 0.1), P(-8.6, -0.2, -3.2)], 0x9aa7b5, { r: 0.07 });
}

// --- pick a device in the list -> fly to it + highlight on the rig (same ids as the Wiring page)
const hlBox = new THREE.Box3Helper(new THREE.Box3(), 0xffe066); hlBox.visible = false; scene.add(hlBox);
const rigSel = { id: null, fly: null };
function rigBox(id) { const b = new THREE.Box3(); (DEVOBJ[id] || []).forEach((o) => { o.updateWorldMatrix(true, true); b.expandByObject(o); }); return b; }
function rigSelect(id) {
  if (rigSel.id === id) id = null;
  setRigHl(rigSel.id, false); rigSel.id = id; setRigHl(id, true); document.querySelectorAll('#hwTable tr[data-dev]').forEach((r) => r.classList.toggle('on', r.dataset.dev === id));
  if (!id) { hlBox.visible = false; return; }
  const b = rigBox(id), c = b.getCenter(new THREE.Vector3()), sz = b.getSize(new THREE.Vector3()), d = Math.max(sz.length() * 3, 8), dir = new THREE.Vector3(0.25, -0.55, 0.9).normalize();      // look from above so the frames do not hide the device
  rigSel.fly = { p0: camera.position.clone(), t0: controls.target.clone(), p1: c.clone().addScaledVector(dir, d), t1: c, a: performance.now() };
}
function setRigHl(id, on) { (DEVOBJ[id] || []).forEach((o) => o.traverse((m) => { if (m.isMesh && m.material && m.material.emissive) { if (m.userData.em0 === undefined) m.userData.em0 = m.material.emissive.getHex(); m.material.emissive.setHex(on ? 0x7a5200 : m.userData.em0); } })); }
const axCol = [0xff4040, 0x40e65a, 0x4d8cff], axName = ['X Roll', 'Y Pitch', 'Z Yaw'], axVec = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
function label(text, color) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d'); g.font = 'bold 34px sans-serif'; g.fillStyle = color; g.textAlign = 'center'; g.fillText(text, 128, 44);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, transparent: true })); s.scale.set(1.6, 0.4, 1); return s;
}
const worldAx = new THREE.Group(); worldAx.position.z = 0.6; worldAx.rotation.z = MOUNT; scene.add(worldAx);
axVec.forEach((v, i) => {
  const p = v.map((x) => x * 3.6);
  rollG.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(...p)]), new THREE.LineBasicMaterial({ color: axCol[i] })));
  const l = label(axName[i], '#' + axCol[i].toString(16).padStart(6, '0')); l.position.set(...p.map((x) => x * 1.1)); rollG.add(l);
  const wp = v.map((x) => x * 5.2);   // fixed world axes
  worldAx.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(...wp)]), new THREE.LineBasicMaterial({ color: axCol[i], transparent: true, opacity: 0.4 })));
  const wl = label('XYZ'[i], '#9fb8d0'); wl.position.set(...wp.map((x) => x * 1.04)); wl.scale.set(0.8, 0.2, 1); worldAx.add(wl);
});
// --- gimbal reference rings (yaw fixed, pitch follows yaw, roll follows yaw+pitch)
const circle = (r, plane) => { const pts = []; for (let k = 0; k <= 96; k++) { const a = (k / 96) * Math.PI * 2, c = r * Math.cos(a), s = r * Math.sin(a); pts.push(plane === 'xy' ? new THREE.Vector3(c, s, 0) : plane === 'xz' ? new THREE.Vector3(c, 0, s) : new THREE.Vector3(0, c, s)); } return pts; };
const ring = (r, plane, col) => new THREE.Line(new THREE.BufferGeometry().setFromPoints(circle(r, plane)), new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: 0.6 }));
const rings = new THREE.Group(); rings.position.z = 0.6; rings.rotation.z = MOUNT; scene.add(rings);
rings.add(ring(4.2, 'xy', 0x4d8cff));
const ringsPitch = new THREE.Group(); ringsPitch.add(ring(3.15, 'xz', 0x40e65a)); rings.add(ringsPitch);
const ringsRoll = new THREE.Group(); ringsRoll.add(ring(2.8, 'yz', 0xff4040)); ringsPitch.add(ringsRoll);
// --- safe rotation range of each axis (from the axis limits): green arc = allowed travel, red ticks = end stops (wires are slack for this range only)
const rangeG = { roll: new THREE.Group(), pitch: new THREE.Group(), yaw: new THREE.Group() };
rangeG.yaw.rotation.z = MOUNT; scene.add(rangeG.yaw); ringsPitch.add(rangeG.pitch); ringsRoll.add(rangeG.roll); let rangeKey = '';
function buildArc(group, R, lo, hi, pt) {
  while (group.children.length) { const c = group.children.pop(); c.geometry.dispose(); }
  const pts = []; for (let k = 0; k <= 48; k++) pts.push(new THREE.Vector3(...pt(R, (lo + (hi - lo) * k / 48) * D2R)));
  group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x2ee6a0 })));
  for (const v of [lo, hi]) group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...pt(R - 0.25, v * D2R)), new THREE.Vector3(...pt(R + 0.25, v * D2R))]), new THREE.LineBasicMaterial({ color: 0xff5050 })));
}
function updateRanges() {
  const lim = limits(), key = JSON.stringify(lim); if (key === rangeKey) return; rangeKey = key;
  buildArc(rangeG.roll, 2.8, lim[0][0], lim[0][1], (R, t) => [0, R * Math.cos(t + Math.PI / 2), R * Math.sin(t + Math.PI / 2)]);
  buildArc(rangeG.pitch, 3.15, lim[1][0], lim[1][1], (R, t) => [R * Math.sin(t), 0, R * Math.cos(t)]);
  buildArc(rangeG.yaw, 5.2, lim[2][0], lim[2][1], (R, t) => [R * Math.cos(t), R * Math.sin(t), -3.15]);
}

// --- target ghost
const ghost = new THREE.Group();
ghost.add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(2.3, 2.3, 2.3)), new THREE.LineBasicMaterial({ color: 0x19d3ff })));
ghost.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints([[0, 0, 0], [3.4, 0, 0], [0, 0, 0], [0, 3.4, 0], [0, 0, 0], [0, 0, 3.4]].map((p) => new THREE.Vector3(...p))), new THREE.LineBasicMaterial({ color: 0x19d3ff, transparent: true, opacity: 0.5 })));
const ghostWrap = new THREE.Group(); ghostWrap.position.z = 0.6; ghostWrap.rotation.z = MOUNT; ghostWrap.add(ghost); scene.add(ghostWrap);
const D2R = Math.PI / 180;
const R2D = 180 / Math.PI;
// ---------------------------------------------------------------- simulated Sun + "aim the top face at the Sun" helper
const SUN_PRESETS = [{ az: 0, el: 60 }, { az: 45, el: 40 }, { az: -60, el: 25 }];
const sun = { az: 0, el: 60 };
const sunG = new THREE.Group(); scene.add(sunG);
(function buildSun() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  gr.addColorStop(0, 'rgba(255,240,170,1)'); gr.addColorStop(0.25, 'rgba(255,200,60,.55)'); gr.addColorStop(1, 'rgba(255,160,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); glow.scale.set(2.6, 2.6, 1);
  sunG.add(new THREE.Mesh(new THREE.SphereGeometry(0.3, 24, 16), new THREE.MeshBasicMaterial({ color: 0xffd34d })), glow);
  tag(sunG, '☀ Sun (จำลอง)', [0, 0, -0.7], '#ffd34d');
})();
const sunRay = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(1, 0, 0)]), new THREE.LineDashedMaterial({ color: 0xffd34d, dashSize: 0.3, gapSize: 0.2, transparent: true, opacity: 0.7 }));
scene.add(sunRay);
const sunVec = () => { const e = sun.el * D2R, z = sun.az * D2R; return new THREE.Vector3(Math.cos(e) * Math.cos(z), Math.cos(e) * Math.sin(z), Math.sin(e)); };
function updateSunScene() {
  const v = sunVec();
  v.applyAxisAngle(new THREE.Vector3(0, 0, 1), MOUNT);
  sunG.position.copy(v).multiplyScalar(7.6); dl.position.copy(v).multiplyScalar(12);
  sunRay.geometry.setFromPoints([sunG.position.clone(), new THREE.Vector3(0, 0, 0.6)]); sunRay.computeLineDistances();
}
// top face = +Z of the CubeSat.  R = Rz(yaw) Ry(pitch) Rx(roll):  roll 0, pitch = 90-el, yaw = az  (or the mirrored solution if a limit is exceeded)
function aimAngles(az, el) {
  const lim = limits(), p = 90 - el, az2 = az > 0 ? az - 180 : az + 180;
  const cands = [[0, p, az], [0, -p, az2]];
  const ok = (c) => c.every((v, i) => v >= lim[i][0] - 1e-6 && v <= lim[i][1] + 1e-6);
  const good = cands.filter(ok).sort((x, y) => Math.abs(x[2]) - Math.abs(y[2]));
  return good.length ? { a: good[0], exact: true } : { a: cands[0].map((v, i) => clamp(v, ...lim[i])), exact: false };
}
function sunError() {
  const a = actual(); if (!a) return null;
  const top = new THREE.Vector3(0, 0, 1).applyEuler(new THREE.Euler(a[0] * D2R, a[1] * D2R, a[2] * D2R, 'ZYX'));
  return Math.acos(clamp(top.dot(sunVec()), -1, 1)) * R2D;
}
function setSun(az, el) { sun.az = clamp(az, -180, 180); sun.el = clamp(el, 5, 90); $('sunAz').value = sun.az; $('sunEl').value = sun.el; updateSunScene(); }
function aimAtSun() { const r = aimAngles(sun.az, sun.el); if (!r.exact) notice('warn', 'ดวงอาทิตย์อยู่นอกช่วงหมุนของกลไก — หมุนได้ใกล้ที่สุดเท่านั้น'); return setTargets(r.a); }
function refreshSunUI() {
  const r = aimAngles(sun.az, sun.el), err = sunError();
  $('sunAzV').textContent = `${sun.az}°`; $('sunElV').textContent = `${sun.el}°`;
  $('sunNeed').innerHTML = `${r.a.map((v, i) => 'RPY'[i] + ' ' + Math.round(v) + '°').join(' · ')}${r.exact ? '' : ' <span style="color:#ffb020">⚠ เกินช่วง</span>'}`;
  $('sunErr').innerHTML = err == null ? '<span class="dim">-- (ไม่มีข้อมูล)</span>' : `<b style="color:${err < 2 ? '#2ee6a0' : err < 15 ? '#ffb020' : '#ff8a8a'}">${err.toFixed(1)}°</b>`;
  $('sunNote').textContent = err != null && err < 2 ? '✔ ด้านบนสุดชี้ตรงดวงอาทิตย์แล้ว' : (S.mode === 'SIM' ? 'เลือก preset แล้วจะหมุนให้ทันที · ปรับ Az/El เองแล้วกดปุ่มหมุน' : 'โหมด Hardware: เลือก preset แล้วกดปุ่มหมุน (ต้อง Calibrate + ARM ก่อน)');
}
document.querySelectorAll('#sunCard [data-sun]').forEach((b) => (b.onclick = () => { const p = SUN_PRESETS[+b.dataset.sun]; setSun(p.az, p.el); if (S.mode === 'SIM') aimAtSun(); }));
$('sunAz').oninput = () => setSun(+$('sunAz').value, sun.el); $('sunEl').oninput = () => setSun(sun.az, +$('sunEl').value);
$('btnAim').onclick = aimAtSun;
setSun(0, 60);
const opt = { rings: true, labels: true, ghost: true, walls: true };
function render3d() {
  const w = cv.parentElement.clientWidth, h = cv.parentElement.clientHeight;
  if (cv.width !== Math.floor(w * renderer.getPixelRatio()) || cv.height !== Math.floor(h * renderer.getPixelRatio())) { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  const a = actual();
  yawG.visible = !!a;                      // moving parts hidden when HW has no data (never show a fake pose)
  carrierWalls.forEach((w) => { w.visible = opt.walls; });
  rings.visible = opt.rings && !!a; updateRanges(); rangeG.yaw.visible = rangeG.pitch.visible = rangeG.roll.visible = opt.rings;
  ghost.visible = opt.ghost;
  hwLabels.forEach((s) => { s.visible = opt.labels; });
  if (a) {
    yawG.rotation.z = a[2] * D2R + MOUNT; pitchG.rotation.y = a[1] * D2R; rollG.rotation.x = a[0] * D2R;
    ringsPitch.rotation.z = a[2] * D2R; ringsRoll.rotation.y = a[1] * D2R;
  }
  ghost.rotation.set(S.target[0] * D2R, S.target[1] * D2R, S.target[2] * D2R, 'ZYX');
  updateCables(yawG.visible);
  if (rigSel.fly) { const f = rigSel.fly, k = Math.min(1, (performance.now() - f.a) / 900), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; camera.position.lerpVectors(f.p0, f.p1, e); controls.target.lerpVectors(f.t0, f.t1, e); if (k >= 1) rigSel.fly = null; }
  if (rigSel.id) { hlBox.box.copy(rigBox(rigSel.id)); hlBox.visible = true; }
  controls.update(); renderer.render(scene, camera);
}


// ---------------------------------------------------------------- hardware status card
const HW_ROWS = [['esp1', 'ESP32 #1 · USB'], ['imu', 'MPU9250 · I²C'], ['mag', 'Magnetometer'],
  ['sv0', 'Servo 1 · Roll · GP25'], ['sv1', 'Servo 2 · Pitch · GP26'], ['sv2', 'Servo 3 · Yaw · GP27'],
  ['pwr', 'ไฟ Servo 5–6 V'], ['esp2', 'ESP32 #2 + NRF24']];
// หน้า Wiring ใช้ id อุปกรณ์ชุดเดียวกัน — กดแถวเพื่อดูรูป 3D หมุนได้ + หน้าที่ + สเปก (ข้อมูลชุดเดียวกับหน้า Wiring)
const HW_DEV = { esp1: 'esp1', imu: 'imu', mag: 'imu', sv0: 'sv1', sv1: 'sv2', sv2: 'sv3', pwr: 'psu', esp2: 'esp2' };
const hwCells = {};
(function buildHwTable() {
  const t = $('hwTable');
  HW_ROWS.forEach(([id, name]) => { const r = document.createElement('tr'); r.innerHTML = `<td>${name} <span class="infoI">ⓘ</span></td><td class="st"></td>`; r.dataset.dev = HW_DEV[id]; r.title = 'กดเพื่อดูตำแหน่งบนชุดทดสอบ · กด ⓘ เพื่อดูรายละเอียด'; r.onclick = () => rigSelect(HW_DEV[id]); r.querySelector('.infoI').onclick = (ev) => { ev.stopPropagation(); openDevInfo(HW_DEV[id]); }; t.appendChild(r); hwCells[id] = r.querySelector('.st'); });
})();
function openDevInfo(id) { const f = $('devFrame'); f.src = `wiring.html?embed=1&dev=${encodeURIComponent(id)}`; $('devOpen').href = `wiring.html?dev=${encodeURIComponent(id)}`; $('devDlg').showModal(); }
$('devClose').onclick = () => { $('devDlg').close(); $('devFrame').src = 'about:blank'; };
$('devDlg').addEventListener('click', (e) => { if (e.target === $('devDlg')) { $('devDlg').close(); $('devFrame').src = 'about:blank'; } });
function pill(text, kind) { return `<span class="pill ${kind}">${text}</span>`; }
function servoInfo(i) {
  if (!S.hw || !S.cfg || !S.cfg.axes[i] || !S.hw.cmd_pos) return null;
  const a = S.cfg.axes[i], sd = clamp(a.offset + a.dir * S.hw.cmd_pos[i], 0, 180), us = a.min_us + (sd / 180) * (a.max_us - a.min_us);
  return `${sd.toFixed(1)}° · ${Math.round(us)} µs`;
}
function refreshHw() {
  const h = S.hw, sim = S.mode === 'SIM', na = pill(sim ? '— SIM' : 'รอข้อมูล', 'off');
  hwCells.esp1.innerHTML = link.connected ? pill('Connected', 'ok') : pill(link.state === 'CONNECTING' ? 'Connecting…' : 'Not connected', 'off');
  hwCells.imu.innerHTML = h ? pill(h.imu_ok ? 'OK' : 'FAIL', h.imu_ok ? 'ok' : 'bad') : na;
  hwCells.mag.innerHTML = h ? pill(h.mag_ok ? 'OK' : 'DISTURBED', h.mag_ok ? 'ok' : 'warn') : na;
  for (let i = 0; i < 3; i++) {
    const info = h ? servoInfo(i) : null;
    hwCells['sv' + i].innerHTML = !h ? na : (info ? `<span class="mono">${info}</span> ` : '') + pill(h.status === 'ESTOP' ? 'E-STOP' : !h.cal_servo ? 'NOT CAL' : h.armed ? 'ARMED' : 'DISARMED', h.status === 'ESTOP' ? 'bad' : !h.cal_servo ? 'warn' : h.armed ? 'ok' : 'off');
  }
  hwCells.pwr.innerHTML = pill('วัดไม่ได้', 'off');
  hwCells.esp2.innerHTML = pill('ไม่รองรับ', 'off');
}
// ---- model style: 'real' = opaque like the built rig, 'glass' = see-through frame / carrier / cube (to see inside)
function applyStyle(style) {
  const glass = style === 'glass', setM = (m, op) => { m.material.transparent = true; m.material.opacity = glass ? op : 1; m.material.depthWrite = !glass; m.material.needsUpdate = true; };
  for (const g of [yawG, pitchG]) g.children.forEach((m) => { if (m.isMesh && m.geometry.type === 'BoxGeometry') setM(m, 0.28); });
  if (cubeMesh) setM(cubeMesh, 0.5);
}
$('optRings').onchange = (e) => { opt.rings = e.target.checked; };
$('optLabels').onchange = (e) => { opt.labels = e.target.checked; };
$('optGhost').onchange = (e) => { opt.ghost = e.target.checked; };
$('optWalls').onchange = (e) => { opt.walls = e.target.checked; };
$('optStyle').onchange = (e) => { applyStyle(e.target.value); try { localStorage.setItem('rigStyle', e.target.value); } catch (x) { /* ignore */ } };
{ let st = 'real'; try { st = localStorage.getItem('rigStyle') || 'real'; } catch (x) { /* ignore */ } $('optStyle').value = st; applyStyle(st); }

// ---------------------------------------------------------------- servo calibration dialog
const calRows = [];
function buildCal() {
  const t = $('calTable');
  t.innerHTML = '<tr><th></th><th>Direction</th><th>Offset (servo°)</th><th>Min µs</th><th>Max µs</th><th>Limit min °</th><th>Limit max °</th><th>Test servo° (0-180)</th></tr>';
  for (let i = 0; i < 3; i++) {
    const r = document.createElement('tr');
    r.innerHTML = `<td>${['Roll (Servo 1)', 'Pitch (Servo 2)', 'Yaw (Servo 3)'][i]}</td><td><select><option>+1</option><option>-1</option></select></td>` +
      ['90', '600', '2400', '-90', '90'].map((v) => `<td><input class="num" type="number" value="${v}"></td>`).join('') + '<td><input type="range" min="0" max="180" value="90" disabled></td>';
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
$('btnFs').onclick = () => { const w = $('viewWrap'); if (document.fullscreenElement) document.exitFullscreen(); else w.requestFullscreen && w.requestFullscreen(); };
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
// share the attitude with the Orbit page (same browser, other tab): source is labelled SIM / HW, never mixed
let bc = null; try { bc = new BroadcastChannel('sat-adcs'); } catch (e) { /* unsupported */ }
setInterval(() => { const a = actual(); if (bc) bc.postMessage({ mode: S.mode, actual: a, target: S.target, t: Date.now() }); }, 100);
requestAnimationFrame(frame);
window.__sat = { S, link, mission, setMode, setTargets, sun, aimAngles, sunError, setSun };   // for tests / console debugging

