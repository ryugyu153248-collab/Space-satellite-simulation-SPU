// NAPA-3 / NAPA-4 display models — built from the two reference pictures (black bus with gold trim + rivets,
// ring on top, small cube sensor, four light patches + round ports on the lower bay, two 2-panel solar wings).
// Concept visualisation only: proportions are eyeballed from the pictures, not an engineering drawing.
// Y is up (long axis of the body). Units are abstract (body width = 2).
import * as THREE from 'three';

const W = 2, D = 2;
const rnd = (seed) => () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

export function makeEnv(renderer) {                       // small studio-like environment so metals have something to reflect
  const pm = new THREE.PMREMGenerator(renderer);
  const s = new THREE.Scene();
  const c = document.createElement('canvas'); c.width = 4; c.height = 256; const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#a9c4ff'); gr.addColorStop(0.45, '#3c4b7a'); gr.addColorStop(1, '#070b18');
  g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  s.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide })));
  const panel = (x, y, z, w, h, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(k, k, k * 1.05), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  panel(-22, 24, 18, 26, 9, 7); panel(24, 8, -18, 18, 6, 3); panel(0, 40, 0, 20, 20, 2.2);
  const rt = pm.fromScene(s, 0.04); pm.dispose(); return rt.texture;
}

function solarTexture() {                                  // blue cell grid, light bus-bars, soft specular streak
  const cw = 768, ch = 512, c = document.createElement('canvas'); c.width = cw; c.height = ch; const g = c.getContext('2d');
  const R = rnd(7);
  g.fillStyle = '#9aa3b8'; g.fillRect(0, 0, cw, ch);
  const cols = 12, rows = 8, pad = 14, gap = 4, cwid = (cw - pad * 2 - gap * (cols - 1)) / cols, chei = (ch - pad * 2 - gap * (rows - 1)) / rows;
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const x = pad + i * (cwid + gap), y = pad + j * (chei + gap), k = R() * 0.08;
    const gr = g.createLinearGradient(x, y, x + cwid, y + chei); gr.addColorStop(0, `rgb(${18 + k * 120 | 0},${52 + k * 200 | 0},${140 + k * 260 | 0})`); gr.addColorStop(1, `rgb(${8},${28 + k * 100 | 0},${96 + k * 200 | 0})`);
    g.fillStyle = gr; g.fillRect(x, y, cwid, chei);
    g.strokeStyle = 'rgba(190,210,255,.55)'; g.lineWidth = 1;
    for (let b = 1; b <= 3; b++) { g.beginPath(); g.moveTo(x + (cwid * b) / 4, y); g.lineTo(x + (cwid * b) / 4, y + chei); g.stroke(); }
  }
  const st = g.createLinearGradient(0, 0, cw, ch); st.addColorStop(0, 'rgba(255,255,255,0)'); st.addColorStop(0.42, 'rgba(255,255,255,0)'); st.addColorStop(0.5, 'rgba(210,230,255,.28)'); st.addColorStop(0.58, 'rgba(255,255,255,0)'); st.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = st; g.fillRect(0, 0, cw, ch);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

function earthTexture() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d'); const R = rnd(21);
  const gr = g.createLinearGradient(0, 0, 0, 512); gr.addColorStop(0, '#16407f'); gr.addColorStop(0.5, '#0c3a86'); gr.addColorStop(1, '#0a2c68'); g.fillStyle = gr; g.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(${60 + R() * 60 | 0},${110 + R() * 60 | 0},${60 + R() * 30 | 0},${0.55 + R() * 0.3})`; g.beginPath(); g.ellipse(R() * 1024, 80 + R() * 350, 14 + R() * 70, 8 + R() * 40, R() * 3, 0, 7); g.fill(); }
  g.filter = 'blur(10px)';
  for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(255,255,255,${0.12 + R() * 0.3})`; g.beginPath(); g.ellipse(R() * 1024, R() * 512, 20 + R() * 90, 5 + R() * 20, R() * 3, 0, 7); g.fill(); }
  g.filter = 'none';
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; return t;
}

