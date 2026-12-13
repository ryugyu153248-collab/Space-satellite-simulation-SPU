// Viewer shared by napa3.html and napa4.html (body data-napa = "3" | "4").
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { buildNapa, makeEnv, makeBackdrop } from './napa_model.js';

const $ = (id) => document.getElementById(id);
fetch('version.json', { cache: 'no-store' }).then((r) => r.json()).then((v) => { $('ver').textContent = `v${v.version} · รอบที่ ${v.build} · ${String(v.sha || '').slice(0, 7)}`; }).catch(() => { $('ver').textContent = 'v?'; });

const VARIANTS = {
  3: { name: 'NAPA-3', ref: 'ภาพที่ 1', H: 4.0, ring: 'spokes', cube: { face: '+z', u: 0.45 }, patches: '+x', ports: { face: '+z', at: [[-0.55, 0.55], [0, 0.55], [0.55, 0.55]] }, panelL: 1.6, panelW: 1.7,
    notes: ['ตัวถังสูงยาว สัดส่วนกว้าง : ลึก : สูง ≈ 1 : 1 : 2', 'วงแหวนด้านบนมีซี่ 3 ก้าน และดุมกลางสีเงิน', 'กล่องเซนเซอร์เล็กยื่นออกจากผนังใกล้ขอบบน', 'แผงสี่เหลี่ยมสีเทา 4 แผ่นเรียงในแนวนอนที่ช่องล่าง พร้อมแสงฟ้าด้านล่าง', 'ช่องกลม 3 ช่องบนผนังด้านหน้า', 'แผงโซลาร์เซลล์ 2 ข้าง ข้างละ 2 แผ่น'] },
  4: { name: 'NAPA-4', ref: 'ภาพที่ 2', H: 3.3, ring: 'disc', cube: { face: '+z', u: -0.45 }, patches: '+x', ports: { face: '+x', at: [[0.82, 1.05], [0.82, 1.5], [0.82, 1.95]] }, panelL: 1.5, panelW: 1.7,
    notes: ['ตัวถังเตี้ยกว่า NAPA-3 สัดส่วนกว้าง : ลึก : สูง ≈ 1 : 1 : 1.65', 'วงแหวนด้านบนเป็นจานเรียบมีร่องวงกลมซ้อน (ไม่มีซี่)', 'กล่องเซนเซอร์เล็กอยู่ฝั่งซ้ายใกล้ขอบบน', 'แผงสี่เหลี่ยมสีเทา 4 แผ่นที่ช่องล่างของผนังขวา', 'ช่องกลมเรียงแนวตั้งที่ขอบผนังขวา', 'แผงโซลาร์เซลล์ 2 ข้าง ข้างละ 2 แผ่น'] },
};
const key = document.body.dataset.napa === '4' ? 4 : 3, cfg = VARIANTS[key];
$('badge').textContent = `${cfg.name} · 3D MODEL`;
$('notes').innerHTML = cfg.notes.map((t) => `<li>${t}</li>`).join('');
$('ref').textContent = `สร้างตาม${cfg.ref} (ภาพอ้างอิงที่ให้มา)`;

const wrap = $('viewWrap'), cv = $('view3d');
const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x02040a);
scene.environment = makeEnv(renderer); scene.environmentIntensity = 0.75;
scene.add(makeBackdrop());
const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 1000);
const controls = new OrbitControls(camera, cv); controls.enableDamping = true; controls.minDistance = 4; controls.maxDistance = 40; controls.target.set(0, 0, 0);
const sun = new THREE.DirectionalLight(0xfff2e0, 2.6); sun.position.set(-9, 12, 7); scene.add(sun);
const rim = new THREE.DirectionalLight(0x5f8bff, 1.1); rim.position.set(8, -3, -9); scene.add(rim);
scene.add(new THREE.HemisphereLight(0x8fb4ff, 0x10172b, 0.5));

const sat = buildNapa(cfg); scene.add(sat.group);
const HOME = { pos: new THREE.Vector3(5.6, cfg.H * 0.5 + 1.6, 7.6), tgt: new THREE.Vector3(0, 0, 0) };
function home() { camera.position.copy(HOME.pos); controls.target.copy(HOME.tgt); controls.update(); }
home();

const st = { deploy: 1, goal: 1, spin: true };
$('optSpin').addEventListener('change', (e) => { st.spin = e.target.checked; });
$('optDeploy').addEventListener('input', (e) => { st.goal = st.deploy = +e.target.value; sat.setDeploy(st.deploy); });
$('btnFold').addEventListener('click', () => { st.goal = st.goal > 0.5 ? 0 : 1; $('optDeploy').value = st.goal; $('btnFold').textContent = st.goal > 0.5 ? 'พับแผงโซลาร์' : 'กางแผงโซลาร์'; });
$('optGlow').addEventListener('change', (e) => { sat.glow.visible = e.target.checked; });
$('optLabels').addEventListener('change', (e) => { sat.labels.visible = e.target.checked; });
$('btnReset').addEventListener('click', () => { sat.group.rotation.y = 0; home(); });
$('btnTop').addEventListener('click', () => { camera.position.set(0.01, cfg.H + 7, 0.01); controls.target.set(0, 0, 0); controls.update(); });
$('btnSide').addEventListener('click', () => { camera.position.set(0.01, 0, 11); controls.target.set(0, 0, 0); controls.update(); });
$('btnFs').addEventListener('click', () => { if (document.fullscreenElement) document.exitFullscreen(); else wrap.requestFullscreen?.(); });

function resize() { const w = Math.max(100, wrap.clientWidth), h = Math.max(100, wrap.clientHeight); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
new ResizeObserver(resize).observe(wrap); resize();

let last = performance.now();
renderer.setAnimationLoop((t) => {
  const dt = Math.min(0.05, (t - last) / 1000); last = t;
  if (Math.abs(st.deploy - st.goal) > 0.001) { st.deploy += (st.goal - st.deploy) * Math.min(1, dt * 3.2); sat.setDeploy(st.deploy); $('optDeploy').value = st.deploy; }
  if (st.spin) sat.group.rotation.y += dt * 0.25;
  controls.update(); renderer.render(scene, camera);
});
window.__napa = { sat, camera, controls, st, renderer };   // for headless checks
