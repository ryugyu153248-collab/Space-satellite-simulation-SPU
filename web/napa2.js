// NAPA-2 (RTAF-SAT 2) - real-size 6U CubeSat model with external + internal subsystems.
// EVERY part carries an evidence level:  src = confirmed by a public source, est = estimated/typical, unk = illustrative (no public data).
// Public sources only give the subsystem list + a few numbers; internal LAYOUT is not public -> shown as illustration.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const $ = (id) => document.getElementById(id);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
fetch('version.json', { cache: 'no-store' }).then((r) => r.json()).then((v) => { $('ver').textContent = `v${v.version} · รอบที่ ${v.build} · ${String(v.sha || '').slice(0, 7)}`; $('ver').title = `${v.message || ''}\nbuild ${v.date || ''}`; }).catch(() => { $('ver').textContent = 'v?'; });

// ------------------------------------------------------------ sources (numbers are shown as [n] links)
const SRC = [
  ['ISISPACE — NAPA-2 project page', 'https://www.isispace.nl/project/napa-2_rtaf/'],
  ['NAPA-2 turn-key mission (11th Nanosatellite Symposium, ITU)', 'https://nanosat11th.itu.edu.tr/assets/papers/NAPA-2.pdf'],
  ['Leijtens et al., "High-Resolution Operational Earth Observation from a 6U Small Satellite" (SSC22-P1-15)', 'https://digitalcommons.usu.edu/cgi/viewcontent.cgi?article=5407&context=smallsat'],
  ['Nanosats Database — NAPA-2', 'https://nanosats.eu/sat/napa-2'],
  ['SatNOGS DB — NAPA-2 (48963)', 'https://db.satnogs.org/satellite/48963'],
  ['KeepTrack — NAPA-2', 'https://keeptrack.space/satellite/48963'],
  ['Orbital Radar — NAPA-2', 'https://orbitalradar.com/satellite/48963'],
  ['SatCatalog — Simera Sense MultiScape100 CIS', 'https://www.satcatalog.com/component/multiscape100-cis/'],
  ['Simera Sense presentation, ESA Φ-week 2018 (100-series imagers)', 'https://phiweek2018.esa.int/agenda/files/presentation320.pdf'],
  ['Shephard Media — Thailand launches second military satellite', 'https://www.shephardmedia.com/news/digital-battlespace/thailand-launches-second-military-satellite/'],
  ['Janes — SpaceX launches RTAF second Earth-observation satellite', 'https://www.janes.com/defence-news/news-detail/spacex-launches-royal-thai-air-forces-second-earth-observation-satellite'],
  ['CubeSat Design Specification (6U nominal 100 × 226.3 × 366 mm) — มาตรฐานทั่วไป', 'https://www.cubesat.org/cubesatinfo'],
];
const sref = (ns) => (ns || []).map((n) => `<a class="sref" href="${SRC[n - 1][1]}" target="_blank" rel="noopener" title="${SRC[n - 1][0]}">[${n}]</a>`).join('');
$('srcList').innerHTML = SRC.map(([t, u], i) => `<li id="s${i + 1}"><a href="${u}" target="_blank" rel="noopener">${t}</a></li>`).join('');

