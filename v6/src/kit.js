// Building kit of the heavenly palace: materials (with the Codex-drawn textures) and geometry builders
// for roofs, columns, balustrades, stairs, gates, halls, pagodas, pavilions, bridges, rocks and pines.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const TL = new THREE.TextureLoader();
const ready = [];
function tx(name,ext='webp'){
  let resolve,reject;
  ready.push(new Promise((accept,fail)=>{resolve=accept;reject=fail;}));
  const t=TL.load('./tex/'+name+'.'+ext, resolve,undefined,reject);
  t.wrapS=t.wrapT=THREE.RepeatWrapping;
  t.anisotropy=8;t.colorSpace=THREE.SRGBColorSpace;
  return t;
}
export const TEX = {caihua:tx('t1_caihua'), marble:tx('t2_marble_dragon'), doors:tx('t3_doors'),
  roof:tx('t4_roof','jpg'), redDragon:tx('t5_red_dragon'), rock:tx('t7_rock')};
export const texturesReady = Promise.all(ready);

const S = o => new THREE.MeshStandardMaterial(o);
export const M = {
  marble: S({ color: 0xdedad0, roughness: 0.55 }),
  relief: S({ color: 0xe4e0d6, map: TEX.marble, bumpMap: TEX.marble, bumpScale: 2.5, roughness: 0.6 }),
  red: S({ color: 0x8c2a20, roughness: 0.5 }),
  redDragon: S({ map: TEX.redDragon, color: 0xdcd2c8, bumpMap: TEX.redDragon, bumpScale: 2, roughness: 0.45, metalness: 0.15 }),
  wallRed: S({ color: 0x96392d, roughness: 0.85 }),
  roof: S({ map: TEX.roof, color: 0xd0e0dc, bumpMap: TEX.roof, bumpScale: 3, roughness: 0.36, metalness: 0.12 }),
  under: S({ color: 0x3c5a55, roughness: 0.85 }),
  caihua: S({ map: TEX.caihua, color: 0xaeb4b4, roughness: 0.6 }),
  doors: S({ map: TEX.doors, color: 0xc9bfb6, roughness: 0.55 }),
  gold: S({ color: 0xd4aa52, metalness: 1.0, roughness: 0.36 }),
  bronze: S({ color: 0x6e5b3a, metalness: 0.85, roughness: 0.5 }),
  mirror: S({ color: 0x8b9099, roughness: 0.045, metalness: 1.0 }),
  floor: S({ color: 0x777d87, roughness: 0.09, metalness: 0.9 }),
  rock: S({ map: TEX.rock, color: 0xc2c6ca, roughness: 0.95 }),
  moss: S({ color: 0x66794d, roughness: 1 }),
  pine: S({ color: 0x35543b, roughness: 0.9 }),
  bark: S({ color: 0x4d3d33, roughness: 1 }),
  blossom: S({ color: 0xefc0cc, roughness: 0.9 }),
  jade: S({ map: TEX.marble, color: 0x9ccfb2, bumpMap: TEX.marble, bumpScale: 4, roughness: 0.2, emissive: 0x1c3a2b, emissiveIntensity: 0.6 }),
  cloud: S({ color: 0xffffff, roughness: 1, emissive: 0x9aa4b8, emissiveIntensity: 0.55 }),
};

export const V = (x, y, z) => new THREE.Vector3(x, y, z);
const _q = new THREE.Quaternion(), _e = new THREE.Euler();
export function T(x = 0, y = 0, z = 0, ry = 0, sx = 1, sy = sx, sz = sx, rx = 0, rz = 0) {
  return new THREE.Matrix4().compose(V(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), V(sx, sy, sz));
}
// deterministic random
export function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hash2 = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
export function noise2(x, y) { const xi = Math.floor(x), yi = Math.floor(y); let fx = x - xi, fy = y - yi; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1); return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy; }

function geoFrom(pos, uv, idx) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (idx) g.setIndex(idx); g.computeVertexNormals(); return g; }
const flat = g => { const o = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(o.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') o.deleteAttribute(k); return o; };

// box whose texture repeats every `tile` metres (0 = keep 0..1 on every face)
export function box(w, h, d, tile = 0, tv = tile) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (tile) { const uv = g.attributes.uv, s = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) { const k = f * 4 + i; uv.setXY(k, uv.getX(k) * s[f][0] / tile, uv.getY(k) * s[f][1] / tv); } }
  return g;
}

