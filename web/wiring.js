// SAT-ADCS Wiring guide - 3D model of every board + colour-coded wires (1 unit = 1 cm).
// Click a device (list or 3D) -> camera flies to it and its wires are highlighted. Click a wire colour / step to see that connection.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const $ = (id) => document.getElementById(id);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const D2R = Math.PI / 180;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

fetch('version.json', { cache: 'no-store' }).then((r) => r.json()).then((v) => {
  $('ver').textContent = `v${v.version} · รอบที่ ${v.build} · ${String(v.sha || '').slice(0, 7)}`; $('ver').title = `${v.message || ''}\nbuild ${v.date || ''}`;
}).catch(() => { $('ver').textContent = 'v?'; });

// ------------------------------------------------------------ scene
const cv = $('view3d');
const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0a1220);
const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 400); camera.up.set(0, 0, 1);
const controls = new OrbitControls(camera, cv); controls.enableDamping = true; controls.minDistance = 3; controls.maxDistance = 120; controls.maxPolarAngle = Math.PI * 0.49;
scene.add(new THREE.HemisphereLight(0xffffff, 0x3a4660, 1.0));
const sun = new THREE.DirectionalLight(0xffffff, 1.15); sun.position.set(-20, -30, 45); scene.add(sun);
const std = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.55, metalness: 0.15, ...o });

const table = new THREE.Mesh(new THREE.BoxGeometry(56, 44, 1), std(0x8a93a6, { roughness: 0.9, metalness: 0 })); table.position.set(0, -2, -0.5); scene.add(table);
const grid = new THREE.GridHelper(56, 28, 0x6d7790, 0x7b859a); grid.rotation.x = Math.PI / 2; grid.position.set(0, -2, 0.02); grid.material.transparent = true; grid.material.opacity = 0.35; scene.add(grid);

function bx(parent, sx, sy, sz, c, pos, o) { const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), std(c, o)); m.position.set(...pos); parent.add(m); return m; }
function cy(parent, r, h, c, pos, axis = 'z', o, seg = 20) { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), std(c, o)); m.position.set(...pos); if (axis === 'z') m.rotation.x = Math.PI / 2; else if (axis === 'x') m.rotation.z = Math.PI / 2; parent.add(m); return m; }
function textTex(text, color, w = 512, h = 96, fs = 40, bg = 'rgba(6,14,28,.86)') {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = color; g.lineWidth = 3; g.strokeRect(2, 2, w - 4, h - 4);
  g.font = `bold ${fs}px 'Segoe UI','Noto Sans Thai',sans-serif`; g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 2);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
}
const nameLabels = [], pinLabels = [];
function sprite(text, color, sx, sy, pos, list, o = {}) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: textTex(text, color, o.w || 512, o.h || 96, o.fs || 40), depthTest: false, transparent: true }));
  s.scale.set(sx, sy, 1); s.position.copy(pos); s.renderOrder = 20; scene.add(s); list.push(s); return s;
}

// ------------------------------------------------------------ devices
const DEV = {};          // id -> { id, name, g, pins:{key:Vector3(local)}, ... }
const pinW = (id, key) => { const d = DEV[id]; d.g.updateMatrixWorld(true); return d.g.localToWorld(d.pins[key].clone()); };
const PIN_TOP = 0.72;

