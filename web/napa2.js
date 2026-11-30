// NAPA-2 (RTAF-SAT 2) - real-size 6U CubeSat model with external + internal subsystems.
// EVERY part carries an evidence level:  src = confirmed by a public source, est = estimated/typical, unk = illustrative (no public data).
// Public sources only give the subsystem list + a few numbers; internal LAYOUT is not public -> shown as illustration.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const $ = (id) => document.getElementById(id);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
fetch('version.json', { cache: 'no-store' }).then((r) => r.json()).then((v) => { $('ver').textContent = `v${v.version} · รอบที่ ${v.build} · ${String(v.sha || '').slice(0, 7)}`; $('ver').title = `${v.message || ''}\nbuild ${v.date || ''}`; }).catch(() => { $('ver').textContent = 'v?'; });

// ------------------------------------------------------------ sources ([n] links) — PRIMARY = nanosats.eu [1]
const SRC = [
  ['Nanosats Database — NAPA-2 (แหล่งข้อมูลหลัก · ดึงเมื่อ 30 พ.ย. 2026 · หน้าอัปเดตล่าสุด 30 ก.ค. 2026)', 'https://www.nanosats.eu/sat/napa-2'],
  ['SpaceNews — Royal Thai Air Force / ISISPACE CubeSat (อ้างโดย [1])', 'https://spacenews.com/royal-thai-air-force-isis-cubesat/'],
  ['ISISPACE — selected by RTAF for their next Earth observation mission (อ้างโดย [1])', 'https://www.isispace.nl/news/isispace-selected-by-the-royal-thai-air-force-for-their-next-earth-observation-mission/'],
  ['ISISPACE — delivery of 6U CubeSat and ground station to RTAF (อ้างโดย [1])', 'https://www.isispace.nl/news/successful-delivery-of-6u-cubesat-and-ground-station-to-the-royal-thai-air-force/'],
  ['D-Orbit — Wild Ride mission updates (อ้างโดย [1])', 'https://www.dorbit.space/wildride-mission-updates'],
  ['SmallSat 2022 paper (USU) — High-Resolution Operational EO from a 6U Small Satellite (อ้างโดย [1])', 'https://digitalcommons.usu.edu/smallsat/2022/all2022/110/'],
  ['SmallSat 2022 paper #2 (USU) (อ้างโดย [1])', 'https://digitalcommons.usu.edu/smallsat/2022/all2022/248/'],
  ['IAC-22 B4.4.3 paper (อ้างโดย [1])', 'https://iafastro.directory/iac/proceedings/IAC-22/IAC-22/B4/4/manuscripts/IAC-22,B4,4,3,x73602.pdf'],
  ['SatTrackCam Leiden — first positive observations of the LED (อ้างโดย [1])', 'https://sattrackcam.blogspot.com/2021/08/first-positive-observations-of-led.html'],
  ['ISISPACE — NAPA-2 project page (เพิ่มเติม)', 'https://www.isispace.nl/project/napa-2_rtaf/'],
  ['NAPA-2 turn-key mission, ITU Nanosatellite Symposium (เพิ่มเติม)', 'https://nanosat11th.itu.edu.tr/assets/papers/NAPA-2.pdf'],
  ['SatNOGS DB — NAPA-2 / 48963 (เพิ่มเติม)', 'https://db.satnogs.org/satellite/48963'],
  ['KeepTrack — NAPA-2 (เพิ่มเติม)', 'https://keeptrack.space/satellite/48963'],
  ['Orbital Radar — NAPA-2 (เพิ่มเติม)', 'https://orbitalradar.com/satellite/48963'],
  ['SatCatalog — Simera Sense MultiScape100 CIS (เพิ่มเติม)', 'https://www.satcatalog.com/component/multiscape100-cis/'],
  ['Simera Sense presentation, ESA Φ-week 2018 (เพิ่มเติม)', 'https://phiweek2018.esa.int/agenda/files/presentation320.pdf'],
  ['Shephard Media — Thailand launches second military satellite (เพิ่มเติม)', 'https://www.shephardmedia.com/news/digital-battlespace/thailand-launches-second-military-satellite/'],
  ['CubeSat Design Specification — ขนาด 6U มาตรฐาน (เพิ่มเติม)', 'https://www.cubesat.org/cubesatinfo'],
];
const sref = (ns) => (ns || []).map((n) => `<a class="sref" href="${SRC[n - 1][1]}" target="_blank" rel="noopener" title="${SRC[n - 1][0]}">[${n}]</a>`).join('');
$('srcList').innerHTML = SRC.map(([t, u], i) => `<li id="s${i + 1}"><a href="${u}" target="_blank" rel="noopener">${t}</a></li>`).join('');

// ------------------------------------------------------------ facts (left) — from nanosats.eu unless another [n] is shown
const FACTS = [
  ['ชื่อ', 'NAPA-2 (RTAF-Sat, RTAFSAT-2, Firmament-2)', [1]], ['ประเภท', 'CubeSat 6U · NORAD 48963', [1]],
  ['สถานะ', 'Reentry 2026-07-05 (เคย operational — บทความ SmallSat 2022 ระบุการปรับเทียบ ณ 2022-12-25)', [1]],
  ['ปล่อย', '2021-06-30 · Falcon 9 (Transporter-2) บน D-Orbit ION', [1, 5]], ['ปล่อยออกจาก ION', '2021-07-18 · deployer QuadPack (XL) ของ ISISpace', [1]],
  ['ผู้ใช้งาน', 'Royal Thai Air Force (ทหาร · ไทย)', [1]], ['ผู้สร้าง', 'AIVT โดย ISISpace (AIT ที่เนเธอร์แลนด์) · Operator: ISISpace', [1]],
  ['Partners', 'ISISpace, Kubos, SCS Space, CubeSpace', [1]], ['ภารกิจ', 'Earth Observation สำหรับ PPDR (Public Protection and Disaster Relief)', [1]],
  ['กล้อง', 'Simera Sense Multiscape 7 แบนด์ VNIR · GSD 5 m · + SCS Gecko', [1]], ['ขับดัน', 'ThrustMe I2T5 solid-iodine cold-gas', [1]],
  ['วงโคจร', 'SSO ≈ 550 km · LTAN 14:30 (บทความ) · 519×540 km, ≈97.5° (ฐานข้อมูลวงโคจร)', [11, 13]], ['TT&C', 'UHF · 401.124 MHz BPSK 1k2 · 9.6 kbps', [11, 12]],
  ['ดาวน์ลิงก์ข้อมูล', 'S-band (ISISPACE TXS)', [11]], ['ท่าทาง', '3 แกน ชี้ nadir · < 0.1° · เสถียร < 0.05°', [6, 10]],
];
$('facts').innerHTML = FACTS.map(([k, v, s]) => `<tr><td>${k}</td><td>${v}${sref(s)}</td></tr>`).join('');
$('statusBox').innerHTML = '<b>สถานะ:</b> nanosats.eu ระบุ <b>Reentry 2026-07-05</b> ' + sref([1]) + ' ตรงกับ SatNOGS / Orbital Radar / KeepTrack ' + sref([12, 13, 14]) + ' (บางรายการที่ยังแสดง operational เป็นข้อมูลเก่า)';
$('statusBox').style.cssText = 'border-color:#3a4a62;background:#101b2e;color:#c0cad8';
// real images shown on the nanosats.eu page ("Space photos") — hot-linked with credit
$('gallery').innerHTML = [1, 2, 3, 4, 5].map((n) => `<a href="https://www.nanosats.eu/img/space/NAPA-2_Space${n}.png" target="_blank" rel="noopener" title="ภาพที่ NAPA-2 ถ่าย (ภาพที่ ${n})"><img loading="lazy" src="https://www.nanosats.eu/img/space/thumb3/thumbnail_NAPA-2_Space${n}.png" alt="NAPA-2 image ${n}"></a>`).join('');