// ------------------------------------------------------------ facts (left)
const FACTS = [
  ['ผู้ใช้งาน', 'Royal Thai Air Force (RTAF) · ประเทศไทย', [4, 11]], ['ผู้สร้าง', 'ISISPACE (เนเธอร์แลนด์) · ภาพถ่าย/ซอฟต์แวร์ร่วมกับ Pinkmatter', [1, 4]],
  ['ประเภท', '6U CubeSat · ดาวเทียมสำรวจโลก (EO)', [1, 4]], ['มวล', '≈ 10 kg (KeepTrack; ต้นทางไม่ระบุหน่วย)', [6]],
  ['เปิดตัว', '30 มิ.ย. 2021 · Falcon 9 (Transporter-2) · CCSFS LC-40', [4, 7]], ['วงโคจร', 'SSO ≈ 550 km · LTAN 14:30 (บทความ) · เอียง ≈ 97.5° (519×540 km จากฐานข้อมูลวงโคจร)', [2, 3, 5]],
  ['ภารกิจ', 'ภาพหลายช่วงคลื่น 7 แบนด์ · GSD ≈ 5 m', [1, 10]], ['TT&C', 'UHF · 401.124 MHz BPSK 1k2 (SatNOGS) · 9.6 kbps', [2, 5]],
  ['ดาวน์ลิงก์ข้อมูล', 'S-band (ISISPACE TXS)', [2]], ['การควบคุมท่าทาง', '3 แกน ชี้ nadir · ความแม่นยำ < 0.1° · เสถียร < 0.05°', [1, 3]],
];
$('facts').innerHTML = FACTS.map(([k, v, s]) => `<tr><td>${k}</td><td>${v}${sref(s)}</td></tr>`).join('');
$('statusBox').innerHTML = '<b>สถานะ:</b> SatNOGS / Orbital Radar / KeepTrack ระบุว่า <b>กลับเข้าชั้นบรรยากาศ (decay) 5 ก.ค. 2026</b> ' + sref([5, 6, 7]) + ' · บางรายการยังแสดงว่า operational (น่าจะข้อมูลเก่า) — ยังไม่ยืนยันกับทางการ';
$('statusBox').style.cssText = 'border-color:#3a4a62;background:#101b2e;color:#c0cad8';

// ------------------------------------------------------------ geometry constants (cm)
const W = 22.63, L = 36.6, H = 10.0;                       // 6U: X = 226.3 mm, Y = 366 mm (length), Z = 100 mm (nadir/zenith axis)
$('sizeTbl').innerHTML = `<tr><td>กว้าง (X)</td><td>226.3 mm (2U)${sref([12])}</td></tr><tr><td>ยาว (Y)</td><td>366 mm (3U)${sref([12])}</td></tr><tr><td>หนา (Z)</td><td>100 mm (1U)${sref([12])}</td></tr><tr><td>มวล</td><td>≈ 10 kg${sref([6])}</td></tr><tr><td>มาตราส่วน</td><td>1 หน่วยฉาก = 1 cm (ขนาดจริง 1:1)</td></tr>`;

// ------------------------------------------------------------ scene
const cv = $('view3d');
const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0a1020);
const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 600); camera.up.set(0, 0, 1);
const controls = new OrbitControls(camera, cv); controls.enableDamping = true; controls.minDistance = 8; controls.maxDistance = 220;
scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x2a3350, 1.05));
const key = new THREE.DirectionalLight(0xffffff, 1.25); key.position.set(-40, -50, 70); scene.add(key);
const rim = new THREE.DirectionalLight(0x6fa8ff, 0.5); rim.position.set(50, 40, 10); scene.add(rim);
const std = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.5, metalness: 0.2, ...o });
const CZ = 16;                                                // satellite centre height above the reference floor
const floor = new THREE.Mesh(new THREE.PlaneGeometry(160, 120), new THREE.MeshStandardMaterial({ color: 0x151d33, roughness: 1 })); floor.position.z = 0; scene.add(floor);
const grid = new THREE.GridHelper(160, 160, 0x2a3a62, 0x1b2745); grid.rotation.x = Math.PI / 2; grid.position.z = 0.03; scene.add(grid);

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

// definitions: ev = src | est | unk ; where = ext | int | both
def({ id: 'structure', ic: '🧱', name: 'โครงสร้าง 6U + แผ่นผนัง', where: 'ext', ev: 'src', sub: 'อลูมิเนียม · 100 × 226.3 × 366 mm',
  desc: 'โครงและแผ่นผนังของ CubeSat ขนาด 6U ขนาดภายนอกเป็นไปตามมาตรฐาน CubeSat ส่วนวัสดุ/รายละเอียดโครงภายในของ NAPA-2 ไม่เปิดเผย',
  specs: [['Form factor', '6U', [1, 4]], ['ขนาดภายนอก (มาตรฐาน)', '100 × 226.3 × 366 mm', [12]], ['มวลรวม', '≈ 10 kg (ไม่ระบุหน่วยในต้นทาง)', [6]], ['ผู้สร้าง', 'ISISPACE', [1, 4]]], look: [0.8, -1, 0.7], dist: 62 });
