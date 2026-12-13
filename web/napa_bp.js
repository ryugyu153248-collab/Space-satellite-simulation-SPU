// Blueprint page for NAPA-3 / NAPA-4 (body data-napa = "3" | "4"): rotatable blueprint-style model on its display stand
// + a drawing sheet (front / side / top / stand elevation) with dimensions and a parts table.
// All sizes are model units scaled by an ASSUMED body width (default 100 mm) — concept drawing, not a manufacturing drawing.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { buildNapa, buildStand, toBlueprint, BP, VARIANTS } from './napa_model.js';

const $ = (id) => document.getElementById(id);
fetch('version.json', { cache: 'no-store' }).then((r) => r.json()).then((v) => { $('ver').textContent = `v${v.version} · รอบที่ ${v.build} · ${String(v.sha || '').slice(0, 7)}`; }).catch(() => { $('ver').textContent = 'v?'; });

const key = document.body.dataset.napa === '4' ? 4 : 3, cfg = VARIANTS[key], NAME = cfg.name;
const W = 2, D = 2, H = cfg.H, L = cfg.panelL, PW = cfg.panelW;
const SPAN = W + 2 * (0.24 + L + 0.07 + L), TOP = H + 0.23, RING = 2 * (0.72 + 0.075);

// ---------------------------------------------------------------- interactive 3D blueprint with stand
const wrap = $('viewWrap'), cv = $('view3d');
const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
const scene = new THREE.Scene(); scene.background = new THREE.Color(BP.bg);
const grid = new THREE.GridHelper(24, 48, BP.grid1, BP.grid2); scene.add(grid);
const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 400);
const controls = new OrbitControls(camera, cv); controls.enableDamping = true; controls.minDistance = 4; controls.maxDistance = 50;
const clean = (o) => { o.labels.removeFromParent(); o.glow.removeFromParent(); return o; };   // keep only real geometry for the drawing
const sat = clean(buildNapa(cfg)); sat.setDeploy(0);
const stand = buildStand(sat, NAME); const display = stand.group; scene.add(display);
toBlueprint(display);
const HOME = { pos: new THREE.Vector3(10.5, H * 0.6 + 3.4, 13.5), tgt: new THREE.Vector3(0, H * 0.38, 0) };
const home = () => { camera.position.copy(HOME.pos); controls.target.copy(HOME.tgt); controls.update(); };
home();
const st = { spin: false, goal: 0, dep: 0 };
$('optSpin').addEventListener('change', (e) => { st.spin = e.target.checked; });
$('optDeploy').addEventListener('change', (e) => { st.goal = e.target.checked ? 1 : 0; });
$('optGrid').addEventListener('change', (e) => { grid.visible = e.target.checked; });
$('btnReset').addEventListener('click', () => { display.rotation.y = 0; home(); });
$('btnFs').addEventListener('click', () => { if (document.fullscreenElement) document.exitFullscreen(); else wrap.requestFullscreen?.(); });
function resize() { const w = Math.max(100, wrap.clientWidth), h = Math.max(100, wrap.clientHeight); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
new ResizeObserver(resize).observe(wrap); resize();
let last = performance.now();
renderer.setAnimationLoop((t) => {
  const dt = Math.min(0.05, (t - last) / 1000); last = t;
  if (Math.abs(st.dep - st.goal) > 0.001) { st.dep += (st.goal - st.dep) * Math.min(1, dt * 3.2); sat.setDeploy(st.dep); }
  if (st.spin) display.rotation.y += dt * 0.3;
  controls.update(); renderer.render(scene, camera);
});

// ---------------------------------------------------------------- drawing sheet (orthographic, rendered once, dimensions painted on top)
const VW = 560, VH = 420, DPR = 2;
const off = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); off.setPixelRatio(1); off.setSize(VW * DPR, VH * DPR, false);
const sheetSat = clean(buildNapa(cfg)); sheetSat.setDeploy(1); const satScene = new THREE.Scene(); satScene.background = new THREE.Color(BP.bg); satScene.add(toBlueprint(sheetSat.group));
const standSat = clean(buildNapa(cfg)); standSat.setDeploy(0); const standObj = buildStand(standSat, NAME); const standScene = new THREE.Scene(); standScene.background = new THREE.Color(BP.bg); standScene.add(toBlueprint(standObj.group));
standScene.updateMatrixWorld(true);
const standBox = new THREE.Box3().setFromObject(standObj.group);