// ------------------------------------------------------------ geometry constants (cm)
const W = 22.63, L = 36.6, H = 10.0;                       // 6U: X = 226.3 mm, Y = 366 mm (length), Z = 100 mm (nadir/zenith axis)
$('sizeTbl').innerHTML = `<tr><td>กว้าง (X)</td><td>226.3 mm (2U)${sref([17])}</td></tr><tr><td>ยาว (Y)</td><td>366 mm (3U)${sref([17])}</td></tr><tr><td>หนา (Z)</td><td>100 mm (1U)${sref([17])}</td></tr><tr><td>มวล</td><td>≈ 10 kg${sref([13])}</td></tr><tr><td>มาตราส่วน</td><td>1 หน่วยฉาก = 1 cm (ขนาดจริง 1:1)</td></tr>`;

// ------------------------------------------------------------ scene
const cv = $('view3d');
const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x03060f);
{ const pts = []; for (let i = 0; i < 900; i++) { const r = 300 + Math.random() * 40, th = Math.random() * 6.2832, ph = Math.acos(2 * Math.random() - 1); pts.push(r * Math.sin(ph) * Math.cos(th), r * Math.sin(ph) * Math.sin(th), r * Math.cos(ph)); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xcfd8ff, size: 1.1, sizeAttenuation: false }))); }
const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 600); camera.up.set(0, 0, 1);
const controls = new OrbitControls(camera, cv); controls.enableDamping = true; controls.minDistance = 8; controls.maxDistance = 220;
scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x2a3350, 1.05));
const key = new THREE.DirectionalLight(0xffffff, 1.25); key.position.set(-40, -50, 70); scene.add(key);
const rim = new THREE.DirectionalLight(0x6fa8ff, 0.5); rim.position.set(50, 40, 10); scene.add(rim);
const std = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.5, metalness: 0.2, ...o });
const CZ = 16;                                                // satellite centre height above the reference floor

// ------------------------------------------------------------ parts registry
const PARTS = [];            // definitions (list/detail)
const byId = {};
function def(o) { o.meshes = []; PARTS.push(o); byId[o.id] = o; return o; }
const movers = [];            // { g, base, dir, dist, mode }  (explode)
const panelMats = [];         // materials that become transparent with X-ray
function reg(id, mesh) { mesh.userData.part = id; byId[id].meshes.push(mesh); return mesh; }
function bx(parent, id, sx, sy, sz, c, pos, o = {}) { const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), std(c, o)); m.position.set(...pos); parent.add(m); if (id) reg(id, m); return m; }
function cyl(parent, id, r, h, c, pos, axis = 'y', o = {}) { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 28), std(c, o)); m.position.set(...pos); if (axis === 'x') m.rotation.z = Math.PI / 2; else if (axis === 'z') m.rotation.x = Math.PI / 2; parent.add(m); if (id) reg(id, m); return m; }
function textTex(text, color, w = 512, h = 80, fs = 34) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = 'rgba(6,14,28,.88)'; g.fillRect(0, 0, w, h); g.strokeStyle = color; g.lineWidth = 3; g.strokeRect(2, 2, w - 4, h - 4); g.font = `bold ${fs}px 'Segoe UI','Noto Sans Thai',sans-serif`; g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 2); const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t; }

// definitions: ev = src | est | unk ; where = ext | int | both   ([1] = nanosats.eu)
def({ id: 'structure', ic: '🧱', name: 'แพลตฟอร์ม ISISPACE 6U + โครงสร้าง', where: 'ext', ev: 'src', sub: 'PLATFORM: ISISpace · 100 × 226.3 × 366 mm',
  desc: 'nanosats.eu ระบุ COTS subsystem "PLATFORM – ISISpace" และขนาด 6U (ติดตั้งผ่าน deployer QuadPack XL ของ ISISpace) ขนาดภายนอกตามมาตรฐาน 6U ส่วนวัสดุและโครงภายในไม่เปิดเผย',
  specs: [['Platform', 'ISISpace', [1]], ['Form factor', '6U', [1]], ['Deployer', 'QuadPack (XL) — ISISpace', [1]], ['ขนาดภายนอก (มาตรฐาน)', '100 × 226.3 × 366 mm', [17]], ['มวลรวม', '≈ 10 kg (KeepTrack; ไม่ระบุหน่วยในต้นทาง)', [13]]], look: [0.8, -1, 0.7], dist: 62 });
def({ id: 'solar', ic: '☀️', name: 'เซลล์แสงอาทิตย์', where: 'ext', ev: 'est', sub: 'ระบบไฟ: เซลล์แสงอาทิตย์ + แบตเตอรี่',
  desc: 'nanosats.eu ไม่ระบุรายละเอียดแผงโซลาร์ KeepTrack ระบุเพียงว่าใช้เซลล์แสงอาทิตย์และแบตเตอรี่ จึงแสดงเซลล์ติดผิวตัวแบบทั่วไป (ภาพประกอบ)',
  specs: [['ระบบไฟ', 'Solar cells + batteries', [13]], ['จำนวน/ตำแหน่งแผง', 'ไม่เปิดเผย — ภาพประกอบ', []]], look: [0.4, -1, 1.3], dist: 58 });