def({ id: 'solar', ic: '☀️', name: 'เซลล์แสงอาทิตย์', where: 'ext', ev: 'est', sub: 'ระบบไฟ: เซลล์แสงอาทิตย์ + แบตเตอรี่',
  desc: 'แหล่งข้อมูลระบุเพียงว่าใช้เซลล์แสงอาทิตย์และแบตเตอรี่ ไม่ระบุจำนวน/ตำแหน่งแผง จึงแสดงเป็นเซลล์ติดผิวตัวด้านบนและด้านข้างแบบทั่วไป (ภาพประกอบ)',
  specs: [['ระบบไฟ', 'Solar cells + batteries', [6]], ['จำนวน/ตำแหน่งแผง', 'ไม่เปิดเผย — ภาพประกอบ', []]], look: [0.4, -1, 1.3], dist: 58 });
def({ id: 'camera', ic: '📷', name: 'กล้อง MultiScape100 CIS', where: 'both', ev: 'src', sub: 'Simera Sense · 7 แบนด์ VNIR · GSD ≈ 5 m',
  desc: 'เพย์โหลดหลัก: กล้องแบบ line-scan หลายช่วงคลื่น 7 แบนด์ ชี้ลงโลก (nadir) ทำภาพเมื่อดาวเทียมเคลื่อนที่ โดยระบบควบคุมท่าทางช่วยชดเชยการเคลื่อนที่ (FMC) และ TDI ตำแหน่ง/ขนาดจริงในตัวดาวเทียมไม่เปิดเผย — แสดงช่องรับแสงที่หน้า nadir และตัวกล้องภายในเป็นภาพประกอบ',
  specs: [['ชนิด', '7-band multispectral line-scan imager', [1, 3]], ['GSD', '≈ 5 m', [1, 10]], ['พื้นที่ต่อภาพ', '"19 km²" ตามข่าว (ESA slide ตระกูล 100: swath 19 km @500 km, 21 km @550 km — ไม่ยืนยันว่าตรงรุ่น)', [10, 9]], ['เซนเซอร์', 'Global-shutter CMOS + ฟิลเตอร์ VNIR · TDI สูงสุด 32 stage', [8]], ['มวล / กำลัง', '1.2 kg · เฉลี่ย 5.8 W (ข้อมูลผลิตภัณฑ์)', [8]], ['การควบคุมท่าทางที่รองรับ', 'FMC maneuvers · เสถียรสำหรับ long-line-scan', [1]]], look: [0.3, -1, -0.9], dist: 40 });
def({ id: 'startracker', ic: '⭐', name: 'Star tracker', where: 'ext', ev: 'src', sub: 'ชุด AOCS ของ ISISPACE',
  desc: 'อยู่ในชุด AOCS สมรรถนะสูงของ ISISPACE ใช้หาท่าทางจากดาว (ตำแหน่งติดตั้งจริงไม่ระบุ — วางที่ปลายด้านท้ายเป็นภาพประกอบ)',
  specs: [['ชุด AOCS', 'High-performance bundle: star tracker + fine sun sensors + deployable MTM', [3]], ['ความรู้ท่าทาง', 'ดีกว่า 0.03°', [1, 3]], ['ตำแหน่ง', 'ภาพประกอบ', []]], look: [-0.5, -1, 0.3], dist: 34 });
def({ id: 'sunsens', ic: '🔆', name: 'Fine sun sensors', where: 'ext', ev: 'src', sub: 'ชุด AOCS ของ ISISPACE',
  desc: 'เซนเซอร์ดวงอาทิตย์ละเอียด ใช้ร่วมกับ star tracker และ magnetometer (จำนวน/ตำแหน่งจริงไม่ระบุ — วางที่ผิวบนและด้านข้างเป็นภาพประกอบ)',
  specs: [['ชุด AOCS', 'Fine sun sensors', [3]], ['จำนวน/ตำแหน่ง', 'ภาพประกอบ', []]], look: [0.5, -1, 1.0], dist: 36 });
