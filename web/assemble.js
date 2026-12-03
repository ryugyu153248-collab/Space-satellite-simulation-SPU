// Assembly guide — 3D rig that builds up step by step. Geometry follows the Ground Rig model (app.js): 1 unit ≈ model scale.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const $ = (id) => document.getElementById(id);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
fetch('version.json', { cache: 'no-store' }).then((r) => r.json()).then((v) => { $('ver').textContent = `v${v.version} · รอบที่ ${v.build} · ${String(v.sha || '').slice(0, 7)}`; }).catch(() => { $('ver').textContent = 'v?'; });

// ------------------------------------------------------------------ scene
const cv = $('view3d');
const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x07101f);
const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 400); camera.up.set(0, 0, 1);
const controls = new OrbitControls(camera, cv); controls.enableDamping = true; controls.minDistance = 4; controls.maxDistance = 60;
scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x303a58, 1.2));
const key = new THREE.DirectionalLight(0xffffff, 1.0); key.position.set(-8, -10, 14); scene.add(key);
const grid = new THREE.GridHelper(30, 30, 0x24406a, 0x16294a); grid.rotation.x = Math.PI / 2; grid.position.z = -3.45; scene.add(grid);

const lam = (c) => new THREE.MeshLambertMaterial({ color: c, transparent: true, opacity: 1 });
const lineMat = (c, o) => new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: o });
function bx(parent, sx, sy, sz, c, pos, edge = 0x000000, op = 0.45) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), lam(c)); m.position.set(...pos);
  const e = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), lineMat(edge, op)); e.userData.op0 = op; m.add(e);
  parent.add(m); return m;
}
function cy(parent, r, len, c, pos, axis = 'y') {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 20), lam(c)); m.position.set(...pos);
  if (axis === 'x') m.rotation.z = Math.PI / 2; else if (axis === 'z') m.rotation.x = Math.PI / 2;
  parent.add(m); return m;
}
function servo(parent, pos, rot, horn = true) {          // MG996R, output shaft along local +z
  const g = new THREE.Group(); g.position.set(...pos); g.rotation.set(...rot);
  bx(g, 1.2, 0.6, 1.05, 0x2f3444, [0, 0, 0], 0x5566aa);
  bx(g, 1.7, 0.6, 0.08, 0x2f3444, [0, 0, 0.3], 0x5566aa);
  bx(g, 0.7, 0.03, 0.5, 0xe8581c, [0, 0.31, 0], 0xffffff, 0.2);
  cy(g, 0.12, 0.1, 0xb8bcc7, [0.288, 0, 0.56], 'z');                       // output shaft
  if (horn) cy(g, 0.2, 0.12, 0xe6e6ee, [0.288, 0, 0.6], 'z');
  parent.add(g); return g;
}
function label(parent, text, pos, color) {
  const c = document.createElement('canvas'); c.width = 640; c.height = 72; const g = c.getContext('2d');
  g.fillStyle = 'rgba(5,12,24,.85)'; g.fillRect(0, 8, 640, 56); g.strokeStyle = color; g.lineWidth = 2; g.strokeRect(1, 9, 638, 54);
  g.font = "bold 30px 'Segoe UI','Noto Sans Thai',sans-serif"; g.fillStyle = color; g.textAlign = 'center'; g.fillText(text, 320, 46);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, transparent: true }));
  s.scale.set(2.1, 0.236, 1); s.position.set(...pos); s.renderOrder = 10; s.userData.isLabel = true; parent.add(s); return s;
}

// each geometry group belongs to the step at which it is installed
const groups = {};                                            // step -> THREE.Group
function G(step) { const g = new THREE.Group(); g.userData.step = step; g.userData.dz = step >= 4 ? 0.6 : 0; scene.add(g); (groups[step] ||= []).push(g); return g; }

// step 1: base plate + yaw servo (Servo 3), shaft up
{ const g = G(1);
  bx(g, 9.2, 6.6, 0.2, 0x2a3042, [0, 0, -3.3], 0x4a5578, 0.7);
  servo(g, [-0.4, 0, -2.8], [0, 0, 0], false);
  label(g, 'แผ่นฐาน', [3.2, -2.6, -3.0], '#9fb8d0'); label(g, 'Servo 3 · Yaw', [0, -1.6, -2.4], '#ffb020'); }