// surface of revolution. profile = [[r, y], ...] walked counter-clockwise (outside on the right); sharp = flat between profile segments
export function revolve(profile, seg = 24, o = {}) {
  const a0 = o.a0 ?? 0, a1 = o.a1 ?? Math.PI * 2, uRep = o.uRep ?? 1, tile = o.tile ?? 1, wob = o.wobble, pos = [], uv = [], idx = [];
  const strip = (pts, v0) => { const base = pos.length / 3; let v = v0;
    for (let i = 0; i < pts.length; i++) { if (i) v += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      for (let j = 0; j <= seg; j++) { const a = a0 + (a1 - a0) * j / seg; let r = pts[i][0]; if (wob) r *= wob(a, pts[i][1], i / (pts.length - 1));
        pos.push(Math.cos(a) * r, pts[i][1], Math.sin(a) * r); uv.push(j / seg * uRep, v / tile); } }
    for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < seg; j++) { const p = base + i * (seg + 1) + j, q = p + seg + 1; idx.push(p, q, p + 1, p + 1, q, q + 1); }
    return v; };
  if (o.sharp) { let v = 0; for (let i = 0; i < profile.length - 1; i++) v = strip([profile[i], profile[i + 1]], v); } else strip(profile, 0);
  return geoFrom(pos, uv, idx);
}

// tube along a polyline with a radius per point
export function tube(pts, rad, seg = 8) {
  const n = pts.length, pos = [], uv = [], idx = [], Tn = V(0, 0, 0), N = V(0, 1, 0), Bn = V(0, 0, 0); let len = 0;
  for (let i = 0; i < n; i++) {
    Tn.copy(pts[Math.min(i + 1, n - 1)]).sub(pts[Math.max(i - 1, 0)]).normalize();
    if (i === 0 && Math.abs(Tn.y) > 0.9) N.set(1, 0, 0);
    Bn.crossVectors(Tn, N).normalize(); N.crossVectors(Bn, Tn).normalize();
    if (i) len += pts[i].distanceTo(pts[i - 1]);
    const r = typeof rad === 'number' ? rad : rad[i];
    for (let j = 0; j <= seg; j++) { const a = j / seg * Math.PI * 2, c = Math.cos(a) * r, s = Math.sin(a) * r;
      pos.push(pts[i].x + N.x * c + Bn.x * s, pts[i].y + N.y * c + Bn.y * s, pts[i].z + N.z * c + Bn.z * s); uv.push(j / seg, len / (r * 6 + 0.01)); }
  }
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < seg; j++) { const a = i * (seg + 1) + j, b = a + seg + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  return geoFrom(pos, uv, idx);
}

// Collects geometry per material (merged into one mesh each) and instanced parts; also the colliders of what it builds.
export class Build {
  constructor() { this.parts = new Map(); this.inst = new Map(); this.colliders = []; this.tag = ''; }     // tag '@m': drawn in the lake's mirror as well
  add(mat, geo, m) { if (m) geo.applyMatrix4(m); let a = this.parts.get(mat); if (!a) this.parts.set(mat, a = []); a.push(flat(geo)); return this; }
  put(key, mk, mat, m) { key += this.tag; let e = this.inst.get(key); if (!e) this.inst.set(key, e = { geo: mk(), mat, ms: [] }); e.ms.push(m); return this; }
  // colliders: oriented box, vertical cylinder, sphere, ring slab
  cbox(cx, cy, cz, hx, hy, hz, ry = 0, rx = 0) { const m = T(cx, cy, cz, ry, 1, 1, 1, rx); this.colliders.push({ t: 'b', inv: m.clone().invert(), m, h: V(hx, hy, hz), c: V(cx, cy, cz), R: Math.hypot(hx, hy, hz) }); }
  ccyl(x, z, r, y0, y1) { this.colliders.push({ t: 'c', x, z, r, y0, y1 }); }
  csph(x, y, z, r) { this.colliders.push({ t: 's', x, y, z, r }); }
  cring(x, z, r0, r1, y0, y1, a0 = 0, a1 = Math.PI * 2) { this.colliders.push({ t: 'r', x, z, r0, r1, y0, y1, a0, a1 }); }
  finish(group, shadow = true) {
    for (const [mat, geos] of this.parts) { const mesh = new THREE.Mesh(mergeGeometries(geos), mat); mesh.castShadow = mesh.receiveShadow = shadow; group.add(mesh); }
    for (const [key, e] of this.inst) { const im = new THREE.InstancedMesh(e.geo, e.mat, e.ms.length); if (key.endsWith('@m') || /^(rock|pine)/.test(key)) im.layers.enable(1); e.ms.forEach((m, i) => im.setMatrixAt(i, m)); im.instanceMatrix.needsUpdate = true;
      im.castShadow = im.receiveShadow = shadow; im.frustumCulled = false; group.add(im); }
    this.parts.clear(); this.inst.clear(); return group;
  }
}