const ESP_L = ['EN', 'VP', 'VN', 'D34', 'D35', 'D32', 'D33', 'D25', 'D26', 'D27', 'D14', 'D12', 'D13', 'GND', 'VIN'];
const ESP_R = ['D23', 'D22', 'TX0', 'RX0', 'D21', 'D19', 'D18', 'D5', 'TX2', 'RX2', 'D4', 'D2', 'D15', 'GND', '3V3'];
function makeEsp(id, name, pos, shade) {
  const g = new THREE.Group(); g.position.set(...pos); scene.add(g);
  const pins = {};
  bx(g, 2.8, 5.4, 0.16, shade, [0, 0, 0.08]);
  for (const [side, list, x] of [['L', ESP_L, -1.27], ['R', ESP_R, 1.27]]) {
    bx(g, 0.26, 3.9, 0.25, 0x15151a, [x, -0.08, 0.285]);
    list.forEach((n, i) => { const y = 1.7 - i * 0.254; bx(g, 0.07, 0.07, 0.46, 0xd9b44a, [x, y, 0.48], { metalness: 0.8, roughness: 0.3 }); pins[n === 'GND' ? 'GND' + side : n] = V(x, y, PIN_TOP); });
  }
  bx(g, 1.8, 1.8, 0.3, 0xb7bcc7, [0, 1.15, 0.31], { metalness: 0.7, roughness: 0.35 });          // ESP-WROOM-32 shield
  bx(g, 1.8, 0.75, 0.04, 0x0c0c0e, [0, 2.3, 0.18]);                                              // antenna area
  bx(g, 0.8, 0.62, 0.28, 0xc9ced8, [0, -2.45, 0.3], { metalness: 0.8, roughness: 0.3 });         // micro-USB
  bx(g, 0.35, 0.35, 0.2, 0x202228, [-0.8, -1.85, 0.26]); bx(g, 0.35, 0.35, 0.2, 0x202228, [0.8, -1.85, 0.26]);   // EN / BOOT
  bx(g, 0.5, 0.5, 0.1, 0x111114, [0, -1.2, 0.21]);
  const ledP = bx(g, 0.14, 0.14, 0.06, 0xff2020, [0.95, -0.45, 0.19], { emissive: 0xff2020, emissiveIntensity: 0.9 });
  const ledB = bx(g, 0.14, 0.14, 0.06, 0x2a7bff, [-0.95, -0.45, 0.19], { emissive: 0x2a7bff, emissiveIntensity: 0.9 });
  pins.USB = V(0, -2.95, 0.34);
  const d = { id, name, g, pins, ledB, ledP }; DEV[id] = d; return d;
}
const IMU_PINS = ['VCC', 'GND', 'SCL', 'SDA', 'EDA', 'ECL', 'AD0', 'INT', 'NCS', 'FSYNC'];
function makeImu(pos) {
  const g = new THREE.Group(); g.position.set(...pos); g.rotation.z = -Math.PI / 2; scene.add(g);   // pin edge faces -X (towards the ESP32)
  const pins = {};
  bx(g, 2.6, 1.5, 0.12, 0x1c46a8, [0, 0, 0.06]);
  bx(g, 2.6, 0.26, 0.25, 0x15151a, [0, -0.6, 0.245]);
  IMU_PINS.forEach((n, i) => { const x = -1.143 + i * 0.254; bx(g, 0.07, 0.07, 0.46, 0xd9b44a, [x, -0.6, 0.45], { metalness: 0.8, roughness: 0.3 }); pins[n] = V(x, -0.6, PIN_TOP); });
  bx(g, 0.42, 0.42, 0.1, 0x101014, [0.2, 0.2, 0.17]); bx(g, 0.5, 0.25, 0.08, 0x2a2a30, [-0.8, 0.35, 0.16]);
  const d = { id: 'imu', name: 'MPU9250', g, pins }; DEV.imu = d; return d;
}
function makeServo(id, name, pos, ledColors) {
  const g = new THREE.Group(); g.position.set(...pos); scene.add(g);
  const pins = {};
  bx(g, 1.97, 4.07, 3.6, 0x17181d, [0, 0, 1.8]);
  bx(g, 1.97, 5.6, 0.25, 0x17181d, [0, 0, 2.7]);
  bx(g, 1.97, 2.2, 0.55, 0x1d1e24, [0, 0.9, 3.85]);
  bx(g, 1.4, 1.2, 0.02, 0xe8581c, [0, -0.95, 3.62], { emissive: 0x401400 });
  const horn = new THREE.Group(); horn.position.set(0, 1.2, 4.15); g.add(horn);
  bx(horn, 0.6, 3.4, 0.16, 0xf1f1f4, [0, 0, 0.1]); cy(horn, 0.38, 0.22, 0xf1f1f4, [0, 0, 0.1]);
  // 3 lead wires (orange / red / brown) + connector
  bx(g, 0.9, 0.9, 0.5, 0x0f0f12, [3.3, 0, 0.55]);
  [['SIG', 0.254, 0xff8a1f], ['V+', 0, 0xd0161b], ['GND', -0.254, 0x6a3f1c]].forEach(([k, y, c]) => {
    const lead = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.2, 8), std(c)); lead.rotation.z = Math.PI / 2; lead.position.set(2.0, y, 0.55); g.add(lead);
    bx(g, 0.07, 0.07, 0.4, 0xd9b44a, [3.5, y, 0.95], { metalness: 0.8, roughness: 0.3 }); pins[k] = V(3.5, y, 1.2);
  });
  const d = { id, name, g, pins, horn }; DEV[id] = d; return d;
}
function makePsu(pos) {
  const g = new THREE.Group(); g.position.set(...pos); scene.add(g); const pins = {};
  bx(g, 7, 4.5, 2.8, 0x2b3550, [0, 0, 1.4]); bx(g, 5.4, 0.04, 1.6, 0xf2b830, [0, -2.26, 1.5], { emissive: 0x3a2a00 });
  [['P+', 2.2, 0xe5252a], ['P-', 2.2, 0x1c1c1c]].forEach(([k, x, c], i) => { const y = i ? -0.85 : 0.85; cy(g, 0.42, 0.35, c, [x, y, 2.95]); bx(g, 0.5, 0.08, 0.08, 0xddd, [x, y, 3.15]); pins[k] = V(x, y, 3.15); });
  cy(g, 0.14, 0.05, 0x40ff80, [-2.8, 1.8, 2.82], 'z', { emissive: 0x40ff80 });
  const d = { id: 'psu', name: 'PSU', g, pins }; DEV.psu = d; return d;
}
function makeStrip(pos) {
  const g = new THREE.Group(); g.position.set(...pos); scene.add(g); const pins = {};
  bx(g, 10.9, 3.0, 0.3, 0x24324f, [0, 0, 0.15]);
  bx(g, 10.3, 0.9, 0.5, 0xb02024, [0, 0.8, 0.55]); bx(g, 10.3, 0.9, 0.5, 0x1d1d22, [0, -0.8, 0.55]);
  for (let i = 0; i < 7; i++) { const x = -4.5 + i * 1.5;
    cy(g, 0.3, 0.2, 0xcdd2da, [x, 0.8, 0.88], 'z', { metalness: 0.8 }); cy(g, 0.3, 0.2, 0xcdd2da, [x, -0.8, 0.88], 'z', { metalness: 0.8 });
    pins['+' + i] = V(x, 0.8, 1.05); pins['-' + i] = V(x, -0.8, 1.05); }
  const d = { id: 'strip', name: 'Power strip', g, pins }; DEV.strip = d; return d;
}
function makeCap(pos) {
  const g = new THREE.Group(); g.position.set(...pos); scene.add(g); const pins = {};
  cy(g, 0.62, 1.5, 0x15151a, [0, 0, 0.8]); cy(g, 0.63, 1.3, 0xb8bcc7, [0, 0, 0.8], 'z', { metalness: 0.7 }).scale.set(0.2, 1, 1);
  cy(g, 0.03, 0.7, 0xcccccc, [0.3, 0, 0.2]); cy(g, 0.03, 0.7, 0xcccccc, [-0.3, 0, 0.2]);
  pins['+'] = V(0.3, 0, 0.5); pins['-'] = V(-0.3, 0, 0.5);
  const d = { id: 'cap', name: 'Capacitor', g, pins }; DEV.cap = d; return d;
}
function makeNrf(pos) {
  const g = new THREE.Group(); g.position.set(...pos); g.rotation.z = -Math.PI / 2; scene.add(g); const pins = {};
  bx(g, 1.6, 2.4, 0.1, 0x1f7a3d, [0, 0.35, 0.05]);
  bx(g, 1.0, 0.9, 0.16, 0xc7ccd6, [0, 0.4, 0.18], { metalness: 0.7 });
  cy(g, 0.17, 0.5, 0xd9b44a, [0.45, 1.3, 0.3], 'y', { metalness: 0.8 }); cy(g, 0.1, 4.0, 0x1b1b20, [0.45, 1.3, 2.4]);
  bx(g, 1.2, 0.5, 0.25, 0x15151a, [0, -0.85, 0.22]);
  const names = [['GND', 'VCC'], ['CE', 'CSN'], ['SCK', 'MOSI'], ['MISO', 'IRQ']];
  names.forEach(([a, b], r) => { const x = -0.381 + r * 0.254; [[a, -0.95], [b, -1.204]].forEach(([n, y]) => { bx(g, 0.07, 0.07, 0.46, 0xd9b44a, [x, y, 0.42], { metalness: 0.8 }); pins[n] = V(x, y, PIN_TOP); }); });
  const d = { id: 'nrf', name: 'NRF24L01', g, pins }; DEV.nrf = d; return d;
}
function makePc(pos) {
  const g = new THREE.Group(); g.position.set(...pos); scene.add(g); const pins = {};
  bx(g, 14, 9, 0.7, 0xaeb6c4, [0, 0, 0.35], 0x6a7488, 0.5);                                   // aluminium body
  bx(g, 12.6, 4.6, 0.05, 0x1d2129, [0, 1.3, 0.72], 0x000000, 0.3);                            // keyboard well
  for (let r = 0; r < 4; r++) for (let c = 0; c < 13; c++) bx(g, 0.78, 0.8, 0.12, 0x39404d, [-5.6 + c * 0.93, 2.7 - r * 1.0, 0.78], 0x000000, 0.15);   // keys
  bx(g, 6.5, 0.8, 0.12, 0x39404d, [0, -0.35, 0.78], 0x000000, 0.15);                          // space bar
  bx(g, 4.6, 2.7, 0.04, 0x8e97a8, [0, -3.0, 0.72], 0x5a6590, 0.4);                            // trackpad
  bx(g, 14.2, 0.45, 0.45, 0x2b303a, [0, 4.5, 0.85], 0x000000, 0.3);                           // hinge bar
  const scr = new THREE.Group(); scr.position.set(0, 4.5, 0.9); scr.rotation.x = -0.3; g.add(scr);   // lid hinged at the back edge, tilted back about 17 deg
  bx(scr, 14, 0.4, 8.8, 0x20242c, [0, 0, 4.4], 0x5a6590, 0.5);                                // lid
  const c = document.createElement('canvas'); c.width = 800; c.height = 440; const x = c.getContext('2d');
  x.fillStyle = '#071426'; x.fillRect(0, 0, 800, 440); x.strokeStyle = '#19d3ff'; x.lineWidth = 4; x.strokeRect(10, 10, 780, 420);
  x.fillStyle = '#0d2a4a'; x.fillRect(10, 10, 780, 52); x.fillStyle = '#19d3ff'; x.font = "bold 30px 'Segoe UI','Noto Sans Thai',sans-serif"; x.fillText('SAT-ADCS  Ground Control', 30, 46);
  x.fillStyle = '#2ee6a0'; x.font = '20px sans-serif'; x.fillText('● Connected   115200', 520, 46);
  x.strokeStyle = '#1d3a5c'; x.lineWidth = 1; for (let k = 0; k < 6; k++) { x.beginPath(); x.moveTo(40, 100 + k * 55); x.lineTo(760, 100 + k * 55); x.stroke(); }
  x.lineWidth = 3; [['#ff5050', 0], ['#40e65a', 1.6], ['#4d8cff', 3.1]].forEach(([col, ph]) => { x.strokeStyle = col; x.beginPath(); for (let k = 0; k <= 720; k += 4) { const yy = 260 - 70 * Math.sin(k / 70 + ph) * Math.exp(-k / 900); k ? x.lineTo(40 + k, yy) : x.moveTo(40, yy); } x.stroke(); });
  x.fillStyle = '#9fb8d0'; x.font = '20px sans-serif'; x.fillText('Roll  Pitch  Yaw', 40, 410);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(13.2, 7.3), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c) })); face.rotation.x = Math.PI / 2; face.position.set(0, -0.215, 4.4); scr.add(face);
  bx(g, 0.5, 0.8, 0.3, 0x111114, [-7.1, -2.6, 0.45]); pins.USB = V(-7.7, -2.6, 0.5);
  const d = { id: 'pc', name: 'PC', g, pins }; DEV.pc = d; return d;
}

makeEsp('esp1', 'ESP32 #1', [0, 2, 0], 0x14161d);
makeImu([13, 2, 0]);
makeServo('sv1', 'Servo 1', [-17, 11, 0]);
makeServo('sv2', 'Servo 2', [-17, 3, 0]);
makeServo('sv3', 'Servo 3', [-17, -5, 0]);
makeStrip([-11, -12, 0]);
makePsu([-21, -15, 0]);
makeCap([-4.5, -15, 0]);
makePc([16, -14, 0]);       // moved to the right so the USB cable stays clear of the power wires
makeEsp('esp2', 'ESP32 #2', [7, 13, 0], 0x1b2030);
makeNrf([16, 13, 0]);