def({ id: 'mtm', ic: '🧲', name: 'Magnetometer (MTM) แบบกางได้', where: 'ext', ev: 'src', sub: 'บูมกางได้ในชุด AOCS',
  desc: 'บูมวัดสนามแม่เหล็กแบบกางได้ (deployable MTM) เพื่อลดการรบกวนจากตัวดาวเทียม ความยาวบูมจริงไม่ระบุ — แสดงตัวอย่าง (กางได้ในแผงควบคุม)',
  specs: [['ชนิด', 'Deployable MTM (ชุด AOCS ISISPACE)', [3]], ['ความยาวบูม', 'ไม่ระบุ — ภาพประกอบ', []]], look: [0.9, -0.8, 0.5], dist: 52 });
def({ id: 'gnss', ic: '🛰️', name: 'GNSS receiver + เสาอากาศ', where: 'both', ev: 'src', sub: 'ตำแหน่ง ≈ 2 m',
  desc: 'รับสัญญาณ GNSS เพื่อหาตำแหน่งและเวลา (เสาอากาศ patch ด้านบน และบอร์ดรับสัญญาณภายใน — ตำแหน่งเป็นภาพประกอบ)',
  specs: [['ความแม่นยำตำแหน่ง', '≈ 2 m', [1]], ['เสาอากาศ/บอร์ด', 'ตำแหน่งภาพประกอบ', []]], look: [0.3, -1, 1.1], dist: 36 });
def({ id: 'uhf', ic: '📻', name: 'TRXVU (UHF/VHF TT&C) + เสาอากาศ', where: 'both', ev: 'src', sub: '401.124 MHz BPSK 1k2',
  desc: 'วิทยุสื่อสารควบคุมและเทเลเมทรี (TT&C) ของ ISISPACE (TRXVU) ใช้ลิงก์ UHF ตามฐานข้อมูล SatNOGS ส่วนชนิดเสาอากาศ/การกางไม่ระบุ — แสดงเสาแบบ monopole เป็นภาพประกอบ',
  specs: [['ตัวรับส่ง', 'ISISPACE TRXVU', [2]], ['อัตราข้อมูล TT&C', '9.6 kbps', [2]], ['ดาวน์ลิงก์เทเลเมทรี', '401.124 MHz · BPSK 1200 baud', [5]], ['รายการอื่นใน SatNOGS', '401.5 MHz FM (ชุมชน)', [5]], ['เสาอากาศ', 'ภาพประกอบ', []]], look: [0.6, 1, 0.5], dist: 44 });
def({ id: 'sband', ic: '📡', name: 'ISISPACE TXS S-band + เสาอากาศ', where: 'both', ev: 'src', sub: 'ดาวน์ลิงก์ข้อมูลภาพ',
  desc: 'ตัวส่ง S-band ความเร็วสูง (TXS) สำหรับส่งข้อมูลภาพลงสถานีรับ — เสาอากาศ patch ที่หน้า nadir เป็นภาพประกอบ',
  specs: [['ตัวส่ง', 'ISISPACE high-speed S-band transmitter (TXS)', [2]], ['อัตราข้อมูล', 'มีรายงาน ≈ 4.3 Mbps (ยังไม่ยืนยันกับต้นฉบับ)', [2]], ['เสาอากาศ', 'ภาพประกอบ (patch ทั่วไป)', []]], look: [0.3, -1, -0.9], dist: 36 });
def({ id: 'led', ic: '💡', name: 'Optical LED beacon', where: 'ext', ev: 'src', sub: 'เพย์โหลดเสริม (NAPA-1 ไม่มี)',
  desc: 'ไฟ LED ออปติคอลสำหรับให้สังเกต/ติดตามจากภาคพื้นดิน (ใช้ช่วงทดสอบและ commissioning) ตำแหน่งจริงไม่ระบุ — แสดงที่หน้าบนเป็นภาพประกอบ',
  specs: [['ชนิด', 'LED optical beacon', [4, 2]], ['ตำแหน่ง', 'ภาพประกอบ', []]], look: [0.3, -1, 1.1], dist: 36 });
