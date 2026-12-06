// The world: where everything stands. Layout follows the concept picture a1_world:
// sky stair and gate in the south, main palace on its terrace in the middle, ring cloister and mirror lake in the west,
// jade ring on a crag in the east, floating isles in the north-west, long bridge to the moon palace in the north-east.
// +x = east, -z = north, y = up, metres. The top of the cloud sea is around y = 0.
import * as THREE from 'three';
import { M, V, T, Build, box, revolve, tube, ringPts,
  islandProf, peakProf, cragProf, rng, cloudGeo } from './kit.js';
import { MOON, SUN, NOISE_GLSL, Mirror } from './gfx.js';
import { ASSETS, AM } from './assets.js';

export const MZ = -300;                         // centre of the main terrace
export const LAKE = { x: -2500, z: 500, y: 70, r: 640, a0: 0.70, a1: Math.PI * 2 - 0.70 };
export const RING = { x: 2300, y: 455, z: 900, R: 140, r: 70, n: new THREE.Vector3(MOON.x, 0, MOON.z).normalize() };
export const MOONP = { x: 3290, y: 900, z: -4030 };
export const START = { pos: V(40, 205, 2780), yaw: -0.05, pitch: 0.04 };

export const LANDMARKS = [
  { id: 'stair', name: '天阶', pos: V(0, 120, 1700), r: 420, line: '千级白玉阶，自云海直上。' },
  { id: 'gate', name: '天门', pos: V(0, 290, 1110), r: 300, line: '五孔朱门，门后便是凌霄。' },
  { id: 'hall', name: '凌霄殿', pos: V(0, 620, MZ - 60), r: 520, line: '重檐黛瓦，三层玉陛，飞瀑自台缘泻入云海。' },
  { id: 'lake', name: '瑶池环廊', pos: V(LAKE.x, 120, LAKE.z), r: 900, line: '百柱环一镜，天光云影共徘徊。' },
  { id: 'ring', name: '璧月门', pos: V(RING.x, RING.y, RING.z), r: 330, line: '青玉为璧，穿孔可见月。' },
  { id: 'isles', name: '浮岚群岛', pos: V(-900, 800, -1900), r: 620, line: '悬岛无根，塔影松风。' },
  { id: 'bridge', name: '广寒长桥', pos: V(1800, 660, -2300), r: 420, line: '一线白虹，直抵月下。' },
  { id: 'moon', name: '广寒宫', pos: V(MOONP.x, MOONP.y + 60, MOONP.z), r: 520, line: '月轮之下，清辉满殿。' },
];

function waterfallMat(time, w, h, seed) {
  const m = new THREE.ShaderMaterial({ fog: true, side: THREE.DoubleSide,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uSize: { value: new THREE.Vector2(w, h) }, uSeed: { value: seed } }]),
    vertexShader: `#include <fog_pars_vertex>
      varying vec2 vUv; void main(){ vUv = uv; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
      }`,
    fragmentShader: `#include <fog_pars_fragment>
      varying vec2 vUv; uniform float uTime, uSeed; uniform vec2 uSize; ${NOISE_GLSL}
      void main(){ vec2 p = vec2(vUv.x * uSize.x, (1.0 - vUv.y) * uSize.y); float fall = uTime * 38.0;
        float a = fbm(vec2(p.x * 0.085 + uSeed, (p.y - fall) * 0.010));
        float c = fbm(vec2(p.x * 0.36 + 7.0 + uSeed, (p.y - fall * 1.35) * 0.026));
        float streak = a * 0.55 + c * 0.45;
        float edge = smoothstep(0.0, 0.05, vUv.x) * smoothstep(1.0, 0.95, vUv.x);
        float cover = smoothstep(0.30, 0.52, streak + 0.22 * vUv.y) * edge;
        if (cover < 0.15 + 0.7 * hash21(gl_FragCoord.xy + uSeed)) discard;
        vec3 col = mix(vec3(0.58, 0.68, 0.82), vec3(1.18, 1.19, 1.17), smoothstep(0.34, 0.66, streak));
        gl_FragColor = vec4(col, 1.0);
        #include <fog_fragment>
      }` });
  m.uniforms.uTime = time; return m;
}

function asset(b, name, m, collide = true, over = null) {
  const A = ASSETS[name]; for (const p of A.parts) { const mat = over?.[p.name] ?? p.mat; b.put(name + '/' + p.name + (mat === p.mat ? '' : '*'), () => p.geo, mat, m.clone()); }
  if (collide) { const pos = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3(); m.decompose(pos, q, sc); const ry = new THREE.Euler().setFromQuaternion(q, 'YXZ').y;
    for (const [y0, y1, hx, hz] of A.slices) b.cbox(pos.x, pos.y + (y0 + y1) / 2 * sc.y, pos.z, hx * sc.x, (y1 - y0) / 2 * sc.y, hz * sc.z, ry); }
  return A.height * new THREE.Vector3().setFromMatrixScale(m).y;
}