// ------------------------------------------------------------ wires
const COLORS = { orange: [0xff8a00, 'ส้ม'], black: [0x1b1b1f, 'ดำ'], blue: [0x2f7bff, 'น้ำเงิน'], yellow: [0xffe14a, 'เหลือง'], green: [0x2ecc40, 'เขียว'], white: [0xf4f4f4, 'ขาว'], purple: [0xb04cff, 'ม่วง'],
  red: [0xe5252a, 'แดง'], grey: [0x59606e, 'เทาเข้ม (USB)'], cyan: [0x19d3ff, 'ฟ้า'], pink: [0xff7ac8, 'ชมพู'], silver: [0xc4cad4, 'เทาอ่อน'], brown: [0x8b5a2b, 'น้ำตาล'], lime: [0xb6ff3b, 'เขียวมะนาว'] };
function manhattan(a, b, { axis = 'x', z = 2, bend }) {
  const up = (p) => V(p.x, p.y, z);
  return axis === 'x' ? [a, up(a), V(bend, a.y, z), V(bend, b.y, z), up(b), b] : [a, up(a), V(a.x, bend, z), V(b.x, bend, z), up(b), b];
}
function roundedPath(pts, radius = 0.8) {
  const path = new THREE.CurvePath(); let cur = pts[0].clone();
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i], a = pts[i - 1], b = pts[i + 1], da = p.distanceTo(a), db = p.distanceTo(b), r = Math.min(radius, da / 2.1, db / 2.1);
    if (r < 1e-3) continue;
    const p1 = p.clone().add(a.clone().sub(p).normalize().multiplyScalar(r)), p2 = p.clone().add(b.clone().sub(p).normalize().multiplyScalar(r));
    if (cur.distanceTo(p1) > 1e-4) path.add(new THREE.LineCurve3(cur.clone(), p1)); path.add(new THREE.QuadraticBezierCurve3(p1, p.clone(), p2)); cur = p2;
  }
  path.add(new THREE.LineCurve3(cur.clone(), pts[pts.length - 1].clone())); return path;
}
const WIRES = [], wireGroup = new THREE.Group(); scene.add(wireGroup);
function wire(id, colorKey, title, from, to, devs, pa, pb, route, o = {}) {
  const a = pinW(...pa), b = pinW(...pb), pts0 = o.pts ? [a, ...o.pts, b] : manhattan(a, b, route), pts = pts0.filter((p, i) => i === 0 || p.distanceTo(pts0[i - 1]) > 1e-3), path = roundedPath(pts, o.round || 1.1);
  const r = o.r || 0.075, len = path.getLength(), mat = std(COLORS[colorKey][0], { roughness: 0.4, transparent: true, opacity: 1, emissive: COLORS[colorKey][0], emissiveIntensity: 0 });
  const mesh = new THREE.Mesh(new THREE.TubeGeometry(path, Math.max(24, Math.round(len * 5)), r, 8, false), mat); mesh.userData.wire = id; wireGroup.add(mesh);
  for (const p of [a, b]) if (!o.noPlug) { const pl = bx(wireGroup, 0.27, 0.27, 0.62, 0x0d0d10, [p.x, p.y, p.z - 0.28], 0x000000); pl.userData.wire = id; pl.material.transparent = true; }
  const w = { id, colorKey, title, from, to, devs, path, mesh, mat, len, r, thick: !!o.r }; WIRES.push(w); return w;
}
// ---- routing helpers: wires are drawn like clean traces — straight orthogonal runs with rounded corners. Each wire group has its own height,
//      so crossing wires always pass over/under each other (never overlap).
const pw = (ref) => pinW(...ref);
const hvh = (pa, pb, L, z) => { const a = pw(pa), b = pw(pb); return { pts: [V(a.x, a.y, z), V(L, a.y, z), V(L, b.y, z), V(b.x, b.y, z)] }; };            // horizontal - vertical (lane x = L) - horizontal
const vhv = (pa, pb, z, dx = 0) => { const a = pw(pa), b = pw(pb); return { pts: [V(a.x, a.y, z), V(a.x + dx, a.y, z), V(a.x + dx, b.y, z), V(b.x, b.y, z)] }; };  // (optional sideways step) - vertical lane - horizontal into the pin
// MPU9250 <-> ESP32 #1 (I2C + 3V3 + GND): the four wires leave the right-hand pins and enter the breakout from the left, each in its own lane/height
wire('imu_3v3', 'orange', '3V3 → VCC', 'ESP32 #1 · 3V3', 'MPU9250 · VCC', ['esp1', 'imu'], ['esp1', '3V3'], ['imu', 'VCC'], null, hvh(['esp1', '3V3'], ['imu', 'VCC'], 3.4, 2.0));
wire('imu_gnd', 'black', 'GND → GND', 'ESP32 #1 · GND (ขวา)', 'MPU9250 · GND', ['esp1', 'imu'], ['esp1', 'GNDR'], ['imu', 'GND'], null, hvh(['esp1', 'GNDR'], ['imu', 'GND'], 4.3, 2.5));
wire('imu_sda', 'blue', 'GPIO21 (SDA)', 'ESP32 #1 · D21', 'MPU9250 · SDA', ['esp1', 'imu'], ['esp1', 'D21'], ['imu', 'SDA'], null, hvh(['esp1', 'D21'], ['imu', 'SDA'], 6.4, 3.0));
wire('imu_scl', 'yellow', 'GPIO22 (SCL)', 'ESP32 #1 · D22', 'MPU9250 · SCL', ['esp1', 'imu'], ['esp1', 'D22'], ['imu', 'SCL'], null, hvh(['esp1', 'D22'], ['imu', 'SCL'], 7.6, 3.5));
// Servo signals: left-hand pins, lanes nested (Servo 1 closest to the board) so the three never cross each other
wire('s1_sig', 'green', 'GPIO25 → Servo 1 (Roll)', 'ESP32 #1 · D25', 'Servo 1 · สัญญาณ (ส้ม)', ['esp1', 'sv1'], ['esp1', 'D25'], ['sv1', 'SIG'], null, hvh(['esp1', 'D25'], ['sv1', 'SIG'], -5.0, 1.9));
wire('s2_sig', 'white', 'GPIO26 → Servo 2 (Pitch)', 'ESP32 #1 · D26', 'Servo 2 · สัญญาณ (ส้ม)', ['esp1', 'sv2'], ['esp1', 'D26'], ['sv2', 'SIG'], null, hvh(['esp1', 'D26'], ['sv2', 'SIG'], -6.0, 2.2));
wire('s3_sig', 'purple', 'GPIO27 → Servo 3 (Yaw)', 'ESP32 #1 · D27', 'Servo 3 · สัญญาณ (ส้ม)', ['esp1', 'sv3'], ['esp1', 'D27'], ['sv3', 'SIG'], null, hvh(['esp1', 'D27'], ['sv3', 'SIG'], -7.0, 2.5));
// Power: PSU -> strip -> servos (+ capacitor, common GND). Strip terminals: 1 PSU · 3 Servo 3 · 4 Servo 2 · 5 Servo 1 · 6 GND ร่วม · 7 ตัวเก็บประจุ
wire('psu_p', 'red', 'แหล่งจ่าย + → รางไฟ +', 'PSU · +', 'รางไฟ · + (ช่อง 1)', ['psu', 'strip'], ['psu', 'P+'], ['strip', '+0'], null, { ...hvh(['psu', 'P+'], ['strip', '+0'], -17.6, 4.0), r: 0.13 });
wire('psu_n', 'black', 'แหล่งจ่าย − → รางไฟ −', 'PSU · −', 'รางไฟ · − (ช่อง 1)', ['psu', 'strip'], ['psu', 'P-'], ['strip', '-0'], null, { ...hvh(['psu', 'P-'], ['strip', '-0'], -16.6, 3.6), r: 0.13 });
// V+ : up the terminal's own column, then horizontally into the servo pin   (Servo 1 gets the right-most column so nothing crosses)
wire('s1_vp', 'red', 'V+ → Servo 1', 'รางไฟ · + (ช่อง 5)', 'Servo 1 · V+ (แดง)', ['strip', 'sv1'], ['strip', '+4'], ['sv1', 'V+'], null, { ...vhv(['strip', '+4'], ['sv1', 'V+'], 3.1), r: 0.1 });
wire('s2_vp', 'red', 'V+ → Servo 2', 'รางไฟ · + (ช่อง 4)', 'Servo 2 · V+ (แดง)', ['strip', 'sv2'], ['strip', '+3'], ['sv2', 'V+'], null, { ...vhv(['strip', '+3'], ['sv2', 'V+'], 3.1), r: 0.1 });
wire('s3_vp', 'red', 'V+ → Servo 3', 'รางไฟ · + (ช่อง 3)', 'Servo 3 · V+ (แดง)', ['strip', 'sv3'], ['strip', '+2'], ['sv3', 'V+'], null, { ...vhv(['strip', '+2'], ['sv3', 'V+'], 3.1), r: 0.1 });
// GND: same columns, lane shifted 0.75 to the side so it runs parallel to its V+ wire
wire('s1_gnd', 'black', 'GND → Servo 1', 'รางไฟ · − (ช่อง 5)', 'Servo 1 · GND (น้ำตาล)', ['strip', 'sv1'], ['strip', '-4'], ['sv1', 'GND'], null, { ...vhv(['strip', '-4'], ['sv1', 'GND'], 3.6, 0.75), r: 0.1 });
wire('s2_gnd', 'black', 'GND → Servo 2', 'รางไฟ · − (ช่อง 4)', 'Servo 2 · GND (น้ำตาล)', ['strip', 'sv2'], ['strip', '-3'], ['sv2', 'GND'], null, { ...vhv(['strip', '-3'], ['sv2', 'GND'], 3.6, 0.75), r: 0.1 });
wire('s3_gnd', 'black', 'GND → Servo 3', 'รางไฟ · − (ช่อง 3)', 'Servo 3 · GND (น้ำตาล)', ['strip', 'sv3'], ['strip', '-2'], ['sv3', 'GND'], null, { ...vhv(['strip', '-2'], ['sv3', 'GND'], 3.6, 0.75), r: 0.1 });
wire('gnd_common', 'black', 'GND ร่วม (สำคัญมาก)', 'ESP32 #1 · GND (ซ้าย)', 'รางไฟ · − (ช่อง 6)', ['esp1', 'strip'], ['esp1', 'GNDL'], ['strip', '-5'], null, hvh(['esp1', 'GNDL'], ['strip', '-5'], -8.0, 4.4));
// capacitor: short and tidy — leaves the strip to the right, drops straight into the capacitor leads
wire('cap_p', 'red', 'ตัวเก็บประจุ + → รางไฟ +', 'C 1000µF · +', 'รางไฟ · + (ช่อง 7)', ['cap', 'strip'], ['strip', '+6'], ['cap', '+'], null, { pts: [V(-6.5, -11.2, 2.0), V(pw(['cap', '+']).x, -11.2, 2.0), V(pw(['cap', '+']).x, pw(['cap', '+']).y, 2.0)], r: 0.1 });
wire('cap_n', 'black', 'ตัวเก็บประจุ − → รางไฟ −', 'C 1000µF · −', 'รางไฟ · − (ช่อง 7)', ['cap', 'strip'], ['strip', '-6'], ['cap', '-'], null, { pts: [V(-6.5, -12.8, 2.0), V(pw(['cap', '-']).x, -12.8, 2.0), V(pw(['cap', '-']).x, pw(['cap', '-']).y, 2.0)], r: 0.1 });
// USB
wire('usb', 'grey', 'สาย USB (ไฟ + Serial)', 'ESP32 #1 · micro-USB', 'PC · USB', ['esp1', 'pc'], ['esp1', 'USB'], ['pc', 'USB'], null, { pts: [V(0, -2.5, 1.0), V(0, -10, 1.0), V(8.3, -10, 1.0), V(8.3, -16.6, 1.0)], r: 0.2, round: 2.6, noPlug: true });
// ESP32 #2 <-> NRF24L01 (optional)
wire('n_3v3', 'orange', 'NRF 3V3 → VCC', 'ESP32 #2 · 3V3', 'NRF24 · VCC', ['esp2', 'nrf'], ['esp2', '3V3'], ['nrf', 'VCC'], { axis: 'x', z: 3.0, bend: 10.4 });
wire('n_gnd', 'black', 'NRF GND', 'ESP32 #2 · GND', 'NRF24 · GND', ['esp2', 'nrf'], ['esp2', 'GNDR'], ['nrf', 'GND'], { axis: 'x', z: 2.6, bend: 11.0 });
wire('n_ce', 'cyan', 'GPIO4 → CE', 'ESP32 #2 · D4', 'NRF24 · CE', ['esp2', 'nrf'], ['esp2', 'D4'], ['nrf', 'CE'], { axis: 'x', z: 2.2, bend: 11.6 });
wire('n_csn', 'pink', 'GPIO5 → CSN', 'ESP32 #2 · D5', 'NRF24 · CSN', ['esp2', 'nrf'], ['esp2', 'D5'], ['nrf', 'CSN'], { axis: 'x', z: 1.8, bend: 12.2 });
wire('n_sck', 'silver', 'GPIO18 → SCK', 'ESP32 #2 · D18', 'NRF24 · SCK', ['esp2', 'nrf'], ['esp2', 'D18'], ['nrf', 'SCK'], { axis: 'x', z: 3.4, bend: 12.8 });
wire('n_mosi', 'brown', 'GPIO23 → MOSI', 'ESP32 #2 · D23', 'NRF24 · MOSI', ['esp2', 'nrf'], ['esp2', 'D23'], ['nrf', 'MOSI'], { axis: 'x', z: 3.8, bend: 13.4 });
wire('n_miso', 'lime', 'GPIO19 → MISO', 'ESP32 #2 · D19', 'NRF24 · MISO', ['esp2', 'nrf'], ['esp2', 'D19'], ['nrf', 'MISO'], { axis: 'x', z: 4.2, bend: 14.0 });
const WBY = Object.fromEntries(WIRES.map((w) => [w.id, w]));

