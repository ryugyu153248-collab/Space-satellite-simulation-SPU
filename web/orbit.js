// SAT-ADCS Orbit Simulation - satellite around a (textured) Earth, ground station, RF link.
// Physics: circular Kepler orbit (2-body), real Earth rotation (GMST), real Sun direction for the current UTC,
// link budget (FSPL / SNR) and Doppler computed from the real formulas. Everything is a SIMULATION.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const $ = (id) => document.getElementById(id);
const MU = 398600.4418, RE = 6371, WE = 7.2921159e-5, UKM = 1000, C = 299792.458;   // km, s, scene unit = 1000 km
const D2R = Math.PI / 180, R2D = 180 / Math.PI;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const F0 = 437.0e6;                                                                    // UHF amateur-sat band
const RF = { ptxSat: 30, gSat: 0, ptxGs: 40, gGs: 12, loss: 2, bw: 12500, nf: 2, snrMin: 8 };   // dBm, dBi, dB, Hz

// ------------------------------------------------------------ version badge
fetch('version.json', { cache: 'no-store' }).then((r) => r.json()).then((v) => {
  $('ver').textContent = `v${v.version} · รอบที่ ${v.build} · ${String(v.sha || '').slice(0, 7)}`;
  $('ver').title = `${v.message || ''}\nbuild ${v.date || ''}`;
}).catch(() => { $('ver').textContent = 'v?'; });

// ------------------------------------------------------------ astronomy helpers
const jd = (ms) => ms / 86400000 + 2440587.5;
const gmst = (ms) => (((280.46061837 + 360.98564736629 * (jd(ms) - 2451545.0)) % 360) + 360) % 360 * D2R;
function sunDir(ms) {
  const n = jd(ms) - 2451545.0, L = 280.460 + 0.9856474 * n, g = (357.528 + 0.9856003 * n) * D2R;
  const lam = (L + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * D2R, eps = (23.439 - 4e-7 * n) * D2R;
  return new THREE.Vector3(Math.cos(lam), Math.cos(eps) * Math.sin(lam), Math.sin(eps) * Math.sin(lam)).normalize();
}

// ------------------------------------------------------------ orbit model
const orb = { alt: 550, inc: 97.6, raan: 40, u0: 0, t0: Date.now() };
function satState(ms) {
  const a = RE + orb.alt, n = Math.sqrt(MU / (a * a * a)), u = orb.u0 * D2R + n * ((ms - orb.t0) / 1000);
  const ci = Math.cos(orb.inc * D2R), si = Math.sin(orb.inc * D2R), cO = Math.cos(orb.raan * D2R), sO = Math.sin(orb.raan * D2R);
  const rot = (x, y) => { const y1 = y * ci, z1 = y * si; return new THREE.Vector3(x * cO - y1 * sO, x * sO + y1 * cO, z1); };
  return { r: rot(a * Math.cos(u), a * Math.sin(u)), v: rot(-a * n * Math.sin(u), a * n * Math.cos(u)), n, a, u };
}
const period = () => { const a = RE + orb.alt; return 2 * Math.PI * Math.sqrt((a * a * a) / MU); };

const GS_LIST = [['Bangkok, TH', 13.7563, 100.5018], ['Chiang Mai, TH', 18.7883, 98.9853], ['Tokyo, JP', 35.6762, 139.6503],
  ['Svalbard, NO', 78.2298, 15.3925], ['Kennedy SC, US', 28.5729, -80.649], ['Sydney, AU', -33.8688, 151.2093]];
const gs = { name: GS_LIST[0][0], lat: GS_LIST[0][1], lon: GS_LIST[0][2], mask: 5 };
const gsEcef = () => { const p = gs.lat * D2R, l = gs.lon * D2R; return new THREE.Vector3(RE * Math.cos(p) * Math.cos(l), RE * Math.cos(p) * Math.sin(l), RE * Math.sin(p)); };
const gsEci = (ms) => gsEcef().applyAxisAngle(new THREE.Vector3(0, 0, 1), gmst(ms));
function look(ms) {
  const s = satState(ms), g = gsEci(ms), rel = s.r.clone().sub(g), range = rel.length(), up = g.clone().normalize();
  const el = Math.asin(clamp(rel.dot(up) / range, -1, 1)) * R2D, th = gmst(ms) + gs.lon * D2R, p = gs.lat * D2R;
  const east = new THREE.Vector3(-Math.sin(th), Math.cos(th), 0), north = new THREE.Vector3(-Math.sin(p) * Math.cos(th), -Math.sin(p) * Math.sin(th), Math.cos(p));
  let az = Math.atan2(rel.dot(east), rel.dot(north)) * R2D; if (az < 0) az += 360;
  return { s, g, rel, range, el, az, up };
}
const rangeAt = (ms) => look(ms).range;
function findPass(from) {
  let t = from, vis = look(t).el >= gs.mask, aos = vis ? from : null, maxEl = vis ? look(t).el : -90;
  for (let i = 0; i < 12000; i++) {
    t += 10000; const el = look(t).el, v = el >= gs.mask;
    if (!vis && v) { aos = t; vis = true; maxEl = el; }
    else if (vis && v) maxEl = Math.max(maxEl, el);
    else if (vis && !v) return { aos, los: t, maxEl, inProgress: aos === from };
  }
  return null;
}

// ------------------------------------------------------------ three.js scene
const cv = $('view3d');
const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, 1, 0.004, 1800); camera.up.set(0, 0, 1);
const controls = new OrbitControls(camera, cv); controls.enableDamping = true; controls.minDistance = 0.08; controls.maxDistance = 90;
const loader = new THREE.TextureLoader(), aniso = renderer.capabilities.getMaxAnisotropy();
const tex = (f, srgb) => { const t = loader.load(f); t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };

// stars
const stars = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 32), new THREE.MeshBasicMaterial({ map: tex('assets/night-sky.png', true), side: THREE.BackSide, depthWrite: false }));
stars.rotation.x = Math.PI / 2; scene.add(stars);
// Earth (day/night shader)
const ER = RE / UKM;
const sunU = { value: new THREE.Vector3(1, 0, 0) };
const earthMat = new THREE.ShaderMaterial({
  uniforms: { dayMap: { value: tex('assets/earth-day.jpg') }, nightMap: { value: tex('assets/earth-night.jpg') }, sunDir: sunU },
  vertexShader: 'varying vec2 vUv; varying vec3 vN; void main(){ vUv=uv; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
  fragmentShader: 'uniform sampler2D dayMap; uniform sampler2D nightMap; uniform vec3 sunDir; varying vec2 vUv; varying vec3 vN;' +
    'void main(){ float d=dot(normalize(vN),normalize(sunDir)); float t=smoothstep(-0.12,0.18,d);' +
    'vec3 day=texture2D(dayMap,vUv).rgb*(0.10+0.95*clamp(d,0.0,1.0)); vec3 night=texture2D(nightMap,vUv).rgb*1.3+texture2D(dayMap,vUv).rgb*0.025;' +
    'vec3 c=mix(night,day,t); float rim=pow(1.0-abs(dot(normalize(vN),vec3(0.0,0.0,1.0))),1.0)*0.0; gl_FragColor=vec4(c+rim,1.0); }',
});
const earthSpin = new THREE.Group(); scene.add(earthSpin);          // rotation.z = GMST
const earthG = new THREE.Group(); earthG.rotation.x = Math.PI / 2; earthSpin.add(earthG);   // local: x=lon0, y=north, -z=lon90E
earthG.add(new THREE.Mesh(new THREE.SphereGeometry(ER, 128, 64), earthMat));
const atmo = new THREE.Mesh(new THREE.SphereGeometry(ER * 1.035, 64, 48), new THREE.ShaderMaterial({
  transparent: true, side: THREE.BackSide, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: 'varying vec3 vN; void main(){ vN=normalize(normalMatrix*normal); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
  fragmentShader: 'varying vec3 vN; void main(){ float i=pow(0.72-dot(vN,vec3(0.0,0.0,1.0)),3.0); gl_FragColor=vec4(0.25,0.55,1.0,1.0)*clamp(i,0.0,1.0)*1.6; }',
}));
scene.add(atmo);
const sunLight = new THREE.DirectionalLight(0xffffff, 1.8); scene.add(sunLight); scene.add(new THREE.AmbientLight(0x6a7a99, 0.35));
const sunCore = new THREE.Mesh(new THREE.SphereGeometry(7, 32, 20), new THREE.MeshBasicMaterial({ color: 0xfff4c0 })); scene.add(sunCore);
const sunGlow = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  gr.addColorStop(0, 'rgba(255,245,190,1)'); gr.addColorStop(0.2, 'rgba(255,205,70,.6)'); gr.addColorStop(1, 'rgba(255,150,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); s.scale.set(90, 90, 1); scene.add(s); return s; })();
const sunLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(1, 0, 0)]), new THREE.LineDashedMaterial({ color: 0xffd34d, dashSize: 0.12, gapSize: 0.08, transparent: true, opacity: 0.85 })); scene.add(sunLine);

// helpers
function ringTex(color) { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.strokeStyle = color; g.lineWidth = 5; g.beginPath(); g.arc(32, 32, 24, 0, 7); g.stroke(); return new THREE.CanvasTexture(c); }
function dotTex(color) { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 2, 32, 32, 30); gr.addColorStop(0, color); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); }
function tagSprite(text, color) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 64; const g = c.getContext('2d');
  g.fillStyle = 'rgba(5,12,24,.8)'; g.fillRect(0, 6, 512, 52); g.strokeStyle = color; g.lineWidth = 2; g.strokeRect(1, 7, 510, 50);
  g.font = 'bold 26px sans-serif'; g.fillStyle = color; g.textAlign = 'center'; g.fillText(text, 256, 42);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, transparent: true, sizeAttenuation: false }));
  s.scale.set(0.12, 0.015, 1); s.renderOrder = 20; return s;
}
const lam = (c) => new THREE.MeshLambertMaterial({ color: c });
const box = (p, sx, sy, sz, c, pos) => { const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), lam(c)); m.position.set(...pos); p.add(m); return m; };

// --- satellite (body frame: +Z zenith, -Z nadir side with antenna, +X velocity, panels along +/-Y)
const satG = new THREE.Group(); scene.add(satG);
const satBody = new THREE.Group(); satG.add(satBody);
const satModel = new THREE.Group(); satBody.add(satModel);
box(satModel, 0.1, 0.1, 0.2, 0xf2b830, [0, 0, 0]);
for (const s of [-1, 1]) { box(satModel, 0.1, 0.17, 0.004, 0x1f62f2, [0, s * 0.145, 0]); box(satModel, 0.1, 0.17, 0.004, 0x1f62f2, [0, s * 0.31, 0]); box(satModel, 0.01, 0.03, 0.01, 0x999999, [0, s * 0.065, 0]); }
box(satModel, 0.05, 0.05, 0.012, 0x20208a, [0, 0, 0.106]);
const whip = new THREE.Mesh(new THREE.CylinderGeometry(0.002, 0.002, 0.2, 6), lam(0xdadae6)); whip.rotation.x = Math.PI / 2; whip.position.set(0.04, 0.04, -0.2); satModel.add(whip);
const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.01, 16), lam(0x111122)); lens.rotation.x = Math.PI / 2; lens.position.set(0, 0, -0.105); satModel.add(lens);
const ax = (v, c) => { const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(...v)]), new THREE.LineBasicMaterial({ color: c })); satModel.add(l); };
ax([0.35, 0, 0], 0xff4040); ax([0, 0.35, 0], 0x40e65a); ax([0, 0, 0.35], 0x4d8cff);
const satMarker = new THREE.Sprite(new THREE.SpriteMaterial({ map: ringTex('#7fe8ff'), depthTest: false, transparent: true, sizeAttenuation: false })); satMarker.scale.set(0.02, 0.02, 1); satG.add(satMarker);
const satTag = tagSprite('SAT-1 (CubeSat)', '#7fe8ff'); satTag.position.set(0, 0, 0); satG.add(satTag);
const satLabelOffset = new THREE.Vector3();