// ---------- roofs ----------
// faces = [{A, B, RA, RB}] in plan ([x, z]), listed clockwise seen from above; every face sweeps from its eave A-B up to RA-RB.
// H = full height at t = 1; t1 < 1 cuts the roof off (a skirt roof around a wall). Returns nothing; adds tile, soffit and gold trim.
function roofFaces(b, m, faces, H, o = {}) {
  const NS = o.ns ?? 14, NT = o.nt ?? 8, t1 = o.t1 ?? 1, lift = o.lift ?? H * 0.22, thick = o.thick ?? H * 0.05, tile = o.tile ?? 3, pw = o.pow ?? 1.55;
  const P = [], U = [], I = [], P2 = [], U2 = [], I2 = [], P3 = [], U3 = [], I3 = [];
  for (const f of faces) {
    const base = P.length / 3, ex = f.B[0] - f.A[0], ez = f.B[1] - f.A[1], el = Math.hypot(ex, ez), dx = ex / el, dz = ez / el;
    const mx = (f.RA[0] + f.RB[0] - f.A[0] - f.B[0]) / 2, mz = (f.RA[1] + f.RB[1] - f.A[1] - f.B[1]) / 2, slope = Math.hypot(mx, mz, H);
    for (let j = 0; j <= NT; j++) for (let i = 0; i <= NS; i++) {
      const s = i / NS, t = j / NT * t1, c = Math.abs(2 * s - 1);
      const ax = f.A[0] + ex * s, az = f.A[1] + ez * s, rx = f.RA[0] + (f.RB[0] - f.RA[0]) * s, rz = f.RA[1] + (f.RB[1] - f.RA[1]) * s;
      const x = ax + (rx - ax) * t, z = az + (rz - az) * t, y = H * Math.pow(t, pw) + lift * Math.pow(c, 3.2) * Math.pow(1 - t, 3);
      P.push(x, y, z); U.push(((x - f.A[0]) * dx + (z - f.A[1]) * dz) / tile, t * slope / tile);
      P2.push(x, y - thick * (1 - t * 0.6), z); U2.push(s * el / 14, t * 2);
    }
    for (let j = 0; j < NT; j++) for (let i = 0; i < NS; i++) { const a = base + j * (NS + 1) + i, c = a + NS + 1; I.push(a, a + 1, c, a + 1, c + 1, c); I2.push(a, c, a + 1, a + 1, c, c + 1); }
    // eave edge: a gold band between the tile surface and the soffit
    const b3 = P3.length / 3;
    for (let i = 0; i <= NS; i++) { const k = (base + i) * 3; P3.push(P[k], P[k + 1] + thick * 0.25, P[k + 2], P[k], P[k + 1] - thick * 1.1, P[k + 2]); U3.push(i / NS, 1, i / NS, 0); }
    for (let i = 0; i < NS; i++) { const a = b3 + i * 2; I3.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
    // hip ridge along the left edge of the face, ending in an upturned tip
    const hp = []; for (let j = 0; j <= NT; j++) { const k = (base + j * (NS + 1)) * 3; hp.push(V(P[k], P[k + 1] + thick * 0.3, P[k + 2])); }
    const rr = o.ridge ?? H * 0.035; b.add(o.ridgeMat ?? M.gold, tube(hp, hp.map((_, j) => rr * (0.75 + 0.35 * j / NT)), 6), m.clone());
    const tip = hp[0], out = V(tip.x - hp[1].x, 0, tip.z - hp[1].z).normalize();
    b.add(M.gold, new THREE.ConeGeometry(rr * 1.1, rr * 6, 6), m.clone().multiply(T(tip.x + out.x * rr * 1.5, tip.y + rr * 2.4, tip.z + out.z * rr * 1.5, Math.atan2(out.x, out.z), 1, 1, 1, 0.6)));
  }
  b.add(o.mat ?? M.roof, geoFrom(P, U, I), m.clone()); b.add(M.under, geoFrom(P2, U2, I2), m.clone()); b.add(M.gold, geoFrom(P3, U3, I3), m.clone());
}
// hip roof over a w x d rectangle (eave outline), ridge along x
export function hipRoof(b, m, w, d, H, o = {}) {
  const r = Math.max(0, (w - d * (o.hipK ?? 0.92)) / 2), hw = w / 2, hd = d / 2;
  roofFaces(b, m, [
    { A: [-hw, hd], B: [hw, hd], RA: [-r, 0], RB: [r, 0] }, { A: [hw, hd], B: [hw, -hd], RA: [r, 0], RB: [r, 0] },
    { A: [hw, -hd], B: [-hw, -hd], RA: [r, 0], RB: [-r, 0] }, { A: [-hw, -hd], B: [-hw, hd], RA: [-r, 0], RB: [-r, 0] }], H, o);
  if ((o.t1 ?? 1) >= 1) {   // main ridge with two curled ridge-end beasts and a pearl
    const rh = H * 0.11;
    b.add(M.gold, box(r * 2 + rh, rh, rh * 0.55), m.clone().multiply(T(0, H + rh * 0.3, 0)));
    for (const sx of [-1, 1]) { b.add(M.gold, new THREE.SphereGeometry(rh * 0.9, 10, 8), m.clone().multiply(T(sx * (r + rh * 0.2), H + rh * 0.9, 0, 0, 0.8, 1.5, 0.6)));
      b.add(M.gold, new THREE.ConeGeometry(rh * 0.45, rh * 2.2, 6), m.clone().multiply(T(sx * (r - rh * 0.5), H + rh * 2.0, 0, 0, 1, 1, 1, 0, sx * 0.7))); }
    b.add(M.gold, new THREE.SphereGeometry(rh * 0.7, 12, 10), m.clone().multiply(T(0, H + rh * 1.3, 0)));
  }
}
// pyramid roof over an n-sided polygon of circumradius R (r1 = radius where it is cut, for stacked eaves)
export function polyRoof(b, m, n, R, H, o = {}) {
  const faces = [], ph = o.phase ?? Math.PI / n;
  for (let i = 0; i < n; i++) { const a0 = ph - i * 2 * Math.PI / n, a1 = ph - (i + 1) * 2 * Math.PI / n;
    faces.push({ A: [Math.cos(a0) * R, Math.sin(a0) * R], B: [Math.cos(a1) * R, Math.sin(a1) * R], RA: [0, 0], RB: [0, 0] }); }
  roofFaces(b, m, faces, H, { ns: 8, nt: 6, ...o });
  if ((o.t1 ?? 1) >= 1 && !o.noFinial) { const f = R * 0.07;   // finial: stacked pearls and a spike
    b.add(M.gold, revolve([[0.01, 0], [f * 1.6, f * 0.4], [f * 0.9, f * 1.6], [f * 1.5, f * 2.8], [f * 0.5, f * 4.2], [f * 0.9, f * 5.0], [0.01, f * 8]], 10), m.clone().multiply(T(0, H * 0.97, 0))); }
}

// ---------- small parts ----------
export const colGeo = (r, h, uRep = 2) => () => {
  const g = [revolve([[r * 1.55, 0], [r * 1.55, r * 0.35], [r * 1.25, r * 0.5], [r * 1.42, r * 0.95], [r * 1.02, r * 1.35]], 20, { uRep: 4, tile: r * 2 }),
    revolve([[r * 1.0, r * 1.35], [r * 0.9, h - r * 0.6]], 20, { uRep, tile: Math.PI * r / uRep * 2 }),
    revolve([[r * 0.9, h - r * 0.6], [r * 1.25, h - r * 0.3], [r * 1.25, h]], 20, { uRep: 4, tile: r * 2, sharp: true })];
  return mergeGeometries(g.map(flat));
};
const postGeo = (h, w) => () => mergeGeometries([box(w, h, w, w * 2), new THREE.SphereGeometry(w * 0.72, 8, 6).applyMatrix4(T(0, h / 2 + w * 0.55, 0, 0, 1, 1.25, 1)), box(w * 1.25, w * 0.3, w * 1.25).applyMatrix4(T(0, h / 2, 0))].map(flat));
// balustrade along a polyline (posts at regular spacing, carved panels between)
export function balustrade(b, pts, o = {}) {
  const h = o.h ?? 3.2, step = o.step ?? 9, w = h * 0.2, key = 'post' + h;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], c = pts[i + 1], len = a.distanceTo(c), n = Math.max(1, Math.round(len / step)), ry = Math.atan2(-(c.z - a.z), c.x - a.x), rz = Math.atan2(c.y - a.y, Math.hypot(c.x - a.x, c.z - a.z));
    for (let k = 0; k < n; k++) { const p = a.clone().lerp(c, k / n), q = a.clone().lerp(c, (k + 0.5) / n), L = len / n;
      b.put(key, postGeo(h, w), M.marble, T(p.x, p.y + h / 2, p.z, ry));
      b.put('panel' + h, () => box(1, h * 0.62, w * 0.45, 0), M.relief, T(q.x, q.y + h * 0.36, q.z, ry, L, 1, 1, 0, rz)); }
    if (i === pts.length - 2 && !o.open) b.put(key, postGeo(h, w), M.marble, T(c.x, c.y + h / 2, c.z, ry));
  }
}
export const ringPts = (cx, y, cz, r, a0, a1, n) => { const p = []; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; p.push(V(cx + Math.cos(a) * r, y, cz + Math.sin(a) * r)); } return p; };
export const rectPts = (cx, y, cz, w, d) => [V(cx - w / 2, y, cz + d / 2), V(cx + w / 2, y, cz + d / 2), V(cx + w / 2, y, cz - d / 2), V(cx - w / 2, y, cz - d / 2), V(cx - w / 2, y, cz + d / 2)];