def({ id: 'camera', ic: '📷', name: 'Simera Sense Multiscape / TriScape-100', where: 'both', ev: 'src', sub: 'IMAGER · 7 แบนด์ VNIR · GSD 5 m',
  desc: 'เพย์โหลดหลัก ชี้ลงโลก (nadir) หน้า nanosats.eu บรรยายว่าเป็น Simera Sense Multiscape 7 แบนด์ VNIR GSD 5 m แต่รายการ COTS ระบุรุ่น "Triscape-100" (ISISPACE เรียก MultiScape100 CIS) — ชื่อรุ่นในสองส่วนไม่ตรงกัน ตำแหน่ง/ขนาดจริงในตัวดาวเทียมไม่เปิดเผย (ภาพประกอบ)',
  specs: [['รายการ COTS', 'IMAGER – Simera Space Triscape-100', [1]], ['คำอธิบายในหน้าเดียวกัน', 'Simera Sense Multiscape · 7 แบนด์ VNIR · GSD 5 m', [1]], ['ชื่อรุ่นตาม ISISPACE', 'MultiScape100 CIS (7-band line-scan)', [10]], ['พื้นที่ต่อภาพ', '"19 km²" ตามข่าว · ESA slide ตระกูล 100: swath 19 km @500 km / 21 km @550 km (ไม่ยืนยันว่าตรงรุ่น)', [17, 16]], ['มวล / กำลัง (MultiScape100)', '1.2 kg · เฉลี่ย 5.8 W', [15]], ['ภาพตัวอย่างที่ถ่ายได้', 'ดูแกลเลอรีซ้ายล่าง', [1]]], look: [0.3, -1, -0.9], dist: 40 });
def({ id: 'gecko', ic: '📸', name: 'SCS Gecko imager', where: 'both', ev: 'src', sub: 'IMAGER · SCS Space',
  desc: 'กล้องตัวที่สองตามรายการ COTS ของ nanosats.eu ("IMAGER – SCS Gecko", SCS Space เป็น partner) หน้านั้นไม่ระบุสเปก ตำแหน่ง หรือขนาด — แสดงช่องรับแสงที่หน้า nadir และตัวกล้องภายในเป็นภาพประกอบ',
  specs: [['รายการ COTS', 'IMAGER – SCS Gecko', [1]], ['ผู้ผลิต / partner', 'SCS Space', [1]], ['สเปก/ตำแหน่ง', 'ไม่ระบุ — ภาพประกอบ', []]], look: [-0.3, -1, -0.9], dist: 38 });
def({ id: 'thruster', ic: '🚀', name: 'ThrustMe I2T5 (ขับดันไอโอดีน)', where: 'both', ev: 'src', sub: 'THRUSTER · solid-iodine cold-gas',
  desc: 'ระบบขับดันแบบ cold-gas ที่ใช้ไอโอดีนแข็ง ตามรายการ COTS และ keyword "Propulsion" ของ nanosats.eu ใช้ปรับวงโคจร (รายละเอียดแรงขับ/มวล/ตำแหน่งในดาวเทียมไม่ระบุ — แสดงถังและหัวฉีดเป็นภาพประกอบ)',
  specs: [['รายการ COTS', 'THRUSTER – ThrustMe I2T5 Solid-Iodine Cold-gas', [1]], ['Keyword', 'Propulsion', [1]], ['แรงขับ/มวล/ตำแหน่ง', 'ไม่ระบุ — ภาพประกอบ', []]], look: [-0.3, 1, 0.6], dist: 44 });
def({ id: 'startracker', ic: '⭐', name: 'Star tracker', where: 'ext', ev: 'src', sub: 'ชุด AOCS (บทความ SmallSat 2022)',
  desc: 'ตามบทความ SmallSat 2022 ที่ nanosats.eu อ้างอิง ชุด AOCS สมรรถนะสูงของ ISISPACE มี star tracker ตำแหน่งติดตั้งจริงไม่ระบุ — วางที่ปลายด้านท้ายเป็นภาพประกอบ',
  specs: [['ชุด AOCS', 'star tracker + fine sun sensors + deployable MTM', [6]], ['ความรู้ท่าทาง', 'ดีกว่า 0.03°', [6, 10]], ['ตำแหน่ง', 'ภาพประกอบ', []]], look: [-0.5, -1, 0.3], dist: 34 });
def({ id: 'sunsens', ic: '🔆', name: 'Fine sun sensors', where: 'ext', ev: 'src', sub: 'ชุด AOCS (บทความ SmallSat 2022)',
  desc: 'เซนเซอร์ดวงอาทิตย์ละเอียด ในชุด AOCS เดียวกัน (จำนวน/ตำแหน่งจริงไม่ระบุ — ภาพประกอบ)', specs: [['ชุด AOCS', 'Fine sun sensors', [6]], ['จำนวน/ตำแหน่ง', 'ภาพประกอบ', []]], look: [0.5, -1, 1.0], dist: 36 });
def({ id: 'mtm', ic: '🧲', name: 'Magnetometer (MTM) แบบกางได้', where: 'ext', ev: 'src', sub: 'บูมกางได้ในชุด AOCS',
  desc: 'บูมวัดสนามแม่เหล็กแบบกางได้ (deployable MTM) ความยาวบูมจริงไม่ระบุ — แสดงตัวอย่าง (กางได้ในแผงควบคุม)', specs: [['ชนิด', 'Deployable MTM', [6]], ['ความยาวบูม', 'ไม่ระบุ — ภาพประกอบ', []]], look: [0.9, -0.8, 0.5], dist: 52 });
def({ id: 'gnss', ic: '🛰️', name: 'GNSS receiver + เสาอากาศ', where: 'both', ev: 'src', sub: 'ตำแหน่ง ≈ 2 m',
  desc: 'รับสัญญาณ GNSS เพื่อหาตำแหน่งและเวลา (ตำแหน่งในโมเดลเป็นภาพประกอบ)', specs: [['ความแม่นยำตำแหน่ง', '≈ 2 m', [10]], ['เสาอากาศ/บอร์ด', 'ตำแหน่งภาพประกอบ', []]], look: [0.3, -1, 1.1], dist: 36 });
def({ id: 'uhf', ic: '📻', name: 'TRXVU (UHF/VHF TT&C) + เสาอากาศ', where: 'both', ev: 'src', sub: '401.124 MHz BPSK 1k2',
  desc: 'วิทยุควบคุมและเทเลเมทรีของ ISISPACE (TRXVU) ลิงก์ UHF ตาม SatNOGS ชนิดเสาอากาศ/การกางไม่ระบุ — แสดงเสา monopole เป็นภาพประกอบ',
  specs: [['ตัวรับส่ง', 'ISISPACE TRXVU', [11]], ['อัตราข้อมูล TT&C', '9.6 kbps', [11]], ['ดาวน์ลิงก์เทเลเมทรี', '401.124 MHz · BPSK 1200 baud', [12]], ['เสาอากาศ', 'ภาพประกอบ', []]], look: [0.6, 1, 0.5], dist: 44 });