// --- ground station (child of earthG). Local frame: X = east, Y = up, -Z = north
const gsG = new THREE.Group(); earthG.add(gsG);
const gsBase = new THREE.Group(); gsG.add(gsBase);
const mt = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
const gbx = (p, sx, sy, sz, c, pos) => { const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mt(c)); m.position.set(...pos); p.add(m); return m; };
const gcy = (p, r1, r2, h, c, pos, seg = 20) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), mt(c)); m.position.set(...pos); p.add(m); return m; };
gcy(gsBase, 0.21, 0.23, 0.012, 0x59606e, [0, 0.006, 0], 40);                                   // concrete pad
gbx(gsBase, 0.17, 0.07, 0.1, 0xd9dde6, [0.15, 0.047, 0.1]); gbx(gsBase, 0.18, 0.012, 0.11, 0x3a4050, [0.15, 0.088, 0.1]);   // control building + roof
gbx(gsBase, 0.03, 0.04, 0.004, 0x2b3245, [0.15, 0.032, 0.152]); gbx(gsBase, 0.03, 0.02, 0.004, 0x5fa8ff, [0.1, 0.055, 0.152]); gbx(gsBase, 0.03, 0.02, 0.004, 0x5fa8ff, [0.2, 0.055, 0.152]);
gcy(gsBase, 0.004, 0.006, 0.22, 0xb8bcc8, [-0.15, 0.12, 0.09], 8);                              // UHF tower
gbx(gsBase, 0.17, 0.004, 0.004, 0xd0d4dd, [-0.15, 0.21, 0.09]);                                  // yagi boom
for (let k = 0; k < 5; k++) gbx(gsBase, 0.004, 0.0035, 0.075 - k * 0.008, 0xe6e9ef, [-0.21 + k * 0.03, 0.21, 0.09]);   // yagi elements
gcy(gsBase, 0.0015, 0.0015, 0.12, 0xd0d4dd, [-0.17, 0.28, 0.09], 6);                             // whip
{ const bc = new THREE.Mesh(new THREE.SphereGeometry(0.007, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff3030 })); bc.position.set(-0.15, 0.235, 0.09); gsBase.add(bc); }   // beacon
gcy(gsBase, 0.022, 0.03, 0.09, 0xaab0bd, [0, 0.057, 0], 16);                                     // pedestal
const azG = new THREE.Group(); azG.position.y = 0.102; gsBase.add(azG);                         // azimuth axis (vertical)
gcy(azG, 0.05, 0.05, 0.018, 0x8b92a1, [0, 0, 0], 24);
gbx(azG, 0.014, 0.1, 0.03, 0x8b92a1, [0.065, 0.06, 0]); gbx(azG, 0.014, 0.1, 0.03, 0x8b92a1, [-0.065, 0.06, 0]);   // yoke
const elG = new THREE.Group(); elG.position.y = 0.105; azG.add(elG);                            // elevation axis (along X)
gcy(elG, 0.008, 0.008, 0.15, 0x6c7280, [0, 0, 0], 10).rotation.z = Math.PI / 2;
{
  const R = 0.11, f = 0.07, prof = []; for (let i = 0; i <= 20; i++) { const r = (R * i) / 20; prof.push(new THREE.Vector2(r, (r * r) / (4 * f))); }
  const dishMesh = new THREE.Mesh(new THREE.LatheGeometry(prof, 48), new THREE.MeshLambertMaterial({ color: 0xeef1f6, side: THREE.DoubleSide })); dishMesh.rotation.x = -Math.PI / 2; elG.add(dishMesh);   // paraboloid, axis = -Z
  gcy(elG, 0.03, 0.012, 0.04, 0x8b92a1, [0, 0, 0.02], 12).rotation.x = Math.PI / 2;
  const rimZ = -(R * R) / (4 * f), pts = [];
  for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 2 + Math.PI / 4; pts.push(new THREE.Vector3(R * Math.cos(a), R * Math.sin(a), rimZ), new THREE.Vector3(0, 0, -f)); }
  elG.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xd5d9e2 })));    // feed struts
  gcy(elG, 0.012, 0.006, 0.03, 0xffb020, [0, 0, -f], 12).rotation.x = Math.PI / 2;               // feed horn
  gbx(elG, 0.02, 0.02, 0.03, 0x303644, [0, 0, -f + 0.025]);                                       // LNB
}
const dishSt = { az: 0, el: 5 };
const siteLight = new THREE.PointLight(0xfff1d0, 2.2, 2.5, 1.2); siteLight.position.set(0.05, 0.4, -0.3); gsBase.add(siteLight);   // site floodlight (so the station is visible at night)
const gsMarker = new THREE.Sprite(new THREE.SpriteMaterial({ map: ringTex('#ffb020'), depthTest: false, transparent: true, sizeAttenuation: false })); gsMarker.scale.set(0.018, 0.018, 1); gsBase.add(gsMarker);
const gsTag = tagSprite('Ground Station', '#ffb020'); gsTag.position.y = 0.3; gsBase.add(gsTag);
function placeGs() {
  const p = gs.lat * D2R, l = gs.lon * D2R, r = ER;
  const pos = new THREE.Vector3(r * Math.cos(p) * Math.cos(l), r * Math.sin(p), -r * Math.cos(p) * Math.sin(l)), up = pos.clone().normalize();
  const east = new THREE.Vector3(0, 1, 0).cross(up).normalize(), south = east.clone().cross(up);
  gsG.position.copy(pos); gsG.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(east, up, south));
  gsTag.material.map = tagSprite(`Ground Station · ${gs.name}`, '#ffb020').material.map;
}