// stair flight: starts at the origin, climbs toward -z. Solid wedge down to yBottom below the flight's own start.
export function stairs(b, m, width, run, rise, o = {}) {
  const n = o.steps ?? Math.max(4, Math.round(rise / 1.6)), dz = run / n, dy = rise / n, hw = width / 2, tile = o.tile ?? 6, yb = o.bottom ?? -40, P = [], U = [], I = [];
  for (let i = 0; i < n; i++) { const z0 = -i * dz, z1 = -(i + 1) * dz, y0 = i * dy, y1 = (i + 1) * dy, k = P.length / 3;
    P.push(-hw, y0, z0, hw, y0, z0, -hw, y1, z0, hw, y1, z0, -hw, y1, z0, hw, y1, z0, -hw, y1, z1, hw, y1, z1);
    U.push(0, y0 / tile, width / tile, y0 / tile, 0, y1 / tile, width / tile, y1 / tile, 0, 0, width / tile, 0, 0, dz / tile, width / tile, dz / tile);
    I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2, k + 4, k + 5, k + 6, k + 5, k + 7, k + 6); }
  b.add(o.mat ?? M.marble, geoFrom(P, U, I), m.clone());
  // side walls
  const W = [], WU = [], WI = [];
  for (const sx of [-1, 1]) { const k = W.length / 3; W.push(sx * hw, 0, 0, sx * hw, rise, -run, sx * hw, yb, -run, sx * hw, yb, 0); WU.push(0, 0, run / 40, rise / 40, run / 40, yb / 40, 0, yb / 40);
    if (sx > 0) WI.push(k, k + 3, k + 1, k + 1, k + 3, k + 2); else WI.push(k, k + 1, k + 3, k + 1, k + 2, k + 3); }
  b.add(M.relief, geoFrom(W, WU, WI), m.clone());
  if (o.ramp) {   // carved dragon ramp down the middle
    const g = new THREE.PlaneGeometry(o.ramp, Math.hypot(run, rise), 1, 1); const uv = g.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i) * 1, uv.getY(i) * Math.hypot(run, rise) / o.ramp);
    b.add(M.relief, g, m.clone().multiply(T(0, rise / 2 + dy * 1.1, -run / 2, 0, 1, 1, 1, -Math.PI / 2 + Math.atan2(rise, run))));
    for (const sx of [-1, 1]) b.add(M.marble, box(o.ramp * 0.06, dy * 1.6, Math.hypot(run, rise)), m.clone().multiply(T(sx * o.ramp * 0.53, rise / 2 + dy * 1.2, -run / 2, 0, 1, 1, 1, Math.atan2(rise, run))));
  }
}