// pin labels (only for pins that are used) with leader lines
const used = {};
for (const w of WIRES) { used[w.devs[0] + ':' + 'a' + w.id] = 1; }
const PINTAGS = {};
function pinTag(dev, key, text, off, color = '#ffe9a6') {
  (PINTAGS[dev] ||= []).push({ key, text, off, color });
  const p = pinW(dev, key), q = p.clone().add(V(...off)); sprite(text, color, 2.0, 0.42, q, pinLabels, { w: 256, h: 54, fs: 28 });
  const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([p.clone(), q]), new THREE.LineBasicMaterial({ color: 0xffe9a6, transparent: true, opacity: 0.6 })); scene.add(l); pinLabels.push(l);
}
pinTag('esp1', 'D25', 'GPIO25', [-2.3, 0, 2.6]); pinTag('esp1', 'D26', 'GPIO26', [-2.3, 0, 1.9]); pinTag('esp1', 'D27', 'GPIO27', [-2.3, 0, 1.2]); pinTag('esp1', 'GNDL', 'GND', [-2.3, -0.4, 0.5]);
pinTag('esp1', 'D22', 'GPIO22 SCL', [2.5, 0.6, 2.8]); pinTag('esp1', 'D21', 'GPIO21 SDA', [2.5, 0.2, 2.1]); pinTag('esp1', 'GNDR', 'GND', [2.5, -0.5, 1.2]); pinTag('esp1', '3V3', '3V3', [2.5, -1.1, 0.5]);
['VCC', 'GND', 'SCL', 'SDA'].forEach((n, i) => pinTag('imu', n, n, [1.6, 0.0 + (i - 1.5) * 0.0, 0.6 + i * 0.75]));
for (const s of ['sv1', 'sv2', 'sv3']) { pinTag(s, 'SIG', 'SIG', [0.9, 1.0, 0.8], '#ffb27a'); pinTag(s, 'V+', 'V+', [0.9, 1.0, 0.1], '#ff8a8a'); pinTag(s, 'GND', 'GND', [0.9, 1.0, -0.6], '#c9a27a'); }
['+0', '+2', '+3', '+4', '+6'].forEach((k, i) => pinTag('strip', k, '+', [0, 1.4, 0.6], '#ff8a8a')); pinTag('strip', '-5', '− GND', [0, -1.6, 0.6], '#cfcfd6');
pinTag('psu', 'P+', '+ 5–6V', [0, 1.2, 1.0], '#ff8a8a'); pinTag('psu', 'P-', '− GND', [0, -1.2, 1.0], '#cfcfd6');
for (const [n, t] of [['VCC', 'VCC'], ['GND', 'GND'], ['CE', 'CE'], ['CSN', 'CSN'], ['SCK', 'SCK'], ['MOSI', 'MOSI'], ['MISO', 'MISO']]) pinTag('nrf', n, t, [-1.9, 0.5, 0.5 + ['VCC', 'GND', 'CE', 'CSN', 'SCK', 'MOSI', 'MISO'].indexOf(n) * 0.5]);