// --- lines: orbit path, ground track (Earth-fixed), footprint, link
const orbitLine = new THREE.LineLoop(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x7fe8ff, transparent: true, opacity: 0.55 })); scene.add(orbitLine);
const trackPast = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x6a8aa8, transparent: true, opacity: 0.8 }));
const trackFut = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xffe066 })); earthG.add(trackPast, trackFut);
const footLine = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 73 }, () => new THREE.Vector3())), new THREE.LineBasicMaterial({ color: 0x2ee6a0 })); scene.add(footLine);
const coneLines = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 16 }, () => new THREE.Vector3())), new THREE.LineBasicMaterial({ color: 0x2ee6a0, transparent: true, opacity: 0.25 })); scene.add(coneLines);
const linkLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: 0x19d3ff })); scene.add(linkLine);
function rebuildOrbitLine() {
  const pts = [], a = (RE + orb.alt) / UKM, ci = Math.cos(orb.inc * D2R), si = Math.sin(orb.inc * D2R), cO = Math.cos(orb.raan * D2R), sO = Math.sin(orb.raan * D2R);
  for (let k = 0; k < 256; k++) { const u = (k / 256) * Math.PI * 2, x = a * Math.cos(u), y = a * Math.sin(u); pts.push(new THREE.Vector3(x * cO - y * ci * sO, x * sO + y * ci * cO, y * si)); }
  orbitLine.geometry.setFromPoints(pts);
}
function ecefToLocal(v, r) { const k = r / v.length(); return new THREE.Vector3(v.x * k, v.z * k, -v.y * k); }   // ECEF (x,y,z) -> earthG local (x, z, -y)
let lastTrack = 0;
function updateTrack(ms) {
  const T = period() * 1000, N = 140, past = [], fut = [], z = new THREE.Vector3(0, 0, 1), r = ER * 1.004;
  for (let k = -N; k <= N; k++) {
    const t = ms + (k / N) * T; const e = satState(t).r.clone().applyAxisAngle(z, -gmst(t));
    (k <= 0 ? past : fut).push(ecefToLocal(e, r));
    if (k === 0) fut.push(ecefToLocal(e, r));
  }
  trackPast.geometry.setFromPoints(past); trackFut.geometry.setFromPoints(fut);
}

// --- RF waves & packets
const waves = [], packets = [];
const waveGeo = new THREE.SphereGeometry(1, 40, 24);
function spawnWave(origin, color, maxR) {
  const m = new THREE.Mesh(waveGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending, wireframe: false }));
  m.position.copy(origin); m.scale.setScalar(0.01); scene.add(m); waves.push({ m, born: performance.now(), maxR, life: 2400 });
}
const pktTexG = dotTex('#35ff9a'), pktTexO = dotTex('#ffb020');
function spawnPacket(kind, onArrive) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: kind === 'down' ? pktTexG : pktTexO, depthTest: false, transparent: true, sizeAttenuation: false, blending: THREE.AdditiveBlending }));
  s.scale.set(0.014, 0.014, 1); s.renderOrder = 30; scene.add(s); packets.push({ s, kind, born: performance.now(), dur: 1300, onArrive });
}

// ------------------------------------------------------------ satellite attitude
const att = { mode: 'NADIR', q: new THREE.Quaternion(), spin: 0, rigWaiting: false, rate: 2, slewQ: new THREE.Quaternion(), qHold: new THREE.Quaternion() };   // rate: deg per SIM-second
const rig = { mode: null, actual: null, target: null, t: 0 };
try { const bc = new BroadcastChannel('sat-adcs'); bc.onmessage = (e) => { const d = e.data || {}; rig.mode = d.mode; rig.actual = d.actual; rig.target = d.target; rig.t = performance.now(); }; } catch (e) { /* unsupported */ }
const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion();
function basisQ(z, vel) {
  _z.copy(z).normalize(); _x.copy(vel).addScaledVector(_z, -vel.dot(_z)).normalize(); _y.crossVectors(_z, _x);
  return new THREE.Quaternion().setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
}
const TOP = new THREE.Vector3(0, 0, 1);                       // body +Z = "top" face (solar panels / IMU) -> aimed at the Sun
function updateAttitude(s, sunv, dt) {
  if (paused) return;
  const step = att.rate * D2R * dt * warp, lvlh = basisQ(s.r, s.v);
  let qt = null, instant = false;
  if (att.mode === 'NADIR') qt = lvlh;
  else if (att.mode === 'SUN') qt = new THREE.Quaternion().setFromUnitVectors(TOP.clone().applyQuaternion(att.q), sunv).multiply(att.q.clone());
  else if (att.mode === 'SPIN') { att.spin += 5 * D2R * dt * warp; qt = lvlh.clone().multiply(_q.setFromAxisAngle(TOP, att.spin)); }
  else if (att.mode === 'SLEW') { qt = att.slewQ; if (att.q.angleTo(qt) < 0.2 * D2R) { att.mode = 'HOLD'; att.qHold.copy(att.q); log('SAT slew complete → HOLD', '#bfe9ff'); } }
  else if (att.mode === 'HOLD') qt = att.qHold;
  else if (att.mode === 'RIG') {
    const fresh = rig.actual && performance.now() - rig.t < 2500; att.rigWaiting = !fresh;
    if (fresh) { const [r, p, y] = rig.actual; qt = lvlh.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(r * D2R, p * D2R, y * D2R, 'ZYX'))); instant = true; }
  }
  if (qt) { if (instant) att.q.copy(qt); else att.q.rotateTowards(qt, step); }
}
// ---- Sun-pointing planner (ground side): how much must the satellite rotate so that its TOP (+Z) faces the Sun?
function planSun() {
  const zb = TOP.clone().applyQuaternion(att.q), sv = sunDir(simMs), ang = Math.acos(clamp(zb.dot(sv), -1, 1)) * R2D;
  const qd = new THREE.Quaternion().setFromUnitVectors(zb, sv), theta = 2 * Math.acos(clamp(qd.w, -1, 1)) * R2D;
  const qb = att.q.clone().invert().multiply(qd).multiply(att.q);                 // same rotation expressed in the satellite body frame
  const e = new THREE.Euler().setFromQuaternion(qb, 'ZYX');
  return { ang, theta, r: e.x * R2D, p: e.y * R2D, y: e.z * R2D, time: theta / att.rate };
}