def({ id: 'sband', ic: '📡', name: 'ISISPACE TXS S-band + เสาอากาศ', where: 'both', ev: 'src', sub: 'ดาวน์ลิงก์ข้อมูลภาพ',
  desc: 'ตัวส่ง S-band ความเร็วสูง (TXS) ส่งข้อมูลภาพลงสถานีรับ (เสาอากาศ patch ที่หน้า nadir เป็นภาพประกอบ)',
  specs: [['ตัวส่ง', 'ISISPACE high-speed S-band transmitter (TXS)', [11]], ['อัตราข้อมูล', 'มีรายงาน ≈ 4.3 Mbps (ยังไม่ยืนยันกับต้นฉบับ)', [11]], ['เสาอากาศ', 'ภาพประกอบ', []]], look: [0.3, -1, -0.9], dist: 36 });
def({ id: 'led', ic: '💡', name: 'Optical LED beacon', where: 'ext', ev: 'src', sub: 'มีการสังเกตการณ์ LED จากภาคพื้นดิน',
  desc: 'ไฟ LED ออปติคอลสำหรับให้สังเกต/ติดตามจากภาคพื้นดิน — มีบล็อก SatTrackCam รายงานการสังเกตเห็น LED ครั้งแรก (nanosats.eu อ้างอิงบล็อกนี้) ตำแหน่งจริงไม่ระบุ — แสดงที่หน้าบนเป็นภาพประกอบ',
  specs: [['ชนิด', 'LED optical beacon', [9, 11]], ['ตำแหน่ง', 'ภาพประกอบ', []]], look: [0.3, -1, 1.1], dist: 36 });
def({ id: 'obc', ic: '🧠', name: 'On-board computer (OBC)', where: 'int', ev: 'est', sub: 'ISISPACE · Flight SW: Kubos (partner)',
  desc: 'คอมพิวเตอร์บนดาวเทียม — nanosats.eu ระบุ Kubos เป็น partner (ซอฟต์แวร์การบินที่รู้จักทั่วไป) แต่ไม่ระบุรุ่น OBC — แสดงบอร์ดมาตรฐานเป็นภาพประกอบ',
  specs: [['Partner', 'Kubos', [1]], ['รุ่น OBC', 'ไม่ระบุ', []]], look: [-0.7, -0.6, 0.5], dist: 46 });
def({ id: 'eps', ic: '⚡', name: 'EPS (ระบบจ่ายไฟ)', where: 'int', ev: 'est', sub: 'เซลล์แสงอาทิตย์ + แบตเตอรี่',
  desc: 'จัดการไฟจากเซลล์แสงอาทิตย์ ชาร์จแบตเตอรี่ และจ่ายไฟให้ทุกระบบ (รุ่นไม่ระบุ — บอร์ดมาตรฐานเป็นภาพประกอบ)', specs: [['ระบบไฟ', 'Solar cells + batteries', [13]], ['รุ่น/แรงดัน', 'ไม่ระบุ', []]], look: [-0.7, -0.6, 0.5], dist: 46 });
def({ id: 'battery', ic: '🔋', name: 'แบตเตอรี่', where: 'int', ev: 'est', sub: 'ชนิด/ความจุไม่ระบุ',
  desc: 'ชุดแบตเตอรี่เก็บพลังงานช่วงอยู่ในเงาโลก (ชนิดและความจุไม่ระบุ — กล่องแทนเป็นภาพประกอบ)', specs: [['ชนิด/ความจุ', 'ไม่ระบุ', []]], look: [-0.7, -0.6, 0.5], dist: 46 });
def({ id: 'aocs', ic: '🎯', name: 'บอร์ด AOCS (ISISPACE)', where: 'int', ev: 'src', sub: 'ท่าทาง 3 แกน ชี้ nadir',
  desc: 'ระบบควบคุมท่าทางและวงโคจรที่ ISISPACE ออกแบบสำหรับภารกิจนี้ รองรับการชี้ nadir ของกล้อง การชดเชยการเคลื่อนที่ (FMC) และ TDI สูง',
  specs: [['ท่าทาง', '3-axis nadir pointing', [6]], ['ความแม่นยำ / เสถียร', '< 0.1° / < 0.05°', [10]], ['ความรู้ท่าทาง', '< 0.03°', [6, 10]]], look: [-0.7, -0.6, 0.5], dist: 46 });
def({ id: 'rw', ic: '🌀', name: 'Actuators ของ AOCS (ล้อโมเมนตัม / แม่เหล็ก?)', where: 'int', ev: 'unk', sub: 'CubeSpace เป็น partner · ชนิดไม่ระบุ',
  desc: 'nanosats.eu ระบุ CubeSpace เป็น partner (ผู้ผลิตชุด ADCS ที่รู้จักทั่วไป) แต่ไม่ระบุว่าให้ชิ้นใด ระบบ 3 แกนต้องมีตัวขับท่าทาง จึงแสดงล้อโมเมนตัมตัวอย่างเป็นภาพประกอบเท่านั้น ไม่ควรถือเป็นข้อมูลจริง',
  specs: [['Partner', 'CubeSpace', [1]], ['ชนิด/จำนวน/ตำแหน่ง', 'ไม่ระบุ', []]], look: [0.5, 0.4, 0.6], dist: 46 });

