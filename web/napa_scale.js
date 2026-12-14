// Real-size comparison objects for the NAPA pages: ruler, A4 sheet, 600 ml water bottle, 170 cm person, 10 cm floor grid.
// Everything is built in centimetres and scaled by 1 / unitCm so it sits next to the model at true relative size.
import * as THREE from 'three';
import { BP, label } from './napa_model.js';

function rulerTex(L, bp) {
  const ppc = 16, c = document.createElement('canvas'); c.width = Math.round(L * ppc); c.height = 72; const g = c.getContext('2d');
  g.fillStyle = bp ? '#0d3c8f' : '#ecd58c'; g.fillRect(0, 0, c.width, 72); g.strokeStyle = g.fillStyle = bp ? '#dcebff' : '#3a2f12'; g.lineWidth = 2;
  for (let i = 0; i <= L; i++) { const x = i * ppc + 1, len = i % 10 === 0 ? 34 : i % 5 === 0 ? 24 : 14; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, len); g.stroke();
    if (i % 10 === 0) { g.font = "bold 22px 'Segoe UI',Arial,sans-serif"; g.textAlign = i === 0 ? 'left' : 'center'; g.fillText(String(i), Math.min(Math.max(x, 8), c.width - 14), 60); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function a4Tex(bp) {
  const c = document.createElement('canvas'); c.width = 420; c.height = 594; const g = c.getContext('2d');
  g.fillStyle = bp ? '#0d3c8f' : '#f6f7fa'; g.fillRect(0, 0, 420, 594); g.strokeStyle = bp ? '#dcebff' : '#9aa1ae'; g.lineWidth = 6; g.strokeRect(3, 3, 414, 588);
  g.fillStyle = bp ? '#dcebff' : '#4a5160'; g.font = "bold 150px 'Segoe UI',Arial,sans-serif"; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('A4', 210, 270);
  g.font = "32px 'Segoe UI',Arial,sans-serif"; g.fillText('21 × 29.7 cm', 210, 380);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

// opts: { unitCm, mode: 'color' | 'bp', rulerCm, floor: bool, half: [x, z] half footprint of the display in model units }
export function buildRefs(opts) {
  const { unitCm, mode = 'color', rulerCm = 60, floor = true, half = [1.7, 1.25] } = opts, u = 1 / unitCm, bp = mode === 'bp';
  const root = new THREE.Group(), items = {};
  const fillM = new THREE.MeshBasicMaterial({ color: BP.bg, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }), lineM = new THREE.LineBasicMaterial({ color: BP.line });
  const mat = (color, o = {}) => (bp ? fillM : new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.05, ...o }));
  const mesh = (geo, color, o) => {
    const m = new THREE.Mesh(geo, mat(color, o));
    if (bp) {
      m.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 25), lineM));
      const lines = [];                                      // smooth round parts get a few extra lines so they still read as solids
      if (geo.type === 'CylinderGeometry') { const { radiusTop: rt, radiusBottom: rb, height: h } = geo.parameters; for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; lines.push(Math.cos(a) * rt, h / 2, Math.sin(a) * rt, Math.cos(a) * rb, -h / 2, Math.sin(a) * rb); } }
      if (geo.type === 'SphereGeometry') { const r = geo.parameters.radius, N = 48; for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2, c = (i + 1) / N * Math.PI * 2; lines.push(Math.cos(a) * r, Math.sin(a) * r, 0, Math.cos(c) * r, Math.sin(c) * r, 0, Math.cos(a) * r, 0, Math.sin(a) * r, Math.cos(c) * r, 0, Math.sin(c) * r); } }
      if (lines.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3)); m.add(new THREE.LineSegments(g, lineM)); }
    }
    return m;
  };
  const kLab = unitCm / 12;
  const lab = (parent, text, x, y, z, color) => { const s = label(text, bp ? '#ffd27a' : color); s.scale.multiplyScalar(kLab); s.position.set(x, y, z); parent.add(s); return s; };

  if (floor) { const gr = new THREE.GridHelper(260 * u, 26, bp ? BP.grid1 : 0x3f6aa8, bp ? BP.grid2 : 0x24406a); gr.position.y = 0.002; root.add(gr); items.floor = gr; }

  // ruler (as long as the model is tall) lying in front of the display
  { const g = new THREE.Group(), L = rulerCm, w = 3.6;
    const base = mesh(new THREE.BoxGeometry(L * u, 0.3 * u, w * u), 0xe6cf8a); base.position.y = 0.15 * u; g.add(base);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(L * u, w * u), new THREE.MeshBasicMaterial({ map: rulerTex(L, bp), polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
    face.rotation.x = -Math.PI / 2; face.position.y = 0.32 * u; g.add(face);
    g.position.set(0, 0, half[1] + 9 * u + (w / 2) * u); lab(g, `ไม้บรรทัด ${L} ซม.`, 0, 9 * u, 0, '#ffe08a'); root.add(g); items.ruler = g; }
  // A4 sheet lying flat
  { const g = new THREE.Group(), w = 21, d = 29.7;
    const top = new THREE.Mesh(new THREE.PlaneGeometry(w * u, d * u), new THREE.MeshBasicMaterial({ map: a4Tex(bp), polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })); top.rotation.x = -Math.PI / 2; top.position.y = 0.12 * u; g.add(top);
    const sh = mesh(new THREE.BoxGeometry(w * u, 0.1 * u, d * u), 0xffffff); sh.position.y = 0.05 * u; g.add(sh);
    g.position.set(half[0] + (w / 2 + 10) * u, 0, 0); lab(g, 'กระดาษ A4', 0, 8 * u, 0, '#ffffff'); root.add(g); items.a4 = g; }
  // 600 ml water bottle
  { const g = new THREE.Group(), P = new THREE.Group(); P.scale.setScalar(u); g.add(P);
    const body = mesh(new THREE.CylinderGeometry(3.25, 3.25, 15.5, 28), 0x58b4ff, { transparent: true, opacity: 0.7 }); body.position.y = 7.75; P.add(body);
    const neck = mesh(new THREE.CylinderGeometry(1.5, 2.4, 2.5, 20), 0x58b4ff, { transparent: true, opacity: 0.7 }); neck.position.y = 16.75; P.add(neck);
    const cap = mesh(new THREE.CylinderGeometry(1.7, 1.7, 2, 20), 0xf4f4f4); cap.position.y = 19; P.add(cap);
    g.position.set(half[0] + (21 + 10 + 9) * u, 0, 0.5 * u); lab(g, 'ขวดน้ำ 600 มล. (สูง 20 ซม.)', 0, 26 * u, 0, '#9fd8ff'); root.add(g); items.bottle = g; }
  // person 170 cm (simple figure facing +z)
  { const g = new THREE.Group(), P = new THREE.Group(); P.scale.setScalar(u); g.add(P);
    const cyl = (r, h, c, x, y, z) => { const m = mesh(new THREE.CylinderGeometry(r, r, h, 18), c); m.position.set(x, y + h / 2, z); P.add(m); };
    cyl(7, 80, 0x2b2f3a, -9, 0, 0); cyl(7, 80, 0x2b2f3a, 9, 0, 0);
    const torso = mesh(new THREE.BoxGeometry(42, 58, 22), 0x3d6fb4); torso.position.y = 109; P.add(torso);
    cyl(4.5, 58, 0x3d6fb4, -25, 80, 0); cyl(4.5, 58, 0x3d6fb4, 25, 80, 0); cyl(5, 10, 0xe0b394, 0, 138, 0);
    const head = mesh(new THREE.SphereGeometry(11, 24, 18), 0xe0b394); head.position.y = 159; P.add(head);
    g.position.set(-(half[0] + 55 * u), 0, -10 * u); lab(g, 'คน สูง 170 ซม.', 0, 178 * u, 0, '#c9f0c0'); root.add(g); items.person = g; }

  return { group: root, items, setVisible(name, v) { if (items[name]) items[name].visible = v; } };
}

// bounding box of what is really visible (skips hidden nodes, sprites and grids) — used to frame the camera
export function visibleBox(obj, box = new THREE.Box3()) {
  if (!obj.visible) return box;
  if (obj.isMesh && obj.geometry && !obj.isSprite) { if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox(); obj.updateWorldMatrix(true, false); box.union(obj.geometry.boundingBox.clone().applyMatrix4(obj.matrixWorld)); }
  for (const c of obj.children) visibleBox(c, box);
  return box;
}
export function frameBox(camera, controls, box, dir) {
  const c = box.getCenter(new THREE.Vector3()), r = box.getBoundingSphere(new THREE.Sphere()).radius;
  const fit = r / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2)) * (camera.aspect < 1 ? 1 / camera.aspect : 1) * 0.92;
  camera.position.copy(c).addScaledVector(dir.clone().normalize(), fit); controls.target.copy(c);
  controls.minDistance = 2; controls.maxDistance = fit * 4; camera.far = Math.max(1000, fit * 20); camera.updateProjectionMatrix(); controls.update();
}