export function makeBackdrop() {                           // stars + a large Earth limb with atmosphere
  const g = new THREE.Group();
  const n = 2200, p = new Float32Array(n * 3), R = rnd(3);
  for (let i = 0; i < n; i++) { const th = R() * Math.PI * 2, ph = Math.acos(2 * R() - 1), r = 320 + R() * 60; p[i * 3] = r * Math.sin(ph) * Math.cos(th); p[i * 3 + 1] = r * Math.cos(ph); p[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 1.4, sizeAttenuation: false, transparent: true, opacity: 0.85, depthWrite: false })));
  const earth = new THREE.Mesh(new THREE.SphereGeometry(120, 96, 64), new THREE.MeshStandardMaterial({ map: earthTexture(), roughness: 0.95, metalness: 0, emissive: 0x0a2250, emissiveIntensity: 0.55 }));
  earth.position.set(0, -169, -90); g.add(earth);
  const atm = new THREE.Mesh(new THREE.SphereGeometry(124.5, 96, 64), new THREE.ShaderMaterial({
    side: THREE.BackSide, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    vertexShader: 'varying vec3 vN; void main(){ vN = normalize(normalMatrix*normal); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: 'varying vec3 vN; void main(){ float i = pow(max(0.0, 0.78 - dot(vN, vec3(0.0,0.0,1.0))), 3.0); gl_FragColor = vec4(0.30,0.62,1.0,1.0)*i*0.9; }',
  }));
  atm.position.copy(earth.position); g.add(atm);
  return g;
}

export function label(text, color = '#9fd8ff') {
  const c = document.createElement('canvas'); c.width = 640; c.height = 72; const g = c.getContext('2d');
  g.fillStyle = 'rgba(5,12,24,.85)'; g.fillRect(0, 8, 640, 56); g.strokeStyle = color; g.lineWidth = 2; g.strokeRect(1, 9, 638, 54);
  g.font = "bold 30px 'Segoe UI','Noto Sans Thai',sans-serif"; g.fillStyle = color; g.textAlign = 'center'; g.fillText(text, 320, 46);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, transparent: true }));
  s.scale.set(2.3, 0.26, 1); s.renderOrder = 10; return s;
}