// ------------------------------------------------------------ build model
const sat = new THREE.Group(); sat.position.z = CZ; scene.add(sat);
const PANEL_C = 0xb9bfcb, RAIL_C = 0x9aa2b2;
function panelMat() { const m = std(PANEL_C, { metalness: 0.55, roughness: 0.4, transparent: true, opacity: 1 }); panelMats.push(m); return m; }
function panel(name, size, pos, dir) {
  const g = new THREE.Group(); g.position.set(...pos); sat.add(g);
  const m = new THREE.Mesh(new THREE.BoxGeometry(...size), panelMat()); g.add(m); reg('structure', m);
  movers.push({ g, base: g.position.clone(), dir: V(...dir), dist: 16 }); g.userData.name = name; return g;
}
const pTop = panel('top', [W, L, 0.2], [0, 0, H / 2 - 0.1], [0, 0, 1]);
const pBot = panel('bottom', [W, L, 0.2], [0, 0, -H / 2 + 0.1], [0, 0, -1]);
const pXp = panel('+x', [0.2, L, H - 1.2], [W / 2 - 0.1, 0, 0], [1, 0, 0]);
const pXm = panel('-x', [0.2, L, H - 1.2], [-W / 2 + 0.1, 0, 0], [-1, 0, 0]);
const pYp = panel('+y', [W - 1.2, 0.2, H - 1.2], [0, L / 2 - 0.1, 0], [0, 1, 0]);
const pYm = panel('-y', [W - 1.2, 0.2, H - 1.2], [0, -L / 2 + 0.1, 0], [0, -1, 0]);
// rails (4) + end collars
for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const r = new THREE.Mesh(new THREE.BoxGeometry(0.85, L, 0.85), std(RAIL_C, { metalness: 0.7, roughness: 0.35 })); r.position.set(sx * (W / 2 - 0.425), 0, sz * (H / 2 - 0.425)); sat.add(r); reg('structure', r); }
// solar cells on top and +/-x panels
function cells(parent, nx, ny, w, h, step, pos, rot) {
  const g = new THREE.Group(); g.position.set(...pos); if (rot) g.rotation.set(...rot); parent.add(g);
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const c = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.06), std(0x16296b, { metalness: 0.4, roughness: 0.25 })); c.position.set((i - (nx - 1) / 2) * step[0], (j - (ny - 1) / 2) * step[1], 0); g.add(c); reg('solar', c); }
}
cells(pTop, 3, 5, 6.6, 6.6, [7.0, 7.1], [0, 0, 0.13], null);
cells(pXp, 2, 5, 3.6, 6.6, [0, 0], [0.13, 0, 0], [0, Math.PI / 2, 0]);
cells(pXm, 2, 5, 3.6, 6.6, [0, 0], [-0.13, 0, 0], [0, -Math.PI / 2, 0]);
// (the two 'cells' calls above for sides use step 0 -> re-lay properly)
pXp.children.slice(1).forEach((c) => { c.children.forEach((m, k) => { m.position.set(((k % 2) - 0.5) * 3.9, (Math.floor(k / 2) - 2) * 7.0, 0); }); });
pXm.children.slice(1).forEach((c) => { c.children.forEach((m, k) => { m.position.set(((k % 2) - 0.5) * 3.9, (Math.floor(k / 2) - 2) * 7.0, 0); }); });
// nadir window (camera aperture) + S-band patch (bottom panel)
const CAM_X = 5.7, CAM_Y = -9.0;
{ const ring = cyl(pBot, 'camera', 3.9, 0.3, 0x1a1c22, [CAM_X, CAM_Y, -0.25], 'z'); const lens = cyl(pBot, 'camera', 3.2, 0.12, 0x0c1a38, [CAM_X, CAM_Y, -0.42], 'z', { metalness: 0.9, roughness: 0.1 }); lens.material.emissive = new THREE.Color(0x0a1a44); lens.material.emissiveIntensity = 0.5;
  bx(pBot, 'sband', 4.2, 4.2, 0.25, 0xd8c070, [-CAM_X, 11.5, -0.2], { metalness: 0.8, roughness: 0.3 });
  cyl(pBot, 'gecko', 2.1, 0.3, 0x1a1c22, [-CAM_X, -13.0, -0.25], 'z'); const gl = cyl(pBot, 'gecko', 1.6, 0.12, 0x2a1a44, [-CAM_X, -13.0, -0.42], 'z', { metalness: 0.9, roughness: 0.1 }); gl.material.emissive = new THREE.Color(0x24104a); gl.material.emissiveIntensity = 0.5; }
// zenith: GNSS patch, sun sensors, LED beacon
bx(pTop, 'gnss', 2.8, 2.8, 0.3, 0x2c4a2f, [-6.0, 12.0, 0.3], { roughness: 0.6 });
const ledMeshes = []; for (let i = 0; i < 3; i++) { const l = cyl(pTop, 'led', 0.4, 0.3, 0xfff1c0, [6.0 + (i - 1) * 1.3, 12.5, 0.3], 'z', { emissive: 0xffe9a0, emissiveIntensity: 0.9 }); ledMeshes.push(l); }
for (const [p, pos] of [[pTop, [0.5, -14.5, 0.25]], [pTop, [8.5, 4.0, 0.25]]]) bx(p, 'sunsens', 1.5, 1.5, 0.3, 0x24282f, pos, { metalness: 0.5 });
bx(pXp, 'sunsens', 0.3, 1.5, 1.5, 0x24282f, [0.25, -12, 0], { metalness: 0.5 }); bx(pXm, 'sunsens', 0.3, 1.5, 1.5, 0x24282f, [-0.25, 12, 0], { metalness: 0.5 });
// star tracker baffle on the -y end plate (looking backwards)
{ const sg = new THREE.Group(); sg.position.set(-4.0, -0.3, 0); pYm.add(sg); const b = cyl(sg, 'startracker', 2.1, 4.2, 0x16181d, [0, -2.1, 0], 'y'); const cone = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.1, 1.6, 28, 1, true), std(0x0d0e12, { side: THREE.DoubleSide })); cone.position.set(0, -4.9, 0); sg.add(cone); reg('startracker', cone); }
// +y end plate: UHF whip (stowed/deployed) + MTM boom
const whip = new THREE.Group(); whip.position.set(-7.0, 0.1, 2.0); pYp.add(whip);
const whipM = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1, 8), std(0xe6e9f0, { metalness: 0.8 })); whipM.rotation.x = 0; whip.add(whipM); reg('uhf', whipM);
bx(pYp, 'uhf', 2.6, 0.6, 2.6, 0x2a2f3a, [-7.0, 0.35, 2.0]);
const boom = new THREE.Group(); boom.position.set(7.0, 0.1, -2.0); pYp.add(boom);
const boomM = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 1, 10), std(0x4a4f5c, { metalness: 0.5 })); boom.add(boomM); reg('mtm', boomM);
const boomHead = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.6, 1.6), std(0x1d6b3a)); boom.add(boomHead); reg('mtm', boomHead);
bx(pYp, 'mtm', 2.2, 0.6, 2.2, 0x2a2f3a, [7.0, 0.35, -2.0]);
cyl(pYp, 'thruster', 0.9, 0.5, 0x4a4f5c, [-1.0, 0.35, -1.0], 'y', { metalness: 0.7 }); cyl(pYp, 'thruster', 0.45, 1.4, 0xc9a24a, [-1.0, 1.0, -1.0], 'y', { metalness: 0.8 });   // I2T5 nozzle (illustrative)
function setDeploy(t) {            // t = 0 stowed, 1 deployed
  const wl = 4 + 13 * t, bl = 3 + 20 * t;
  whipM.scale.y = wl; whipM.position.y = wl / 2 + 0.5; boomM.scale.y = bl; boomM.position.y = bl / 2 + 0.5; boomHead.position.y = bl + 1.2;
}
setDeploy(0);