// step 2: breadboard + ESP32 #1, battery pack, ESP32 #2 + NRF24
{ const g = G(2);
  bx(g, 1.3, 2.8, 0.25, 0xe9e9ee, [-3.5, 0, -3.075], 0x8890a8);
  bx(g, 0.8, 1.9, 0.07, 0x1c2230, [-3.5, 0.3, -2.9], 0x2a7a9a); bx(g, 0.45, 0.55, 0.05, 0xb5b8c2, [-3.5, 0.05, -2.84], 0x000000, 0.3); bx(g, 0.3, 0.3, 0.12, 0xc9ccd4, [-3.5, -0.75, -2.84], 0x000000, 0.3);
  bx(g, 1.7, 2.5, 0.35, 0x353b50, [3.3, 1.0, -3.0], 0x5a6590); cy(g, 0.34, 2.2, 0x3a3f52, [2.95, 1.0, -2.78], 'y'); cy(g, 0.34, 2.2, 0x3a3f52, [3.65, 1.0, -2.78], 'y'); bx(g, 0.3, 0.2, 0.12, 0xd02020, [3.3, 2.0, -2.8]);
  bx(g, 0.6, 1.3, 0.07, 0x1c2230, [3.4, -2.3, -3.1], 0x2a7a9a); bx(g, 0.4, 0.7, 0.06, 0x2a6a3a, [3.9, -1.5, -3.08]); cy(g, 0.05, 1.3, 0x303038, [4.2, -1.3, -2.5], 'z');
  label(g, 'ESP32 #1 + Breadboard', [-3.5, 1.9, -2.2], '#2ee6a0'); label(g, 'ไฟ Servo (แหล่งจ่าย)', [3.3, 1.0, -2.2], '#ff7a7a'); label(g, 'ESP32 #2 + NRF24 (ตัวเลือก)', [3.4, -2.3, -2.5], '#9fb8d0'); }
// step 4: yaw horn + U-frame (196 x 155 x 30 strip; yaw axis through the cube centre)
{ const g = G(4);
  cy(g, 0.16, 0.08, 0xe6e6ee, [0, 0, -2.64], 'z');
  bx(g, 0.6, 3.92, 0.12, 0x3a4260, [0, 0.14, -2.54], 0x6a76a8, 0.7); bx(g, 0.6, 0.12, 3.1, 0x3a4260, [0, 2.04, -1.05], 0x6a76a8, 0.7); bx(g, 0.6, 0.12, 3.1, 0x3a4260, [0, -1.76, -1.05], 0x6a76a8, 0.7);
  cy(g, 0.16, 0.02, 0x050507, [0, 0.65, -2.475], 'z');
  label(g, 'กรอบ U 196 มม. + horn Yaw', [0, 0.14, -2.9], '#bfe9ff'); label(g, 'ช่องสายลอด Ø16', [0, 1.4, -2.1], '#ffb27a'); }
// step 5: carrier (4 walls, inner 148 x 136) — the cube corners (r = 70.7 mm) can sweep when it rolls
{ const g = G(5);
  bx(g, 2.8, 0.06, 1.8, 0x48507a, [-0.1, 1.51, 0], 0x6a76a8, 0.7); bx(g, 2.8, 0.06, 1.8, 0x48507a, [-0.1, -1.51, 0], 0x6a76a8, 0.7);
  bx(g, 0.06, 3.08, 1.8, 0x48507a, [-1.47, 0, 0], 0x6a76a8, 0.7);
  label(g, 'ตัวพา 3 ผนัง ใน 148 มม.', [0, 0, 1.6], '#bfe9ff'); }
// step 6: the single pitch servo fixed on the +y arm (body outside) + horn onto the carrier wall, M5 pivot bolt on the -y side
{ const g = G(6);
  servo(g, [0, 2.196, -0.207], [Math.PI / 2, 0, Math.PI / 2]); cy(g, 0.17, 0.04, 0xe6e6ee, [0, 1.47, 0], 'y');
  cy(g, 0.055, 0.34, 0xc9ccd4, [0, -1.70, 0], 'y'); cy(g, 0.1, 0.03, 0x9aa4b4, [0, -1.89, 0], 'y');
  label(g, 'Servo 2 · Pitch (ติดที่แขน U)', [0, 2.9, 0.9], '#ffb020'); label(g, 'สลักหมุนเปล่า M5', [0, -2.5, 0.7], '#9fb8d0'); }
// step 7: roll servo behind the back wall (cube held from the back only)
{ const g = G(7);
  servo(g, [-1.656, 0, 0.207], [0, Math.PI / 2, 0]); 
  label(g, 'Servo 1 · Roll', [-2.2, 0, 1.5], '#ffb020'); }
// step 8: CubeSat 1U with the MPU9250 INSIDE (flat, under the TOP face)
{ const g = G(8);
  { const c = bx(g, 2, 2, 2, 0xf2b830, [0, 0, 0]); c.material.opacity = 0.55; c.material.depthWrite = false; } bx(g, 0.06, 1.2, 1.2, 0xb8bcc7, [-1.04, 0, 0], 0x6a76a8, 0.6); bx(g, 1.9, 1.9, 0.02, 0xffe066, [0, 0, 1.01], 0x000000, 0); bx(g, 0.7, 0.7, 0.08, 0x1a3aa0, [0, 0, 0.55], 0x66ccff, 0.8);
  label(g, 'CubeSat 1U', [0.9, 0, 1.9], '#ffd34d'); label(g, 'MPU9250 (อยู่ในกล่อง)', [0, 1.2, 1.5], '#66ccff'); }