// wall with arched gateways: arches = [{x, w, h}], built in the x-y plane, centred on x, base at y = 0
export function archWall(b, m, W, H, depth, arches, mat = M.wallRed) {
  const s = new THREE.Shape(); s.moveTo(-W / 2, 0);
  const sorted = [...arches].sort((a, c) => a.x - c.x);
  for (const a of sorted) { const r = a.w / 2; s.lineTo(a.x - r, 0); s.lineTo(a.x - r, a.h - r); s.absarc(a.x, a.h - r, r, Math.PI, 0, true); s.lineTo(a.x + r, 0); }
  s.lineTo(W / 2, 0); s.lineTo(W / 2, H); s.lineTo(-W / 2, H); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 14 }); g.translate(0, 0, -depth / 2);
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 30, uv.getY(i) / 30);
  b.add(mat, g, m.clone());
  for (const a of arches) { const r = a.w / 2;   // white stone surround on both faces
    for (const sz of [-1, 1]) { b.add(M.relief, new THREE.TorusGeometry(r + 1.2, 2.2, 6, 20, Math.PI), m.clone().multiply(T(a.x, a.h - r, sz * depth / 2)));
      for (const sx of [-1, 1]) b.add(M.relief, box(4.4, a.h - r, 3, 6), m.clone().multiply(T(a.x + sx * (r + 1.2), (a.h - r) / 2, sz * depth / 2))); } }
}