// ---- internals (two 1U-wide columns: electronics / Gecko / battery / thruster at x<0, Multiscape payload + wheels at x>0) — ILLUSTRATIVE LAYOUT
const COLX = -5.7;
function mv(g, ex) { sat.add(g); movers.push({ g, base: g.position.clone(), dir: V(0, 0, 0), dist: 0, ex }); return g; }
// main imager body (right column)
const camG = mv(new THREE.Group(), V(7, -6, 0)); camG.position.set(CAM_X, -9.0, 0); movers[movers.length - 1].base.copy(camG.position);
bx(camG, 'camera', 10.0, 17.0, 7.4, 0x20242e, [0, 0.0, 0.4], { metalness: 0.6 }); bx(camG, 'camera', 8.6, 14.0, 0.3, 0x3d4658, [0, 0, 4.3]);
cyl(camG, 'camera', 3.4, 3.2, 0x0b0c10, [0, 0, -3.0], 'z'); bx(camG, 'camera', 5.0, 4.0, 3.0, 0x0e1730, [0, 4.5, 0.4]);
// Gecko imager body (left column, front)
const gkG = mv(new THREE.Group(), V(-7, -7, 0)); gkG.position.set(COLX, -13.0, 0); movers[movers.length - 1].base.copy(gkG.position);
bx(gkG, 'gecko', 9.0, 7.0, 4.6, 0x2a2438, [0, 0, -0.9], { metalness: 0.5 }); cyl(gkG, 'gecko', 1.9, 3.0, 0x0b0c10, [0, 0, -3.1], 'z'); bx(gkG, 'gecko', 6.0, 3.0, 0.3, 0x3d3458, [0, 0, 1.6]);
// electronics boards (PC/104-style 9.0 x 9.6 cm), stacked along Y in the left column
const BOARDS = [['aocs', 0x1b6b4a, -8.4], ['gnss', 0x1b6b4a, -6.2], ['obc', 0x1d5a8a, -4.0], ['eps', 0x7a3a1b, -1.8], ['uhf', 0x1b6b4a, 0.4], ['sband', 0x3a2a6b, 2.6]];
BOARDS.forEach(([id, col, y], i) => { const g = mv(new THREE.Group(), V(0, (i - 2.5) * 3.2, 0)); g.position.set(COLX, y, 0); movers[movers.length - 1].base.copy(g.position);
  bx(g, id, 9.6, 0.16, 9.0, col, [0, 0, 0], { roughness: 0.7, metalness: 0.1 }); bx(g, id, 2.2, 0.5, 2.0, 0x15151a, [1.5, 0.3, 1.2]); bx(g, id, 1.6, 0.35, 1.2, 0x15151a, [-2.2, 0.25, -1.4]); bx(g, id, 4.6, 0.12, 0.3, 0xd9b44a, [0, 0.12, 4.2], { metalness: 0.8 }); });
// battery pack
{ const g = mv(new THREE.Group(), V(0, 4, 0)); g.position.set(COLX, 8.0, 0); movers[movers.length - 1].base.copy(g.position); bx(g, 'battery', 9.0, 7.0, 4.6, 0x2c3b5a, [0, 0, 0], { metalness: 0.3 }); for (let i = 0; i < 4; i++) cyl(g, 'battery', 0.9, 6.6, 0xb4b8c4, [(i - 1.5) * 2.1, 0, 0.9], 'y', { metalness: 0.7 }); }
// iodine tank of the I2T5 thruster (illustrative) near the +y end
{ const g = mv(new THREE.Group(), V(0, 6, 0)); g.position.set(COLX, 14.6, 0); movers[movers.length - 1].base.copy(g.position); cyl(g, 'thruster', 3.1, 6.0, 0x6a6f7e, [0, 0, 0], 'y', { metalness: 0.6 }); bx(g, 'thruster', 4.0, 1.6, 4.0, 0x2a2f3a, [4.2, 1.2, 0]); }
// reaction-wheel illustration (right column, +y end)
{ const g = mv(new THREE.Group(), V(0, 5, 0)); g.position.set(CAM_X, 11.0, 0); movers[movers.length - 1].base.copy(g.position);
  cyl(g, 'rw', 2.2, 2.2, 0x8d97a8, [-2.6, -2.0, -2.0], 'z', { metalness: 0.7 }); cyl(g, 'rw', 2.2, 2.2, 0x8d97a8, [2.6, 0, -1.0], 'x', { metalness: 0.7 }); cyl(g, 'rw', 2.2, 2.2, 0x8d97a8, [0, 3.2, 1.6], 'y', { metalness: 0.7 }); }