// ------------------------------------------------------------ simulation state & UI
const prevGs = new THREE.Vector3();
let simMs = Date.now(), warp = 10, paused = false, camMode = 'earth';
const link = { vis: false, snrDown: -99, snrUp: -99, rr: 0, doppler: 0, fspl: 0, prx: 0 };
const stats = { tx: 0, rx: 0, lost: 0, cmdSent: 0, cmdAck: 0, seq: 0 };
let cmdInFlight = null, lastTlm = 0, lastWave = 0;
const logEl = $('log');
const fmtT = (ms) => new Date(ms).toISOString().replace('T', ' ').slice(11, 19) + 'Z';
function log(text, color) {
  const d = document.createElement('div'); if (color) d.style.color = color; d.textContent = `${fmtT(simMs)}  ${text}`; logEl.appendChild(d);
  while (logEl.childNodes.length > 160) logEl.removeChild(logEl.firstChild); logEl.scrollTop = logEl.scrollHeight;
}
const pill = (t, k) => `<span class="pill ${k}">${t}</span>`;
const rows = (id, arr) => { $(id).innerHTML = arr.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join(''); };

function linkBudget(range) {
  const fspl = 32.44 + 20 * Math.log10(range) + 20 * Math.log10(F0 / 1e6), noise = -174 + 10 * Math.log10(RF.bw) + RF.nf;
  const prxD = RF.ptxSat + RF.gSat + RF.gGs - fspl - RF.loss, prxU = RF.ptxGs + RF.gGs + RF.gSat - fspl - RF.loss;
  return { fspl, prxD, prxU, snrD: prxD - noise, snrU: prxU - noise };
}
function passInfo() {
  const p = findPass(simMs); const out = [];
  if (!p) return [['Next pass', '> 48 h']];
  const dur = (p.los - p.aos) / 1000, fmtM = (s) => `${Math.floor(s / 60)} นาที ${Math.round(s % 60)} วิ`;
  const eta = Math.max(0, (p.aos - simMs) / 1000);
  out.push(['AOS (เริ่มเห็น)', p.inProgress ? pill('กำลังผ่าน', 'ok') : fmtT(p.aos)], ['LOS (หายไป)', fmtT(p.los)], ['ระยะเวลา', fmtM(dur)], ['Max elevation', `${p.maxEl.toFixed(1)}°`]);
  out.push(['อีก (เวลาจำลอง)', p.inProgress ? '-' : fmtM(eta)], ['อีก (เวลาจริง)', p.inProgress ? '-' : `${(eta / warp).toFixed(0)} วินาที`]);
  return out;
}
let lastPassCalc = 0, passRows = [];

// uplink command (ground -> satellite). The planner numbers (SLEW) are computed on the ground and travel inside the command.
const fmtS = (v) => (v >= 0 ? '+' : '') + v.toFixed(1);
function cmdPayload() {
  const cmd = $('cmdSel').value;
  if (cmd === 'SLEW') return { cmd, r: +$('slR').value || 0, p: +$('slP').value || 0, y: +$('slY').value || 0 };
  return { cmd };
}
const cmdText = (c) => (c.cmd === 'SLEW' ? `SLEW R${fmtS(c.r)}° P${fmtS(c.p)}° Y${fmtS(c.y)}°` : c.cmd);
function execCommand(c) {
  if (c.cmd === 'SLEW') { att.slewQ.copy(att.q).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(c.r * D2R, c.p * D2R, c.y * D2R, 'ZYX'))); att.mode = 'SLEW'; }
  else { att.mode = c.cmd; if (c.cmd === 'SPIN') att.spin = 0; }
}
$('btnCmd').onclick = () => {
  const c = cmdPayload();
  if (!link.vis) { $('cmdStat').textContent = '✖ ไม่มีลิงก์ (ดาวเทียมอยู่ใต้ขอบฟ้า) — รอ AOS'; $('cmdStat').style.color = '#ff8a8a'; log('CMD refused: no uplink (below horizon)', '#ff8a8a'); return; }
  if (cmdInFlight) { $('cmdStat').textContent = 'มีคำสั่งกำลังส่งอยู่'; return; }
  if (c.cmd === 'RIG' && !(rig.actual && performance.now() - rig.t < 2500)) log('หมายเหตุ: ยังไม่มีข้อมูลจากแท็บ Ground Rig — ดาวเทียมจะรอข้อมูล', '#ffb020');
  const seq = ++stats.seq, txt = cmdText(c); stats.cmdSent++;
  spawnWave(gsWorld(), 0xffb020, Math.max(link.rangeU * 1.05, 1.2));
  if (link.snrUp < RF.snrMin) { log(`UPLINK #${seq} ${txt} lost (SNR ${link.snrUp.toFixed(1)} dB)`, '#ff8a8a'); return; }
  cmdInFlight = c.cmd; $('cmdStat').textContent = `กำลังส่ง ${txt}…`; $('cmdStat').style.color = '';
  log(`UPLINK #${seq} → ${txt}`, '#ffb020');
  spawnPacket('up', () => {
    execCommand(c); cmdInFlight = null;
    log(`SAT executed ${txt}`, '#bfe9ff'); $('cmdStat').textContent = `✔ ดาวเทียมรับและทำงาน: ${txt}`;
    sendDownlink(`CMD-ACK #${seq} ${txt}`, true);
  });
};
$('btnFill').onclick = () => { const p = planSun(); $('slR').value = p.r.toFixed(1); $('slP').value = p.p.toFixed(1); $('slY').value = p.y.toFixed(1); $('cmdSel').value = 'SLEW'; syncCmdUI(); $('cmdStat').textContent = 'ใส่ค่าที่คำนวณแล้ว — แก้เองได้ แล้วกด Uplink'; $('cmdStat').style.color = ''; };
function syncCmdUI() { $('slewRow').style.display = $('cmdSel').value === 'SLEW' ? '' : 'none'; }
$('cmdSel').onchange = syncCmdUI; syncCmdUI();
function gsWorld() { const v = new THREE.Vector3(); gsG.getWorldPosition(v); return v; }
function sendDownlink(text, isAck) {
  stats.tx++; spawnWave(satG.position, 0x35ff9a, Math.max(link.rangeU * 1.05, 1.2));
  if (!link.vis) return;                                                       // radiated, but nobody is listening
  if (link.snrDown < RF.snrMin) { stats.lost++; log(`DOWNLINK lost (SNR ${link.snrDown.toFixed(1)} dB)`, '#ff8a8a'); return; }
  spawnPacket('down', () => { stats.rx++; if (isAck) stats.cmdAck++; log(`RX ${text} · SNR ${link.snrDown.toFixed(1)} dB · Δf ${(link.doppler / 1000).toFixed(2)} kHz`, '#35ff9a'); });
}

