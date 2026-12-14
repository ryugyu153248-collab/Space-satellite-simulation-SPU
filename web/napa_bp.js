// Blueprint page for NAPA-3 / NAPA-4 (body data-napa = "3" | "4"): rotatable blueprint-style model on its display stand
// + a drawing sheet (front / side / top / stand elevation) with dimensions and a parts table.
// All sizes are model units scaled by an ASSUMED body width (default 100 mm) — concept drawing, not a manufacturing drawing.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { buildNapa, buildStand, toBlueprint, BP, VARIANTS, SIZES, sized, makeEnv } from './napa_model.js';
import { buildRefs, visibleBox, frameBox } from './napa_scale.js';

const $ = (id) => document.getElementById(id);
// data-style="color": same drawing sheet, but the model keeps its real colours on a paper-coloured sheet (white-ish, prints with little ink)
const COLOR = document.body.dataset.style === 'color'; document.body.classList.toggle('colorbp', COLOR);
const PAL = COLOR
  ? { bg: '#f3efe4', view3d: 0xe6ebf2, grid1: 0x9aa6b8, grid2: 0xc3ccd9, frame: '#1d2a44', title: '#1d2a44', text: '#1d2a44', sub: '#5b6577', dim: '#c0392b', head: '#dcd5c2', line: '#8a8577' }
  : { bg: '#0d3c8f', view3d: BP.bg, grid1: BP.grid1, grid2: BP.grid2, frame: '#dcebff', title: '#dcebff', text: '#dcebff', sub: '#a9c3ee', dim: '#ffd27a', head: '#12479f', line: '#5b86d6' };
const lights = (sc) => { const k = new THREE.DirectionalLight(0xfff4e6, 2.4); k.position.set(-8, 12, 9); const f = new THREE.DirectionalLight(0xbcd0ff, 0.9); f.position.set(9, 3, 7); const b = new THREE.DirectionalLight(0xffffff, 0.8); b.position.set(2, 6, -9); sc.add(k, f, b, new THREE.HemisphereLight(0xdfe8ff, 0x8a8f9c, 0.7)); };
fetch('version.json', { cache: 'no-store' }).then((r) => r.json()).then((v) => { $('ver').textContent = `v${v.version} · รอบที่ ${v.build} · ${String(v.sha || '').slice(0, 7)}`; }).catch(() => { $('ver').textContent = 'v?'; });

const key = document.body.dataset.napa === '4' ? 4 : 3, sizeKey = SIZES[new URLSearchParams(location.search).get('size')] ? new URLSearchParams(location.search).get('size') : 'A', cfg = sized(VARIANTS[key], sizeKey), NAME = cfg.name, CM = cfg.cm, ENV = cfg.env;
$('optSize').value = sizeKey;
$('optSize').addEventListener('change', (e) => { const u = new URL(location.href); u.searchParams.set('size', e.target.value); location.href = u.toString(); });
const W = 2, D = 2, H = cfg.H, L = cfg.panelL, PW = cfg.panelW;
const SPAN = W + 2 * (0.24 + L + 0.07 + L), TOP = H + 0.23, RING = 2 * (0.72 + 0.075);