// ------------------------------------------------------------ dimension lines + scale references
const dimObjs = [];
function dimLine(a, b, text) {
  const g = new THREE.Group(); scene.add(g);
  g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), new THREE.LineBasicMaterial({ color: 0xffd34d })));
  const d = b.clone().sub(a).normalize(), n = V(0, 0, 1).cross(d).length() > 0.1 ? V(0, 0, 1).cross(d).normalize() : V(1, 0, 0);
  for (const p of [a, b]) g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([p.clone().addScaledVector(n, -0.8), p.clone().addScaledVector(n, 0.8)]), new THREE.LineBasicMaterial({ color: 0xffd34d })));
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: textTex(text, '#ffd34d', 384, 72, 34), depthTest: false, transparent: true })); s.scale.set(7.5, 1.4, 1); s.position.copy(a.clone().add(b).multiplyScalar(0.5)).add(V(0, 0, 1.6)); s.renderOrder = 20; g.add(s); dimObjs.push(g); return g;
}
dimLine(V(-W / 2, -L / 2 - 3.5, CZ - H / 2 - 3), V(W / 2, -L / 2 - 3.5, CZ - H / 2 - 3), '226.3 mm');
dimLine(V(W / 2 + 4, -L / 2, CZ - H / 2 - 3), V(W / 2 + 4, L / 2, CZ - H / 2 - 3), '366 mm');
dimLine(V(-W / 2 - 3.5, -L / 2 - 2, CZ - H / 2), V(-W / 2 - 3.5, -L / 2 - 2, CZ + H / 2), '100 mm');
// reference: A4 sheet + 30 cm ruler on the floor
const refG = new THREE.Group(); refG.position.z = CZ - H / 2 - 6; scene.add(refG);   // floating reference plane (A4 + ruler), off by default
{ const a4 = new THREE.Mesh(new THREE.PlaneGeometry(21, 29.7), new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 1 })); a4.position.set(-34, 8, 0.06); refG.add(a4);
  const t = new THREE.Sprite(new THREE.SpriteMaterial({ map: textTex('A4 · 21 × 29.7 cm', '#222', 320, 64, 30, 'rgba(255,255,255,.9)'), transparent: true })); t.scale.set(8, 1.6, 1); t.position.set(-34, 8, 1.2); refG.add(t);
  const rul = new THREE.Mesh(new THREE.BoxGeometry(30, 3, 0.2), std(0xe0b050, { roughness: 0.7, metalness: 0 })); rul.position.set(32, -22, 0.1); refG.add(rul);
  for (let i = 0; i <= 30; i++) { const tk = new THREE.Mesh(new THREE.BoxGeometry(0.06, i % 5 === 0 ? 1.6 : 0.9, 0.05), std(0x1a1a1a)); tk.position.set(32 - 15 + i, -22 + 1.5 - (i % 5 === 0 ? 0.8 : 0.45), 0.23); refG.add(tk); }
  for (const i of [0, 10, 20, 30]) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: textTex(String(i), '#222', 96, 64, 34, 'rgba(255,255,255,.85)'), transparent: true })); s.scale.set(1.8, 1.2, 1); s.position.set(32 - 15 + i, -22 - 0.2, 0.6); refG.add(s); }
  const rt = new THREE.Sprite(new THREE.SpriteMaterial({ map: textTex('ไม้บรรทัด 30 cm', '#222', 320, 64, 30, 'rgba(255,255,255,.9)'), transparent: true })); rt.scale.set(7, 1.4, 1); rt.position.set(32, -26, 0.8); refG.add(rt); }

// ------------------------------------------------------------ labels (leader lines)
const labels = [];
function addLabel(id, text, local, off, ev) {
  const col = { src: '#7fe8a8', est: '#ffc861', unk: '#b8c4d8' }[ev];
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: textTex(text, col, 480, 70, 32), depthTest: false, transparent: true })); s.userData.b = V(6.2, 0.9, 1); s.renderOrder = 15; s.userData.id = id;
  const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([V(0, 0, 0), V(0, 0, 0)]), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45 }));
  scene.add(s, l); labels.push({ s, l, local: V(...local), off: V(...off), id });
}
addLabel('camera', 'กล้อง Multiscape', [CAM_X, CAM_Y, -H / 2], [0, -4, -6], 'src'); addLabel('sband', 'S-band (TXS)', [-CAM_X, 11.5, -H / 2], [0, 4, -6], 'src');
addLabel('gnss', 'GNSS', [-6, 12, H / 2], [-5, 2, 6], 'src'); addLabel('led', 'LED beacon', [6, 12.5, H / 2], [5, 2, 6], 'src'); addLabel('solar', 'เซลล์แสงอาทิตย์', [0, 0, H / 2], [-14, 4, 5], 'est');
addLabel('startracker', 'Star tracker', [-4, -L / 2 - 3, 0], [-3, -6, 4], 'src'); addLabel('uhf', 'UHF/VHF (TRXVU)', [-7, L / 2 + 6, 2], [-6, 2, 5], 'src'); addLabel('mtm', 'MTM boom', [7, L / 2 + 4, -2], [6, 2, -5], 'src');
addLabel('sunsens', 'Sun sensor', [8.5, 4, H / 2], [7, 0, 5], 'src'); addLabel('gecko', 'SCS Gecko', [-CAM_X, -13, -H / 2], [-6, -2, -6], 'src'); addLabel('thruster', 'I2T5 thruster', [-1, L / 2 + 1.5, -1], [-6, 4, -4], 'src');

// ------------------------------------------------------------ selection
const sel = { id: null }; let filter = 'all'; let xrayUser = 0, xrayAuto = 0, exploded = 0;
const hl = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), new THREE.LineBasicMaterial({ color: 0xffe066 })); hl.visible = false; scene.add(hl);
const pickables = []; scene.traverse((o) => { if (o.isMesh && o.userData.part) pickables.push(o); });
const EVT = { src: ['✔ มีแหล่งยืนยัน', 'src'], est: ['~ ประมาณ', 'est'], unk: ['? ภาพประกอบ', 'unk'] };
function partBox(id) { const b = new THREE.Box3(); byId[id].meshes.forEach((m) => { m.updateWorldMatrix(true, false); b.expandByObject(m); }); return b; }
function flyTo(pos, target, dur = 0.9) { fly = { p0: camera.position.clone(), t0: controls.target.clone(), p1: pos, t1: target, a: performance.now(), dur: dur * 1000 }; }
let fly = null;
function selectPart(id, doFly = true) {
  sel.id = id; const d = byId[id]; xrayAuto = (d.where === 'int') ? 0.88 : 0;
  document.querySelectorAll('.dv').forEach((e) => e.classList.toggle('on', e.dataset.id === id));
  const si = $('selInfo'); si.hidden = false; si.textContent = d.name;
  const specs = d.specs.map(([k, v, s]) => `<tr><td>${k}</td><td>${v}${sref(s)}</td></tr>`).join('');
  $('detailBody').innerHTML = `<b>${d.ic} ${d.name}</b> <span class="evb ${d.ev}">${EVT[d.ev][0]}</span><div class="dim small" style="margin:4px 0 6px">${d.sub} · ${{ ext: 'ภายนอก', int: 'ภายใน', both: 'ภายนอก + ภายใน' }[d.where]}</div><p>${d.desc}</p><table class="pins spec">${specs}</table>${d.ev !== 'src' ? `<div class="warnBox">${d.ev === 'est' ? '~ ข้อมูลระดับระบบมีในแหล่งอ้างอิง แต่ตำแหน่ง/ขนาด/รุ่นเป็นการประมาณ' : '? ไม่มีข้อมูลสาธารณะ — ภาพประกอบเท่านั้น'}</div>` : ''}`;
  $('detailBody').querySelectorAll('a.sref').forEach((a) => a.addEventListener('click', () => { const li = $('s' + a.textContent.replace(/[\[\]]/g, '')); li && li.classList.add('hl'); setTimeout(() => li && li.classList.remove('hl'), 1800); }));
  if (doFly) { const b = partBox(id), c = b.getCenter(new THREE.Vector3()); flyTo(c.clone().add(V(...d.look).normalize().multiplyScalar(d.dist)), c); }
}
function clearSel() { sel.id = null; xrayAuto = 0; $('selInfo').hidden = true; document.querySelectorAll('.dv').forEach((e) => e.classList.remove('on')); $('detailBody').innerHTML = '<span class="dim">เลือกชิ้นส่วนจากรายการ หรือคลิกในโมเดล 3 มิติ</span>'; }
function buildList() {
  const items = PARTS.filter((p) => filter === 'all' || p.where === filter || p.where === 'both');
  $('partList').innerHTML = items.map((p) => `<div class="dv${sel.id === p.id ? ' on' : ''}" data-id="${p.id}"><span class="ic">${p.ic}</span><span class="nm">${p.name}<small>${p.sub}</small></span><span class="evb ${p.ev}" title="${EVT[p.ev][0]}">${p.ev === 'src' ? '✔' : p.ev === 'est' ? '~' : '?'}</span></div>`).join('');
  $('partList').querySelectorAll('.dv').forEach((e) => (e.onclick = () => selectPart(e.dataset.id)));
}
buildList();
document.querySelectorAll('#flt button').forEach((b) => (b.onclick = () => { filter = b.dataset.f; document.querySelectorAll('#flt button').forEach((x) => x.classList.toggle('on', x === b)); buildList(); }));