// ------------------------------------------------------------ device catalogue (list + detail)
const DEVICES = [
  { id: 'esp1', ic: '🧠', name: 'ESP32 DevKit V1 #1', sub: 'บอร์ดหลัก (ควบคุม Servo + อ่าน IMU)', desc: 'สมองของระบบ: รับคำสั่ง JSON ทาง USB, ขับ Servo 3 ตัวด้วย PWM (GPIO25/26/27), อ่าน MPU9250 ทาง I²C (GPIO21/22) แล้วส่ง Telemetry กลับ ไฟเลี้ยงบอร์ดมาจาก USB', wires: ['imu_3v3', 'imu_gnd', 'imu_sda', 'imu_scl', 's1_sig', 's2_sig', 's3_sig', 'gnd_common', 'usb'], note: 'ห้ามจ่ายไฟ Servo จากขา 3V3/VIN ของบอร์ด — ใช้แหล่งจ่ายภายนอก และต้องต่อ GND ร่วม (สายดำ "GND ร่วม")', look: [0.9, -1, 0.9], dist: 20 },
  { id: 'imu', ic: '🧭', name: 'MPU9250 (GY-9250)', sub: 'IMU 9 แกน: Accel + Gyro + Magnetometer', desc: 'วัดความเร่ง/การหมุน/ทิศแม่เหล็ก ใช้ไฟ 3.3 V และสื่อสาร I²C (address 0x68) ติดบนตัวดาวเทียม โดยแกน X = Roll, Y = Pitch, Z = Yaw', wires: ['imu_3v3', 'imu_gnd', 'imu_sda', 'imu_scl'], note: 'ต่อขา AD0 ลง GND (address 0x68) · ห่างจากโลหะ/มอเตอร์เพื่อลดการรบกวน Magnetometer', look: [-0.8, -1, 0.9], dist: 14 },
  { id: 'sv1', ic: '⚙️', name: 'Servo 1 · Roll (MG996R)', sub: 'GPIO25 · แกน X', desc: 'หมุนแกน Roll ของ CubeSat สายเดิมของ Servo: ส้ม = สัญญาณ, แดง = V+ (5–6 V), น้ำตาล = GND', wires: ['s1_sig', 's1_vp', 's1_gnd'], note: 'MG996R กินกระแสสูงตอนโหลด — ใช้รางไฟ 5–6 V แยก', look: [1, -1, 0.9], dist: 16, servo: 0 },
  { id: 'sv2', ic: '⚙️', name: 'Servo 2 · Pitch (MG996R)', sub: 'GPIO26 · แกน Y', desc: 'หมุนแกน Pitch (Servo ข้างโครง U)', wires: ['s2_sig', 's2_vp', 's2_gnd'], look: [1, -1, 0.9], dist: 16, servo: 1 },
  { id: 'sv3', ic: '⚙️', name: 'Servo 3 · Yaw (MG996R)', sub: 'GPIO27 · แกน Z', desc: 'หมุนแกน Yaw ที่ฐาน (ตัวนอกสุดของกลไก)', wires: ['s3_sig', 's3_vp', 's3_gnd'], look: [1, -1, 0.9], dist: 16, servo: 2 },
  { id: 'psu', ic: '🔋', name: 'แหล่งจ่าย 5–6 V', sub: 'แบตเตอรี่ / อะแดปเตอร์ ≥ 5 A', desc: 'จ่ายไฟให้ Servo ทั้ง 3 ตัวผ่านรางไฟ (ขั้ว + แดง, ขั้ว − ดำ) ไม่ได้ต่อกับ ESP32 โดยตรง ยกเว้น GND ร่วม', wires: ['psu_p', 'psu_n'], note: 'ตรวจขั้ว +/− ให้ถูกก่อนเปิดสวิตช์ · Servo MG996R ทนไม่เกิน ~7.2 V', look: [1, -1, 0.9], dist: 17 },
  { id: 'strip', ic: '🔌', name: 'รางไฟ (Terminal / Breadboard rail)', sub: 'แจกไฟ + และ GND ให้ Servo', desc: 'รางไฟบวก (แดง) และลบ (ดำ) รวมสายจากแหล่งจ่าย ตัวเก็บประจุ และ Servo ทั้ง 3 ตัว รวมทั้งรับ GND ร่วมจาก ESP32', wires: ['psu_p', 'psu_n', 's1_vp', 's2_vp', 's3_vp', 's1_gnd', 's2_gnd', 's3_gnd', 'gnd_common', 'cap_p', 'cap_n'], look: [0.7, -1, 1], dist: 18 },
  { id: 'cap', ic: '🛢️', name: 'ตัวเก็บประจุ 1000 µF / 10 V', sub: 'กรองไฟ Servo', desc: 'คร่อมรางไฟ + / − ใกล้ Servo ช่วยลดไฟตกและสัญญาณรบกวนตอน Servo เริ่มหมุน', wires: ['cap_p', 'cap_n'], note: 'ขาที่มีแถบสีเทา/เงินคือขา − (ลบ)', look: [0.8, -1, 1], dist: 12 },
  { id: 'pc', ic: '💻', name: 'คอมพิวเตอร์ (PC)', sub: 'โปรแกรม Desktop หรือเว็บ', desc: 'ต่อสาย USB เข้าบอร์ด ESP32 #1 เพื่อจ่ายไฟและสื่อสาร Serial 115200 (JSON)', wires: ['usb'], note: 'ใช้สาย USB ที่มีสายข้อมูล (ไม่ใช่สายชาร์จอย่างเดียว)', look: [0.5, -1, 0.9], dist: 28 },
  { id: 'esp2', ic: '📡', name: 'ESP32 DevKit V1 #2', sub: 'ตัวเลือก — ระบบสื่อสารไร้สาย (ยังไม่ใช้)', desc: 'สำรองไว้สำหรับขยายระบบสื่อสารไร้สายด้วย NRF24L01 ซอฟต์แวร์ปัจจุบันยังไม่รองรับ (reserved)', wires: ['n_3v3', 'n_gnd', 'n_ce', 'n_csn', 'n_sck', 'n_mosi', 'n_miso'], look: [0.3, -1, 0.9], dist: 20 },
  { id: 'nrf', ic: '📶', name: 'NRF24L01+PA+LNA', sub: 'ตัวเลือก — โมดูลวิทยุ 2.4 GHz', desc: 'ต่อ SPI กับ ESP32 #2: CE=GPIO4, CSN=GPIO5, SCK=GPIO18, MOSI=GPIO23, MISO=GPIO19', wires: ['n_3v3', 'n_gnd', 'n_ce', 'n_csn', 'n_sck', 'n_mosi', 'n_miso'], note: 'รุ่น PA+LNA กินกระแสสูง: ใช้บอร์ดแปลงไฟ 3.3 V และตัวเก็บประจุ ~10 µF ที่ขา VCC', look: [0.4, -1, 0.9], dist: 14 },
];
const DBY = Object.fromEntries(DEVICES.map((d) => [d.id, d]));
const STEPS = [
  { t: 'ต่อ GND ร่วม', s: 'ESP32 GND ↔ รางไฟ − (ดำ)', wires: ['gnd_common'] },
  { t: 'ต่อ MPU9250 (4 เส้น)', s: 'ส้ม 3V3 · ดำ GND · น้ำเงิน SDA · เหลือง SCL', wires: ['imu_3v3', 'imu_gnd', 'imu_sda', 'imu_scl'] },
  { t: 'ต่อสัญญาณ Servo (3 เส้น)', s: 'เขียว GPIO25 · ขาว GPIO26 · ม่วง GPIO27', wires: ['s1_sig', 's2_sig', 's3_sig'] },
  { t: 'ต่อแหล่งจ่าย → รางไฟ', s: 'แดง + / ดำ − (เส้นหนา) แล้วต่อตัวเก็บประจุ', wires: ['psu_p', 'psu_n', 'cap_p', 'cap_n'] },
  { t: 'ต่อไฟให้ Servo ทั้ง 3 ตัว', s: 'แดง V+ และ ดำ GND จากรางไฟ', wires: ['s1_vp', 's2_vp', 's3_vp', 's1_gnd', 's2_gnd', 's3_gnd'] },
  { t: 'เสียบสาย USB ไป PC', s: 'ทำเป็นขั้นตอนสุดท้าย แล้วเปิดแหล่งจ่าย Servo', wires: ['usb'] },
  { t: '(ตัวเลือก) ESP32 #2 + NRF24', s: '7 เส้น — ยังไม่รองรับในซอฟต์แวร์', wires: ['n_3v3', 'n_gnd', 'n_ce', 'n_csn', 'n_sck', 'n_mosi', 'n_miso'] },
];