def({ id: 'obc', ic: '🧠', name: 'On-board computer (OBC)', where: 'int', ev: 'est', sub: 'ISISPACE · รุ่นไม่ระบุ',
  desc: 'คอมพิวเตอร์บนดาวเทียมสำหรับสั่งงานและจัดการข้อมูล ผู้ผลิตแพลตฟอร์มคือ ISISPACE แต่รุ่น/สเปกของ NAPA-2 ไม่ระบุ — แสดงเป็นบอร์ดมาตรฐาน CubeSat (ภาพประกอบ)',
  specs: [['รุ่น', 'ไม่ระบุ', []]], look: [-0.7, -0.6, 0.5], dist: 46 });
def({ id: 'eps', ic: '⚡', name: 'EPS (ระบบจ่ายไฟ)', where: 'int', ev: 'est', sub: 'เซลล์แสงอาทิตย์ + แบตเตอรี่',
  desc: 'จัดการไฟจากเซลล์แสงอาทิตย์ ชาร์จแบตเตอรี่ และจ่ายไฟให้ทุกระบบ (รุ่นไม่ระบุ — บอร์ดมาตรฐานเป็นภาพประกอบ)',
  specs: [['ระบบไฟ', 'Solar cells + batteries', [6]], ['รุ่น/แรงดัน', 'ไม่ระบุ', []]], look: [-0.7, -0.6, 0.5], dist: 46 });
def({ id: 'battery', ic: '🔋', name: 'แบตเตอรี่', where: 'int', ev: 'est', sub: 'ชนิด/ความจุไม่ระบุ',
  desc: 'ชุดแบตเตอรี่เก็บพลังงานช่วงอยู่ในเงาโลก (ชนิดและความจุไม่ระบุ — กล่องแทนเป็นภาพประกอบ)',
  specs: [['ชนิด/ความจุ', 'ไม่ระบุ', []]], look: [-0.7, -0.6, 0.5], dist: 46 });
def({ id: 'aocs', ic: '🎯', name: 'บอร์ด AOCS (ISISPACE)', where: 'int', ev: 'src', sub: 'ท่าทาง 3 แกน ชี้ nadir',
  desc: 'ระบบควบคุมท่าทางและวงโคจรที่ ISISPACE ออกแบบใหม่สำหรับภารกิจนี้ รองรับการชี้ nadir ของกล้อง การชดเชยการเคลื่อนที่ (FMC) และ TDI สูง',
  specs: [['ท่าทาง', '3-axis nadir pointing', [3]], ['ความแม่นยำ / เสถียร', '< 0.1° / < 0.05°', [1]], ['ความรู้ท่าทาง', '< 0.03°', [1, 3]], ['ตำแหน่ง (GNSS)', '≈ 2 m', [1]]], look: [-0.7, -0.6, 0.5], dist: 46 });
def({ id: 'rw', ic: '🌀', name: 'Actuators (reaction wheels / magnetorquers?)', where: 'int', ev: 'unk', sub: 'ชนิดไม่ระบุในแหล่งข้อมูล',
  desc: 'ระบบ 3 แกนต้องมีตัวขับท่าทาง แต่แหล่งข้อมูลที่พบไม่ระบุชนิด/จำนวน/ตำแหน่ง — แสดงเป็นล้อโมเมนตัมตัวอย่างเพื่อภาพประกอบเท่านั้น ไม่ควรถือเป็นข้อมูลจริง',
  specs: [['ชนิด/จำนวน', 'ไม่ระบุ', []]], look: [0.5, 0.4, 0.6], dist: 46 });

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
  bx(pBot, 'sband', 4.2, 4.2, 0.25, 0xd8c070, [-CAM_X, 11.5, -0.2], { metalness: 0.8, roughness: 0.3 }); }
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
function setDeploy(t) {            // t = 0 stowed, 1 deployed
  const wl = 4 + 13 * t, bl = 3 + 20 * t;
  whipM.scale.y = wl; whipM.position.y = wl / 2 + 0.5; boomM.scale.y = bl; boomM.position.y = bl / 2 + 0.5; boomHead.position.y = bl + 1.2;
}
setDeploy(0);