// views + options
const target0 = V(0, 0, CZ);
const VIEWS = { over: [V(46, -58, CZ + 34), target0], top: [V(0, -8, CZ + 78), target0], side: [V(80, 0, CZ + 4), target0] };
$('vOver').onclick = () => { clearSel(); flyTo(...[VIEWS.over[0].clone(), VIEWS.over[1].clone()]); };
$('vTop').onclick = () => flyTo(VIEWS.top[0].clone(), VIEWS.top[1].clone());
$('vNadir').onclick = () => flyTo(V(14, -52, 3.5), V(0, 0, CZ - 4));
$('vSide').onclick = () => flyTo(VIEWS.side[0].clone(), VIEWS.side[1].clone());
$('vClear').onclick = clearSel;
$('btnFs').onclick = () => { const w = $('viewWrap'); if (document.fullscreenElement) document.exitFullscreen(); else w.requestFullscreen && w.requestFullscreen(); };
$('sEx').oninput = (e) => { exploded = +e.target.value / 100; $('vEx').textContent = e.target.value + '%'; };
$('sXr').oninput = (e) => { xrayUser = +e.target.value / 100; $('vXr').textContent = e.target.value + '%'; };
const opt = { names: true, dims: true, ref: false, boom: false, led: true };
$('cNames').onchange = (e) => { opt.names = e.target.checked; }; $('cDims').onchange = (e) => { opt.dims = e.target.checked; }; $('cRef').onchange = (e) => { opt.ref = e.target.checked; };
$('cBoom').onchange = (e) => { opt.boom = e.target.checked; }; $('cLed').onchange = (e) => { opt.led = e.target.checked; };

const ray = new THREE.Raycaster(), mouse = new THREE.Vector2(); let down = null;
cv.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
cv.addEventListener('pointerup', (e) => {
  if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5 || performance.now() - down.t > 600) return;
  const r = cv.getBoundingClientRect(); mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(mouse, camera);
  const hit = ray.intersectObjects(pickables, false).find((h) => h.object.visible && (!h.object.material || h.object.material.opacity > 0.3)); if (hit) selectPart(hit.object.userData.part); else clearSel();
});
camera.position.copy(VIEWS.over[0]); controls.target.copy(VIEWS.over[1]); controls.update();

// ------------------------------------------------------------ loop
let last = performance.now(), deploy = 0, xr = 0, ex = 0;
function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.1); last = now;
  const w = cv.parentElement.clientWidth, h = cv.parentElement.clientHeight;
  if (cv.width !== Math.floor(w * renderer.getPixelRatio()) || cv.height !== Math.floor(h * renderer.getPixelRatio())) { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  if (fly) { const k = clamp((now - fly.a) / fly.dur, 0, 1), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; camera.position.lerpVectors(fly.p0, fly.p1, e); controls.target.lerpVectors(fly.t0, fly.t1, e); if (k >= 1) fly = null; }
  deploy += ((opt.boom ? 1 : 0) - deploy) * Math.min(1, dt * 3); setDeploy(deploy);
  ex += (exploded - ex) * Math.min(1, dt * 6); xr += (Math.max(xrayUser, xrayAuto) - xr) * Math.min(1, dt * 6);
  for (const m of movers) { m.g.position.copy(m.base).addScaledVector(m.dir, m.dist * ex); if (m.ex) m.g.position.addScaledVector(m.ex, ex); }
  for (const m of panelMats) { m.opacity = 1 - xr * 0.93; m.depthWrite = xr < 0.5; }
  // part highlight (pulse) via emissive + outline box
  for (const p of PARTS) { const on = sel.id === p.id, k = 0.4 + 0.25 * Math.sin(now / 220);
    for (const m of p.meshes) { const mt = m.material; if (!mt || !mt.emissive) continue; if (m.userData.em0 === undefined) { m.userData.em0 = mt.emissiveIntensity; m.userData.emc = mt.emissive.getHex(); if (!m.userData.emc) mt.emissive.setHex(0xffc040); }
      if (m.userData.emc) { if (on) { mt.emissive.setHex(0xffc040); mt.emissiveIntensity = k; } else { mt.emissive.setHex(m.userData.emc); mt.emissiveIntensity = m.userData.em0; } } else mt.emissiveIntensity = on ? k : 0; } }
  if (sel.id) { const b = partBox(sel.id); hl.visible = true; hl.position.copy(b.getCenter(new THREE.Vector3())); hl.scale.copy(b.getSize(new THREE.Vector3()).addScalar(0.4)); } else hl.visible = false;
  // labels
  const lf = clamp(camera.position.distanceTo(controls.target) / 70, 0.3, 1.1);
  for (const L of labels) { const wp = L.local.clone(); sat.localToWorld(wp); const q = wp.clone().add(L.off); L.s.position.copy(q); L.s.scale.set(L.s.userData.b.x * lf, L.s.userData.b.y * lf, 1); L.s.visible = opt.names; L.l.visible = opt.names; L.l.geometry.setFromPoints([wp, q]); }
  dimObjs.forEach((g) => { g.visible = opt.dims && !sel.id; }); refG.visible = opt.ref;
  const on = opt.led && Math.sin(now / 160) > 0; ledMeshes.forEach((m) => { m.material.emissiveIntensity = on ? 1.4 : 0.05; });
  controls.update(); renderer.render(scene, camera); requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
window.__napa = { PARTS, selectPart, camera, controls, sat, movers };