// ------------------------------------------------------------ cameras
function setCam(m) {
  camMode = m; document.querySelectorAll('#camSeg button').forEach((b) => b.classList.toggle('active', b.dataset.cam === m));
  controls.enabled = m !== 'ground'; camera.up.set(0, 0, 1); camera.fov = m === 'ground' ? 70 : 45; camera.updateProjectionMatrix();
  if (m === 'earth') { camera.position.set(14, -17, 10); controls.target.set(0, 0, 0); }
  if (m === 'station') { gsG.updateWorldMatrix(true, false); const g = gsWorld(), q = new THREE.Quaternion().setFromRotationMatrix(gsG.matrixWorld); camera.position.copy(g).add(new THREE.Vector3(-0.95, 0.62, -1.15).applyQuaternion(q)); controls.target.copy(g).add(new THREE.Vector3(0, 0.12, 0).applyQuaternion(q)); prevGs.copy(g); }
  if (m === 'follow') { const s = satState(simMs); const r = s.r.clone().normalize().multiplyScalar(UKM); camera.position.copy(satG.position).add(new THREE.Vector3().copy(r).multiplyScalar(0.0006)).add(new THREE.Vector3(1.5, -2.1, 1.1)); controls.target.copy(satG.position); }
  controls.update();
}
document.querySelectorAll('#camSeg button').forEach((b) => (b.onclick = () => setCam(b.dataset.cam)));

// ------------------------------------------------------------ UI wiring
GS_LIST.forEach(([n]) => { const o = document.createElement('option'); o.textContent = n; $('gsSel').appendChild(o); });
$('gsSel').onchange = () => { const g = GS_LIST[$('gsSel').selectedIndex]; gs.name = g[0]; gs.lat = g[1]; gs.lon = g[2]; placeGs(); lastTrack = 0; lastPassCalc = 0; };
$('gsMask').onchange = () => { gs.mask = clamp(+$('gsMask').value, 0, 30); lastPassCalc = 0; };
for (const id of ['oAlt', 'oInc', 'oRaan']) $(id).onchange = () => { orb.alt = clamp(+$('oAlt').value, 300, 2000); orb.inc = clamp(+$('oInc').value, 0, 180); orb.raan = ((+$('oRaan').value % 360) + 360) % 360; rebuildOrbitLine(); lastTrack = 0; lastPassCalc = 0; };
$('warp').onchange = () => { warp = +$('warp').value; };
$('btnPause').onclick = () => { paused = !paused; $('btnPause').textContent = paused ? '▶ Resume' : '⏸ Pause'; };
$('btnNow').onclick = () => { simMs = Date.now(); lastTrack = 0; lastPassCalc = 0; };
$('btnPass').onclick = () => { const p = findPass(simMs); if (!p) { log('ไม่พบ pass ใน 48 ชม.'); return; } if (!p.inProgress) { simMs = p.aos - 60000; lastTrack = 0; lastPassCalc = 0; log(`ข้ามไปก่อน AOS 60 วินาที (max el ${p.maxEl.toFixed(0)}°)`); } };
$('btnFs').onclick = () => { const w = $('viewWrap'); if (document.fullscreenElement) document.exitFullscreen(); else w.requestFullscreen && w.requestFullscreen(); };
const opt = () => ({ waves: $('oWaves').checked, foot: $('oFoot').checked, path: $('oPath').checked, track: $('oTrack').checked, labels: $('oLabels').checked, scale: +$('oScale').value });