// cfg: { H, ring:'spokes'|'disc', cube:{face,u}, patches:face, ports:{face,mode}, panelL, panelW }
export function buildNapa(cfg) {
  const H = cfg.H, root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const black = new THREE.MeshStandardMaterial({ color: 0x15181f, metalness: 0.5, roughness: 0.34 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xe3b86e, metalness: 1, roughness: 0.24 });
  const silver = new THREE.MeshStandardMaterial({ color: 0xdfe3ec, metalness: 1, roughness: 0.2 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x07080b, metalness: 0.4, roughness: 0.6 });
  const box = (parent, sx, sy, sz, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m); o.position.set(x, y, z); parent.add(o); return o; };

  // core + rails + top / bottom frames
  box(body, W - 0.02, H - 0.02, D - 0.02, black, 0, 0, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(body, 0.1, H + 0.02, 0.1, gold, sx * W / 2, 0, sz * D / 2);
  for (const sy of [-1, 1]) { for (const sz of [-1, 1]) box(body, W, 0.1, 0.1, gold, 0, sy * H / 2, sz * D / 2); for (const sx of [-1, 1]) box(body, 0.1, 0.1, D, gold, sx * W / 2, sy * H / 2, 0); }

  // per-face groups: local x = u (horizontal), y = v (vertical), z = outward normal
  const FACES = { '+x': [[0, 0, -1], [1, 0, 0]], '-x': [[0, 0, 1], [-1, 0, 0]], '+z': [[1, 0, 0], [0, 0, 1]], '-z': [[-1, 0, 0], [0, 0, -1]] };
  const face = {};
  const rivetGeo = new THREE.SphereGeometry(0.03, 8, 6), rivetM = new THREE.Matrix4(), rivetS = new THREE.Vector3(1, 1, 0.6);
  for (const k of Object.keys(FACES)) {
    const [u, n] = FACES[k].map((a) => new THREE.Vector3(...a)), v = new THREE.Vector3(0, 1, 0);
    const f = new THREE.Group(); f.position.copy(n).multiplyScalar(W / 2 - 0.01);
    f.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(u, v, n)); body.add(f); face[k] = f;
    const i0 = 0.16, hu = W / 2 - i0, hv = H / 2 - i0, tk = 0.035;               // inset gold frame
    box(f, 2 * hu, tk, 0.03, gold, 0, hv, 0.012); box(f, 2 * hu, tk, 0.03, gold, 0, -hv, 0.012);
    box(f, tk, 2 * hv, 0.03, gold, hu, 0, 0.012); box(f, tk, 2 * hv, 0.03, gold, -hu, 0, 0.012);
    const seamV = -H / 2 + 1.25; box(f, 2 * hu, tk * 0.8, 0.025, gold, 0, seamV, 0.01);   // lower payload bay seam
    const pts = []; const run = (x0, y0, x1, y1) => { const L = Math.hypot(x1 - x0, y1 - y0), c = Math.max(2, Math.round(L / 0.2)); for (let i = 0; i <= c; i++) pts.push([x0 + (x1 - x0) * i / c, y0 + (y1 - y0) * i / c]); };
    run(-hu, hv, hu, hv); run(-hu, -hv, hu, -hv); run(-hu, -hv + 0.2, -hu, hv - 0.2); run(hu, -hv + 0.2, hu, hv - 0.2); run(-hu + 0.2, seamV, hu - 0.2, seamV);
    const im = new THREE.InstancedMesh(rivetGeo, silver, pts.length);
    pts.forEach((p, i) => { rivetM.compose(new THREE.Vector3(p[0], p[1], 0.035), new THREE.Quaternion(), rivetS); im.setMatrixAt(i, rivetM); }); f.add(im);
  }

  // top plate + ring
  box(body, W - 0.22, 0.05, D - 0.22, dark, 0, H / 2 + 0.025, 0);
  const ringY = H / 2 + 0.1, ring = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.075, 20, 64), silver); ring.rotation.x = Math.PI / 2; ring.position.y = ringY; body.add(ring);
  const inner = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.66, 0.02, 48), dark); inner.position.y = H / 2 + 0.06; body.add(inner);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.14, 40), silver); hub.position.y = H / 2 + 0.12; body.add(hub);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.03, 32), dark); cap.position.y = H / 2 + 0.2; body.add(cap);
  if (cfg.ring === 'spokes') {
    for (let i = 0; i < 3; i++) { const a = i * Math.PI * 2 / 3 + Math.PI / 2, sp = box(body, 0.07, 0.05, 0.5, silver, Math.cos(a) * 0.5, ringY - 0.02, Math.sin(a) * 0.5); sp.rotation.y = -a + Math.PI / 2; }
  } else {
    const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.035, 48), new THREE.MeshStandardMaterial({ color: 0x9aa1ae, metalness: 1, roughness: 0.38 })); flange.position.y = H / 2 + 0.085; body.add(flange);
    const groove = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.022, 12, 48), dark); groove.rotation.x = Math.PI / 2; groove.position.y = H / 2 + 0.108; body.add(groove);
  }
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + Math.PI / 8, sc = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 10), silver); sc.position.set(Math.cos(a) * 0.9, H / 2 + 0.07, Math.sin(a) * 0.9); body.add(sc); }

  // small cube sensor near the top
  { const f = face[cfg.cube.face], cubeV = H / 2 - 0.6, cb = new THREE.Group(); cb.position.set(cfg.cube.u, cubeV, 0.2); f.add(cb);
    box(cb, 0.42, 0.42, 0.42, silver, 0, 0, 0); box(cb, 0.34, 0.34, 0.03, dark, 0, 0, 0.215);
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.03, 24), new THREE.MeshStandardMaterial({ color: 0x0a1630, metalness: 0.2, roughness: 0.15 })); lens.rotation.x = Math.PI / 2; lens.position.z = 0.235; cb.add(lens);
    box(f, 0.5, 0.5, 0.05, gold, cfg.cube.u, cubeV, 0.025); cb.userData.lbl = [cfg.cube.u, cubeV, 0.55, f]; root.userData.cube = cb; }

  // four light patches on the lower bay
  { const f = face[cfg.patches], pv = -H / 2 + 0.6;
    for (let i = 0; i < 4; i++) { const x = (i - 1.5) * 0.46;
      box(f, 0.4, 0.4, 0.02, dark, x, pv, 0.02);
      const p = box(f, 0.34, 0.34, 0.03, new THREE.MeshStandardMaterial({ color: 0xe4e7ee, metalness: 0.1, roughness: 0.55 }), x, pv, 0.035);
      p.userData.patch = true; }
    root.userData.patchFace = f; root.userData.patchV = pv; }

  // round ports
  { const f = face[cfg.ports.face], P = cfg.ports.at;
    P.forEach(([u, vv]) => { const v = -H / 2 + vv;
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.04, 28), silver); rim.rotation.x = Math.PI / 2; rim.position.set(u, v, 0.03); f.add(rim);
      const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.045, 24), dark); hole.rotation.x = Math.PI / 2; hole.position.set(u, v, 0.034); f.add(hole); }); }

  // light plume under the patches
  { const c = document.createElement('canvas'); c.width = 4; c.height = 128; const g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, 'rgba(255,255,255,0.0)'); gr.addColorStop(0.12, 'rgba(255,255,255,0.85)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 4, 128);
    const alpha = new THREE.CanvasTexture(c);
    const glow = new THREE.Mesh(new THREE.ConeGeometry(0.8, 2.2, 40, 1, true), new THREE.MeshBasicMaterial({ color: 0x4ba6ff, alphaMap: alpha, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    const f = root.userData.patchFace; const gh = new THREE.Group(); gh.position.set(0, root.userData.patchV - 0.18, 0.12); f.add(gh);
    glow.position.set(0, -1.2, 0); glow.scale.set(1.0, 1, 0.55); gh.add(glow); gh.rotation.x = -0.25; root.userData.glow = gh; }

  // solar wings: hinge → inner panel → outer panel (accordion), folded against the ±X faces at deploy = 0
  const wingY = 0.0, L = cfg.panelL, Wd = cfg.panelW, tex = solarTexture();
  const frameM = new THREE.MeshStandardMaterial({ color: 0xc3c7d2, metalness: 1, roughness: 0.28 });
  const cellM = new THREE.MeshStandardMaterial({ map: tex, metalness: 0.35, roughness: 0.32, emissive: 0x0a1a46, emissiveIntensity: 0.7 });
  const backM = new THREE.MeshStandardMaterial({ color: 0x1a1d26, metalness: 0.6, roughness: 0.5 });
  function panel() { const p = new THREE.Group();
    const fr = new THREE.Mesh(new THREE.BoxGeometry(L, 0.05, Wd), frameM); fr.position.x = L / 2; p.add(fr);
    const top = new THREE.Mesh(new THREE.PlaneGeometry(L - 0.1, Wd - 0.1), cellM); top.rotation.x = -Math.PI / 2; top.position.set(L / 2, 0.027, 0); p.add(top);
    const bot = new THREE.Mesh(new THREE.PlaneGeometry(L - 0.1, Wd - 0.1), backM); bot.rotation.x = Math.PI / 2; bot.position.set(L / 2, -0.027, 0); p.add(bot);
    return p; }
  const wings = [];
  for (const s of [1, -1]) {
    box(body, 0.24, 0.2, 0.7, gold, s * (W / 2 + 0.1), wingY, 0);
    const inner = panel(); inner.position.set(s * (W / 2 + 0.24), wingY, 0); inner.rotation.y = s > 0 ? 0 : Math.PI; root.add(inner);
    box(inner, 0.1, 0.1, 0.5, gold, 0, 0, 0);
    const outer = panel(); outer.position.set(L + 0.07, 0, 0); inner.add(outer);
    box(inner, 0.14, 0.09, 0.5, gold, L + 0.035, 0, 0);
    wings.push({ inner, outer });
  }
  function setDeploy(t) { const fold = 1 - t; for (const w of wings) { w.inner.rotation.z = fold * Math.PI / 2; w.outer.rotation.z = -fold * Math.PI; w.outer.position.y = -0.085 * fold; } }
  setDeploy(1);

  // part labels (neutral descriptions of what is visible in the picture)
  const labels = new THREE.Group(); labels.visible = false; root.add(labels);
  const addL = (t, x, y, z, c) => { const s = label(t, c); s.position.set(x, y, z); labels.add(s); };
  addL('วงแหวนด้านบน', 0, H / 2 + 0.75, 0, '#cfe3ff');
  addL('กล่องเซนเซอร์เล็ก', cfg.cube.u + 0.0, H / 2 - 0.1, D / 2 + 1.0, '#9fe8c8');
  addL('แผ่นโซลาร์เซลล์', W / 2 + 1.6, 0.55, 0.0, '#8fb8ff');
  addL('แผงสี่เหลี่ยม 4 แผ่น', W / 2 + 0.95, -H / 2 + 0.6, 0.0, '#ffd27a');
  addL('ช่องกลม', cfg.ports.face === '+z' ? 0 : W / 2 + 0.7, -H / 2 + 1.55, cfg.ports.face === '+z' ? D / 2 + 0.7 : 0, '#ffb3b3');

  return { group: root, setDeploy, glow: root.userData.glow, labels, height: H };
}

export const VARIANTS = {
  3: { name: 'NAPA-3', ref: 'ภาพที่ 1', H: 4.0, ring: 'spokes', cube: { face: '+z', u: 0.45 }, patches: '+x', ports: { face: '+z', at: [[-0.55, 0.55], [0, 0.55], [0.55, 0.55]] }, panelL: 1.6, panelW: 1.7,
    notes: ['ตัวถังสูงยาว สัดส่วนกว้าง : ลึก : สูง ≈ 1 : 1 : 2', 'วงแหวนด้านบนมีซี่ 3 ก้าน และดุมกลางสีเงิน', 'กล่องเซนเซอร์เล็กยื่นออกจากผนังใกล้ขอบบน', 'แผงสี่เหลี่ยมสีเทา 4 แผ่นเรียงในแนวนอนที่ช่องล่าง พร้อมแสงฟ้าด้านล่าง', 'ช่องกลม 3 ช่องบนผนังด้านหน้า', 'แผงโซลาร์เซลล์ 2 ข้าง ข้างละ 2 แผ่น'] },
  4: { name: 'NAPA-4', ref: 'ภาพที่ 2', H: 3.3, ring: 'disc', cube: { face: '+z', u: -0.45 }, patches: '+x', ports: { face: '+x', at: [[0.82, 1.05], [0.82, 1.5], [0.82, 1.95]] }, panelL: 1.5, panelW: 1.7,
    notes: ['ตัวถังเตี้ยกว่า NAPA-3 สัดส่วนกว้าง : ลึก : สูง ≈ 1 : 1 : 1.65', 'วงแหวนด้านบนเป็นจานเรียบมีร่องวงกลมซ้อน (ไม่มีซี่)', 'กล่องเซนเซอร์เล็กอยู่ฝั่งซ้ายใกล้ขอบบน', 'แผงสี่เหลี่ยมสีเทา 4 แผ่นที่ช่องล่างของผนังขวา', 'ช่องกลมเรียงแนวตั้งที่ขอบผนังขวา', 'แผงโซลาร์เซลล์ 2 ข้าง ข้างละ 2 แผ่น'] },
};

// ---------------------------------------------------------------- model sizes (round numbers, cm)
// env = overall envelope of the whole display (model on its stand): width x depth x height.
// body = size of the satellite body, baseT = base thickness, plate = upright name plate (w x h x d). The distance the model floats above the base
// is solved so that the whole display is exactly env.h tall. Body width = 2 model units, so unitCm = body.w / 2.
export const SIZES = {
  A: { w: 30, d: 30, h: 60, body: { w: 18, h: 45 }, baseT: 2, plate: { w: 12, h: 4, d: 2 } },
  B: { w: 20, d: 20, h: 30, body: { w: 12, h: 20 }, baseT: 1.5, plate: { w: 8, h: 2.5, d: 1.5 } },
};
const sizedCache = {};
export function sized(cfg, key) {
  const k = SIZES[key] ? key : 'A', env = SIZES[k], ck = cfg.name + '|' + k;
  if (sizedCache[ck]) return sizedCache[ck];
  const u = env.body.w / 2, H = env.body.h / u, stand = { side: env.w / u, bt: env.baseT / u, plate: { w: env.plate.w / u, h: env.plate.h / u, d: env.plate.d / u }, gap: 0.9 };
  let out = null;
  for (let it = 0; it < 8; it++) {
    const c = { ...cfg, H, panelL: Math.min(cfg.panelL, H / 2 - 0.1), stand: { ...stand } }, sat = buildNapa(c);
    sat.setDeploy(0); sat.labels.removeFromParent(); sat.glow.removeFromParent();
    const st = buildStand(sat, 'X', c.stand), sz = new THREE.Box3().setFromObject(st.group).getSize(new THREE.Vector3()), err = env.h / u - sz.y;
    out = { ...c, size: k, env, unitCm: u, cm: { w: env.body.w, d: env.body.w, h: env.body.h } };
    if (Math.abs(err) < 0.002) break;
    stand.gap += err;
  }
  return (sizedCache[ck] = out);
}

// ---------------------------------------------------------------- display stand (like the NAPA-1 model on its black base)
// Puts sat.group on a black base with a nameplate and a curved metal rod. Returns { group, parts, pose, m } (m = key dimensions, model units).
export function buildStand(sat, name, o = {}) {
  const side = o.side ?? 3.4, bt = o.bt ?? 0.2, gap = o.gap ?? 0.9, pl = o.plate ?? { w: 1.6, h: 0.5, d: 0.3 };
  const g = new THREE.Group(), bw = side, bd = side, parts = [], add = (x) => { g.add(x); parts.push(x); return x; };
  const baseM = new THREE.MeshStandardMaterial({ color: 0x07080b, metalness: 0.6, roughness: 0.18 });
  const base = add(new THREE.Mesh(new THREE.BoxGeometry(bw, bt, bd), baseM)); base.position.y = bt / 2;
  const top = add(new THREE.Mesh(new THREE.BoxGeometry(bw - 0.3, 0.02, bd - 0.3), new THREE.MeshStandardMaterial({ color: 0x14161c, metalness: 0.7, roughness: 0.12 }))); top.position.y = bt + 0.01;
  // upright mirror name plate at the front of the base, name engraved on its front face
  const pz = bd / 2 - pl.d / 2 - Math.max(0.2, bd * 0.06), py = bt + pl.h / 2;
  const plate = add(new THREE.Mesh(new THREE.BoxGeometry(pl.w, pl.h, pl.d), new THREE.MeshStandardMaterial({ color: 0xe8ebf2, metalness: 1, roughness: 0.08 }))); plate.position.set(0, py, pz);
  { const cw = 512, ch = Math.max(96, Math.round(512 * (pl.h * 0.8) / (pl.w * 0.92))), c = document.createElement('canvas'); c.width = cw; c.height = ch; const x = c.getContext('2d');
    x.fillStyle = '#d9dde6'; x.fillRect(0, 0, cw, ch); x.strokeStyle = '#2a2d36'; x.lineWidth = 4; x.strokeRect(8, 8, cw - 16, ch - 16);
    x.fillStyle = '#1a1c22'; x.font = `bold ${Math.round(ch * 0.55)}px 'Segoe UI',Arial,sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(name, cw / 2, ch / 2 + 3);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    const lab = add(new THREE.Mesh(new THREE.PlaneGeometry(pl.w * 0.92, pl.h * 0.8), new THREE.MeshStandardMaterial({ map: t, metalness: 0.6, roughness: 0.2 }))); lab.userData.bpText = name; lab.userData.bpSize = [cw, ch]; lab.position.set(0, py, pz + pl.d / 2 + 0.002); }
  // satellite leaning on the rod (the light plume and name labels are left out of the measurement)
  const s = sat.group; s.rotation.order = 'YXZ'; s.rotation.set(0, 0.15, -0.12); s.position.set(0.1, 0, -0.1); s.updateMatrixWorld(true);
  const gp = sat.glow && sat.glow.parent, lp = sat.labels && sat.labels.parent; if (gp) gp.remove(sat.glow); if (lp) lp.remove(sat.labels);
  const lo = new THREE.Box3().setFromObject(s), c0 = lo.getCenter(new THREE.Vector3());
  s.position.x -= c0.x; s.position.z -= c0.z + 0.2; s.position.y += (bt + gap) - lo.min.y;   // centred on the base (a little towards the back)
  if (gp) gp.add(sat.glow); if (lp) lp.add(sat.labels); s.updateMatrixWorld(true);
  g.add(s);
  const pose = { pos: s.position.clone(), rot: s.rotation.clone() };
  const A = s.localToWorld(new THREE.Vector3(0, -sat.height / 2, 0));
  const cl = (v) => Math.max(-side / 2 + 0.22, Math.min(side / 2 - 0.22, v)), rx = cl(A.x - 1.35), rz = cl(A.z - 0.45);   // rod foot stays on the base
  const pts = [new THREE.Vector3(rx, bt, rz), new THREE.Vector3(rx, bt + (A.y - bt) * 0.55, rz), new THREE.Vector3(A.x - 1.2, A.y - 0.05, A.z - 0.35), new THREE.Vector3(A.x - 0.75, A.y - 0.3, A.z - 0.2), new THREE.Vector3(A.x - 0.3, A.y - 0.25, A.z - 0.08), new THREE.Vector3(A.x, A.y + 0.05, A.z)];
  const rodM = new THREE.MeshStandardMaterial({ color: 0xc9ced8, metalness: 1, roughness: 0.25 });
  add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.4), 64, 0.07, 8, false), rodM));
  const foot = add(new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.05, 24), rodM)); foot.position.set(pts[0].x, bt + 0.025, pts[0].z);
  return { group: g, parts, pose, m: { bw, bd, bt, plate: pl } };
}

// ---------------------------------------------------------------- blueprint look (white lines on blue, hidden lines removed)
export const BP = { bg: 0x0d3c8f, line: 0xdcebff, grid1: 0x2f68c4, grid2: 0x1d52a6 };
function bpGridTex() {
  const c = document.createElement('canvas'); c.width = 384; c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#0d3c8f'; g.fillRect(0, 0, 384, 256); g.strokeStyle = '#dcebff'; g.lineWidth = 2; g.strokeRect(5, 5, 374, 246);
  g.lineWidth = 1; g.strokeStyle = 'rgba(220,235,255,.8)';
  for (let i = 1; i < 12; i++) { g.beginPath(); g.moveTo(5 + i * 31.2, 5); g.lineTo(5 + i * 31.2, 251); g.stroke(); }
  for (let j = 1; j < 8; j++) { g.beginPath(); g.moveTo(5, 5 + j * 30.75); g.lineTo(379, 5 + j * 30.75); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
export function toBlueprint(root) {
  const po = { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 };
  const fill = new THREE.MeshBasicMaterial({ color: BP.bg, ...po }), cellFill = new THREE.MeshBasicMaterial({ map: bpGridTex(), ...po });
  const lineM = new THREE.LineBasicMaterial({ color: BP.line }), dotM = new THREE.MeshBasicMaterial({ color: BP.line });
  const meshes = []; root.traverse((o) => { if (o.isSprite) o.visible = false; else if (o.isMesh) meshes.push(o); });
  for (const m of meshes) {
    if (m.isInstancedMesh) { m.material = dotM; continue; }
    if (m.material.alphaMap) { m.visible = false; continue; }           // light plume
    const g = m.geometry, textured = !!m.material.map;
    if (m.userData.bpText) { const [cw, ch] = m.userData.bpSize || [512, 128], c = document.createElement('canvas'); c.width = cw; c.height = ch; const x = c.getContext('2d'); x.fillStyle = '#0d3c8f'; x.fillRect(0, 0, cw, ch); x.strokeStyle = '#dcebff'; x.lineWidth = 3; x.strokeRect(8, 8, cw - 16, ch - 16); x.fillStyle = '#dcebff'; x.font = `bold ${Math.round(ch * 0.55)}px 'Segoe UI',Arial,sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(m.userData.bpText, cw / 2, ch / 2 + 3); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; m.material = new THREE.MeshBasicMaterial({ map: t, ...po }); continue; }
    m.material = textured ? cellFill : fill;
    if (g.type === 'TorusGeometry') {
      const R = g.parameters.radius, r = g.parameters.tube, mk = (rad, z) => { const p = []; for (let i = 0; i <= 96; i++) { const a = i / 96 * Math.PI * 2; p.push(Math.cos(a) * rad, Math.sin(a) * rad, z); } const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); return new THREE.Line(bg, lineM); };
      m.add(mk(R + r, 0), mk(R - r, 0), mk(R, r), mk(R, -r));
    } else m.add(new THREE.LineSegments(new THREE.EdgesGeometry(g, 20), lineM));
  }
  return root;
}