// name labels above devices
const NAME_OFF = { esp1: [0, 0, 5], imu: [0, 0, 4.2], sv1: [0, 0, 7.4], sv2: [0, 0, 7.4], sv3: [0, 0, 7.4], psu: [0, 0, 5.4], strip: [0, 0, 3.4], cap: [0, 0, 3.2], pc: [0, 0, 11], esp2: [0, 0, 5], nrf: [0, 0, 5.2] };
const NAME_TXT = { esp1: 'ESP32 #1 (หลัก)', imu: 'MPU9250', sv1: 'Servo 1 · Roll', sv2: 'Servo 2 · Pitch', sv3: 'Servo 3 · Yaw', psu: 'แหล่งจ่าย 5–6 V', strip: 'รางไฟ + / −', cap: '1000 µF', pc: 'PC (USB)', esp2: 'ESP32 #2 (สำรอง)', nrf: 'NRF24L01 (สำรอง)' };
for (const id of Object.keys(NAME_OFF)) { const p = DEV[id].g.position.clone().add(V(...NAME_OFF[id])); const s = sprite(NAME_TXT[id], '#7fe8ff', 4.6, 0.86, p, nameLabels, { w: 512, h: 96, fs: 42 }); s.userData.dev = id; }

// ------------------------------------------------------------ selection / highlight
const sel = { dev: null, wires: new Set(), step: -1, wire: null };
const hl = new THREE.BoxHelper(new THREE.Object3D(), 0xffe066); hl.visible = false; scene.add(hl);
const pickables = []; for (const d of Object.values(DEV)) d.g.traverse((o) => { if (o.isMesh) { o.userData.dev = d.id; pickables.push(o); } });
for (const w of WIRES) pickables.push(w.mesh);
function applySelection() {
  const any = sel.wires.size > 0;
  for (const w of WIRES) { const on = sel.wires.has(w.id); w.mat.opacity = !any || on ? 1 : 0.14; w.mat.emissiveIntensity = on ? 0.55 : 0; w.mesh.renderOrder = on ? 5 : 0; }
  hl.visible = !!sel.dev; if (sel.dev) { hl.setFromObject(DEV[sel.dev].g); }
  document.querySelectorAll('.dv').forEach((e) => e.classList.toggle('on', e.dataset.id === sel.dev));
  document.querySelectorAll('.lg').forEach((e) => e.classList.toggle('on', e.dataset.id === sel.wire));
  document.querySelectorAll('#steps li').forEach((e) => e.classList.toggle('on', +e.dataset.i === sel.step));
  const si = $('selInfo');
  if (sel.dev) { si.hidden = false; si.textContent = DBY[sel.dev].name; } else if (sel.wire) { si.hidden = false; si.textContent = `${COLORS[WBY[sel.wire].colorKey][1]} · ${WBY[sel.wire].title}`; } else if (sel.step >= 0) { si.hidden = false; si.textContent = `ขั้นที่ ${sel.step + 1}: ${STEPS[sel.step].t}`; } else si.hidden = true;
}
let fly = null;
function flyTo(pos, target, dur = 0.95) { fly = { p0: camera.position.clone(), t0: controls.target.clone(), p1: pos, t1: target, a: performance.now(), dur: dur * 1000 }; }
function focusBox(box, dir = [0.7, -1, 0.9], pad = 1.0) {
  const c = box.getCenter(new THREE.Vector3()), r = Math.max(box.getSize(new THREE.Vector3()).length() * 0.6 * pad, 6);
  flyTo(c.clone().add(V(...dir).normalize().multiplyScalar(r * 2.3)), c);
}
function selectDevice(id, fit = true) {
  sel.dev = id; sel.wire = null; sel.step = -1; sel.wires = new Set(DBY[id].wires); applySelection(); renderDetail(id);
  if (fit) { const d = DBY[id]; const box = new THREE.Box3().setFromObject(DEV[id].g); const c = box.getCenter(new THREE.Vector3()); const dirV = V(...d.look).normalize(); flyTo(c.clone().add(dirV.multiplyScalar(d.dist)), c.clone().add(V(0, 0, 0.5))); }
}
function wireBox(ids) { const b = new THREE.Box3(); ids.forEach((i) => b.expandByObject(WBY[i].mesh)); return b; }
function selectWire(id) { sel.dev = null; sel.wire = id; sel.step = -1; const w = WBY[id]; sel.wires = new Set([id]); applySelection(); renderWireDetail(w); focusBox(wireBox([id]), [0.5, -1, 1.1], 1.1); }
function selectStep(i) { sel.dev = null; sel.wire = null; sel.step = i; sel.wires = new Set(STEPS[i].wires); applySelection(); renderStepDetail(i); focusBox(wireBox(STEPS[i].wires), [0.5, -1, 1.1], 1.0); }
function clearSel() { hideDv(); sel.dev = null; sel.wire = null; sel.step = -1; sel.wires = new Set(); applySelection(); $('detailBody').innerHTML = '<span class="dim">เลือกอุปกรณ์จากรายการด้านล่าง หรือคลิกในฉาก 3D</span>'; }
const OVERVIEW = [V(-1, -56, 52), V(-1, -4, 0)];
function overview() { flyTo(OVERVIEW[0].clone(), OVERVIEW[1].clone(), 1.1); }
function topView() { flyTo(V(-1, -6, 70), V(-1, -4, 0), 1.0); }