// ---- internals (two 1U-wide columns: electronics stack at x<0, camera/payload at x>0)
function item(id, mover = true) { const g = new THREE.Group(); sat.add(g); if (mover) movers.push({ g, base: g.position.clone(), dir: V(0, 0, 0), dist: 0, ex: V(0, 0, 0) }); return g; }
const COLX = -5.7;
// camera body (right column)
const camG = new THREE.Group(); camG.position.set(CAM_X, -9.0, 0); sat.add(camG); movers.push({ g: camG, base: camG.position.clone(), dir: V(0, 0, 0), dist: 0, ex: V(7, -6, 0) });
bx(camG, 'camera', 10.0, 17.0, 7.4, 0x20242e, [0, -0.0, 0.4], { metalness: 0.6 }); bx(camG, 'camera', 8.6, 14.0, 0.3, 0x3d4658, [0, 0, 4.3]);
cyl(camG, 'camera', 3.4, 3.2, 0x0b0c10, [0, 0, -3.0], 'z'); bx(camG, 'camera', 5.0, 4.0, 3.0, 0x0e1730, [0, 4.5, 0.4]);
// electronics boards (PC/104-style 9.0 x 9.6 cm), stacked along Y in the left column
const BOARDS = [['aocs', 0x1b6b4a, -15.2], ['gnss', 0x1b6b4a, -12.8], ['obc', 0x1d5a8a, -10.4], ['eps', 0x7a3a1b, -8.0], ['uhf', 0x1b6b4a, -5.6], ['sband', 0x3a2a6b, -3.2]];
BOARDS.forEach(([id, col, y], i) => { const g = new THREE.Group(); g.position.set(COLX, y, 0); sat.add(g); movers.push({ g, base: g.position.clone(), dir: V(0, 0, 0), dist: 0, ex: V(0, (i - 2.5) * 3.2, 0) });
  bx(g, id, 9.6, 0.16, 9.0, col, [0, 0, 0], { roughness: 0.7, metalness: 0.1 }); bx(g, id, 2.2, 0.5, 2.0, 0x15151a, [1.5, 0.3, 1.2]); bx(g, id, 1.6, 0.35, 1.2, 0x15151a, [-2.2, 0.25, -1.4]); bx(g, id, 4.6, 0.12, 0.3, 0xd9b44a, [0, 0.12, 4.2], { metalness: 0.8 }); });