// ---------- buildings ----------
// A hall: perimeter columns, a walled core with lattice doors, painted beams, bracket band and one or two hip roofs. Origin: centre of its floor.
export function hall(b, m, o) {
  const { w, d, colH } = o, bays = o.bays ?? 9, dbays = o.dbays ?? 3, cr = o.colR ?? colH * 0.045, over = o.over ?? colH * 0.36, key = 'hcol' + colH + '_' + cr;
  const bx = w / bays, bz = d / dbays;
  for (let i = 0; i <= bays; i++) for (let j = 0; j <= dbays; j++) if (i === 0 || i === bays || j === 0 || j === dbays)
    b.put(key, colGeo(cr, colH, 1), M.redDragon, m.clone().multiply(T(-w / 2 + i * bx, 0, -d / 2 + j * bz)));
  // core walls with doors: one bay in from the front, flush elsewhere
  const cw = w - bx * 0.5, cd = d - bz * 1.1, wh = colH * 0.82;
  const core = box(cw, wh, cd, 0); const uv = core.attributes.uv, rep = [cd / (wh * 1.78), cd / (wh * 1.78), 1, 1, cw / (wh * 1.78), cw / (wh * 1.78)];
  for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) { const k = f * 4 + i; uv.setX(k, uv.getX(k) * Math.max(1, Math.round(rep[f]))); }
  b.add(M.doors, core, m.clone().multiply(T(0, wh / 2, -bz * 0.25)));
  // lintel beams and the bracket band (painted)
  const bh = colH * 0.13;
  const ring = (y, h, gw, gd, mat, tile) => { for (const [sx, sz, ry, len] of [[0, 1, 0, gw], [0, -1, 0, gw], [1, 0, Math.PI / 2, gd], [-1, 0, Math.PI / 2, gd]])
    b.add(mat, box(len + (sx ? 0 : h * 0.3), h, h * 0.5, tile, h), m.clone().multiply(T(sx * gw / 2, y + h / 2, sz * gd / 2, ry))); };
  ring(colH - bh, bh, w, d, M.caihua, bh * 1.78);
  const by = colH, bk = colH * 0.14;
  b.add(M.caihua, box(w + bk * 1.6, bk, d + bk * 1.6, bk * 1.78, bk), m.clone().multiply(T(0, by + bk / 2, 0)));
  for (let i = 0; i <= bays * 2; i++) for (const sz of [-1, 1]) b.put('brk' + bk, () => box(bk * 0.5, bk * 0.5, bk * 1.3), M.under, m.clone().multiply(T(-w / 2 + i * bx / 2, by + bk * 0.25, sz * (d / 2 + bk * 0.9))));
  for (let j = 0; j <= dbays * 2; j++) for (const sx of [-1, 1]) b.put('brk' + bk, () => box(bk * 0.5, bk * 0.5, bk * 1.3), M.under, m.clone().multiply(T(sx * (w / 2 + bk * 0.9), by + bk * 0.25, -d / 2 + j * bz / 2, Math.PI / 2)));
  const ey = by + bk * 0.7, rw = w + over * 2, rd = d + over * 2, rH = o.roofH ?? d * 0.42;
  let top;
  if (o.double) {   // lower skirt roof, upper storey band, upper roof
    const cut = 0.42, H1 = rH * 1.0; hipRoof(b, m.clone().multiply(T(0, ey, 0)), rw, rd, H1, { t1: cut, lift: over * 0.36, tile: o.tile });
    const uw = w * 0.86, ud = d * 0.72, uy = ey + H1 * Math.pow(cut, 1.55) - 1, uh = colH * 0.34;
    b.add(M.doors, box(uw, uh, ud, uh * 1.78, uh), m.clone().multiply(T(0, uy + uh / 2, 0)));
    b.add(M.caihua, box(uw + bk * 1.4, bk * 0.9, ud + bk * 1.4, bk * 1.6, bk * 0.9), m.clone().multiply(T(0, uy + uh + bk * 0.45, 0)));
    hipRoof(b, m.clone().multiply(T(0, uy + uh + bk * 0.7, 0)), uw + over * 2, ud + over * 2, rH, { lift: over * 0.36, tile: o.tile }); top = uy + uh + bk * 0.7 + rH;
  } else { hipRoof(b, m.clone().multiply(T(0, ey, 0)), rw, rd, rH, { lift: over * 0.36, tile: o.tile }); top = ey + rH; }
  return top;
}

// n-sided open pavilion; origin at the centre of its floor
export function pavilion(b, m, R, o = {}) {
  const n = o.n ?? 6, colH = o.colH ?? R * 1.15, cr = R * 0.055;
  b.add(M.marble, revolve([[R * 1.35, -R * 0.2], [R * 1.35, -R * 0.07], [R * 1.2, -R * 0.07], [R * 1.2, 0], [0.01, 0]], n, { sharp: true, tile: 6, uRep: n }), m.clone().multiply(T(0, 0, 0, Math.PI / n)));
  for (let i = 0; i < n; i++) { const a = Math.PI / n + i * 2 * Math.PI / n; b.put('pcol' + R, colGeo(cr, colH, 1), M.red, m.clone().multiply(T(Math.cos(a) * R, 0, Math.sin(a) * R))); }
  b.add(M.caihua, revolve([[R * 1.06, colH * 0.86], [R * 1.06, colH], [R * 0.96, colH], [R * 0.96, colH * 0.86], [R * 1.06, colH * 0.86]], n, { sharp: true, tile: colH * 0.14, uRep: n * 2 }), m.clone().multiply(T(0, 0, 0, Math.PI / n)));
  polyRoof(b, m.clone().multiply(T(0, colH, 0)), n, R * 1.55, R * (o.roofK ?? 0.95), { lift: R * 0.34, tile: o.tile ?? 1.2, ridge: R * 0.035 });
  return colH + R * 0.95;
}