// ---------------------------------------------------------------- interactive 3D blueprint with stand
const wrap = $('viewWrap'), cv = $('view3d');
const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
const scene = new THREE.Scene(); scene.background = new THREE.Color(PAL.view3d);
if (COLOR) { scene.environment = makeEnv(renderer); scene.environmentIntensity = 1.0; lights(scene); }
const grid = new THREE.GridHelper(24, 48, PAL.grid1, PAL.grid2); scene.add(grid);
const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 400);
const controls = new OrbitControls(camera, cv); controls.enableDamping = true; controls.minDistance = 4; controls.maxDistance = 50;
const clean = (o) => { o.labels.removeFromParent(); o.glow.removeFromParent(); return o; };   // keep only real geometry for the drawing
const sat = clean(buildNapa(cfg)); sat.setDeploy(0);
const stand = buildStand(sat, NAME, cfg.stand); const display = stand.group; scene.add(display);
if (!COLOR) toBlueprint(display);
const refs = buildRefs({ unitCm: cfg.unitCm, mode: COLOR ? 'color' : 'bp', rulerCm: ENV.h, floor: false, half: [cfg.stand.side / 2, cfg.stand.side / 2] }); scene.add(refs.group);
for (const n of ['ruler', 'a4', 'bottle', 'person']) refs.setVisible(n, false);
const HOME = { pos: new THREE.Vector3(10.5, H * 0.6 + 3.4, 13.5), tgt: new THREE.Vector3(0, H * 0.38, 0) };
const home = () => { camera.position.copy(HOME.pos); controls.target.copy(HOME.tgt); controls.update(); };
home();
function refit() {                                          // zoom out to include the comparison objects that are switched on
  const names = ['ruler', 'a4', 'bottle', 'person'].filter((n) => refs.items[n].visible);
  if (!names.length) { home(); return; }
  const b = visibleBox(display); for (const n of names) b.union(visibleBox(refs.items[n]));
  frameBox(camera, controls, b, camera.position.clone().sub(controls.target));
}
for (const [id, n] of [['optRuler', 'ruler'], ['optA4', 'a4'], ['optBottle', 'bottle'], ['optPerson', 'person']]) $(id).addEventListener('change', (e) => { refs.setVisible(n, e.target.checked); refit(); });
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
const envOff = COLOR ? makeEnv(off) : null, dress = (sc) => { sc.background = new THREE.Color(PAL.bg); if (COLOR) { sc.environment = envOff; sc.environmentIntensity = 1.0; lights(sc); } return sc; };
const sheetSat = clean(buildNapa(cfg)); sheetSat.setDeploy(1); const satScene = dress(new THREE.Scene()); satScene.add(COLOR ? sheetSat.group : toBlueprint(sheetSat.group));
const standSat = clean(buildNapa(cfg)); standSat.setDeploy(0); const standObj = buildStand(standSat, NAME, cfg.stand); const standScene = dress(new THREE.Scene()); standScene.add(COLOR ? standObj.group : toBlueprint(standObj.group));
standScene.updateMatrixWorld(true);
const standBox = new THREE.Box3().setFromObject(standObj.group);