// balustrade of carved units along a polyline; posts stay upright on slopes (the unit is sheared, not tilted)
function balustrade(b, pts, o = {}) {
  const h = o.h ?? 3.2, sc = h / 1.25, unit = h * ((o.step ?? 9) > 25 || o.loose ? 4.2 : 2.6), sh = new THREE.Matrix4();
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], c = pts[i + 1], hl = Math.hypot(c.x - a.x, c.z - a.z), n = Math.max(1, Math.round(hl / unit)), ry = Math.atan2(-(c.z - a.z), c.x - a.x), sx = hl / n / 2;
    sh.set(1, 0, 0, 0, (c.y - a.y) / hl * sx / sc, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1);
    for (let k = 0; k < n; k++) { const p = a.clone().lerp(c, k / n); asset(b, 'rail', T(p.x, p.y, p.z, ry, sx, sc, sc).multiply(sh), false); }
  }
}
// terrace: solid core, paved top, and courses of Sumeru-base wall stepping out toward the bottom
function terrace(b, cx, cz, w, d, y0, y1, o = {}) {
  const ch = o.course ?? 40, n = Math.max(1, Math.ceil((y1 - Math.max(y0, -60)) / ch)), sc = ch / 6, step = o.step ?? 5;
  b.add(M.marble, box(w, y1 - y0, d, 60), T(cx, (y0 + y1) / 2, cz));
  const top = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), uv = top.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 36, uv.getY(i) * d / 36);
  b.add(M.pave, top, T(cx, y1 + 0.08, cz));
  for (let i = 0; i < n; i++) { const yt = y1 - i * ch, off = i * step;
    for (const [dx, dz, len, ry, gap] of [[0, 1, w, 0, o.gapF], [1, 0, d, Math.PI / 2, 0], [0, -1, w, Math.PI, o.gapB], [-1, 0, d, -Math.PI / 2, 0]]) {
      const L = len + 2 * off + 1.3 * sc, m = Math.max(1, Math.round(L / (8 * sc))), half = (dx ? w : d) / 2 + off, ax = Math.cos(ry), az = -Math.sin(ry);
      for (let k = 0; k < m; k++) { const t = ((k + 0.5) / m - 0.5) * L; if (gap && Math.abs(t) < gap + L / m * 0.35) continue;
        asset(b, 'xumi', T(cx + dx * half + ax * t, yt, cz + dz * half + az * t, ry, L / m / 8, sc, sc), false); } } }
}
// stair flight of modules: foot at (x, y, z), climbing toward -z; plain coursed wall below the moulded band of each side
function flight(b, name, x, y, z, W, run, rise, yb) {
  const mw = name === 'stair_a' ? 40 : 28.4, sx = W / mw, n = Math.max(1, Math.round(run / (8 * sx))), dz = run / n, dy = rise / n, sy = dy / 2.16;
  for (let i = 0; i < n; i++) asset(b, name, T(x, y + i * dy, z - i * dz, 0, sx, sy, dz / 8), false);
  const drop = 3.1 * sy;
  for (const s of [-1, 1]) { const X = x + s * W / 2, P = [X, y - drop, z, X, y + rise - drop, z - run, X, yb, z - run, X, yb, z], U = [z / 44, (y - drop) / 44, (z - run) / 44, (y + rise - drop) / 44, (z - run) / 44, yb / 44, z / 44, yb / 44];
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    g.setIndex(s > 0 ? [0, 3, 1, 1, 3, 2] : [0, 1, 3, 1, 2, 3]); g.computeVertexNormals(); b.add(M.ashlar, g); }
  return 0.435 * sy;      // how far the tops of the stringers stand above the line from foot to head
}
const shearY = k => new THREE.Matrix4().set(1, 0, 0, 0, k, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1);
function skyBridge(b, A, B_) {
  const dx = B_.x - A.x, dz = B_.z - A.z, L = Math.hypot(dx, dz), s = L / 65;
  asset(b, 'skybridge', T((A.x + B_.x) / 2, (A.y + B_.y) / 2, (A.z + B_.z) / 2, Math.atan2(-dz, dx)).multiply(shearY((B_.y - A.y) / L)).multiply(new THREE.Matrix4().makeScale(s, s, s)), false);
}
function rockA(b, m, R, H, prof, seed = 1) {
  const name = prof === islandProf ? (seed % 2 ? 'rock_isle' : 'rock_isle2') : prof === cragProf ? 'rock_crag' : (seed % 2 ? 'rock_peak' : 'rock_peak2');
  asset(b, name, m.clone().multiply(T(0, 0, 0, seed * 1.7, R, H, R)), false);
}
function pineA(b, x, y, z, sz, ry = 0, variant = 0, blossom = false) { asset(b, 'pine' + (variant % 3), T(x, y - sz * 0.02, z, ry, sz / 10), false, blossom ? { pine: AM.blossom } : null); }