// step 9: wiring overview (simple coloured bundle hints)
{ const g = G(9);
  const mk = (pts, col) => { const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts.map((p) => V(...p))), lineMat(col, 1)); g.add(l); };
  mk([[-3.5, 0.5, -2.8], [-3.5, 1.2, -1.5], [-0.4, 1.98, 0.3]], 0xffffff); mk([[-3.5, 0.5, -2.8], [-3.5, -1.2, -1.5], [-0.4, -1.98, 0.3]], 0xffffff);
  mk([[-3.5, 0.5, -2.8], [-3, 0, -1.2], [-1.655, 0, 0.5]], 0x40e65a); mk([[-3.5, 0.2, -2.8], [-2, -0.3, -2.6], [-0.4, 0, -2.2]], 0xb066ff);
  mk([[3.3, 1.0, -2.6], [0, 0.6, -2.4], [-3.5, 0.2, -2.8]], 0xff4040);
  label(g, 'สายทั้งหมด → ดูหน้า Wiring', [0, 0, 3.3], '#7fe8a8'); }

// ------------------------------------------------------------------ steps content
const STEPS = [
  { t: 'เตรียมชิ้นส่วนและเครื่องมือ', s: 'ตรวจครบก่อนเริ่ม', view: [[10, -12, 7], [0, 0, -0.5]], focus: [],
    what: 'เตรียมของให้ครบ จัดวางบนโต๊ะที่เรียบ แล้วติ๊กรายการ Parts ทางขวาล่าง การเตรียมก่อนช่วยให้ไม่ต้องรื้อกลางคัน',
    tools: ['ไขควงปากแฉก', 'คีมปอกสาย', 'มัลติมิเตอร์', 'หัวแร้ง (ถ้าต้องบัดกรีขา IMU)', 'ไม้บรรทัด/เวอร์เนียร์', 'เทปสองหน้า/Velcro'],
    steps: ['วางชิ้นส่วนให้เห็นครบและแยกตามกลุ่ม (ควบคุม / servo / โครง)', 'ตรวจว่า MG996R ได้ครบ 3 ตัว พร้อม horn และสกรู (ตัวจริงมีขนาดประมาณ 41 × 20 × 43 mm)', 'ตัดสินใจวัสดุโครง: อะคริลิก/อลูมิเนียม/พิมพ์ 3 มิติ — ปรับขนาดตามกล่อง CubeSat 1U ที่คุณใช้'],
    warn: 'ยังไม่ต้องต่อไฟขั้นนี้', tip: 'ซื้อ MG996R จากร้านที่รีวิวดี ของเลียนแบบมักเฟืองไม่ใช่โลหะและกระตุก' },
  { t: 'ติดฐานและ Servo 3 (Yaw)', s: 'เพลาหันขึ้นบน', view: [[7, -8, 2.5], [0, 0, -2.7]], focus: [1],
    what: 'แผ่นฐานรับน้ำหนักทั้งระบบ Servo Yaw อยู่ตรงกลางฐานให้เพลาชี้ขึ้นข้างบน เป็นแกนที่หมุนทุกอย่างที่อยู่ด้านบน',
    parts: ['แผ่นฐาน ×1', 'MG996R ×1 (Servo 3 · Yaw)', 'สกรู M3 + น็อต ×4'],
    steps: ['วางแผ่นฐานบนพื้นเรียบ', 'ยึด Servo 3 ที่กึ่งกลางฐานด้วยสกรู M3 ผ่านหูยึด 4 จุด ให้เพลาชี้ขึ้น', 'ให้สายออกด้านที่ไม่ขวางการหมุน'],
    warn: 'ยังไม่ใส่ horn ขั้นนี้ — ต้องตั้งศูนย์ servo ก่อน (ขั้นที่ 4)', tip: 'จัดให้เพลาอยู่กึ่งกลางฐานเพื่อให้โครงด้านบนไม่เอียงตอนหมุน' },
  { t: 'ติดบอร์ดควบคุมและแหล่งจ่ายไฟ', s: 'ESP32 · Breadboard · แบตเตอรี่', view: [[0, -9, 6], [0, 0, -2.8]], focus: [2],
    what: 'วางส่วนอิเล็กทรอนิกส์ไว้บนฐาน (ส่วนที่ไม่หมุน) เพื่อไม่ให้สายพันกันเวลา Yaw หมุน',
    parts: ['ESP32 DevKit V1 ×1 (+1 ตัวเลือก)', 'Breadboard / รางไฟ ×1', 'แหล่งจ่าย 5–6 V ≥ 5 A (หรือแบตเตอรี่)', 'ตัวเก็บประจุ 1000 µF 10 V ×1'],
    steps: ['ติด Breadboard ที่ฝั่งซ้ายของฐานด้วยเทปสองหน้า/Velcro', 'เสียบ ESP32 #1 ลงบน Breadboard ให้ช่อง USB ชี้ออกขอบฐาน', 'วางแหล่งจ่าย/แบตเตอรี่ฝั่งขวา แล้วยึดให้แน่น', '(ตัวเลือก) วาง ESP32 #2 + NRF24 ด้านล่างขวา เว้นไว้สำหรับระบบสื่อสารรุ่นต่อไป'],
    warn: 'อย่าต่อสายไฟเข้า servo ขั้นนี้ ปิดแหล่งจ่ายไว้', tip: 'เหลือความยาวสาย USB และสาย servo พอให้ Yaw หมุนได้ ±180° โดยสายไม่ตึง' },
  { t: 'ตั้งศูนย์ Servo ก่อนติด horn', s: 'สั่งที่ 90° ทุกตัว', view: [[7, -8, 2.5], [0, 0, -2.7]], focus: [1],
    what: 'ก่อนใส่ horn ต้องสั่ง servo ไปกึ่งกลางก่อน เพื่อให้ horn อยู่ตำแหน่งกลางจริง แล้วแกนทั้งสามเริ่มที่ 0°',
    steps: ['ต่อสายตามหน้า Wiring แบบชั่วคราว (สัญญาณ + V+ + GND + GND ร่วม ของ servo ที่จะตั้ง)', 'เปิดหน้า Ground Rig → โหมด Hardware → Connect', 'กด Servo Calibration… ใส่ค่า Test ที่ 90° (ช่วงทดสอบ 10–170) ให้ servo ไปกึ่งกลาง', 'ถอดสายไฟ servo ออก แล้วค่อยใส่ horn ให้อยู่ตามทิศที่ต้องการ ขันสกรูกลางเพลา', 'ทำซ้ำกับ servo ทั้ง 3 ตัว (ตัวอื่นตั้งก่อนยึดเข้าโครงก็ได้)'],
    warn: 'ใช้ไฟ servo แยกจาก USB และต่อ GND ร่วมกับ ESP32 เสมอ — อย่าให้ servo ดึงไฟจากขา 5V ของ ESP32', tip: 'ถ้า horn เอียงเล็กน้อย ปรับด้วย Offset ใน Servo Calibration ได้ ไม่ต้องถอดซ้ำ' },
  { t: 'ติดกรอบตัว U บน horn Yaw', s: 'พื้นยึดกับ horn · แกน Yaw ผ่านกลางกล่อง', view: [[9, -9, 4], [0, 0.4, -1.2]], focus: [4],
    what: 'กรอบ U (ตามแบบ plan) ยาว 196 มม. แขนสูง 155 มม. (แกน Pitch สูง 130 มม. จากพื้น เพื่อให้ก้ม ±85° ได้) กว้างแถบ 30 มม. แกน Yaw ต้องผ่านจุดกึ่งกลางกล่อง จึงเยื้องพื้นกรอบไปทางด้านที่ติด servo 7 มม. (รูยึด horn ไม่อยู่กึ่งกลางแถบ)',
    parts: ['กรอบ U ×1 (พื้น + แขน 2 ข้าง)', 'horn Yaw + สกรู', 'ยางกันสาย Ø16 ×1'],
    steps: ['ยึดพื้นกรอบเข้ากับ horn ของ Servo 3 ที่รูกลาง (Ø8 + Ø3 ×4) ตามตำแหน่งในแบบ plan', 'ตรวจให้แขนทั้งสองข้างตั้งฉากกับพื้นและอยู่ตรงข้ามกัน', 'ใส่ยางกันสายที่รู Ø16 (ห่างแกน Yaw 32.5 มม.) เพื่อให้สายรวมลอดขึ้นมา'],
    warn: 'ขันสกรูกลางเพลาให้แน่น ไม่งั้น horn จะหมุนฟรี · ถ้าเพลา Yaw รับน้ำหนักรวมเกิน ~0.5 กก. แนะนำใส่แบริ่งกันแรงกด (thrust bearing) ใต้พื้นกรอบ', tip: 'วัดระยะจากแกน Yaw: ถึงแขนฝั่ง servo 98 มม. ถึงแขนฝั่งสลัก 91 มม. (ภายใน)' },
  { t: 'ประกอบตัวพา (carrier) 3 ผนัง (ไม่มีผนังหน้า)', s: 'ภายในกว้าง 148 · ยาว 134 มม. ให้ Roll หมุนได้เต็ม', view: [[8, -8, 4], [0, 0, 0]], focus: [5],
    what: 'ตัวพารูปตัว U 3 ผนัง (ผนังข้าง 2 + ผนังหลัง 1 ไม่มีผนังหน้า ฝาบน หรือฝาล่าง) เห็นตัวดาวเทียมจากด้านหน้าและไม่ต้องใช้แผ่นอะคริลิกใส กล่องหมุน Roll แล้วมุมของกล่องกวาดรัศมี 70.7 มม. ผนังข้างจึงต้องห่างกันภายใน 148 มม. (กว้างกว่าที่ 104 มม. ที่เคยออกแบบไว้ ซึ่งหมุน Roll ไม่ได้)',
    parts: ['ผนังข้าง 140×90 ×2', 'ผนังหลัง 154×90 ×1', 'สกรู M3 + ฉากเหล็ก ×8'],
    steps: ['ประกอบผนังข้าง 2 แผ่นเข้ากับผนังหลัง ให้ได้รูปตัว U โล่งหน้า-บน-ล่าง', 'ตรวจระยะภายในกว้าง 148 และยาว 134 มม. (วัดด้วยเวอร์เนีย)', 'ผนังข้างฝั่ง servo มีรูยึด horn (Ø8 + Ø3 ×4) ฝั่งตรงข้ามมีรู Ø5.5 สำหรับสลัก'],
    warn: 'ถ้าคุณใช้ตัวดาวเทียมจริงที่ยาวกว่า 100 มม. (1U จริงยาว ~113.5 มม.) ให้เพิ่มความยาวภายในตัวพาตามนั้น', tip: 'ใช้ผนังหนา ≥ 4 มม. ถ้าพิมพ์ 3 มิติ (ผนัง 3 มม. เหมาะกับอะลูมิเนียม/อะคริลิก)' },
  { t: 'ติด Servo Pitch (ตัวเดียว) + สลักหมุนเปล่า', s: 'servo ที่ผนังข้าง · horn ขันกับแขน U', view: [[0, -10, 3.5], [0, 0, -0.3]], focus: [6],
    what: 'แกน Pitch ใช้ servo เพียงตัวเดียว ติดที่แขน U (ตัว servo อยู่นอกแขน เสียบผ่านช่องตัดบนแขน หูยึดแนบผิวด้านใน เพลาชี้เข้าหาตัวพา) แล้วขัน horn เข้ากับผนังข้างตัวพา ส่วนอีกฝั่งใช้สลักสกรู M5 เป็นจุดหมุนเปล่า ไม่ใช้ servo สองตัวเพราะติดฝั่งตรงข้ามกันแล้วหมุนสวนทิศ',
    parts: ['MG996R ×1 (Servo 2)', 'สกรู M5 ยาว ~30 มม. + น็อตล็อก + แหวนไนลอน', 'สกรู M4 ยึดหูของ servo ×4'],
    steps: ['เจาะช่องตัด 20.6 × 41 มม. + รูหูยึด Ø4.4 ×4 (49.5 × 10) ที่แขน U ฝั่ง servo แล้วเสียบ Servo 2 จากด้านนอก ขันหูยึดที่ผิวด้านใน ให้เพลาตรงแนวแกน Pitch', 'ใส่ horn ที่เพลาแล้วขันสกรู horn เข้าผนังข้างตัวพาที่รู Ø8 + Ø3 ×4 (ระยะผนัง-แขน 22 มม.)', 'อีกฝั่ง: ร้อยสลัก M5 ผ่านรู Ø5.5 ที่แขน U เข้าผนังข้างตัวพา ใส่แหวนไนลอนสองข้างแล้วขันน็อตล็อกพอหมุนลื่น'],
    warn: 'เพลา Servo และสลักต้องอยู่ในแนวเดียวกัน (coaxial) ไม่งั้นฝืดและ servo ร้อน · อย่าขันสลักแน่นจนฝืด', tip: 'ติด servo ก่อนประกอบผนังหลังจะจับง่ายกว่า · ถ่วงน้ำหนัก servo Roll ด้านหลังด้วยตุ้มถ่วงที่ปลายผนังข้างด้านหน้า' },
  { t: 'ติด Servo 1 (Roll) + แผ่นรอง horn', s: 'servo ที่ผนังหลัง · กล่องยึดกับแผ่นรอง horn', view: [[-7, -7, 4], [-0.5, 0, 0.3]], focus: [7],
    what: 'Servo Roll ติดที่ผนังหลัง (ตัวอยู่นอกผนัง เพลาชี้เข้าหากล่อง) แล้วขัน horn เข้ากับแผ่นรองด้านหลังกล่อง กล่องถูกยึดจากด้านหลังด้านเดียว (ไม่มีผนังหน้ารับ) เพลา servo จึงรับน้ำหนักกล่องทั้งหมด ใช้แผ่นรอง horn ใหญ่ (≈ 60×60 มม. หนา 3 มม.) ติดกับหลังกล่องด้วยสกรู 4 ตัว กระจายแรง และให้กล่องหนักไม่เกินประมาณ 0.4 กก.',
    parts: ['MG996R ×1 (Servo 1 · Roll)', 'แผ่นรอง horn 60×60×3 มม. + สกรู M3 ×4', 'สกรู M3 ×4 (ยึดหู servo)'],
    steps: ['เสียบ Servo 1 ผ่านช่องตัด 20.6 × 41 มม. ที่ผนังหลัง (ตัวอยู่นอกผนัง) ขันหูยึดที่ผิวด้านใน ให้เพลาอยู่แนวแกน X (Roll) ผ่านกึ่งกลางกล่อง', 'ขัน horn เข้ากับแผ่นรอง แล้วเตรียมยึดแผ่นรองกับหลังกล่อง (ทำในขั้นถัดไป)', 'เจาะร่องสาย 12×8 มม. ที่ผนังหลังด้านล่างสำหรับสาย IMU และเว้นระยะ servo ให้ horn ไม่ชนผนัง'],
    warn: 'ตรวจว่าเพลา Roll ตัดกับแกน Pitch และแกน Yaw ที่จุดกึ่งกลางกล่อง', tip: 'มัดสายกับโครงด้วยเคเบิลไทด์ เว้นระยะให้ยืดตอนหมุน' },
  { t: 'ติด CubeSat 1U และ MPU9250 (ในกล่อง)', s: 'IMU อยู่ในกล่อง ใต้หน้า TOP', view: [[7, -7, 5], [0, 0, 0.4]], focus: [8],
    what: 'ใส่ตัวดาวเทียมจำลอง (กล่อง 1U) เข้ากับแผ่นรอง horn Roll (ด้านหลัง) IMU ติดอยู่ในกล่อง ใต้หน้า TOP (หน้าที่จะหันหาดวงอาทิตย์ในโหมด Sun) สายเข้าทางผนังหลังกล่อง',
    parts: ['กล่อง CubeSat 1U ×1 (เจาะรูหลังรับสกรูแผ่นรอง)', 'MPU9250 / GY-9250 ×1', 'สกรู/เทปสองหน้า'],
    steps: ['ติด MPU9250 ในกล่อง แบนราบใต้หน้า TOP โดยให้แกน X/Y/Z ของบอร์ดตรงกับแกนของโมเดล', 'ร้อยสาย IMU 4 เส้นออกทางรูเล็กด้านหลังกล่อง', 'ยึดกล่องเข้ากับแผ่นรอง horn Roll (ด้านหลัง) ให้จุดศูนย์กลางตรงจุดตัดแกนทั้งสาม'],
    warn: 'servo เป็นมอเตอร์ มีสนามแม่เหล็กรบกวน magnetometer — ติด IMU ให้ห่างจาก servo ในกล่องมากที่สุด', tip: 'วางให้สมดุล ไม่ให้กล่องถ่วงไปด้านเดียว' },
  { t: 'ต่อสายทั้งหมด', s: 'ตามหน้า Wiring', view: [[10, -11, 7], [0, 0, 0]], focus: [9],
    what: 'ต่อสัญญาณ ไฟ และ GND ให้ servo ทั้ง 3 ตัว กับ IMU ตามผังในหน้า Wiring (สีสายตรงกับของจริง)',
    steps: ['เปิดหน้า Wiring แล้วทำตามลำดับขั้นตอนในหน้านั้น', 'ตรวจด้วยมัลติมิเตอร์ว่า + กับ − ของรางไฟไม่ลัดวงจรก่อนจ่ายไฟ', 'ต่อ GND ร่วมระหว่าง ESP32 และรางไฟ servo', 'มัดสายให้เป็นระเบียบ และเว้นระยะให้แกนหมุนครบ'],
    warn: 'ขั้วบวก/ลบห้ามกลับ — ตรวจซ้ำสองรอบก่อนเปิดแหล่งจ่าย servo', tip: 'ทำ USB เป็นขั้นตอนสุดท้าย แล้วค่อยเปิดแหล่งจ่าย servo' },
  { t: 'ทดสอบระบบ', s: 'ทีละแกน ช้าๆ มี E-STOP', view: [[10, -11, 7], [0, 0, 0]], focus: [],
    what: 'ทดสอบการทำงานก่อนใช้งานจริง เริ่มจาก IMU ก่อนแล้วค่อย servo',
    steps: ['ปิดแหล่งจ่าย servo → เสียบ USB → เปิด Ground Rig → Hardware → Connect', 'ตรวจ IMU = OK แล้วทำ Calibrate Gyro / Mag / Zero', 'เปิดแหล่งจ่าย servo → Servo Calibration… ตั้งทิศ/ขีดจำกัดของแต่ละแกน', 'กด ARM SERVOS แล้วสั่งหมุนทีละแกนทีละน้อยๆ (ช้า มุมเล็ก)', 'ถ้ามีอะไรผิดปกติให้กด E-STOP ทันที'],
    warn: 'ถ้า servo ร้อน กระตุก หรือดังผิดปกติ ให้ปิดไฟทันทีแล้วตรวจแนวเพลาและกระแสแหล่งจ่าย', tip: 'ตอนทดสอบครั้งแรกให้ตั้งความเร็วต่ำและมุมเล็ก เพิ่มทีละน้อย' },
];
const PARTS = [
  ['ESP32 DevKit V1 ×1', '(+1 ตัวเลือกสำหรับ NRF24)'], ['MPU9250 / GY-9250 ×1', '9 แกน'], ['MG996R ×3', 'พร้อม horn + สกรู'], ['แหล่งจ่าย 5–6 V ≥ 5 A', 'หรือแบตเตอรี่ที่จ่ายกระแสได้'],
  ['Breadboard / รางไฟ', ''], ['ตัวเก็บประจุ 1000 µF 10 V ×1', ''], ['สายจัมเปอร์ / สายไฟหลายสี', ''], ['สาย micro-USB', ''], ['กล่อง CubeSat 1U', 'หรือโมเดลขนาดเท่ากัน'],
  ['แผ่นฐาน + กรอบ U + ตัวพา (3 ผนัง)', 'ตามแบบ plan · วัสดุที่คุณเลือก'], ['สลักสกรู M5 + น็อตล็อก + แหวนไนลอน', '×2 ชุด (Pitch + Roll)'], ['สกรู M3 + น็อต', 'อย่างน้อย ~24 ชุด'], ['เทปสองหน้า / Velcro / เคเบิลไทด์', ''],
];