// ------------------------------------------------------------ device picture (offscreen render of the 3D model) + role in this system
const ROLE = {
  esp1: { role: ['รับคำสั่งหมุน/เปลี่ยนโหมดจากโปรแกรมบน PC (JSON ผ่านสาย USB)', 'สร้างสัญญาณ PWM ให้ Servo ทุกตัว (Roll GPIO25 · Pitch GPIO26 · Yaw GPIO27)', 'อ่านค่าเซนเซอร์ MPU9250 แล้วส่ง Telemetry (มุมจริง ค่าเซนเซอร์ สถานะ) กลับขึ้นจอ — ปิดลูปควบคุมให้ครบ'], spec: [['ชิป', 'ESP32 dual-core 240 MHz'], ['ลอจิก', '3.3 V (ไม่ทน 5 V บนขา GPIO)'], ['บอร์ด', 'DevKit V1 30 ขา · micro-USB']] },
  imu: { role: ['บอกท่าทางจริงของดาวเทียมจำลอง (Roll/Pitch/Yaw) เป็นฟีดแบ็กให้ลูปควบคุม', 'Gyro + Accel ใช้คำนวณมุมด้วยตัวกรอง Mahony; Magnetometer ช่วยแก้ทิศ Yaw', 'ติดบนหน้า TOP ของ CubeSat เพื่อให้แกนของเซนเซอร์ตรงกับแกนของโมเดล'], spec: [['เซนเซอร์', 'Accel + Gyro + Magnetometer (9 แกน)'], ['บัส / address', 'I²C · 0x68 (AD0 = GND)'], ['ไฟเลี้ยง', '3.3 V']] },
  sv1: { role: ['หมุนตัวดาวเทียมรอบแกน X (Roll) ตามมุมที่สั่ง', 'เป็นแกนในสุด — ติดกับตัว CubeSat โดยตรง'], spec: [['MG996R', 'เฟืองโลหะ · แรงบิดประมาณ 11 kg·cm ที่ 6 V'], ['ไฟ', '4.8–7.2 V (ใช้ 5–6 V)'], ['สัญญาณ', 'PWM · มุม 180°']] },
  sv2: { role: ['ขับแกน Y (Pitch) — เอียงตัวพา (พร้อมกล่อง) ขึ้น-ลง', 'ตัวเดียวที่ขับแกนนี้ ติดที่ผนังข้างตัวพา หัว (horn) ขันกับแขน U ฝั่งนั้น อีกฝั่งเป็นสลักหมุนเปล่า M5'], spec: [['MG996R', 'เฟืองโลหะ · แรงบิดประมาณ 11 kg·cm ที่ 6 V'], ['ไฟ', '4.8–7.2 V'], ['สัญญาณ', 'GPIO26']] },
  sv3: { role: ['หมุนทั้งกรอบรอบแกน Z (Yaw) ที่ฐาน', 'เป็นแกนนอกสุด รับน้ำหนักของกลไกทั้งหมดที่อยู่ด้านบน'], spec: [['MG996R', 'เฟืองโลหะ · แรงบิดประมาณ 11 kg·cm ที่ 6 V'], ['สัญญาณ', 'GPIO27']] },
  psu: { role: ['จ่ายพลังงานให้ Servo โดยเฉพาะ แยกจากไฟ USB ของ ESP32', 'Servo กินกระแสสูงตอนออกตัว ถ้าใช้ไฟ USB ไฟจะตกและบอร์ดรีเซ็ต', 'ต่อ GND ร่วมกับ ESP32 เพื่อให้สัญญาณ PWM อ้างอิงศูนย์เดียวกัน'], spec: [['แรงดัน', '5–6 V (ไม่เกิน ~7.2 V)'], ['กระแส', 'อย่างน้อย 5 A (Servo 3 ตัวออกแรงพร้อมกัน)']] },
  strip: { role: ['จุดรวมไฟ + และ GND ของ Servo ทุกตัว ทำให้ต่อสายเป็นระเบียบ', 'เป็นจุดต่อ GND ร่วมระหว่างแหล่งจ่าย Servo กับ ESP32', 'ตัวเก็บประจุต่อคร่อมรางนี้เพื่อกรองไฟ'], spec: [['ช่อง', '7 ช่อง (+ และ − อย่างละ 7)']] },
  cap: { role: ['เป็นถังไฟสำรองเล็กๆ ที่รางไฟ Servo ช่วยลดไฟตกตอน Servo เริ่มหมุน', 'กรองสัญญาณรบกวนที่เกิดจากมอเตอร์ ช่วยให้ ESP32 ไม่หลุด/รีเซ็ต'], spec: [['ค่า', '1000 µF · 10 V'], ['ขั้ว', 'ขาที่มีแถบสีเทา/เงิน = ลบ (−)']] },
  pc: { role: ['รันโปรแกรม Ground Control (Desktop หรือเว็บ) เพื่อสั่งหมุน เลือกโหมด และดู Telemetry', 'จ่ายไฟให้ ESP32 และเป็นช่องสื่อสาร Serial 115200 (โปรโตคอล JSON)'], spec: [['การเชื่อมต่อ', 'USB · Serial 115200']] },
  esp2: { role: ['(ตัวเลือก) บอร์ดที่สองสำหรับระบบสื่อสารไร้สายรุ่นต่อไป', 'ยังไม่ถูกใช้ในซอฟต์แวร์ปัจจุบัน'], spec: [['สถานะ', 'สำรองไว้ ยังไม่รองรับ']] },
  nrf: { role: ['(ตัวเลือก) วิทยุ 2.4 GHz เชื่อมกับ ESP32 ตัวที่สอง เพื่อสั่งงานไร้สายในอนาคต', 'ยังไม่ถูกใช้ในซอฟต์แวร์ปัจจุบัน'], spec: [['ย่าน', '2.4 GHz · SPI'], ['ไฟเลี้ยง', '3.3 V (ห้ามต่อ 5 V)']] },
};
// interactive device viewer pinned at the top of the detail panel (own renderer; drag = rotate, wheel = zoom)
const dv = { el: null, r: null, sc: null, cam: null, ctl: null, obj: null, on: false };
function initDv() {
  if (dv.r) return; dv.el = $('devView');
  dv.r = new THREE.WebGLRenderer({ antialias: true }); dv.r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); dv.el.prepend(dv.r.domElement); dv.r.domElement.style.cssText = 'width:100%;height:100%;display:block;border-radius:8px;touch-action:none';
  dv.sc = new THREE.Scene(); dv.sc.background = new THREE.Color(0x0c1a30);
  dv.sc.add(new THREE.HemisphereLight(0xdfe8ff, 0x303a58, 1.6)); const dl = new THREE.DirectionalLight(0xffffff, 1.1); dl.position.set(-6, -8, 12); dv.sc.add(dl);
  dv.cam = new THREE.PerspectiveCamera(32, 1.6, 0.1, 500); dv.cam.up.set(0, 0, 1);
  dv.ctl = new OrbitControls(dv.cam, dv.r.domElement); dv.ctl.enableDamping = true; dv.ctl.autoRotate = true; dv.ctl.autoRotateSpeed = 1.6; dv.ctl.enablePan = false;
  dv.r.domElement.addEventListener('pointerdown', () => { dv.ctl.autoRotate = false; });
  const tick = () => { requestAnimationFrame(tick); if (!dv.on) return; const w = dv.el.clientWidth, h = dv.el.clientHeight; if (w && (dv.r.domElement.width !== Math.floor(w * dv.r.getPixelRatio()) || dv.r.domElement.height !== Math.floor(h * dv.r.getPixelRatio()))) { dv.r.setSize(w, h, false); dv.cam.aspect = w / h; dv.cam.updateProjectionMatrix(); } dv.ctl.update(); dv.r.render(dv.sc, dv.cam); };
  tick();
}
function showDv(id) {
  initDv(); const dev = DEV[id]; if (!dev) { hideDv(); return; }
  if (dv.obj) dv.sc.remove(dv.obj);
  const c = new THREE.Group(); const body = dev.g.clone(true); const rm = []; body.traverse((o) => { if (o.isSprite) rm.push(o); }); rm.forEach((o) => o.parent.remove(o)); c.add(body);
  body.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(body), ctr = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3());
  // pin-name labels live in the 3D model too, so they rotate with it (same pins/offsets as the main view)
  const ls = Math.max(0.55, Math.min(1.1, sz.length() / 7));
  for (const t of PINTAGS[id] || []) {
    const p = pinW(id, t.key), q = p.clone().add(V(...t.off).multiplyScalar(ls));
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: textTex(t.text, t.color, 256, 54, 28), depthTest: false, transparent: true })); sp.scale.set(2.0 * ls, 0.42 * ls, 1); sp.position.copy(q); sp.renderOrder = 20; c.add(sp);
    c.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([p, q]), new THREE.LineBasicMaterial({ color: 0xffe9a6, transparent: true, opacity: 0.7 })));
  }
  dv.sc.add(c); dv.obj = c; const d = DBY[id], dir = V(...(d.look || [0.8, -1, 0.9])).normalize(), dist = Math.max(sz.length() * 2.1, 5);
  dv.cam.position.copy(ctr).addScaledVector(dir, dist); dv.ctl.target.copy(ctr); dv.ctl.minDistance = dist * 0.4; dv.ctl.maxDistance = dist * 3; dv.ctl.autoRotate = true; dv.ctl.update();
  dv.el.hidden = false; dv.on = true;
}
function hideDv() { if (dv.el) dv.el.hidden = true; dv.on = false; }