export function buildWorld() {
  const group = new THREE.Group(), b = new Build(), time = { value: 0 }, falls = [], puffs = [], R = rng(2026);
  const fall = (x, y0, y1, z, w, ry, seed) => {       // sheet of water from y1 down to y0, facing local +z
    const h = y1 - y0, g = new THREE.PlaneGeometry(w, h, 8, 24), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const t = (h / 2 - p.getY(i)) / h; p.setZ(i, 4 + Math.sqrt(t) * (18 + h * 0.03) + Math.sin(p.getX(i) * 0.07 + seed) * 2.5); }
    const mesh = new THREE.Mesh(g, waterfallMat(time, w, h, seed)); mesh.position.set(x, (y0 + y1) / 2, z); mesh.rotation.y = ry; mesh.frustumCulled = false; falls.push(mesh); group.add(mesh);
    const dir = V(Math.sin(ry), 0, Math.cos(ry)); puffs.push(new THREE.Vector4(x + dir.x * 40, z + dir.z * 40, w * 0.55 + 60, 34));
  };

  // ===== main terrace: three tiers =====
  const tiers = [[1100, 900, -200, 430], [940, 740, 430, 470], [780, 580, 470, 510]];
  for (const [w, d, y0, y1] of tiers) {
    terrace(b, 0, MZ, w, d, y0, y1, { course: y1 - y0 > 100 ? 55 : 40, gapF: w > 1000 ? 124 : 89 });
    b.cbox(0, (y0 + y1) / 2, MZ, w / 2, (y1 - y0) / 2, d / 2);
    const hw = w / 2 - 3, hd = d / 2 - 3, gap = 95;
    balustrade(b, [V(-gap, y1, MZ + hd), V(-hw, y1, MZ + hd), V(-hw, y1, MZ - hd), V(hw, y1, MZ - hd), V(hw, y1, MZ + hd), V(gap, y1, MZ + hd)], { h: 4.6, step: 13 });
  }
  for (const [z0, y0] of [[149, 430], [69, 470]]) { const up = flight(b, 'stair_b', 0, y0, z0, 170, 78, 40, y0 - 2); b.cbox(0, y0 + 10, z0 - 39, 85, 12, 44, 0, Math.atan2(40, 78));
    for (const sx of [-1, 1]) balustrade(b, [V(sx * 81, y0 + up, z0), V(sx * 81, y0 + 40 + up, z0 - 78)], { h: 4.6, step: 13 }); }
  // great hall and side halls
  asset(b, 'hall_main', T(0, 510, MZ - 60, 0, 7.0));
  for (const sx of [-1, 1]) { asset(b, 'hall_side', T(sx * 322, 510, MZ + 150, -sx * Math.PI / 2, 4.4)); }
  // bronze tripod in front of the hall
  asset(b, 'censer', T(0, 510, MZ + 160, 0, 13), false); b.ccyl(0, MZ + 160, 22, 505, 562);
  // waterfalls off the lowest tier: two beside the stair, one on each flank
  fall(-340, -70, 428, 150, 300, 0, 1.3); fall(340, -70, 428, 150, 300, 0, 4.1);
  fall(-550, -70, 428, MZ - 60, 420, -Math.PI / 2, 7.7); fall(550, -70, 428, MZ - 60, 420, Math.PI / 2, 9.2);
  for (const [x, z, w, ry] of [[-340, 152, 310, 0], [340, 152, 310, 0], [-552, MZ - 60, 430, Math.PI / 2], [552, MZ - 60, 430, Math.PI / 2]]) b.add(M.marble, box(w, 7, 12, 30), T(x, 427, z, ry));

  // ===== sky stair with the gate tower on its landing =====
  const up1 = flight(b, 'stair_a', 0, 200, 1000, 240, 850, 230, -220); b.cbox(0, 315 - 97, 575 - 26, 120, 100, 441, 0, Math.atan2(230, 850));
  const up2 = flight(b, 'stair_a', 0, -60, 2050, 240, 830, 260, -220); b.cbox(0, 70 - 96, 1635 - 30, 120, 100, 436, 0, Math.atan2(260, 830));
  for (const sx of [-1, 1]) { balustrade(b, [V(sx * 116, 200 + up1, 1000), V(sx * 116, 430 + up1, 150)], { h: 5.2, step: 15 }); balustrade(b, [V(sx * 116, -60 + up2, 2050), V(sx * 116, 200 + up2, 1220)], { h: 5.2, step: 15 }); }
  terrace(b, 0, 1110, 580, 224, -200, 200, { course: 50, gapF: 124, gapB: 124 }); b.cbox(0, 0, 1110, 290, 200, 112);
  balustrade(b, [V(-125, 200, 1220), V(-288, 200, 1220), V(-288, 200, 1000), V(-125, 200, 1000)], { h: 5.2, step: 15 });
  balustrade(b, [V(125, 200, 1220), V(288, 200, 1220), V(288, 200, 1000), V(125, 200, 1000)], { h: 5.2, step: 15 });
  const arches = [{ x: 0, w: 50, h: 72 }, { x: -78, w: 38, h: 58 }, { x: 78, w: 38, h: 58 }, { x: -148, w: 38, h: 58 }, { x: 148, w: 38, h: 58 }];
  asset(b, 'gate', T(0, 200, 1110, 0, 7.24), false);
  for (const [x0, x1] of [[-210, -167], [-129, -97], [-59, -25], [25, 59], [97, 129], [167, 210]]) b.cbox((x0 + x1) / 2, 247, 1110, (x1 - x0) / 2, 47, 35);
  b.cbox(0, 283, 1110, 210, 12, 35);
    b.cbox(0, 345, 1110, 190, 46, 44);
  for (const sx of [-1, 1]) {   // ornamental pillars with cloud wings, and incense burners
    const px = sx * 205, pz = 1262; asset(b, 'huabiao', T(px, 200, pz, 0, 10), false); b.ccyl(px, pz, 14, 200, 310);
    asset(b, 'censer', T(sx * 128, 200, 1246, 0, 8), false);
    for (let i = 0; i < 4; i++) asset(b, 'lantern', T(sx * 250, 200, 1020 + i * 60, 0, 6), false);
  }

  for (const sx of [-1, 1]) {
    for (let i = 1; i < 8; i++) { const t = i / 8; asset(b, 'lantern', T(sx * 136, 200 + 230 * t, 1000 - 850 * t, 0, 6), false); asset(b, 'lantern', T(sx * 136, -60 + 260 * t, 2050 - 830 * t, 0, 6), false); }
    for (let i = 0; i < 5; i++) asset(b, 'lantern', T(sx * 62, 510, MZ + 250 - i * 42, 0, 5.5), false);
    asset(b, 'censer', T(sx * 150, 510, MZ + 120, 0, 7), false); asset(b, 'huabiao', T(sx * 200, 430, 320, 0, 8), false);
  }
  // ===== ring cloister around the mirror lake =====
  const L = LAKE, a0 = L.a0, a1 = L.a1, FY = L.y, colH = 62, arc = a1 - a0, LM = T(L.x, 0, L.z);
  b.add(M.relief, revolve([[832, -200], [832, FY - 4], [838, FY - 4], [838, FY]], 96, { uRep: 60, tile: 80, sharp: true }), LM.clone());
  const mirror = new Mirror(FY - 0.3, L.x, L.z, 5200);
  const floorM = mirror.patch(new THREE.MeshStandardMaterial({ map: M.pave.map, normalMap: M.pave.normalMap, color: 0xe2e6ea, roughness: 0.2 }), { mix: 0.36 });
  const lakeM = mirror.patch(new THREE.MeshStandardMaterial({ color: 0xcfdbe6, roughness: 0.05, metalness: 1 }), { mix: 0.9, ripple: 0.006, tint: [0.90, 0.96, 1.0] });
  b.add(floorM, revolve([[838, FY], [650, FY]], 96, { uRep: 130, tile: 36 }), LM.clone()); b.tag = '@m';
  b.add(M.marble, revolve([[650, FY], [650, FY + 1.6], [640, FY + 1.6], [640, FY - 2]], 96, { sharp: true, tile: 20 }), LM.clone());
  b.ccyl(L.x, L.z, 838, -200, FY);
  // gallery of bays bent to the ring (counts and sizes must match GAL in models/build_more.py), gabled at both ends
  const GS = 9, GN = 78, ga0 = a0 + 0.1, garc = arc - 0.2;
  for (let i = 0; i < GN; i++) { const a = ga0 + garc * (i + 0.5) / GN; asset(b, 'gallery', T(L.x + Math.cos(a) * 733, FY, L.z + Math.sin(a) * 733, Math.PI / 2 - a, GS), false);
    for (const r of [693.4, 733, 772.6]) b.ccyl(L.x + Math.cos(a) * r, L.z + Math.sin(a) * r, 5, FY, FY + 56); }
  for (const [a, turn] of [[ga0, 0], [ga0 + garc, Math.PI]]) asset(b, 'gallery_cap', T(L.x + Math.cos(a) * 733, FY, L.z + Math.sin(a) * 733, Math.PI / 2 - a + turn, GS), false);
  b.cring(L.x, L.z, 669, 797, FY + 56, FY + 100, ga0, ga0 + garc);
  balustrade(b, ringPts(L.x, FY, L.z, 834, 0, Math.PI * 2, 380), { h: 4.4, step: 30 }); balustrade(b, ringPts(L.x, FY + 1.6, L.z, 645, 0, Math.PI * 2, 300), { h: 3.2, step: 30 });
  for (const a of [a0, a1]) {   // end halls closing the two ends of the cloister
    const x = L.x + Math.cos(a) * 733, z = L.z + Math.sin(a) * 733, m = T(x, FY, z, -a);
    asset(b, 'hall_lake', T(x, FY, z, a === a0 ? Math.PI - a : -a, 5.3));
  }
  // dais and pavilion in the middle of the lake, lotus leaves around
  b.add(M.marble, revolve([[52, FY - 3], [52, FY + 5], [46, FY + 5], [46, FY + 8], [0.01, FY + 8]], 40, { sharp: true, tile: 14 }), LM.clone());
  asset(b, 'pavilion', T(L.x, FY + 8, L.z, 0, 5.2), false); balustrade(b, ringPts(L.x, FY + 8, L.z, 44, 0, Math.PI * 2, 24), { h: 2.6, step: 30 }); b.ccyl(L.x, L.z, 40, FY, FY + 75);
  const lotusG = () => { const g = []; for (let i = 0; i < 10; i++) { const a = i * 0.628; g.push(new THREE.SphereGeometry(1, 6, 5).applyMatrix4(T(Math.cos(a) * 0.5, 0.75, Math.sin(a) * 0.5, -a, 0.34, 0.85, 0.12, 0, 0.42))); }
    g.push(new THREE.SphereGeometry(0.3, 6, 5).applyMatrix4(T(0, 0.5, 0))); return mergeAll(g); };
  const leafG = () => new THREE.CylinderGeometry(1, 1, 0.05, 14);
  for (let i = 0; i < 90; i++) { const a = R() * 6.283, r = 80 + R() * R() * 500, x = L.x + Math.cos(a) * r, z = L.z + Math.sin(a) * r, s = 3 + R() * 3;
    b.put('leaf', leafG, M.moss, T(x, FY - 0.3, z, R() * 6, s * 1.5, 1, s * 1.5)); if (R() > 0.45) b.put('lotus', lotusG, M.blossom, T(x + s, FY - 0.4, z + s * 0.6, R() * 6, s * 0.9)); }

  b.tag = '';
  // ===== jade ring on its crag =====
  const G = RING, cragTop = 300;
  rockA(b, T(G.x, -220, G.z), 230, 520, cragProf, 3, { rows: 18, seg: 30 }); b.ccyl(G.x, G.z, 215, -220, cragTop - 4); rockA(b, T(G.x + 150, -220, G.z + 190), 120, 380, peakProf, 5); b.ccyl(G.x + 150, G.z + 190, 90, -220, 120);
  const ringRy = Math.atan2(G.n.x, G.n.z), rm = T(G.x, G.y, G.z, ringRy, 1, 1, 1, Math.PI / 2);
  asset(b, 'bi', T(G.x, G.y, G.z, ringRy, 10), false); b.cbox(G.x, cragTop + 8, G.z, 92, 14, 31, ringRy);
  b.colliders.push({ t: 'a', c: V(G.x, G.y, G.z), n: G.n.clone(), r0: G.r, r1: G.R, ht: 12 });
  pineA(b, G.x - G.n.z * 120 + G.n.x * 30, cragTop - 6, G.z + G.n.x * 120 + G.n.z * 30, 120, ringRy + 2.6, 0);
  pineA(b, G.x + G.n.z * 135, cragTop - 30, G.z - G.n.x * 135, 60, 1.2, 1); pineA(b, G.x + 150, 150, G.z + 190, 50, 4, 2);
  const pvx = G.x - G.n.x * 78 - G.n.z * 40, pvz = G.z - G.n.z * 78 + G.n.x * 40; asset(b, 'pavilion', T(pvx, cragTop, pvz, 0, 2.8), false); b.ccyl(pvx, pvz, 20, cragTop, cragTop + 34);

  // ===== floating isles =====
  const isle = (x, top, z, Rr, H, seed) => { rockA(b, T(x, top - H, z), Rr, H, islandProf, seed, { capH: 2 }); b.ccyl(x, z, Rr * 0.86, top - H * 0.45, top); b.ccyl(x, z, Rr * 0.5, top - H * 0.85, top - H * 0.45); };
  const IA = V(-900, 780, -1900), IB = V(-1330, 725, -1650), IC = V(-500, 745, -2180);
  isle(IA.x, IA.y, IA.z, 175, 330, 11); isle(IB.x, IB.y, IB.z, 125, 250, 12); isle(IC.x, IC.y, IC.z, 108, 220, 13); isle(-1150, 930, -2420, 64, 150, 14); isle(-560, 560, -1520, 58, 140, 15); isle(-1500, 560, -2150, 46, 120, 16);
  const pagH = asset(b, 'pagoda', T(IA.x, IA.y + 2, IA.z, 0, 5.2), false); b.ccyl(IA.x, IA.z, 44, IA.y, IA.y + pagH * 0.7); b.ccyl(IA.x, IA.z, 22, IA.y, IA.y + pagH);
  balustrade(b, ringPts(IA.x, IA.y + 2, IA.z, 60, 0, 6.283, 20), { h: 2.6, step: 40 });
  asset(b, 'hall_side', T(IB.x + 20, IB.y + 2, IB.z - 20, 0.5, 2.6));
  const pool = new THREE.Mesh(new THREE.CircleGeometry(34, 28).rotateX(-Math.PI / 2), M.mirror); pool.position.set(IB.x - 40, IB.y + 2.3, IB.z + 46); group.add(pool);
  fall(IB.x - 78, -60, IB.y + 1, IB.z + 96, 24, -0.75, 13.3);
  asset(b, 'pavilion', T(IC.x, IC.y + 2, IC.z, 0, 3.4), false); b.ccyl(IC.x, IC.z, 24, IC.y, IC.y + 40); balustrade(b, ringPts(IC.x, IC.y + 2, IC.z, 46, 0, 6.283, 16), { h: 2.4, step: 40 });
  skyBridge(b, V(IA.x - 150, IA.y + 1, IA.z + 86), V(IB.x + 104, IB.y + 1, IB.z - 56)); skyBridge(b, V(IA.x + 152, IA.y + 1, IA.z - 84), V(IC.x - 92, IC.y + 1, IC.z + 50));
  for (const [c, rr, n, seed] of [[IA, 150, 9, 1], [IB, 100, 6, 2], [IC, 90, 5, 3], [V(-1150, 930, -2420), 48, 4, 4], [V(-560, 560, -1520), 44, 5, 5], [V(-1500, 560, -2150), 34, 3, 6]]) {
    for (let i = 0; i < n; i++) { const a = i / n * 6.283 + seed, r = rr * (0.62 + R() * 0.3); pineA(b, c.x + Math.cos(a) * r, c.y, c.z + Math.sin(a) * r, 24 + R() * 22, R() * 6, i % 3, (i + seed) % 3 === 0); } }

  // ===== moon palace on its island, and the long bridge to it =====
  const P = MOONP; isle(P.x, P.y, P.z, 310, 440, 21);
  asset(b, 'hall_moon', T(P.x, P.y + 2, P.z - 20, ringRy + Math.PI, 5.1), false); b.csph(P.x, P.y + 60, P.z - 20, 120);
  for (const s of [-1, 1]) { const px = P.x + Math.cos(ringRy) * s * 190, pz = P.z - Math.sin(ringRy) * s * 190; const ph = asset(b, 'pagoda', T(px, P.y + 2, pz, 0, 3.4), false); b.ccyl(px, pz, 28, P.y, P.y + ph); }
  for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283, r = 230 + R() * 50; pineA(b, P.x + Math.cos(a) * r, P.y + 1, P.z + Math.sin(a) * r, 30 + R() * 30, R() * 6, i % 3, i % 4 === 0); }
  const B0 = V(545, 430, MZ - 446), B1 = V(P.x - G.n.x * 300, P.y, P.z - G.n.z * 300), BL = B0.distanceTo(B1), BD = B1.clone().sub(B0).normalize(), N = 20, SL = BL / N;
  const BH = Math.hypot(B1.x - B0.x, B1.z - B0.z), bry = Math.atan2(-BD.z, BD.x), bsh = shearY((B1.y - B0.y) / BH), bsc = new THREE.Matrix4().makeScale(BH / N / 25, 8, 8);
  for (let i = 0; i < N; i++) { const c = B0.clone().lerp(B1, (i + 0.5) / N); asset(b, 'bridge', T(c.x, c.y, c.z, bry).multiply(bsh).multiply(bsc), false);
    if (i < N - 1) { const j = B0.clone().lerp(B1, (i + 1) / N); asset(b, 'pier', T(j.x, j.y - 76, j.z, bry, 8), false); b.ccyl(j.x, j.z, 22, -200, j.y - 70); } }
  { const c = B0.clone().lerp(B1, 0.5); b.cbox(c.x, c.y - 22, c.z, 26, 24, BL / 2, Math.atan2(BD.x, BD.z), -Math.asin(BD.y)); }

  // ===== karst peaks piercing the clouds =====
  const keep = [[0, 900, 1500], [0, MZ, 900], [L.x, L.z, 1100], [G.x, G.z, 500], [-950, -1950, 900], [P.x, P.z, 600], [1800, -2300, 500], [70, 2780, 500]];
  let made = 0;
  for (let k = 0; k < 400 && made < 34; k++) { const a = R() * 6.283, r = 1500 + R() * 6500, x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (keep.some(([kx, kz, kr]) => Math.hypot(x - kx, z - kz) < kr)) continue; if (Math.abs(x) < 320 && z > 0 && z < 3200) continue;
    const H = 160 + R() * R() * 760, Rr = 70 + R() * 90 + H * 0.12; made++;
    rockA(b, T(x, -160, z), Rr, H + 160, peakProf, 30 + k, { rows: 12, seg: 16, capH: 2 }); b.ccyl(x, z, Rr * 0.9, -160, H * 0.35); b.ccyl(x, z, Rr * 0.55, H * 0.35, H);
    const tr = Rr * 0.18; for (let i = 0; i < 3; i++) pineA(b, x + (R() - 0.5) * tr * 2, H - 2 - R() * H * 0.06, z + (R() - 0.5) * tr * 2, 22 + R() * 30, R() * 6, i % 3);
    if (made % 5 === 0) asset(b, 'pavilion', T(x, H + 1, z, 0, 1.9), false); else if (made % 7 === 0) asset(b, 'pagoda', T(x, H + 1, z, 0, 1.6), false); }
  // a crag with a leaning pine beside the start, to frame the first view
  rockA(b, T(330, -200, 2560), 110, 330, peakProf, 77, { rows: 12, seg: 18 }); b.ccyl(330, 2560, 80, -200, 130); pineA(b, 322, 124, 2560, 78, 2.6, 0); pineA(b, 352, 96, 2590, 36, 0.4, 1);

  b.finish(group);
  const lake = new THREE.Mesh(new THREE.CircleGeometry(L.r + 1, 96).rotateX(-Math.PI / 2), lakeM); lake.position.set(L.x, FY - 0.6, L.z); lake.receiveShadow = true; group.add(lake);
  while (puffs.length > 6) puffs.pop();
  puffs.push(new THREE.Vector4(L.x, L.z, 1050, -34));   // the cloud sea dips a little around the lake so it never laps over the floor
  return { group, colliders: b.colliders, time, puffs, falls, mirror };
}
function mergeAll(g) { const pos = [], nor = [], uv = []; for (const x of g) { const n = x.index ? x.toNonIndexed() : x; pos.push(...n.attributes.position.array); nor.push(...n.attributes.normal.array); uv.push(...n.attributes.uv.array); }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); o.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return o; }