// pagoda with n storeys; origin at the centre of its base
export function pagoda(b, m, R, storeys = 7, o = {}) {
  let y = 0; const n = 8, sh = R * 0.62;
  b.add(M.marble, revolve([[R * 1.6, -R * 0.25], [R * 1.6, 0], [0.01, 0]], n, { sharp: true, tile: 8, uRep: n }), m.clone().multiply(T(0, 0, 0, Math.PI / n)));
  for (let k = 0; k < storeys; k++) { const r = R * (1 - k * 0.075), h = sh * (1 - k * 0.04);
    b.add(M.doors, revolve([[r, y], [r, y + h]], n, { uRep: n, tile: h, sharp: true }), m.clone().multiply(T(0, 0, 0, Math.PI / n)));
    for (let i = 0; i < n; i++) { const a = Math.PI / n + i * 2 * Math.PI / n; b.put('gcol', () => new THREE.CylinderGeometry(1, 1, 1, 8), M.red, m.clone().multiply(T(Math.cos(a) * r * 1.01, y + h / 2, Math.sin(a) * r * 1.01, 0, r * 0.05, h, r * 0.05))); }
    b.add(M.caihua, revolve([[r * 1.04, y + h * 0.84], [r * 1.04, y + h], [r * 0.9, y + h]], n, { uRep: n * 2, tile: h * 0.16, sharp: true }), m.clone().multiply(T(0, 0, 0, Math.PI / n)));
    const last = k === storeys - 1;
    polyRoof(b, m.clone().multiply(T(0, y + h, 0)), n, r * 1.5, last ? r * 1.1 : r * 0.62, { t1: last ? 1 : 0.5, lift: r * 0.2, tile: 1.4, ridge: r * 0.03 });
    y += h + (last ? r * 1.1 : r * 0.62 * Math.pow(0.5, 1.55));
  }
  return y;
}

// stone arch bridge between two points (deck follows a shallow arc); width w
export function archBridge(b, A, B_, w, rise) {
  const L = Math.hypot(B_.x - A.x, B_.z - A.z), d = Math.max(3, L * 0.035), s = new THREE.Shape();
  s.moveTo(-L / 2, 0); s.quadraticCurveTo(0, rise * 2, L / 2, 0); s.lineTo(L / 2, -d); s.lineTo(L * 0.36, -d); s.absellipse(0, -d, L * 0.36, rise * 0.85 + d * 0.2, 0, Math.PI, false); s.lineTo(-L / 2, -d); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false, curveSegments: 20 }); g.translate(0, 0, -w / 2);
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 14, uv.getY(i) / 14);
  const ry = Math.atan2(-(B_.z - A.z), B_.x - A.x), dy = B_.y - A.y, m = T((A.x + B_.x) / 2, (A.y + B_.y) / 2, (A.z + B_.z) / 2, ry, 1, 1, 1, 0, Math.atan2(dy, L));
  b.add(M.relief, g, m);
  for (const sz of [-1, 1]) { const pts = []; for (let i = 0; i <= 12; i++) { const t = i / 12, x = (t - 0.5) * L, y = 4 * rise * t * (1 - t); pts.push(V(x, y, sz * (w / 2 - 0.3)).applyMatrix4(m)); } balustrade(b, pts, { h: 1.6, step: L / 12 + 0.01 }); }
}