// battery pack + reaction-wheel illustration
{ const g = new THREE.Group(); g.position.set(COLX, 3.2, 0); sat.add(g); movers.push({ g, base: g.position.clone(), dir: V(0, 0, 0), dist: 0, ex: V(0, 4, 0) }); bx(g, 'battery', 9.0, 8.0, 4.6, 0x2c3b5a, [0, 0, 0], { metalness: 0.3 }); for (let i = 0; i < 4; i++) cyl(g, 'battery', 0.9, 7.6, 0xb4b8c4, [(i - 1.5) * 2.1, 0, 0.9], 'y', { metalness: 0.7 }); }
{ const g = new THREE.Group(); g.position.set(0, 12.2, 0); sat.add(g); movers.push({ g, base: g.position.clone(), dir: V(0, 0, 0), dist: 0, ex: V(0, 5, 0) });
  cyl(g, 'rw', 2.4, 2.4, 0x8d97a8, [COLX, 0, -1.8], 'z', { metalness: 0.7 }); cyl(g, 'rw', 2.4, 2.4, 0x8d97a8, [COLX + 5.2, 0.0, 1.5], 'x', { metalness: 0.7 }); cyl(g, 'rw', 2.4, 2.4, 0x8d97a8, [COLX + 11.4, 0, 0], 'y', { metalness: 0.7 }); }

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
const refG = new THREE.Group(); scene.add(refG);
{ const a4 = new THREE.Mesh(new THREE.PlaneGeometry(21, 29.7), new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 1 })); a4.position.set(-34, 8, 0.06); refG.add(a4);
  const t = new THREE.Sprite(new THREE.SpriteMaterial({ map: textTex('A4 · 21 × 29.7 cm', '#222', 320, 64, 30, 'rgba(255,255,255,.9)'), transparent: true })); t.scale.set(8, 1.6, 1); t.position.set(-34, 8, 1.2); refG.add(t);
  const rul = new THREE.Mesh(new THREE.BoxGeometry(30, 3, 0.2), std(0xe0b050, { roughness: 0.7, metalness: 0 })); rul.position.set(32, -22, 0.1); refG.add(rul);
  for (let i = 0; i <= 30; i++) { const tk = new THREE.Mesh(new THREE.BoxGeometry(0.06, i % 5 === 0 ? 1.6 : 0.9, 0.05), std(0x1a1a1a)); tk.position.set(32 - 15 + i, -22 + 1.5 - (i % 5 === 0 ? 0.8 : 0.45), 0.23); refG.add(tk); }
  for (const i of [0, 10, 20, 30]) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: textTex(String(i), '#222', 96, 64, 34, 'rgba(255,255,255,.85)'), transparent: true })); s.scale.set(1.8, 1.2, 1); s.position.set(32 - 15 + i, -22 - 0.2, 0.6); refG.add(s); }
  const rt = new THREE.Sprite(new THREE.SpriteMaterial({ map: textTex('ไม้บรรทัด 30 cm', '#222', 320, 64, 30, 'rgba(255,255,255,.9)'), transparent: true })); rt.scale.set(7, 1.4, 1); rt.position.set(32, -26, 0.8); refG.add(rt); }
// cradle under the satellite
for (const y of [-12, 12]) { const c = new THREE.Mesh(new THREE.BoxGeometry(W + 2, 3.0, CZ - H / 2 - 0.2), std(0x2a3350, { roughness: 0.9 })); c.position.set(0, y, (CZ - H / 2) / 2 - 0.1); scene.add(c); }

// ------------------------------------------------------------ labels (leader lines)
const labels = [];
function addLabel(id, text, local, off, ev) {
  const col = { src: '#7fe8a8', est: '#ffc861', unk: '#b8c4d8' }[ev];
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: textTex(text, col, 480, 70, 32), depthTest: false, transparent: true })); s.userData.b = V(6.2, 0.9, 1); s.renderOrder = 15; s.userData.id = id;
  const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([V(0, 0, 0), V(0, 0, 0)]), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45 }));
  scene.add(s, l); labels.push({ s, l, local: V(...local), off: V(...off), id });
}
addLabel('camera', 'กล้อง MultiScape100', [CAM_X, CAM_Y, -H / 2], [0, -4, -6], 'src'); addLabel('sband', 'S-band (TXS)', [-CAM_X, 11.5, -H / 2], [0, 4, -6], 'src');
addLabel('gnss', 'GNSS', [-6, 12, H / 2], [-5, 2, 6], 'src'); addLabel('led', 'LED beacon', [6, 12.5, H / 2], [5, 2, 6], 'src'); addLabel('solar', 'เซลล์แสงอาทิตย์', [0, 0, H / 2], [-14, 4, 5], 'est');
addLabel('startracker', 'Star tracker', [-4, -L / 2 - 3, 0], [-3, -6, 4], 'src'); addLabel('uhf', 'UHF/VHF (TRXVU)', [-7, L / 2 + 6, 2], [-6, 2, 5], 'src'); addLabel('mtm', 'MTM boom', [7, L / 2 + 4, -2], [6, 2, -5], 'src');
addLabel('sunsens', 'Sun sensor', [8.5, 4, H / 2], [7, 0, 5], 'src');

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
const opt = { names: true, dims: true, ref: true, boom: false, led: true };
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