// ------------------------------------------------------------ UI
const dot = (k) => `<span class="dot" style="background:#${COLORS[k][0].toString(16).padStart(6, '0')}"></span>`;
function renderDetail(id) {
  const d = DBY[id]; const rows = d.wires.map((wid) => { const w = WBY[wid]; return `<tr class="pinrow" data-w="${wid}"><td>${dot(w.colorKey)}${COLORS[w.colorKey][1]}</td><td>${w.from}</td><td>→ ${w.to}</td></tr>`; }).join('');
  const live = d.servo != null ? `<div class="dim small" id="liveServo"></div>` : '';
  const R = ROLE[id]; const picHtml = '';
  const roleHtml = R ? `<h4 class="sub">หน้าที่ในระบบนี้</h4><ul class="role">${R.role.map((x) => `<li>${x}</li>`).join('')}</ul>${R.spec ? `<table class="pins spec">${R.spec.map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join('')}</table>` : ''}` : '';
  $('detailBody').innerHTML = `${picHtml}<b>${d.ic} ${d.name}</b><div class="dim small" style="margin-bottom:6px">${d.sub}</div><p>${d.desc}</p>${roleHtml}${live}<table class="pins"><tr><th>สาย</th><th>จาก</th><th></th></tr>${rows}</table>${d.note ? `<div class="note">⚠ ${d.note}</div>` : ''}`;
  $('detailBody').querySelectorAll('.pinrow').forEach((r) => (r.onclick = () => selectWire(r.dataset.w)));
  showDv(id); $('detailBody').scrollTop = 0;
}
function renderWireDetail(w) { hideDv(); $('detailBody').innerHTML = `<b>${dot(w.colorKey)}${COLORS[w.colorKey][1]} · ${w.title}</b><p style="margin-top:6px">${w.from}<br>→ ${w.to}</p><div class="dim small">ความยาวประมาณ ${w.len.toFixed(0)} ซม. · ${w.thick ? 'สายหนา (กระแสสูง)' : 'สายสัญญาณ/ไฟเล็ก'}</div><div class="row gap" style="margin-top:8px">${w.devs.map((i) => `<button data-d="${i}">${DBY[i].ic} ${DBY[i].name.split(' (')[0]}</button>`).join('')}</div>`; $('detailBody').querySelectorAll('button').forEach((b) => (b.onclick = () => selectDevice(b.dataset.d))); }
function renderStepDetail(i) { hideDv(); const s = STEPS[i]; $('detailBody').innerHTML = `<b>ขั้นที่ ${i + 1} · ${s.t}</b><p style="margin-top:6px">${s.s}</p><table class="pins"><tr><th>สาย</th><th>จาก</th><th></th></tr>${s.wires.map((wid) => { const w = WBY[wid]; return `<tr class="pinrow" data-w="${wid}"><td>${dot(w.colorKey)}${COLORS[w.colorKey][1]}</td><td>${w.from}</td><td>→ ${w.to}</td></tr>`; }).join('')}</table>`; $('detailBody').querySelectorAll('.pinrow').forEach((r) => (r.onclick = () => selectWire(r.dataset.w))); }
(function buildLists() {
  $('devList').innerHTML = DEVICES.map((d) => `<div class="dv" data-id="${d.id}"><span class="ic">${d.ic}</span><span class="nm">${d.name}<small>${d.sub}</small></span><span class="cnt">${d.wires.length} สาย</span></div>`).join('');
  $('devList').querySelectorAll('.dv').forEach((e) => (e.onclick = () => selectDevice(e.dataset.id)));
  $('legend').innerHTML = WIRES.map((w) => `<div class="lg" data-id="${w.id}"><span class="sw" style="background:#${COLORS[w.colorKey][0].toString(16).padStart(6, '0')}"></span><div><b>${COLORS[w.colorKey][1]}</b> · ${w.title}<span>${w.from} → ${w.to}</span></div></div>`).join('');
  $('legend').querySelectorAll('.lg').forEach((e) => (e.onclick = () => selectWire(e.dataset.id)));
  $('steps').innerHTML = STEPS.map((s, i) => `<li data-i="${i}"><b>${s.t}</b><small>${s.s}</small></li>`).join('');
  $('steps').querySelectorAll('li').forEach((e) => (e.onclick = () => selectStep(+e.dataset.i)));
})();
$('btnOverview').onclick = () => { clearSel(); overview(); }; $('btnResetView').onclick = () => { clearSel(); overview(); }; $('btnTop').onclick = topView; $('btnClear').onclick = clearSel;
$('btnFs').onclick = () => { const w = $('viewWrap'); if (document.fullscreenElement) document.exitFullscreen(); else w.requestFullscreen && w.requestFullscreen(); };
const opt = { names: true, pins: true, flow: true };
$('vNames').onchange = (e) => { opt.names = e.target.checked; }; $('vPins').onchange = (e) => { opt.pins = e.target.checked; }; $('vFlow').onchange = (e) => { opt.flow = e.target.checked; };

// picking (click without dragging)
const ray = new THREE.Raycaster(), mouse = new THREE.Vector2(); let down = null;
cv.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
cv.addEventListener('pointerup', (e) => {
  if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5 || performance.now() - down.t > 600) return;
  const r = cv.getBoundingClientRect(); mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(mouse, camera);
  const hit = ray.intersectObjects(pickables, false)[0]; if (!hit) { clearSel(); return; }
  if (hit.object.userData.wire) selectWire(hit.object.userData.wire); else if (hit.object.userData.dev) selectDevice(hit.object.userData.dev);
});

// ------------------------------------------------------------ simulation: moving signals + servo angles from the Ground Rig tab
const rig = { mode: null, actual: null, t: 0 };
try { const bc = new BroadcastChannel('sat-adcs'); bc.onmessage = (e) => { const d = e.data || {}; rig.mode = d.mode; rig.actual = d.actual; rig.t = performance.now(); }; } catch (e) { /* unsupported */ }
const flowGeo = new THREE.SphereGeometry(0.2, 10, 8), dots = [];
for (const w of WIRES) { if (w.colorKey === 'black') continue; const n = w.len > 25 ? 3 : 2; for (let k = 0; k < n; k++) { const m = new THREE.Mesh(flowGeo, new THREE.MeshBasicMaterial({ color: 0xffffff })); m.userData.w = w; m.userData.ph = k / n; scene.add(m); dots.push(m); } }
const SPEED = { blue: 0.9, yellow: 1.3, green: 0.5, white: 0.5, purple: 0.5, red: 0.18, orange: 0.12, grey: 0.7, cyan: 0.8, pink: 0.8, silver: 1.2, brown: 1.0, lime: 0.9 };
$('srcNote').textContent = 'Servo หมุนตามมุมจากแท็บ Ground Rig (เปิดอีกแท็บ) · ถ้าไม่มีข้อมูลจะอยู่ตำแหน่งกลาง';
function setCamInit() { camera.position.copy(OVERVIEW[0]); controls.target.copy(OVERVIEW[1]); controls.update(); }
setCamInit();

const QP = new URLSearchParams(location.search), EMBED = !!QP.get('embed'); if (EMBED) document.body.classList.add('embed');
let last = performance.now();
function frame(now) {
  if (EMBED) { requestAnimationFrame(frame); return; }   // embedded in another page: only the detail viewer is shown
  const dt = Math.min((now - last) / 1000, 0.1); last = now;
  const w = cv.parentElement.clientWidth, h = cv.parentElement.clientHeight;
  if (cv.width !== Math.floor(w * renderer.getPixelRatio()) || cv.height !== Math.floor(h * renderer.getPixelRatio())) { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  if (fly) { const k = clamp((now - fly.a) / fly.dur, 0, 1), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; camera.position.lerpVectors(fly.p0, fly.p1, e); controls.target.lerpVectors(fly.t0, fly.t1, e); if (k >= 1) fly = null; }
  const lf = clamp(camera.position.distanceTo(controls.target) / 55, 0.22, 1);        // labels shrink when zoomed in
  nameLabels.forEach((s) => { s.visible = opt.names; if (!s.userData.b) s.userData.b = s.scale.clone(); s.scale.set(s.userData.b.x * lf, s.userData.b.y * lf, 1); });
  pinLabels.forEach((s) => { s.visible = opt.pins; if (s.isSprite) { if (!s.userData.b) s.userData.b = s.scale.clone(); s.scale.set(s.userData.b.x * lf, s.userData.b.y * lf, 1); } });
  // moving dots
  const tt = now / 1000;
  for (const m of dots) { const wi = m.userData.w, on = opt.flow && (sel.wires.size === 0 || sel.wires.has(wi.id)); m.visible = on; if (!on) continue; const u = (tt * (SPEED[wi.colorKey] || 0.5) * 0.4 + m.userData.ph) % 1; const p = wi.path.getPointAt(u); m.position.set(p.x, p.y, p.z + 0.02); m.material.color.setHex(COLORS[wi.colorKey][0]).lerp(new THREE.Color(0xffffff), 0.65); }
  // LEDs + servo horns
  const blink = (Math.sin(tt * 6) > 0) && opt.flow; DEV.esp1.ledB.material.emissiveIntensity = blink ? 1.2 : 0.1; DEV.esp1.ledP.material.emissiveIntensity = 1;
  const fresh = rig.actual && performance.now() - rig.t < 2500;
  ['sv1', 'sv2', 'sv3'].forEach((id, i) => { const a = fresh && opt.flow ? rig.actual[i] : 0; DEV[id].horn.rotation.z += ((a * D2R) - DEV[id].horn.rotation.z) * Math.min(1, dt * 8); });
  const live = $('liveServo'); if (live && sel.dev && DBY[sel.dev].servo != null) { const i = DBY[sel.dev].servo; live.textContent = fresh ? `มุมจาก Ground Rig (${['Roll', 'Pitch', 'Yaw'][i]}): ${rig.actual[i] >= 0 ? '+' : ''}${rig.actual[i].toFixed(1)}° · ${rig.mode === 'HW' ? 'ฮาร์ดแวร์ (IMU จริง)' : 'จำลอง'}` : 'ไม่มีข้อมูลจากแท็บ Ground Rig (Servo อยู่ตำแหน่งกลาง)'; }
  if (hl.visible && sel.dev) hl.setFromObject(DEV[sel.dev].g);
  controls.update(); renderer.render(scene, camera); requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
window.__wiring = { DEV, WIRES, selectDevice, selectWire, selectStep, camera, controls, sel };
{ const qd = QP.get('dev'); if (qd && DBY[qd]) selectDevice(qd, !EMBED); }