// ------------------------------------------------------------------ state + UI
const KEY = 'asm-done-v1', KEYP = 'asm-parts-v1';
const load = (k) => { try { return new Set(JSON.parse(localStorage.getItem(k) || '[]')); } catch { return new Set(); } };
const save = (k, s) => { try { localStorage.setItem(k, JSON.stringify([...s])); } catch { /* ignore */ } };
let done = load(KEY), donePart = load(KEYP), cur = 0, ghost = true, names = true, spin = false;
const anim = { t0: performance.now(), prev: -1 };
let fly = null;

function renderSteps() {
  $('steps').innerHTML = STEPS.map((s, i) => `<li data-i="${i}" class="${i === cur ? 'on' : ''}${done.has(i) ? ' done' : ''}"><div><b>${s.t}</b><small>${s.s}</small></div></li>`).join('');
  $('steps').querySelectorAll('li').forEach((e) => (e.onclick = () => go(+e.dataset.i)));
  $('prog').textContent = `${done.size}/${STEPS.length} เสร็จ`;
}
function renderParts() {
  $('parts').innerHTML = PARTS.map(([n, s], i) => `<label><input type="checkbox" data-i="${i}" ${donePart.has(i) ? 'checked' : ''}><span>${n}<small> ${s}</small></span></label>`).join('');
  $('parts').querySelectorAll('input').forEach((e) => (e.onchange = () => { e.checked ? donePart.add(+e.dataset.i) : donePart.delete(+e.dataset.i); save(KEYP, donePart); }));
}
function renderDetail() {
  const s = STEPS[cur], li = (a) => (a && a.length ? `<ol>${a.map((x) => `<li>${x}</li>`).join('')}</ol>` : '');
  const chips = (a) => (a && a.length ? `<div class="chips">${a.map((x) => `<span class="chip">${x}</span>`).join('')}</div>` : '');
  $('detailBody').innerHTML = `<b>ขั้นที่ ${cur + 1} / ${STEPS.length} · ${s.t}</b><p class="dim" style="margin:6px 0">${s.what}</p>` +
    (s.parts ? `<h4>ใช้ชิ้นส่วน</h4>${chips(s.parts)}` : '') + (s.tools ? `<h4>เครื่องมือ</h4>${chips(s.tools)}` : '') +
    `<h4>วิธีทำ</h4>${li(s.steps)}` + (s.warn ? `<div class="warn">⚠ ${s.warn}</div>` : '') + (s.tip ? `<div class="tip">💡 ${s.tip}</div>` : '') +
    (cur === 9 ? '<div class="note" style="margin-top:8px"><a href="wiring.html" style="color:var(--cyan)">เปิดหน้า Wiring →</a></div>' : '') +
    (cur === 10 ? '<div class="note" style="margin-top:8px"><a href="./" style="color:var(--cyan)">เปิดหน้า Ground Rig →</a></div>' : '') +
    `<button class="doneBtn ${done.has(cur) ? '' : 'primary'}" id="btnDone">${done.has(cur) ? '✓ เสร็จแล้ว (กดเพื่อยกเลิก)' : 'ทำขั้นนี้เสร็จแล้ว'}</button>`;
  $('btnDone').onclick = () => { done.has(cur) ? done.delete(cur) : done.add(cur); save(KEY, done); renderSteps(); renderDetail(); if (done.has(cur) && cur < STEPS.length - 1) go(cur + 1); };
}
function go(i) {
  cur = clamp(i, 0, STEPS.length - 1); anim.t0 = performance.now();
  const [p, t] = STEPS[cur].view; fly = { p0: camera.position.clone(), t0: controls.target.clone(), p1: V(...p), t1: V(...t), a: performance.now() };
  $('badge').textContent = `ASSEMBLY · ขั้น ${cur + 1}/${STEPS.length}`; renderSteps(); renderDetail();
  $('btnPrev').disabled = cur === 0; $('btnNext').disabled = cur === STEPS.length - 1;
}
$('btnPrev').onclick = () => go(cur - 1); $('btnNext').onclick = () => go(cur + 1);
window.addEventListener('keydown', (e) => { if (['INPUT', 'TEXTAREA'].includes(document.activeElement && document.activeElement.tagName)) return; if (e.key === 'ArrowRight') go(cur + 1); if (e.key === 'ArrowLeft') go(cur - 1); });
$('vGhost').onchange = (e) => { ghost = e.target.checked; }; $('vNames').onchange = (e) => { names = e.target.checked; }; $('vSpin').onchange = (e) => { spin = e.target.checked; controls.autoRotate = spin; controls.autoRotateSpeed = 1.2; };
$('btnOverview').onclick = () => { fly = { p0: camera.position.clone(), t0: controls.target.clone(), p1: V(10, -12, 7), t1: V(0, 0, -0.5), a: performance.now() }; };
$('btnTop').onclick = () => { fly = { p0: camera.position.clone(), t0: controls.target.clone(), p1: V(0.01, -1, 16), t1: V(0, 0, -0.5), a: performance.now() }; };
$('btnReset').onclick = () => { done = new Set(); donePart = new Set(); save(KEY, done); save(KEYP, donePart); renderSteps(); renderParts(); renderDetail(); };
$('btnFs').onclick = () => { const w = $('viewWrap'); if (document.fullscreenElement) document.exitFullscreen(); else w.requestFullscreen && w.requestFullscreen(); };