// ---------- cranes: one instanced mesh, wings flap in the vertex shader ----------
export function makeCranes(count = 36) {
  const pos = [], col = [], wing = [], idx = [];
  const quad = (a, b_, c, d, ca, cb, cc, cd, w) => { const k = pos.length / 3; for (const [p, cl, ww] of [[a, ca, w[0]], [b_, cb, w[1]], [c, cc, w[2]], [d, cd, w[3]]]) { pos.push(...p); col.push(...cl); wing.push(ww); } idx.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  const W = [1, 1, 1], K = [0.06, 0.06, 0.07], RD = [0.85, 0.1, 0.08];
  // body (a flat-ish diamond), neck, head, legs
  const ring = (z, rx, ry, c) => [[0, ry, z], [rx, 0, z], [0, -ry, z], [-rx, 0, z]].map(p => ({ p, c }));
  const secs = [ring(-0.55, 0.02, 0.02, K), ring(-0.3, 0.13, 0.11, W), ring(0.1, 0.16, 0.14, W), ring(0.4, 0.07, 0.07, W), ring(0.75, 0.035, 0.035, K), ring(1.02, 0.035, 0.035, K), ring(1.1, 0.055, 0.05, RD), ring(1.18, 0.03, 0.03, W), ring(1.42, 0.004, 0.004, [0.5, 0.45, 0.3])];
  for (let i = 0; i < secs.length - 1; i++) for (let j = 0; j < 4; j++) { const a = secs[i][j], b_ = secs[i][(j + 1) % 4], c = secs[i + 1][(j + 1) % 4], d = secs[i + 1][j]; quad(a.p, b_.p, c.p, d.p, a.c, b_.c, c.c, d.c, [0, 0, 0, 0]); }
  for (const sx of [-1, 1]) quad([sx * 0.03, -0.05, -0.3], [sx * 0.03 + 0.012, -0.05, -0.3], [sx * 0.02 + 0.012, -0.02, -1.25], [sx * 0.02, -0.02, -1.25], K, K, K, K, [0, 0, 0, 0]);
  // wings: 5 panels each side, black trailing tips
  for (const sx of [-1, 1]) for (let i = 0; i < 5; i++) { const s0 = i / 5, s1 = (i + 1) / 5, x0 = sx * (0.1 + s0 * 1.25), x1 = sx * (0.1 + s1 * 1.25), ch0 = 0.42 * (1 - s0 * 0.45), ch1 = 0.42 * (1 - s1 * 0.45), zf0 = 0.28 - s0 * 0.12, zf1 = 0.28 - s1 * 0.12;
    const tc0 = s0 > 0.38 ? K : W, tc1 = s1 > 0.38 ? K : W; quad([x0, 0.02, zf0], [x1, 0.02, zf1], [x1, 0.02, zf1 - ch1], [x0, 0.02, zf0 - ch0], W, W, tc1, tc0, [sx * s0, sx * s1, sx * s1, sx * s0]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aWing', new THREE.Float32BufferAttribute(wing, 1)); g.setIndex(idx);
  const ph = new Float32Array(count); for (let i = 0; i < count; i++) ph[i] = i * 1.7; g.setAttribute('aPhase', new THREE.InstancedBufferAttribute(ph, 1));
  const mat = new THREE.ShaderMaterial({ fog: true, side: THREE.DoubleSide, vertexColors: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 } }]),
    vertexShader: `#include <fog_pars_vertex>
      attribute float aWing, aPhase; uniform float uTime; varying vec3 vCol; varying float vLit;
      void main(){ vec3 p = position; float w = abs(aWing), f = sin(uTime * 4.2 + aPhase), f2 = sin(uTime * 4.2 + aPhase - 0.9);
        p.y += w * 0.62 * f + w * w * 0.42 * f2; p.x *= 1.0 - w * 0.10 * (1.0 - f * f);
        p.y -= (1.0 - w) * step(0.001, w) * 0.0 + 0.06 * f * (1.0 - step(0.001, w));
        vCol = color; vLit = 0.72 + 0.28 * clamp(0.5 + f * sign(aWing) * 0.0 + w * 0.3, 0.0, 1.0);
        vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
      }`,
    fragmentShader: `#include <fog_pars_fragment>
      varying vec3 vCol; varying float vLit;
      void main(){ gl_FragColor = vec4(vCol * vec3(1.55, 1.50, 1.42) * vLit, 1.0);
      #include <fog_fragment>
      }` });
  const mesh = new THREE.InstancedMesh(g, mat, count); mesh.frustumCulled = false;
  // flocks: each circles its own centre in a loose V
  const flocks = [[V(-260, 330, 1500), 520, 9, 0.030], [V(LAKE.x + 300, 260, LAKE.z), 900, 8, -0.020], [V(-900, 900, -1900), 520, 7, 0.034], [V(1500, 520, 600), 800, 7, -0.024], [V(400, 760, -500), 700, 5, 0.022]];
  const dummy = new THREE.Object3D(); let total = 0; for (const f of flocks) total += f[2];
  const update = t => { mat.uniforms.uTime.value = t; let k = 0;
    for (const [c, r, n, w] of flocks) for (let i = 0; i < n && k < count; i++, k++) { const row = Math.ceil(i / 2), sideS = i % 2 ? 1 : -1, a = t * w - row * 22 / r * Math.sign(w), rr = r + sideS * row * 14;
      dummy.position.set(c.x + Math.cos(a) * rr, c.y + Math.sin(t * 0.3 + i) * 6 - row * 2, c.z + Math.sin(a) * rr);
      const dx = -Math.sin(a) * Math.sign(w), dz = Math.cos(a) * Math.sign(w); dummy.rotation.set(0, Math.atan2(dx, dz), -0.18 * Math.sign(w)); dummy.scale.setScalar(3.2); dummy.updateMatrix(); mesh.setMatrixAt(k, dummy.matrix); }
    mesh.count = k; mesh.instanceMatrix.needsUpdate = true; };
  return { mesh, update, flocks, geo: g, mat };
}