// views: right/up are the camera's screen axes in world space (third-angle style: top view has +z pointing down)
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const views = [
  { id: 'vFront', title: 'ด้านหน้า (FRONT)', scene: satScene, dir: V(0, 0, 1), right: V(1, 0, 0), up: V(0, 1, 0), box: new THREE.Box3(V(-SPAN / 2, -H / 2, -D / 2), V(SPAN / 2, TOP - H / 2, D / 2)),
    dims: (mm) => [['H', -W / 2, W / 2, -H / 2, 24, mm(W)], ['H', -SPAN / 2, SPAN / 2, -H / 2, 54, mm(SPAN)], ['V', -H / 2, H / 2, SPAN / 2, 30, mm(H)], ['V', -H / 2, TOP - H / 2, SPAN / 2, 62, mm(TOP)]] },
  { id: 'vSide', title: 'ด้านข้าง (SIDE)', scene: satScene, dir: V(1, 0, 0), right: V(0, 0, -1), up: V(0, 1, 0), box: new THREE.Box3(V(-W / 2, -H / 2, -D / 2), V(W / 2, TOP - H / 2, D / 2 + 0.5)),
    dims: (mm) => [['H', -D / 2, D / 2, -H / 2, 30, mm(D)], ['V', -H / 2, H / 2, D / 2 + 0.5, 30, mm(H)], ['V', -H / 2, TOP - H / 2, D / 2 + 0.5, 62, mm(TOP)]] },
  { id: 'vTop', title: 'ด้านบน (TOP)', scene: satScene, dir: V(0, 1, 0), right: V(1, 0, 0), up: V(0, 0, -1), box: new THREE.Box3(V(-SPAN / 2, 0, -D / 2), V(SPAN / 2, 0, D / 2)),
    dims: (mm) => [['H', -SPAN / 2, SPAN / 2, -D / 2, 30, mm(SPAN)], ['H', -W / 2, W / 2, -D / 2, 0, null], ['V', -D / 2, D / 2, SPAN / 2, 34, mm(D)], ['R', 0, 0, 0, RING / 2, 'Ø' + '{ring}']] },
  { id: 'vStand', title: 'ฐานตั้ง + ตัวโมเดล (STAND, FRONT)', scene: standScene, dir: V(0, 0, 1), right: V(1, 0, 0), up: V(0, 1, 0), box: standBox,
    dims: (mm) => [['H', -stand.m.bw / 2, stand.m.bw / 2, 0, 26, mm(stand.m.bw)], ['V', 0, standBox.max.y, -stand.m.bw / 2, -34, mm(standBox.max.y)], ['V', 0, stand.m.bt, stand.m.bw / 2, 30, mm(stand.m.bt)]] },
];
const cache = {}, sheetState = { rows: [], wmm: 100 };
function mapper(v) {                                         // world(u,v) -> pixel; also gives the ortho camera
  const c = v.box.getCenter(new THREE.Vector3()), s = v.box.getSize(new THREE.Vector3());
  const eu = Math.abs(s.x * v.right.x) + Math.abs(s.y * v.right.y) + Math.abs(s.z * v.right.z), ev = Math.abs(s.x * v.up.x) + Math.abs(s.y * v.up.y) + Math.abs(s.z * v.up.z);
  const k = Math.min((VW - 190) / eu, (VH - 180) / ev), cu = c.dot(v.right), cv2 = c.dot(v.up);
  return { k, cu, cv: cv2, c, px: (u, w) => [VW / 2 + (u - cu) * k, VH / 2 + 8 - (w - cv2) * k] };
}
for (const v of views) {
  v.m = mapper(v);
  const cam = new THREE.OrthographicCamera(-VW / 2 / v.m.k, VW / 2 / v.m.k, VH / 2 / v.m.k, -VH / 2 / v.m.k, 0.1, 200);
  cam.up.copy(v.up); cam.position.copy(v.m.c).addScaledVector(v.dir, 60); cam.lookAt(v.m.c); cam.translateY(8 / v.m.k); cam.updateProjectionMatrix();
  off.render(v.scene, cam);
  const b = document.createElement('canvas'); b.width = VW * DPR; b.height = VH * DPR; b.getContext('2d').drawImage(off.domElement, 0, 0); cache[v.id] = b;
}