// views: right/up are the camera's screen axes in world space (third-angle style: top view has +z pointing down)
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const views = [
  { id: 'vFront', title: 'ด้านหน้า (FRONT)', scene: satScene, dir: V(0, 0, 1), right: V(1, 0, 0), up: V(0, 1, 0), box: new THREE.Box3(V(-SPAN / 2, -H / 2, -D / 2), V(SPAN / 2, TOP - H / 2, D / 2)),
    dims: (mm) => [['H', -W / 2, W / 2, -H / 2, 18, mm(W)], ['H', -SPAN / 2, SPAN / 2, -H / 2, 42, mm(SPAN)], ['V', -H / 2, H / 2, SPAN / 2, 24, mm(H)], ['V', -H / 2, TOP - H / 2, SPAN / 2, 50, mm(TOP)]] },
  { id: 'vSide', title: 'ด้านข้าง (SIDE)', scene: satScene, dir: V(1, 0, 0), right: V(0, 0, -1), up: V(0, 1, 0), box: new THREE.Box3(V(-W / 2, -H / 2, -D / 2), V(W / 2, TOP - H / 2, D / 2 + 0.5)),
    dims: (mm) => [['H', -D / 2, D / 2, -H / 2, 24, mm(D)], ['V', -H / 2, H / 2, D / 2 + 0.5, 24, mm(H)], ['V', -H / 2, TOP - H / 2, D / 2 + 0.5, 50, mm(TOP)]] },
  { id: 'vTop', title: 'ด้านบน (TOP)', scene: satScene, dir: V(0, 1, 0), right: V(1, 0, 0), up: V(0, 0, -1), box: new THREE.Box3(V(-SPAN / 2, 0, -D / 2), V(SPAN / 2, 0, D / 2)),
    dims: (mm) => [['H', -SPAN / 2, SPAN / 2, -D / 2, 24, mm(SPAN)], ['H', -W / 2, W / 2, -D / 2, 0, null], ['V', -D / 2, D / 2, SPAN / 2, 26, mm(D)], ['R', 0, 0, 0, RING / 2, 'Ø' + '{ring}']] },
  { id: 'vStand', title: 'ฐานตั้ง + ตัวโมเดล (STAND, FRONT)', scene: standScene, dir: V(0, 0, 1), right: V(1, 0, 0), up: V(0, 1, 0), box: standBox,
    dims: (mm) => [['H', -stand.m.bw / 2, stand.m.bw / 2, 0, 20, mm(stand.m.bw)], ['V', 0, standBox.max.y, -stand.m.bw / 2, -26, mm(standBox.max.y)], ['V', 0, stand.m.bt, stand.m.bw / 2, 22, mm(stand.m.bt)]] },
];
const cache = {};
function mapper(v) {                                         // world(u,v) -> pixel; also gives the ortho camera
  const c = v.box.getCenter(new THREE.Vector3()), s = v.box.getSize(new THREE.Vector3());
  const eu = Math.abs(s.x * v.right.x) + Math.abs(s.y * v.right.y) + Math.abs(s.z * v.right.z), ev = Math.abs(s.x * v.up.x) + Math.abs(s.y * v.up.y) + Math.abs(s.z * v.up.z);
  const k = Math.min((VW - 150) / eu, (VH - 150) / ev), cu = c.dot(v.right), cv2 = c.dot(v.up);
  return { k, cu, cv: cv2, c, px: (u, w) => [VW / 2 + (u - cu) * k, VH / 2 + 8 - (w - cv2) * k] };
}
for (const v of views) {
  v.m = mapper(v);
  const cam = new THREE.OrthographicCamera(-VW / 2 / v.m.k, VW / 2 / v.m.k, VH / 2 / v.m.k, -VH / 2 / v.m.k, 0.1, 200);
  cam.up.copy(v.up); cam.position.copy(v.m.c).addScaledVector(v.dir, 60); cam.lookAt(v.m.c); cam.translateY(8 / v.m.k); cam.updateProjectionMatrix();
  off.render(v.scene, cam);
  const b = document.createElement('canvas'); b.width = VW * DPR; b.height = VH * DPR; b.getContext('2d').drawImage(off.domElement, 0, 0); cache[v.id] = b;
}

