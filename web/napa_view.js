// Viewer shared by napa3.html and napa4.html (body data-napa = "3" | "4"). ?size=A (30x30x60 cm) | B (20x20x30 cm)
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { buildNapa, buildStand, makeEnv, makeBackdrop, VARIANTS, SIZES, sized } from './napa_model.js';
import { buildRefs, visibleBox, frameBox } from './napa_scale.js';

const $ = (id) => document.getElementById(id);
fetch('version.json', { cache: 'no-store' }).then((r) => r.json()).then((v) => { $('ver').textContent = `v${v.version} · รอบที่ ${v.build} · ${String(v.sha || '').slice(0, 7)}`; }).catch(() => { $('ver').textContent = 'v?'; });

const key = document.body.dataset.napa === '4' ? 4 : 3;
const q = new URLSearchParams(location.search), sizeKey = SIZES[q.get('size')] ? q.get('size') : 'A';
const cfg = sized(VARIANTS[key], sizeKey), cm = cfg.cm, env = cfg.env, f1 = (v) => (Math.round(v * 10) / 10);
$('badge').textContent = `${cfg.name} · 3D MODEL · รวมฐาน ${env.w}×${env.d}×${env.h} cm`;
$('notes').innerHTML = [`ขนาดรวมฐาน ${env.w} × ${env.d} × ${env.h} ซม. (กว้าง × ลึก × สูง) ตัวถัง ${f1(cm.w)} × ${f1(cm.d)} × ${f1(cm.h)} ซม.`, ...cfg.notes.slice(1)].map((t) => `<li>${t}</li>`).join('');
$('ref').textContent = `สร้างตาม${cfg.ref} (ภาพอ้างอิงที่ให้มา)`;
$('optSize').value = sizeKey;
$('optSize').addEventListener('change', (e) => { const u = new URL(location.href); u.searchParams.set('size', e.target.value); location.href = u.toString(); });

const wrap = $('viewWrap'), cv = $('view3d');
const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x02040a);
scene.environment = makeEnv(renderer); scene.environmentIntensity = 0.75;
scene.add(makeBackdrop());
const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 1000);
const controls = new OrbitControls(camera, cv); controls.enableDamping = true;
const sun = new THREE.DirectionalLight(0xfff2e0, 2.6); sun.position.set(-9, 12, 7); scene.add(sun);
const rim = new THREE.DirectionalLight(0x5f8bff, 1.1); rim.position.set(8, -3, -9); scene.add(rim);
scene.add(new THREE.HemisphereLight(0x8fb4ff, 0x10172b, 0.5));

// the model, optionally standing on its display stand; the whole display group spins
const sat = buildNapa(cfg), stand = buildStand(sat, cfg.name, cfg.stand), display = stand.group; scene.add(display);
const refs = buildRefs({ unitCm: cfg.unitCm, mode: 'color', rulerCm: env.h, half: [cfg.stand.side / 2, cfg.stand.side / 2] }); scene.add(refs.group);

const DIR0 = new THREE.Vector3(0.55, 0.32, 0.78);
function content() { const b = visibleBox(display); for (const n of ['ruler', 'a4', 'bottle', 'person']) if (refs.items[n].visible) b.union(visibleBox(refs.items[n])); return b; }
function frame(dir) { frameBox(camera, controls, content(), dir || camera.position.clone().sub(controls.target)); }
function setStand(on) {
  for (const p of stand.parts) p.visible = on;
  if (on) { sat.group.position.copy(stand.pose.pos); sat.group.rotation.copy(stand.pose.rot); } else { sat.group.position.set(0, 0, 0); sat.group.rotation.set(0, 0, 0); }
  sat.group.updateMatrixWorld(true);
  refs.group.position.y = on ? 0 : -cfg.H / 2;                // floor under the base, or under the floating model
}
const bind = (id, fn) => { const el = $(id); el.addEventListener('change', () => fn(el.checked)); fn(el.checked); };
bind('optStand', (v) => { setStand(v); if (renderer.info) frame(); });
for (const [id, n] of [['optRuler', 'ruler'], ['optA4', 'a4'], ['optBottle', 'bottle'], ['optPerson', 'person'], ['optFloor', 'floor']]) bind(id, (v) => { refs.setVisible(n, v); frame(); });
bind('optGlow', (v) => { sat.glow.visible = v; });
bind('optLabels', (v) => { sat.labels.visible = v; });
const st = { deploy: 1, goal: 1, spin: true };
bind('optSpin', (v) => { st.spin = v; });
$('optDeploy').addEventListener('input', (e) => { st.goal = st.deploy = +e.target.value; sat.setDeploy(st.deploy); });
$('btnFold').addEventListener('click', () => { st.goal = st.goal > 0.5 ? 0 : 1; $('optDeploy').value = st.goal; $('btnFold').textContent = st.goal > 0.5 ? 'พับแผงโซลาร์' : 'กางแผงโซลาร์'; });
$('btnReset').addEventListener('click', () => { display.rotation.y = 0; frame(DIR0); });
$('btnTop').addEventListener('click', () => frame(new THREE.Vector3(0.001, 1, 0.001)));
$('btnSide').addEventListener('click', () => frame(new THREE.Vector3(0.001, 0.05, 1)));
$('btnFs').addEventListener('click', () => { if (document.fullscreenElement) document.exitFullscreen(); else wrap.requestFullscreen?.(); });

function resize() { const w = Math.max(100, wrap.clientWidth), h = Math.max(100, wrap.clientHeight); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
new ResizeObserver(resize).observe(wrap); resize(); frame(DIR0);

let last = performance.now();
renderer.setAnimationLoop((t) => {
  const dt = Math.min(0.05, (t - last) / 1000); last = t;
  if (Math.abs(st.deploy - st.goal) > 0.001) { st.deploy += (st.goal - st.deploy) * Math.min(1, dt * 3.2); sat.setDeploy(st.deploy); $('optDeploy').value = st.deploy; }
  if (st.spin) display.rotation.y += dt * 0.25;
  controls.update(); renderer.render(scene, camera);
});
window.__napa = { sat, camera, controls, st, renderer, refs, display };   // for headless checks