function arrow(g, x, y, dx, dy) { g.beginPath(); g.moveTo(x, y); g.lineTo(x - dx * 12 + dy * 4.5, y - dy * 12 - dx * 4.5); g.lineTo(x - dx * 12 - dy * 4.5, y - dy * 12 + dx * 4.5); g.closePath(); g.fill(); }
function label(g, txt, x, y, rot) {
  g.save(); g.translate(x, y); if (rot) g.rotate(-Math.PI / 2); g.font = "bold 18px 'Segoe UI',Consolas,monospace"; const w = g.measureText(txt).width + 12;
  g.fillStyle = PAL.bg; g.fillRect(-w / 2, -12, w, 24); g.fillStyle = PAL.dim; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 0, 1); g.restore();
}
function paint() {
  const wmm = CM.w * 10, u2mm = wmm / W, n = (u) => { const v = u * u2mm; return v >= 20 ? Math.round(v / 5) * 5 : Math.round(v); }, mm = (u) => `${n(u)} mm`;   // round numbers: nearest 5 mm (nearest 1 mm below 20 mm)
  for (const v of views) {
    const cvs = $(v.id); cvs.width = VW * DPR; cvs.height = VH * DPR; const g = cvs.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(cache[v.id], 0, 0); g.scale(DPR, DPR);
    g.strokeStyle = PAL.frame; g.lineWidth = 1.5; g.strokeRect(6, 6, VW - 12, VH - 12);
    g.fillStyle = PAL.title; g.font = "bold 20px 'Segoe UI','Noto Sans Thai',sans-serif"; g.textAlign = 'left'; g.fillText(`${NAME} · ${v.title}`, 16, 32);
    g.font = "15px 'Segoe UI',monospace"; g.fillStyle = PAL.sub; g.fillText(`1 px = ${(u2mm / v.m.k).toFixed(2)} mm (โดยประมาณ)`, 16, VH - 16);
    g.strokeStyle = g.fillStyle = PAL.dim; g.lineWidth = 1;
    for (const d of v.dims(mm)) {
      const [t, a, b, ref, o, txt] = d;
      if (t === 'R') { if (v.id === 'vTop') { const [cx, cy] = v.m.px(0, 0), r = ref * 0 + o * v.m.k; g.strokeStyle = PAL.dim; g.setLineDash([4, 3]); g.beginPath(); g.moveTo(cx - r, cy); g.lineTo(cx + r, cy); g.stroke(); g.setLineDash([]); label(g, 'Ø' + mm(o * 2), cx, cy - 12); } continue; }
      if (txt == null) continue;
      if (t === 'H') { const [x1, y1] = v.m.px(a, ref), [x2] = v.m.px(b, ref), yy = y1 + o; if (o) { g.beginPath(); g.moveTo(x1, y1 + 3); g.lineTo(x1, yy + 5); g.moveTo(x2, y1 + 3); g.lineTo(x2, yy + 5); g.stroke(); }
        g.beginPath(); g.moveTo(x1, yy); g.lineTo(x2, yy); g.stroke(); arrow(g, x1, yy, -1, 0); arrow(g, x2, yy, 1, 0); label(g, txt, (x1 + x2) / 2, yy - 0.01); }
      else { const [x1, y1] = v.m.px(ref, a), [, y2] = v.m.px(ref, b), xx = x1 + o; if (o) { g.beginPath(); g.moveTo(x1 + Math.sign(o) * 3, y1); g.lineTo(xx + Math.sign(o) * 5, y1); g.moveTo(x1 + Math.sign(o) * 3, y2); g.lineTo(xx + Math.sign(o) * 5, y2); g.stroke(); }
        g.beginPath(); g.moveTo(xx, y1); g.lineTo(xx, y2); g.stroke(); arrow(g, xx, y1, 0, 1); arrow(g, xx, y2, 0, -1); label(g, txt, xx, (y1 + y2) / 2, true); }
    }
  }
  // parts table
  const rows = [
    ['ตัวถัง (ก × ล × ส)', `${n(W)} × ${n(D)} × ${n(H)} mm`, '1'],
    ['สูงรวมวงแหวน', mm(TOP), '1'],
    ['วงแหวนบน (Ø นอก)', 'Ø ' + mm(RING), '1'],
    ['แผ่นโซลาร์ (ย × ก)', `${n(L)} × ${n(PW)} mm`, '4'],
    ['กว้างรวมเมื่อกางแผง', mm(SPAN), '—'],
    ['กล่องเซนเซอร์เล็ก', `${mm(0.42)} ลูกบาศก์`, '1'],
    ['แผงสี่เหลี่ยมสีเทา', `${n(0.34)} × ${n(0.34)} mm`, '4'],
    ['ช่องกลม (Ø นอก)', 'Ø ' + mm(0.23), '3'],
    ['ฐานตั้ง (ก × ล × ห)', `${n(stand.m.bw)} × ${n(stand.m.bd)} × ${n(stand.m.bt)} mm`, '1'],
    ['แป้นชื่อ (ก × ล × ห)', `${n(stand.m.plate.w)} × ${n(stand.m.plate.d)} × ${n(stand.m.plate.h)} mm`, '1'],
    ['สูงรวมบนฐาน', mm(standBox.max.y), '—'],
    ['ขนาดรวมฐาน (ก × ล × ส)', `${n(standBox.max.x - standBox.min.x)} × ${n(standBox.max.z - standBox.min.z)} × ${n(standBox.max.y - standBox.min.y)} mm`, '—'],
  ];
  sheetState.rows = rows; sheetState.wmm = wmm;
  $('partsBody').innerHTML = rows.map((r) => `<tr><td>${r[0]}</td><td class="num">${r[1]}</td><td class="num">${r[2]}</td></tr>`).join('');
  $('tbScale').textContent = `ขนาดรวมฐาน ${ENV.w} × ${ENV.d} × ${ENV.h} ซม. (กว้าง × ลึก × สูง)`;
}
paint();