// ------------------------------------------------------------ main loop
let last = performance.now(), hudT = 0, firstJump = true;
function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.1); last = now;
  if (!paused) simMs += dt * 1000 * warp;
  const o = opt(), w = cv.parentElement.clientWidth, h = cv.parentElement.clientHeight;
  if (cv.width !== Math.floor(w * renderer.getPixelRatio()) || cv.height !== Math.floor(h * renderer.getPixelRatio())) { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }

  const L = look(simMs), s = L.s, sun = sunDir(simMs);
  earthSpin.rotation.z = gmst(simMs); sunU.value.copy(sun); sunLight.position.copy(sun).multiplyScalar(50);
  sunCore.position.copy(sun).multiplyScalar(250); sunGlow.position.copy(sunCore.position);
  const prevSat = satG.position.clone();
  satG.position.copy(s.r).multiplyScalar(1 / UKM);
  const eclipse = (() => { const p = s.r.dot(sun); return p < 0 && s.r.clone().addScaledVector(sun, -p).length() < RE; })();
  sunLight.intensity = eclipse ? 0.12 : 1.8;
  updateAttitude(s, sun, dt); satBody.quaternion.copy(att.q);
  sunLine.geometry.setFromPoints([satG.position.clone(), satG.position.clone().addScaledVector(sun, 1.5)]); sunLine.computeLineDistances();
  satModel.scale.setScalar(camMode === 'ground' || camMode === 'station' ? Math.min(o.scale, 0.6) : o.scale);
  const gsW = gsWorld(), gsScale = 0.5 + o.scale * 0.25; gsBase.scale.setScalar(gsScale); gsBase.visible = camMode !== 'ground';

  // dish tracking
  { const tAz = L.az, tEl = clamp(L.el, 3, 90), r = 60 * dt, da = ((tAz - dishSt.az + 540) % 360) - 180;   // mount slews like a real AZ/EL pedestal
    dishSt.az = (dishSt.az + clamp(da, -r, r) + 360) % 360; dishSt.el += clamp(tEl - dishSt.el, -r, r);
    azG.rotation.y = -dishSt.az * D2R; elG.rotation.x = dishSt.el * D2R; }

  // link
  const vis = L.el >= gs.mask, lb = linkBudget(L.range);
  const rr = (rangeAt(simMs + 500) - rangeAt(simMs - 500)) / 1.0;
  Object.assign(link, { vis, snrDown: lb.snrD, snrUp: lb.snrU, rr, doppler: -(rr / C) * F0, fspl: lb.fspl, prx: lb.prxD, rangeU: L.range / UKM });
  linkLine.visible = vis; if (vis) linkLine.geometry.setFromPoints([satG.position, gsW]);

  // footprint + cone
  const a = s.a, rho = Math.acos(clamp((RE / a) * Math.cos(gs.mask * D2R), -1, 1)) - gs.mask * D2R, c = s.r.clone().normalize();
  const e1 = new THREE.Vector3().crossVectors(c, Math.abs(c.z) < 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0)).normalize(), e2 = new THREE.Vector3().crossVectors(c, e1);
  const fp = [], cone = [];
  for (let k = 0; k <= 72; k++) { const b = (k / 72) * Math.PI * 2; fp.push(c.clone().multiplyScalar(Math.cos(rho)).addScaledVector(e1, Math.sin(rho) * Math.cos(b)).addScaledVector(e2, Math.sin(rho) * Math.sin(b)).multiplyScalar((RE * 1.003) / UKM)); }
  for (let k = 0; k < 8; k++) { cone.push(satG.position.clone(), fp[k * 9].clone()); }
  footLine.geometry.setFromPoints(fp); coneLines.geometry.setFromPoints(cone);

  // visibility toggles
  footLine.visible = coneLines.visible = o.foot; orbitLine.visible = o.path; trackPast.visible = trackFut.visible = o.track;
  satTag.visible = gsTag.visible = o.labels; satMarker.visible = gsMarker.visible = true;
  satTag.position.set(0, 0, 0).add(new THREE.Vector3(0, 0, 0)); satTag.center.set(0.5, -1.4); gsTag.center.set(0.5, -1.8);

  // telemetry transmit (every 1.6 s wall)
  if (!paused && now - lastTlm > 1600) { lastTlm = now; const ang = att.mode === 'RIG' && rig.actual ? ` rig=${rig.mode}` : ''; sendDownlink(`TLM #${stats.tx + 1} mode=${att.mode}${ang} sunAng=${planSun().ang.toFixed(1)}° ${eclipse ? 'ECLIPSE' : 'SUNLIT'}`, false); }
  // continuous carrier waves while linked
  if (o.waves && vis && !paused && now - lastWave > 900) { lastWave = now; }

  // waves
  for (let i = waves.length - 1; i >= 0; i--) {
    const wv = waves[i], age = (now - wv.born) / wv.life;
    if (age >= 1 || !o.waves) { scene.remove(wv.m); wv.m.material.dispose(); waves.splice(i, 1); continue; }
    wv.m.scale.setScalar(Math.max(0.02, age * wv.maxR)); wv.m.material.opacity = 0.2 * (1 - age) * (1 - age);
  }
  // packets
  for (let i = packets.length - 1; i >= 0; i--) {
    const p = packets[i], f = (now - p.born) / p.dur;
    if (f >= 1) { scene.remove(p.s); p.s.material.dispose(); packets.splice(i, 1); p.onArrive && p.onArrive(); continue; }
    const from = p.kind === 'down' ? satG.position : gsW, to = p.kind === 'down' ? gsW : satG.position;
    p.s.position.lerpVectors(from, to, f);
  }

  // periodic recompute
  if (now - lastTrack > 2000) { lastTrack = now; updateTrack(simMs); }
  if (now - lastPassCalc > 2500) { lastPassCalc = now; passRows = passInfo(); rows('passOut', passRows); }

  // camera
  if (camMode === 'station') { camera.position.add(gsW.clone().sub(prevGs)); controls.target.add(gsW.clone().sub(prevGs)); prevGs.copy(gsW); }
  if (camMode === 'follow') { camera.position.add(satG.position.clone().sub(prevSat)); controls.target.copy(satG.position); }
  if (camMode === 'ground') { camera.up.copy(L.up); camera.position.copy(gsW).addScaledVector(L.up, 0.003); camera.lookAt(L.el > -2 ? satG.position : camera.position.clone().add(L.up)); }
  atmo.visible = camMode !== 'ground';

  // HUD (10 Hz)
  hudT += dt; if (hudT > 0.1) { hudT = 0; hud(L, s, eclipse, sun); }
  if (camMode !== 'ground') controls.update();
  renderer.render(scene, camera); requestAnimationFrame(frame);
}
let lastSubLat = 0;
function hud(L, s, eclipse, sun) {
  $('clock').textContent = new Date(simMs).toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
  const T = period(), sp = Math.sqrt(MU / s.a), z = new THREE.Vector3(0, 0, 1), e = s.r.clone().applyAxisAngle(z, -gmst(simMs));
  const lat = Math.asin(e.z / e.length()) * R2D; let lon = Math.atan2(e.y, e.x) * R2D;
  rows('orbOut', [['Period', `${(T / 60).toFixed(2)} นาที`], ['Speed', `${sp.toFixed(3)} km/s`], ['Orbit #', Math.floor((simMs - orb.t0) / 1000 / T) + 1], ['Sub-sat lat/lon', `${lat.toFixed(2)}°, ${lon.toFixed(2)}°`], ['Sunlight', eclipse ? pill('ECLIPSE (เงาโลก)', 'warn') : pill('SUNLIT', 'ok')]]);
  $('gsInfo').textContent = `${gs.name} · lat ${gs.lat.toFixed(3)}° lon ${gs.lon.toFixed(3)}° · mask ${gs.mask}°`;
  $('linkPill').className = 'pill ' + (link.vis ? 'ok' : 'off'); $('linkPill').textContent = link.vis ? 'AOS · LINK UP' : 'LOS · NO LINK';
  $('sunPill').className = 'pill ' + (eclipse ? 'warn' : 'ok'); $('sunPill').textContent = eclipse ? 'ECLIPSE' : 'SUNLIT';
  $('linkNote').textContent = link.vis ? '' : 'อยู่ใต้ขอบฟ้า';
  rows('linkOut', [['Dish Az / El (จริง)', `${dishSt.az.toFixed(0)}° / ${dishSt.el.toFixed(0)}°`], ['Azimuth', `${L.az.toFixed(1)}°`], ['Elevation', `${L.el.toFixed(1)}°`], ['Range', `${L.range.toFixed(0)} km`], ['Range rate', `${link.rr.toFixed(2)} km/s`],
    ['Doppler @437 MHz', `${(link.doppler / 1000).toFixed(2)} kHz`], ['FSPL', `${link.fspl.toFixed(1)} dB`], ['RX power (down)', `${link.prx.toFixed(1)} dBm`],
    ['Margin (down)', `${(link.snrDown - RF.snrMin).toFixed(1)} dB`], ['Margin (up)', `${(link.snrUp - RF.snrMin).toFixed(1)} dB`]]);
  const snr = link.vis ? link.snrDown : 0; $('snrBar').style.width = `${clamp(snr / 40, 0, 1) * 100}%`; $('snrTxt').textContent = link.vis ? `SNR ${snr.toFixed(1)} dB (ต้อง ≥ ${RF.snrMin})` : 'SNR -- (no link)';
  const src = att.mode === 'RIG' ? (att.rigWaiting ? 'RIG: รอข้อมูลจากแท็บ Ground Rig…' : `RIG · ${rig.mode === 'HW' ? 'HARDWARE (IMU จริง)' : 'SIMULATION'}`) : `ออนบอร์ด (จำลอง)`;
  const pl = planSun(), mm = (sec) => `${Math.floor(sec / 60)} นาที ${Math.round(sec % 60)} วิ`;
  rows('attOut', [['โหมดท่าทาง', pill(att.mode, 'ok')], ['แหล่งข้อมูล', src]]);
  rows('planOut', [['ด้านบน ↔ ☀ ห่างกัน', pl.ang < 1 ? pill(`${pl.ang.toFixed(1)}° ชี้ตรงแล้ว`, 'ok') : `<b>${pl.ang.toFixed(1)}°</b>`], ['ต้องหมุนรวม', `${pl.theta.toFixed(1)}°`],
    ['Roll / Pitch / Yaw', `${fmtS(pl.r)} / ${fmtS(pl.p)} / ${fmtS(pl.y)}°`], ['ใช้เวลา @ ' + att.rate + '°/s', pl.theta < 0.5 ? '-' : mm(pl.time)]]);
  $('cnt').textContent = `Telemetry TX ${stats.tx} · RX ${stats.rx} · lost ${stats.lost} · Cmd sent ${stats.cmdSent} · ACK ${stats.cmdAck}`;
  $('badge').textContent = `ORBIT SIM · ${warp}× · ${link.vis ? 'LINK UP' : 'no link'}`; $('badge').style.color = link.vis ? '#2ee6a0' : '#7fd6ff';
  $('readout').textContent = `ALT ${orb.alt} km · INC ${orb.inc}° · T ${(T / 60).toFixed(1)} min\nAZ ${L.az.toFixed(0)}° EL ${L.el.toFixed(1)}° RNG ${L.range.toFixed(0)} km`;
}