// ---------- rocks, trees ----------
// weathered rock body of revolution: prof(t) gives the radius factor from bottom (t=0) to top (t=1); top cap gets moss
export function rockBody(b, m, R, H, prof, seed = 1, o = {}) {
  const rows = o.rows ?? 14, seg = o.seg ?? 22, pr = [];
  for (let i = 0; i <= rows; i++) { const t = i / rows; pr.push([Math.max(0.02, R * prof(t)), H * t]); }
  const wob = (a, y, t) => 1 + (noise2(a * 3.1 + seed * 7, y / H * 2.2 + seed) - 0.5) * 0.42 + (noise2(a * 9.5 + seed, y / H * 6 + 3) - 0.5) * 0.2 + (noise2(a * 22 + seed * 3, y * 0.01) - 0.5) * 0.09;
  b.add(M.rock, revolve(pr, seg, { wobble: wob, uRep: Math.max(2, Math.round(R / 40)), tile: Math.max(40, R * 0.6) }), m.clone());
  if (o.cap !== false) { const rt = R * prof(1); b.add(o.capMat ?? M.moss, revolve([[rt * 1.12, H - 0.5], [rt * 1.0, H + (o.capH ?? 1.2)], [0.01, H + (o.capH ?? 1.2)]], seg, { wobble: (a, y) => 1 + (noise2(a * 3.1 + seed * 7, 2.2 + seed) - 0.5) * 0.42 + (noise2(a * 9.5 + seed, 9) - 0.5) * 0.2, tile: 20 }), m.clone()); }
}
export const islandProf = t => Math.pow(t, 0.55) * (0.92 + 0.08 * Math.sin(t * 9));                 // inverted cone: point at the bottom
export const peakProf = t => (1 - 0.82 * Math.pow(t, 1.35)) * (1 + 0.10 * Math.sin(t * 13 + 1));    // karst tower
export const cragProf = t => 1.25 - 0.55 * Math.pow(t, 2.2) + 0.08 * Math.sin(t * 10);

// an old pine: leaning twisted trunk, flat layered crowns. Returns {bark, pine} geometries (unit height about 1).
const pineCache = new Map();
export function pineGeo(variant = 0) {
  if (pineCache.has(variant)) return pineCache.get(variant);
  const R = rng(91 + variant * 17), bark = [], leaf = [];
  const lean = 0.25 + R() * 0.35, tp = []; let p = V(0, 0, 0);
  for (let i = 0; i <= 8; i++) { const t = i / 8; tp.push(p.clone()); p = p.clone().add(V(lean * 0.16 * (1 + t) + (R() - 0.5) * 0.09, 0.115, (R() - 0.5) * 0.11)); }
  bark.push(tube(tp, tp.map((_, i) => 0.07 * (1 - i / 8 * 0.72)), 7));
  const pad = (c, r) => { const g = new THREE.IcosahedronGeometry(1, 1); const q = g.attributes.position; for (let i = 0; i < q.count; i++) { const k = 1 + (hash2(q.getX(i) * 9 + r, q.getZ(i) * 7) - 0.5) * 0.5; q.setXYZ(i, q.getX(i) * k, q.getY(i) * (q.getY(i) > 0 ? 0.3 : 0.12), q.getZ(i) * k); }
    g.computeVertexNormals(); g.applyMatrix4(T(c.x, c.y, c.z, R() * 6, r, r, r)); leaf.push(g); };
  const nb = 5 + Math.floor(R() * 3);
  for (let k = 0; k < nb; k++) { const t0 = 0.4 + k / nb * 0.6, base = tp[Math.min(8, Math.floor(t0 * 8))], ang = k * 2.4 + R(), len = 0.22 + R() * 0.3 * (1.2 - t0);
    const tipP = base.clone().add(V(Math.cos(ang) * len, 0.03 + R() * 0.06, Math.sin(ang) * len)), midP = base.clone().lerp(tipP, 0.5).add(V(0, 0.04, 0));
    bark.push(tube([base, midP, tipP], [0.022, 0.016, 0.008], 5)); pad(tipP, 0.13 + R() * 0.1); if (R() > 0.4) pad(midP.clone().add(V((R() - 0.5) * 0.1, 0.03, (R() - 0.5) * 0.1)), 0.08 + R() * 0.06); }
  pad(tp[8].clone().add(V(0, 0.02, 0)), 0.17);
  const out = { bark: mergeGeometries(bark.map(flat)), leaf: mergeGeometries(leaf.map(flat)) }; pineCache.set(variant, out); return out;
}
export function pine(b, x, y, z, s, ry = 0, variant = 0, blossom = false) {
  const m = T(x, y, z, ry, s); b.put('pineB' + variant, () => pineGeo(variant).bark, M.bark, m); b.put('pineL' + variant + (blossom ? 'b' : ''), () => pineGeo(variant).leaf, blossom ? M.blossom : M.pine, m);
}

// puffy little cloud (what immortals ride, and decoration)
export function cloudGeo(seed = 1) { const R = rng(seed), g = [];
  for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283, r = i ? 0.55 + R() * 0.25 : 0, s = i ? 0.42 + R() * 0.22 : 0.62; g.push(new THREE.SphereGeometry(s, 10, 8).applyMatrix4(T(Math.cos(a) * r, (R() - 0.5) * 0.12, Math.sin(a) * r * 0.8, 0, 1, 0.55, 1))); }
  return mergeGeometries(g.map(flat)); }