// ------------------------------------------------------------------ per-frame visibility / highlight
function setGroup(g, vis, ghosted, hi, lift, now, isCur) {
  g.visible = vis || ghosted; g.position.z = lift + (g.userData.dz || 0);
  g.traverse((o) => {
    if (o.userData.isLabel) { o.visible = vis && names && isCur; return; }
    if (o.isMesh) { o.material.opacity = vis ? 1 : 0.1; o.material.depthWrite = vis; o.material.emissive.setHex(hi ? 0x6a4400 : 0x000000); o.material.emissiveIntensity = hi ? 0.55 + 0.35 * Math.sin(now / 240) : 0; }
    else if (o.isLineSegments) o.material.opacity = vis ? o.userData.op0 : 0.08;
    else if (o.isLine) o.material.opacity = vis ? 1 : 0;
  });
}
function frame(now) {
  const w = cv.parentElement.clientWidth, h = cv.parentElement.clientHeight;
  if (cv.width !== Math.floor(w * renderer.getPixelRatio()) || cv.height !== Math.floor(h * renderer.getPixelRatio())) { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  if (fly) { const k = clamp((now - fly.a) / 900, 0, 1), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; camera.position.lerpVectors(fly.p0, fly.p1, e); controls.target.lerpVectors(fly.t0, fly.t1, e); if (k >= 1) fly = null; }
  const ka = clamp((now - anim.t0) / 900, 0, 1), ease = 1 - Math.pow(1 - ka, 3);
  const focus = STEPS[cur].focus || [];
  for (const [st, arr] of Object.entries(groups)) {
    const s = +st, vis = s <= cur && (s !== 99), isNew = s === cur && ka < 1, hi = focus.includes(s);
    for (const g of arr) setGroup(g, vis, ghost, hi, isNew ? (1 - ease) * 3.5 : 0, now, s === cur);
  }
  controls.update(); renderer.render(scene, camera); requestAnimationFrame(frame);
}
camera.position.set(10, -12, 7); controls.target.set(0, 0, -0.5); controls.update();
renderParts(); go(0); requestAnimationFrame(frame);
window.__asm = { go, STEPS, get cur() { return cur; } };