// ---------------------------------------------------------------- save the drawing sheet (blueprint only, no 3D view) as an A4-landscape PDF
function fitText(g, txt, x, y, maxW, px, weight = '') {
  let f = px; do { g.font = `${weight} ${f}px 'Segoe UI','Noto Sans Thai',sans-serif`; f -= 1; } while (g.measureText(txt).width > maxW && f > 14);
  g.fillText(txt, x, y);
}
function sheetCanvas() {
  const Wp = 3508, Hp = 2480, c = document.createElement('canvas'); c.width = Wp; c.height = Hp; const g = c.getContext('2d');
  g.fillStyle = PAL.bg; g.fillRect(0, 0, Wp, Hp);
  g.strokeStyle = PAL.frame; g.lineWidth = 6; g.strokeRect(40, 40, Wp - 80, Hp - 80);
  g.fillStyle = PAL.title; g.textBaseline = 'alphabetic'; fitText(g, `${NAME} · ${COLOR ? 'COLOR BLUEPRINT (แผ่นแบบสี)' : 'BLUEPRINT (แผ่นแบบ)'}`, 90, 165, 2300, 110, 'bold');
  g.fillStyle = PAL.sub; fitText(g, 'แผ่นแบบเชิงแนวคิดสร้างจากสัดส่วนในภาพที่ให้มา ใช้เพื่อการศึกษาและแสดงผล ไม่ใช่แบบสำหรับผลิต', 90, 222, 2400, 48);
  const pos = [['vFront', 90, 250], ['vSide', 1290, 250], ['vTop', 90, 1160], ['vStand', 1290, 1160]];
  for (const [id, x, y] of pos) g.drawImage($(id), x, y, 1160, 870);
  // parts table (right column)
  const X = 2560, Wt = 858, cw = [380, 378, 100], RH = 92; let y = 250;
  g.fillStyle = PAL.head; g.fillRect(X, y, Wt, RH); g.strokeStyle = PAL.line; g.lineWidth = 2; g.strokeRect(X, y, Wt, RH);
  g.fillStyle = PAL.text; fitText(g, 'รายการ', X + 14, y + 60, cw[0] - 20, 40, 'bold'); fitText(g, 'ขนาด (ประมาณ)', X + cw[0] + 14, y + 60, cw[1] - 20, 40, 'bold'); fitText(g, 'จำนวน', X + cw[0] + cw[1] + 8, y + 60, cw[2] - 12, 36, 'bold');
  y += RH;
  for (const r of sheetState.rows) {
    g.strokeStyle = PAL.line; g.strokeRect(X, y, Wt, RH); g.beginPath(); g.moveTo(X + cw[0], y); g.lineTo(X + cw[0], y + RH); g.moveTo(X + cw[0] + cw[1], y); g.lineTo(X + cw[0] + cw[1], y + RH); g.stroke();
    g.fillStyle = PAL.text; fitText(g, r[0], X + 12, y + 59, cw[0] - 22, 38); fitText(g, r[1], X + cw[0] + 14, y + 59, cw[1] - 24, 40); fitText(g, r[2], X + cw[0] + cw[1] + 16, y + 59, cw[2] - 20, 40);
    y += RH;
  }
  g.fillStyle = PAL.dim; fitText(g, `ขนาดรวมฐาน ${ENV.w} × ${ENV.d} × ${ENV.h} ซม. (ตามที่กำหนด)`, X, y + 80, Wt, 40);
  g.fillStyle = PAL.sub; fitText(g, 'ตัวเลขปัดเป็นเลขกลม (ทุก 5 มม.)', X, y + 136, Wt, 38);
  fitText(g, 'ก = กว้าง · ล = ลึก · ส = สูง · ห = หนา · ย = ยาว · Ø = เส้นผ่านศูนย์กลาง', X, y + 192, Wt, 36);
  // title block
  const ty = 2090, th = 300; g.strokeStyle = PAL.text; g.lineWidth = 4; g.strokeRect(90, ty, Wt + 2560 - 90, th);
  const cells = [['ชื่อแบบ', `${NAME} ${COLOR ? 'Color ' : ''}Blueprint`, 90, 1000], ['โครงการ', 'SAT-ADCS · 3-Axis Satellite Attitude Simulator', 1090, 1200], ['ขนาดรวมฐาน', `${ENV.w} × ${ENV.d} × ${ENV.h} ซม.`, 2290, 760], ['วันที่', new Date().toISOString().slice(0, 10), 3050, 368]];
  for (const [k, v, x, w] of cells) {
    g.strokeStyle = PAL.text; g.lineWidth = 3; g.beginPath(); g.moveTo(x, ty); g.lineTo(x, ty + th); g.stroke();
    g.fillStyle = PAL.sub; fitText(g, k, x + 20, ty + 76, w - 40, 44); g.fillStyle = PAL.text; fitText(g, v, x + 20, ty + 200, w - 40, 70, 'bold');
  }
  return c;
}
function makePdf(jpeg, w, h) {                                   // minimal single-page PDF (A4 landscape) with one JPEG image
  const enc = new TextEncoder(), parts = [], offs = []; let len = 0;
  const push = (x) => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); len += b.length; };
  push('%PDF-1.4\n');
  const obj = (n, f) => { offs[n] = len; push(`${n} 0 obj\n`); f(); push('endobj\n'); };
  obj(1, () => push('<</Type/Catalog/Pages 2 0 R>>\n'));
  obj(2, () => push('<</Type/Pages/Kids[3 0 R]/Count 1>>\n'));
  obj(3, () => push('<</Type/Page/Parent 2 0 R/MediaBox[0 0 841.89 595.28]/Resources<</XObject<</Im0 4 0 R>>>>/Contents 5 0 R>>\n'));
  obj(4, () => { push(`<</Type/XObject/Subtype/Image/Width ${w}/Height ${h}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpeg.length}>>\nstream\n`); push(jpeg); push('\nendstream\n'); });
  const content = 'q 841.89 0 0 595.28 0 0 cm /Im0 Do Q\n';
  obj(5, () => push(`<</Length ${content.length}>>\nstream\n${content}endstream\n`));
  const xref = len; push('xref\n0 6\n0000000000 65535 f \n');
  for (let i = 1; i <= 5; i++) push(`${String(offs[i]).padStart(10, '0')} 00000 n \n`);
  push(`trailer\n<</Size 6/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF\n`);
  const out = new Uint8Array(len); let p = 0; for (const b of parts) { out.set(b, p); p += b.length; } return out;
}
async function savePdf(btn) {
  const old = btn.textContent; btn.disabled = true; btn.textContent = 'กำลังสร้าง PDF…';
  try {
    paint(); const c = sheetCanvas();
    const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.93)); const bytes = new Uint8Array(await blob.arrayBuffer());
    const pdf = new Blob([makePdf(bytes, c.width, c.height)], { type: 'application/pdf' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(pdf); a.download = `${NAME}-${COLOR ? 'color-' : ''}blueprint-${ENV.w}x${ENV.d}x${ENV.h}cm.pdf`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  } finally { btn.disabled = false; btn.textContent = old; }
}
for (const id of ['btnPdf', 'btnPdf2']) $(id).addEventListener('click', (e) => savePdf(e.currentTarget));

window.__bp = { views, cache, display };