function arrow(g, x, y, dx, dy) { g.beginPath(); g.moveTo(x, y); g.lineTo(x - dx * 9 + dy * 3.5, y - dy * 9 - dx * 3.5); g.lineTo(x - dx * 9 - dy * 3.5, y - dy * 9 + dx * 3.5); g.closePath(); g.fill(); }
function label(g, txt, x, y, rot) {
  g.save(); g.translate(x, y); if (rot) g.rotate(-Math.PI / 2); g.font = "12px 'Segoe UI',Consolas,monospace"; const w = g.measureText(txt).width + 8;
  g.fillStyle = '#0d3c8f'; g.fillRect(-w / 2, -8, w, 16); g.fillStyle = '#ffd27a'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 0, 1); g.restore();
}
function paint() {
  const wmm = Math.max(10, +$('optWidth').value || 100), u2mm = wmm / W, mm = (u) => `${Math.round(u * u2mm * 10) / 10} mm`;
  for (const v of views) {
    const cvs = $(v.id); cvs.width = VW * DPR; cvs.height = VH * DPR; const g = cvs.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(cache[v.id], 0, 0); g.scale(DPR, DPR);
    g.strokeStyle = 'rgba(220,235,255,.9)'; g.lineWidth = 1.5; g.strokeRect(6, 6, VW - 12, VH - 12);
    g.fillStyle = '#dcebff'; g.font = "bold 13px 'Segoe UI','Noto Sans Thai',sans-serif"; g.textAlign = 'left'; g.fillText(`${NAME} · ${v.title}`, 16, 26);
    g.font = "11px 'Segoe UI',monospace"; g.fillStyle = 'rgba(220,235,255,.75)'; g.fillText(`1 px = ${(u2mm / v.m.k).toFixed(2)} mm (โดยประมาณ)`, 16, VH - 14);
    g.strokeStyle = g.fillStyle = '#ffd27a'; g.lineWidth = 1;
    for (const d of v.dims(mm)) {
      const [t, a, b, ref, o, txt] = d;
      if (t === 'R') { if (v.id === 'vTop') { const [cx, cy] = v.m.px(0, 0), r = ref * 0 + o * v.m.k; g.strokeStyle = '#ffd27a'; g.setLineDash([4, 3]); g.beginPath(); g.moveTo(cx - r, cy); g.lineTo(cx + r, cy); g.stroke(); g.setLineDash([]); label(g, 'Ø' + mm(o * 2), cx, cy - 12); } continue; }
      if (txt == null) continue;
      if (t === 'H') { const [x1, y1] = v.m.px(a, ref), [x2] = v.m.px(b, ref), yy = y1 + o; if (o) { g.beginPath(); g.moveTo(x1, y1 + 3); g.lineTo(x1, yy + 5); g.moveTo(x2, y1 + 3); g.lineTo(x2, yy + 5); g.stroke(); }
        g.beginPath(); g.moveTo(x1, yy); g.lineTo(x2, yy); g.stroke(); arrow(g, x1, yy, -1, 0); arrow(g, x2, yy, 1, 0); label(g, txt, (x1 + x2) / 2, yy - 0.01); }
      else { const [x1, y1] = v.m.px(ref, a), [, y2] = v.m.px(ref, b), xx = x1 + o; if (o) { g.beginPath(); g.moveTo(x1 + Math.sign(o) * 3, y1); g.lineTo(xx + Math.sign(o) * 5, y1); g.moveTo(x1 + Math.sign(o) * 3, y2); g.lineTo(xx + Math.sign(o) * 5, y2); g.stroke(); }
        g.beginPath(); g.moveTo(xx, y1); g.lineTo(xx, y2); g.stroke(); arrow(g, xx, y1, 0, 1); arrow(g, xx, y2, 0, -1); label(g, txt, xx, (y1 + y2) / 2, true); }
    }
  }
  // parts table
  const rows = [
    ['ตัวถัง (กว้าง × ลึก × สูง)', `${mm(W)} × ${mm(D)} × ${mm(H)}`, '1'],
    ['ความสูงรวมวงแหวนด้านบน', mm(TOP), '1'],
    ['วงแหวนด้านบน (เส้นผ่านศูนย์กลางนอก)', 'Ø ' + mm(RING), '1'],
    ['แผ่นโซลาร์เซลล์ (ยาว × กว้าง)', `${mm(L)} × ${mm(PW)}`, '4'],
    ['ความกว้างรวมเมื่อกางแผงโซลาร์', mm(SPAN), '—'],
    ['กล่องเซนเซอร์เล็ก', `${mm(0.42)} ลูกบาศก์`, '1'],
    ['แผงสี่เหลี่ยมสีเทา', `${mm(0.34)} × ${mm(0.34)}`, '4'],
    ['ช่องกลม (เส้นผ่านศูนย์กลางนอก)', 'Ø ' + mm(0.23), '3'],
    ['ฐานตั้ง (กว้าง × ลึก × หนา)', `${mm(stand.m.bw)} × ${mm(stand.m.bd)} × ${mm(stand.m.bt)}`, '1'],
    ['แป้นชื่อ (กว้าง × ลึก × หนา)', `${mm(stand.m.plate.w)} × ${mm(stand.m.plate.d)} × ${mm(stand.m.plate.h)}`, '1'],
    ['ความสูงรวมบนฐาน', mm(standBox.max.y), '—'],
  ];
  $('partsBody').innerHTML = rows.map((r) => `<tr><td>${r[0]}</td><td class="num">${r[1]}</td><td class="num">${r[2]}</td></tr>`).join('');
  $('tbScale').textContent = `ความกว้างตัวถัง = ${wmm} มม. (ค่าสมมติ)`;
}
$('optWidth').addEventListener('input', paint); paint();
$('btnPrint').addEventListener('click', () => window.print());
window.__bp = { views, cache, display };