// ?preset=napa2 : NAPA-2-like SSO (alt ~550 km, i ~97.5 deg, LTAN 14:30). RAAN derived from the Sun's right ascension (approximate, simulated)
if (new URLSearchParams(location.search).get('preset') === 'napa2') {
  const sd = sunDir(Date.now()); const ra = Math.atan2(sd.y, sd.x) * R2D;
  orb.alt = 550; orb.inc = 97.5; orb.raan = (((ra + (14.5 - 12) * 15) % 360) + 360) % 360;
  $('oAlt').value = orb.alt; $('oInc').value = orb.inc; $('oRaan').value = Math.round(orb.raan);
  satTag.material.map = tagSprite('NAPA-2 (จำลองวงโคจร)', '#7fe8ff').material.map;
}
placeGs(); rebuildOrbitLine(); setCam('earth');
const p0 = findPass(simMs); if (p0 && !p0.inProgress) simMs = p0.aos - 60000;
log('Orbit simulation เริ่มต้น · ข้ามไปก่อน pass แรกของ ' + gs.name, '#bfe9ff');
requestAnimationFrame(frame);
window.__orbit = { planSun, execCommand, dishSt, orb, gs, look, satState, period, findPass, att, link, stats, get simMs() { return simMs; }, set simMs(v) { simMs = v; }, setCam, linkBudget };
