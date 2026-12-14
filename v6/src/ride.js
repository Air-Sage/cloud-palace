// The traveller: the player's own body (seen in third person) and what it flies on.
// The body is one of the AI-modelled people (the swordsman's model), driven like the NPCs: people.js poses it, hero.js
// moves its bones and cloth. The eye of the first-person camera is the figure's eye, so both views share one position.
import * as THREE from 'three';
import { Figure, makeMount, POSE } from './people.js';
import { SUN, OVERLAY, OVERLAY_GLSL, overlayUniforms } from './gfx.js';

const V3 = THREE.Vector3, clamp = THREE.MathUtils.clamp;
const wrap = a => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };

// speed: multiplier on flight speed; cam: third-person distance (world m); low: how far below the eye body and mount reach
export const RIDES = [
  { id: 'wind', name: '御风', line: '凭虚御风，衣袂当风。', speed: 1.0, pose: 'flyer', fly: true, cam: 10, low: 2.4 },
  { id: 'sword', name: '御剑', line: '踏剑而行，剑光如虹。', speed: 1.3, pose: 'rider', cam: 11, low: 3.0 },
  { id: 'crane', name: '驾鹤', line: '跨鹤高飞，云海在下。', speed: 0.85, pose: 'rider', cam: 24, low: 5.6 },
  { id: 'cloud', name: '腾云', line: '足下生云，缓缓而行。', speed: 0.75, pose: 'rider', cam: 11, low: 3.2, tilt: 0.22 },   // tilt: the third-person camera looks down a little, onto the smoke tail
  { id: 'wheels', name: '风火轮', line: '足踏双轮，风火相随。', speed: 1.2, pose: 'wheels', cam: 11, low: 3.4 },
];

// --- 风火轮: a gilded wheel under each foot, tipped outward in a shallow V so it reads from behind as well as from the side,
// a red lacquer disc, spinning, ringed with flame that streams back ---------------------------------------------------------
const WR = 0.18, FLAMES = 16, TILT = 0.55;
function makeWheels() {
  const g = new THREE.Group(), gold = new THREE.MeshStandardMaterial({ color: 0xe6b85a, metalness: 1, roughness: 0.28 });
  const red = new THREE.MeshStandardMaterial({ color: 0xb8231a, roughness: 0.6, envMapIntensity: 0.25, emissive: 0xff3a10, emissiveIntensity: 0.55, side: THREE.DoubleSide });   // lacquer barely mirrors the sky: seen from above it washed out pink
  const spin = [], centres = [];
  for (const sx of [1, -1]) {
    const holder = new THREE.Group(), w = new THREE.Group(); holder.position.set(sx * 0.15, -1.08, 0.02); holder.rotation.order = 'ZYX'; holder.rotation.set(Math.PI / 2, 0, -sx * TILT); holder.add(w); g.add(holder);
    w.add(new THREE.Mesh(new THREE.TorusGeometry(WR, 0.022, 10, 56), gold));
    w.add(new THREE.Mesh(new THREE.TorusGeometry(WR * 0.62, 0.011, 8, 40), gold));
    w.add(new THREE.Mesh(new THREE.RingGeometry(WR * 0.64, WR * 0.96, 48, 1), red));
    for (let i = 0; i < 8; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.009, WR * 0.58, 0.014).translate(0, WR * 0.33, 0), gold); s.rotation.z = i * Math.PI / 4; w.add(s); }
    w.add(new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.06, 18).rotateX(Math.PI / 2), red));
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, b = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 6), gold); b.position.set(Math.cos(a) * WR * 1.0, Math.sin(a) * WR * 1.0, 0); w.add(b); }   // studs on the rim
    spin.push(w); centres.push({ c: holder.position.clone(), t: -sx * TILT });
  }
  // the flames: crossed quads rebuilt every frame on the CPU (2 wheels × 14 tongues × 2 quads), drawn additive
  const n = 2 * FLAMES * 2, pos = new Float32Array(n * 4 * 3), uv = new Float32Array(n * 4 * 2), seed = new Float32Array(n * 4), idx = [];
  for (let q = 0; q < n; q++) { const v = q * 4; uv.set([-1, 0, 1, 0, 1, 1, -1, 1], v * 2); seed.fill((q >> 1) * 0.618 % 1, v, v + 4); idx.push(v, v + 1, v + 2, v, v + 2, v + 3); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1)); geo.setIndex(idx);
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 }, ...overlayUniforms() },
    vertexShader: `attribute float aSeed; varying vec2 vUv; varying float vSeed;
      void main() { vUv = uv; vSeed = aSeed; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float uTime; varying vec2 vUv; varying float vSeed; ${OVERLAY_GLSL}
      void main() {
        float fd = ovFade(0.15); if (fd <= 0.0) discard;
        float v = vUv.y, u = vUv.x;
        float w = (1.0 - v) * (0.62 + 0.38 * sin(v * 10.0 - uTime * 15.0 + vSeed * 40.0)) + 0.06 * sin(uTime * 23.0 + vSeed * 17.0);
        w = max(w, 0.02) * smoothstep(0.0, 0.10, v + 0.04);
        float a = (1.0 - smoothstep(w * 0.3, w, abs(u))) * pow(clamp(1.0 - v, 0.0, 1.0), 0.8);   // v can overshoot 1 a hair: no NaN into the bloom
        vec3 c = mix(vec3(1.0, 0.96, 0.70), vec3(1.0, 0.45, 0.08), smoothstep(0.0, 0.45, v));
        c = mix(c, vec3(0.85, 0.10, 0.03), smoothstep(0.45, 1.0, v));
        gl_FragColor = vec4(c * a * 1.7 * fd, a * fd);
      }` });
  const fl = new THREE.Mesh(geo, mat); fl.frustumCulled = false; fl.layers.set(OVERLAY.layer); g.add(fl);      // drawn after the cloud sea
  const _d = new V3(), _o = new V3(), _s = new V3(), _b = new V3(), Y = new V3(0, 1, 0);
  g.userData.update = (dt, time, speed) => {
    const om = 3 + Math.min(24, speed * 0.25); for (const w of spin) w.rotation.z -= om * dt;
    mat.uniforms.uTime.value = time;
    const trail = 0.25 + Math.min(1.6, speed / 45), P = pos; let q = 0;
    for (const { c, t } of centres) for (let i = 0; i < FLAMES; i++) {
      const a = i / FLAMES * Math.PI * 2 + time * 0.7, fk = 0.75 + 0.25 * Math.sin(time * 9 + i * 2.3 + c.x * 30);
      _o.set(Math.cos(a) * Math.cos(t), Math.cos(a) * Math.sin(t), Math.sin(a));   // out from the rim, in the tipped wheel's plane
      _b.copy(c).addScaledVector(_o, WR * 0.98);
      _d.copy(_o).multiplyScalar(0.6).add(_s.set(0, 0.30, -trail)).normalize();
      const len = (0.12 + 0.08 * fk) * (1 + 0.6 * Math.min(1, speed / 60)), wid = 0.065;
      const s1 = _s.crossVectors(_d, Y).normalize().clone(), s2 = new V3().crossVectors(_d, s1).normalize();
      for (const side of [s1, s2]) {
        const v = q * 12; q++;
        P[v] = _b.x - side.x * wid; P[v + 1] = _b.y - side.y * wid; P[v + 2] = _b.z - side.z * wid;
        P[v + 3] = _b.x + side.x * wid; P[v + 4] = _b.y + side.y * wid; P[v + 5] = _b.z + side.z * wid;
        P[v + 6] = _b.x + _d.x * len + side.x * wid; P[v + 7] = _b.y + _d.y * len + side.y * wid; P[v + 8] = _b.z + _d.z * len + side.z * wid;
        P[v + 9] = _b.x + _d.x * len - side.x * wid; P[v + 10] = _b.y + _d.y * len - side.y * wid; P[v + 11] = _b.z + _d.z * len - side.z * wid; }
    }
    geo.attributes.position.needsUpdate = true;
  };
  return g;
}

// --- 驾鹤: the red-crowned crane modelled in Blender (models/build_crane.py), in metres, beak toward +z. Its wings are
// separate meshes, re-hung here on our own shoulder and wrist pivots so they can flap (the published build quantises the
// file, which moves node origins, so the pivots are not taken from it) -----------------------------------------------------
let CRANE = null;
const C_SH = [0.27, 0.17, 0.40], C_WR = [2.05, 0.21, 0.50];        // right shoulder and wrist, model frame (Blender's, turned y-up)
function floatGeo(geo, m) {      // quantised attributes → floats, node matrix baked in
  const out = new THREE.BufferGeometry(), get = ['getX', 'getY', 'getZ', 'getW'];
  for (const [k, a] of Object.entries(geo.attributes)) { const n = a.itemSize, f = new Float32Array(a.count * n);
    for (let i = 0; i < a.count; i++) for (let j = 0; j < n; j++) f[i * n + j] = a[get[j]](i);
    out.setAttribute(k, new THREE.BufferAttribute(f, n)); }
  if (geo.index) out.setIndex(geo.index.clone());
  return out.applyMatrix4(m);
}
export async function loadCrane(load) {
  try { const g = await load('crane'), parts = {}; g.scene.updateMatrixWorld(true);
    g.scene.traverse(o => { if (o.isMesh) parts[o.name] = floatGeo(o.geometry, o.matrixWorld); });
    if (parts.crane_body && parts.wing_in_R && parts.wing_out_L) CRANE = parts; }
  catch (e) { console.warn('crane model', e); }
}
// feathers: every card's UVs run across the vane (0.5 = the shaft) and from base to tip; the bare skin has u = -1
function featherMat() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0, side: THREE.DoubleSide });
  m.defines = { USE_UV: '' };
  m.onBeforeCompile = sh => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      if (vUv.x > -0.5) {
        float v = vUv.y, d = abs(vUv.x - 0.5) * 2.0;                       // 0 on the shaft, 1 at the vane's edge
        float ph = v * 30.0 - d * 7.0, fw = fwidth(ph);
        float barb = mix(0.5, 0.5 + 0.5 * sin(ph * 6.2832), smoothstep(0.9, 0.3, fw));   // barbs slanting to the tip, faded out far away
        float tone = (0.90 + 0.10 * barb) * mix(0.70, 1.0, smoothstep(0.0, 0.38, v)) * mix(0.78, 1.0, smoothstep(1.0, 0.72, d));
        float lum = dot(diffuseColor.rgb, vec3(0.3333));
        float shaft = (1.0 - smoothstep(0.015, 0.045 + 0.03 * (1.0 - v), d)) * smoothstep(0.98, 0.7, v);
        vec3 shaftCol = lum < 0.2 ? vec3(0.20, 0.19, 0.18) : diffuseColor.rgb * 1.05;
        diffuseColor.rgb = mix(diffuseColor.rgb * tone, shaftCol, shaft * 0.7);
      }
      diffuseColor.rgb *= 0.9;`);
  };
  m.customProgramCacheKey = () => 'feather';
  return m;
}
function makeCrane(S) {
  const P = CRANE, g = new THREE.Group(), mat = featherMat(), wings = [];
  g.add(new THREE.Mesh(P.crane_body, mat));
  for (const [side, sx] of [['R', 1], ['L', -1]]) {
    const sh = new V3(C_SH[0] * sx, C_SH[1], C_SH[2]), wr = new V3(C_WR[0] * sx, C_WR[1], C_WR[2]);
    const inner = new THREE.Group(), outer = new THREE.Group(); inner.position.copy(sh); outer.position.subVectors(wr, sh); inner.add(outer); g.add(inner);
    inner.add(new THREE.Mesh(P['wing_in_' + side].clone().translate(-sh.x, -sh.y, -sh.z), mat));
    outer.add(new THREE.Mesh(P['wing_out_' + side].clone().translate(-wr.x, -wr.y, -wr.z), mat));
    wings.push({ inner, outer, sx });
  }
  g.traverse(o => { if (o.isMesh) o.frustumCulled = false; });
  // the rider stands on the back just behind the wing roots: the back's top is 0.30 m up, 0.1 m behind the model's origin
  g.scale.setScalar(S); g.position.set(0, -1.04 - 0.30 * S, 0.10 * S);
  let ph = 0, amp = 0.6;
  g.userData.update = (dt, P) => {
    // slow, deep strokes: a quick downstroke, a slower upstroke with the hand swept back; more effort climbing, a glide diving
    const want = clamp(0.55 + (P.pitch || 0) * 1.4 + (P.speed < 20 ? 0.3 : 0), 0.12, 1.0); amp += (want - amp) * Math.min(1, dt * 1.5);
    ph += dt * (3.3 + amp * 1.2);
    const s = Math.sin(ph), down = s - 0.18 * Math.sin(2 * ph);            // skewed so the downstroke is the faster half
    for (const { inner, outer, sx } of wings) {
      inner.rotation.z = sx * (0.10 + 0.42 * amp * down);
      outer.rotation.z = sx * (0.06 + 0.38 * amp * Math.sin(ph - 0.85));
      outer.rotation.y = sx * 0.30 * amp * Math.max(0, Math.cos(ph));     // fold the hand back on the way up
    }
  };
  return g;
}

// --- 腾云 · 筋斗云: a compact heap of soft billboard puffs under the feet (lit from SUN like the cloud sea), and a long tail of
// smoke laid in the world along the path actually flown, so it bends with every turn, climb and dive; it twists, lifts and
// thins with age, and at rest only a short wisp drifts up -----------------------------------------------------------------
let PUFF_TEX = null, SMOKE_TEX = null;
function noiseTex(seed, fill) {
  const S = 128, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), d = g.createImageData(S, S), o = d.data;
  let s = seed; const R = () => (s = (s * 16807) % 2147483647) / 2147483647, N = 16, grid = Array.from({ length: N * N }, R);
  const vn = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy), at = (i, j) => grid[((j % N + N) % N) * N + (i % N + N) % N];
    return at(xi, yi) * (1 - ux) * (1 - uy) + at(xi + 1, yi) * ux * (1 - uy) + at(xi, yi + 1) * (1 - ux) * uy + at(xi + 1, yi + 1) * ux * uy; };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = (y * S + x) * 4, [n, a] = fill((x + 0.5) / S * 2 - 1, (y + 0.5) / S * 2 - 1, x / S, y / S, vn);
    o[i] = o[i + 1] = o[i + 2] = 255 * n; o[i + 3] = 255 * clamp(a, 0, 1); }
  g.putImageData(d, 0, 0); return new THREE.CanvasTexture(c);
}
const SS = THREE.MathUtils.smoothstep;
function puffTex() {     // a lumpy but fairly crisp puff
  return PUFF_TEX ||= noiseTex(11, (u, v, x, y, vn) => { const n = vn(x * 4, y * 4) * 0.55 + vn(x * 8, y * 8) * 0.3 + vn(x * 16, y * 16) * 0.15;
    return [n, (1 - SS(Math.hypot(u, v) + (n - 0.5) * 0.40, 0.62, 0.92)) * (0.85 + 0.4 * n)]; });
}
function smokeTex() {    // smoke: soft edge, holes, streaks along u (the quad is stretched along the path in u)
  return SMOKE_TEX ||= noiseTex(29, (u, v, x, y, vn) => { const n = vn(x * 3, y * 7) * 0.5 + vn(x * 6, y * 14) * 0.3 + vn(x * 12, y * 28) * 0.2;
    return [n, (1 - SS(Math.hypot(u * 0.9, v * 1.15) + (n - 0.5) * 0.6, 0.2, 0.98)) * (0.3 + 0.7 * clamp((n - 0.25) * 2.2, 0, 1))]; });
}
// instanced billboards. iP: size, spin, alpha, shade; iQ: a direction to stretch along (xyz, in the mesh's frame) and how far
function makePuffs(max, sunDir, rimK = 0.65, { tex = puffTex(), near = [0, 0], detail = 0.28 } = {}) {
  const geo = new THREE.InstancedBufferGeometry(); geo.index = new THREE.BufferAttribute(new Uint16Array([0, 1, 2, 0, 2, 3]), 1);
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
  const pos = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3), prm = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4), dir = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
  for (const a of [pos, prm, dir]) a.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('iPos', pos); geo.setAttribute('iP', prm); geo.setAttribute('iQ', dir); geo.instanceCount = 0;
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false,
    uniforms: { uTex: { value: tex }, uSun: { value: new V3() }, uRim: { value: rimK }, uDetail: { value: detail }, uNear: { value: new THREE.Vector2(...near) }, ...overlayUniforms() },
    vertexShader: `attribute vec3 iPos; attribute vec4 iP, iQ; uniform vec2 uNear; varying vec2 vUv; varying float vA, vRot, vSeed, vShade;
      void main() { vUv = uv; vA = iP.z; vSeed = iP.y; vShade = iP.w;
        vec4 mv = modelViewMatrix * vec4(iPos, 1.0); float sc = length(modelMatrix[0].xyz), ang = iP.y;
        vec2 q = (uv - 0.5) * iP.x * sc;
        if (iQ.w > 0.0) { vec2 vd = (modelViewMatrix * vec4(iQ.xyz, 0.0)).xy; float l = length(vd);      // along the path as seen on screen
          if (l > 1e-4) { ang = atan(vd.y, vd.x) + 0.2 * sin(iP.y * 7.0); q.x *= 1.0 + iQ.w * l / max(length(iQ.xyz), 1e-4); } }
        float c = cos(ang), s = sin(ang); mv.xy += vec2(c * q.x - s * q.y, s * q.x + c * q.y); vRot = ang;
        if (uNear.y > 0.0) vA *= smoothstep(uNear.x, uNear.y, -mv.z);                                       // thin out right by the camera
        gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform sampler2D uTex; uniform vec3 uSun; uniform float uRim, uDetail; varying vec2 vUv; varying float vA, vRot, vSeed, vShade; ${OVERLAY_GLSL}
      void main() { vec4 t = texture2D(uTex, vUv); float a = t.a * vA; if (a < 0.004) discard;
        float fd = ovFade(1.2); if (fd <= 0.0) discard; a *= fd;
        vec2 p = vUv * 2.0 - 1.0; float c = cos(vRot), s = sin(vRot); p = vec2(c * p.x - s * p.y, s * p.x + c * p.y);
        vec3 n = normalize(vec3(p * 0.9, sqrt(max(0.0, 1.0 - dot(p, p))) + 0.25));
        // cool blue-grey shadows, golden light and gold rims (now and then rose), and a glowing strand: a cloud the plain
        // white of the sunlit sea below vanishes into it
        float sunT = max(dot(n, uSun), 0.0);
        float ao = mix(0.8, 1.0, smoothstep(0.95, 0.35, length(p)));          // each lump darkens toward its edge, so a heap reads as lumps
        float shade = (vShade * (0.35 + 0.65 * (n.y * 0.5 + 0.5)) * (1.0 - uDetail + uDetail * t.r) + 0.3 * sunT) * ao;
        vec3 col = mix(vec3(0.45, 0.50, 0.68), vec3(1.42, 1.20, 0.82), smoothstep(0.25, 1.05, shade));
        float rim = smoothstep(0.50, 0.80, length(p)) * smoothstep(0.0, 0.3, t.a);
        vec3 tint = mix(vec3(1.60, 1.05, 0.42), vec3(1.40, 0.66, 0.92), step(0.9, fract(vSeed * 3.71)));
        col = mix(col, tint * (0.75 + 0.35 * shade), rim * uRim);
        float glow = clamp(vShade - 1.5, 0.0, 1.0);                     // shade past 1.5: a warm glowing strand (the 筋斗云's thread of light)
        col = mix(col, vec3(1.70, 1.28, 0.74) * (0.8 + 0.4 * t.r), glow * 0.65);
        gl_FragColor = vec4(col, min(1.0, a * 1.3)); }` });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.layers.set(OVERLAY.layer);
  mesh.onBeforeRender = (r, sc, cam) => { mat.uniforms.uSun.value.copy(sunDir).transformDirection(cam.matrixWorldInverse); };
  mesh.userData.set = (i, x, y, z, size, rot, alpha, shade, dx = 0, dy = 0, dz = 0, st = 0) => { pos.setXYZ(i, x, y, z); prm.setXYZW(i, size, rot, alpha, shade); dir.setXYZW(i, dx, dy, dz, st); };
  mesh.userData.flush = n => { geo.instanceCount = n; pos.needsUpdate = prm.needsUpdate = dir.needsUpdate = true; };
  return mesh;
}
// a tiling noise for the smoke ribbons
let FLOW_TEX = null;
function flowTex() {
  if (FLOW_TEX) return FLOW_TEX;
  const S = 128, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), d = g.createImageData(S, S), o = d.data;
  let s = 41; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const oct = [[4, 0.5], [8, 0.3], [16, 0.2]].map(([F, w]) => ({ F, w, g: Array.from({ length: F * F }, R) }));
  const at = (q, i, j) => q.g[((j % q.F) + q.F) % q.F * q.F + ((i % q.F) + q.F) % q.F];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let n = 0;
    for (const q of oct) { const X = x / S * q.F, Y = y / S * q.F, xi = Math.floor(X), yi = Math.floor(Y), fx = X - xi, fy = Y - yi, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
      n += q.w * (at(q, xi, yi) * (1 - ux) * (1 - uy) + at(q, xi + 1, yi) * ux * (1 - uy) + at(q, xi, yi + 1) * (1 - ux) * uy + at(q, xi + 1, yi + 1) * ux * uy); }
    const i = (y * S + x) * 4; o[i] = o[i + 1] = o[i + 2] = 255 * n; o[i + 3] = 255; }
  g.putImageData(d, 0, 0); FLOW_TEX = new THREE.CanvasTexture(c); FLOW_TEX.wrapS = FLOW_TEX.wrapT = THREE.RepeatWrapping; return FLOW_TEX;
}
// a ribbon of smoke through points in the world, turned to face the camera, its noise fixed to the air it was left in
function makeRibbon(max, glow, seed, near = [1.5, 5.5]) {
  const geo = new THREE.BufferGeometry(), pos = new Float32Array(max * 6), tan = new Float32Array(max * 6), prm = new Float32Array(max * 8), idx = [];
  for (let i = 0; i < max - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  geo.setIndex(idx);
  const A = [['position', pos, 3], ['aT', tan, 3], ['aP', prm, 4]].map(([n, arr, k]) => { const b = new THREE.BufferAttribute(arr, k); b.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(n, b); return b; });
  geo.setDrawRange(0, 0);
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide,
    uniforms: { uNoise: { value: flowTex() }, uTime: { value: 0 }, uSeed: { value: seed }, uGlow: { value: glow }, uNear: { value: new THREE.Vector2(...near) }, ...overlayUniforms() },
    vertexShader: `attribute vec3 aT; attribute vec4 aP; uniform vec2 uNear; varying vec2 vUv; varying float vA;
      void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vec3 t = mat3(modelViewMatrix) * aT;
        vec3 sd = cross(t, normalize(mv.xyz)); float l = length(sd); sd = l > 1e-5 ? sd / l : vec3(1.0, 0.0, 0.0);
        mv.xyz += sd * aP.w * aP.y; vUv = vec2(aP.x, aP.y * 0.5 + 0.5); vA = aP.z * smoothstep(uNear.x, uNear.y, -mv.z);
        gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform sampler2D uNoise; uniform float uTime, uSeed, uGlow; varying vec2 vUv; varying float vA; ${OVERLAY_GLSL}
      void main() {
        float y = vUv.y, e = 1.0 - abs(y * 2.0 - 1.0);
        // noise stretched along the flow: streaks of moving air, ragged edges and holes
        float n1 = texture2D(uNoise, vec2(vUv.x * 0.16 - uTime * 0.16 + uSeed, y * 1.1 + uSeed * 0.37)).r;
        float n2 = texture2D(uNoise, vec2(vUv.x * 0.45 - uTime * 0.45 + uSeed * 1.7, y * 2.3 - uSeed)).r;
        float dens = clamp(e * 1.8 - 0.35 + (n1 - 0.5) * 1.5 + (n2 - 0.5) * 1.0, 0.0, 1.0);
        float a = dens * dens * (3.0 - 2.0 * dens) * vA; if (a < 0.004) discard;
        float fd = ovFade(1.2); if (fd <= 0.0) discard; a *= fd;
        float sh = 0.05 + 1.15 * n1 + 0.5 * (n2 - 0.5) + 0.2 * e;          // churning light and shade
        vec3 col = mix(vec3(0.45, 0.50, 0.68), vec3(1.42, 1.20, 0.82), smoothstep(0.2, 1.0, sh));
        col = mix(col, vec3(1.70, 1.28, 0.74) * (0.8 + 0.4 * n2), uGlow);
        gl_FragColor = vec4(col, min(1.0, a)); }` });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.layers.set(OVERLAY.layer); mesh.renderOrder = 2;
  mesh.userData.put = (i, x, y, z, tx, ty, tz, along, alpha, width) => { for (let s = 0; s < 2; s++) { const v = i * 2 + s;
      pos[v * 3] = x; pos[v * 3 + 1] = y; pos[v * 3 + 2] = z; tan[v * 3] = tx; tan[v * 3 + 1] = ty; tan[v * 3 + 2] = tz;
      prm[v * 4] = along; prm[v * 4 + 1] = s ? 1 : -1; prm[v * 4 + 2] = alpha; prm[v * 4 + 3] = width; } };
  mesh.userData.flush = (n, time) => { mat.uniforms.uTime.value = time; geo.setDrawRange(0, Math.max(0, n - 1) * 6); for (const b of A) b.needsUpdate = true; };
  return mesh;
}
const TAIL = 240;
// ribbons: [phase, radius (× width), width (× width), alpha, glow]: the body, two wisps winding round it, a thread of light
const STRANDS = [[0, 0.12, 0.78, 0.66, 0], [0, 0.55, 0.50, 0.50, 0], [Math.PI, 0.55, 0.45, 0.45, 0], [Math.PI / 2, 0.32, 0.16, 0.55, 0.75]];
// the head is in mount space (body units, soles at y −1.03): a dense heap with the feet in its top. The tail is in the world.
function makeCloudRide(scene, sunDir) {
  const g = new THREE.Group(), heap = makePuffs(28, sunDir, 0.4), tail = makePuffs(TAIL, sunDir, 0.5, { tex: smokeTex(), near: [1.5, 5.5], detail: 0.6 });
  const ribbons = STRANDS.map((st, i) => makeRibbon(TAIL + 1, st[4], i * 0.37 + 0.11));
  g.add(heap); scene.add(tail, ...ribbons); tail.renderOrder = 1;          // the tail streams back toward the camera: drawn after the heap
  let s = 5; const R = () => (s = (s * 16807) % 2147483647) / 2147483647, P = [];
  const puff = (x, y, z, size, sh) => P.push({ x, y, z, size, sh, rot: R() * 6.3, spin: (R() - 0.5) * 0.3, ph: R() * 6.3 });
  for (let i = 0; i < 13; i++) { const a = i / 13 * Math.PI * 2 + R() * 0.4, r = i < 3 ? 0.14 * R() : 0.30 + 0.30 * R();      // the top, the feet sunk in it
    puff(Math.cos(a) * r * 0.85, -1.12 - 0.08 * R() - 0.10 * r, Math.sin(a) * r * 1.15, 0.78 + 0.34 * R(), 1.0); }
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 + R() * 0.5, r = 0.12 + 0.40 * R();                              // the belly, in shade
    puff(Math.cos(a) * r * 0.85, -1.42 - 0.08 * R(), Math.sin(a) * r, 0.86 + 0.30 * R(), 0.6); }
  for (let i = 0; i < 4; i++) puff((i - 1.5) * 0.18, -1.28, -0.50 - 0.10 * R(), 0.72, 0.85);                                  // the back, where the tail leaves
  // tail samples, newest first: where the heap's back was, when, how far the cloud had come (the smoke's noise is pinned to that), and a drift
  const pts = [], _r = new V3(), _w = new V3(), _t = new V3(), _sd = new V3(), _up = new V3(), UP = new V3(0, 1, 0);
  let shown = false, fade = 0; const lastT = new V3(0, 0, 1);
  const add = (x, y, z, t, k, life, od, st) => { pts.unshift({ x, y, z, t, life, od, st, seed: R(), vx: (R() - 0.5) * 0.35 * k, vy: (0.08 + 0.16 * R()) * k, vz: (R() - 0.5) * 0.35 * k }); if (pts.length > TAIL) pts.pop(); };
  g.userData.update = (dt, time, speed, visible) => {
    if (!visible && fade <= 0 && !pts.length) return;
    P.forEach((p, i) => { const br = 1 + 0.06 * Math.sin(time * 1.3 + p.ph);
      heap.userData.set(i, p.x, p.y + 0.02 * Math.sin(time * 0.9 + p.ph), p.z, p.size * br, p.rot + time * p.spin, 0.95, p.sh); });
    heap.userData.flush(P.length);
    const st = Math.min(1, speed / 40);
    for (const q of pts) { q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; }
    g.updateMatrixWorld(); const k = g.getWorldScale(_w).x, root = g.localToWorld(_r.set(0, -1.28, -0.55));
    fade = visible ? 1 : Math.max(0, fade - dt * 1.6);
    let rootOd = 0;
    if (visible) {
      // a sample's life is set when it is born: long enough for the tail to reach several body lengths at speed
      const SP = 0.2 * k, life = clamp(k * (2.6 + 9.5 * st) / Math.max(speed, 1), 0.7, 1.8);
      if (!shown || !pts.length || Math.hypot(pts[0].x - root.x, pts[0].y - root.y, pts[0].z - root.z) > 60) { pts.length = 0; add(root.x, root.y, root.z, time, k, life, 0, st); }
      else { const h = pts[0], hx = h.x, hy = h.y, hz = h.z, d = Math.hypot(root.x - hx, root.y - hy, root.z - hz);
        if (d >= SP) { const m = Math.min(60, Math.floor(d / SP)); for (let j = 1; j <= m; j++) { const f = j * SP / d; add(hx + (root.x - hx) * f, hy + (root.y - hy) * f, hz + (root.z - hz) * f, time - dt * (1 - f), k, life, h.od + j * SP, st); } }
        else if (time - h.t > 0.16) add(root.x, root.y, root.z, time, k, life, h.od, st); }      // at rest: now and then a wisp
      const h = pts[0]; rootOd = h.od + Math.hypot(root.x - h.x, root.y - h.y, root.z - h.z);
    }
    shown = visible;
    // draw: a stretched smoke puff per sample near the head, and the ribbons winding along the path
    let n = 0, nr = 0, d = 0, px = 0, py = 0, pz = 0;
    const strand = (x, y, z, u, d, od, w, end, fadeIn) => {
      for (let r = 0; r < STRANDS.length; r++) { const [ph, rad, wid, al] = STRANDS[r], th = ph + d / k * 0.9 - time * 1.6, rr = w * rad * (0.6 + u), c = Math.cos(th) * rr, sn = Math.sin(th) * rr;
        ribbons[r].userData.put(nr, x + _sd.x * c + _up.x * sn, y + _sd.y * c + _up.y * sn, z + _sd.z * c + _up.z * sn, _t.x, _t.y, _t.z, od / k,
          al * Math.pow(1 - u, 0.7) * end * fadeIn, w * wid * (0.8 + 0.7 * u)); }
      nr++; };
    if (visible && pts.length) { px = root.x; py = root.y; pz = root.z; _t.copy(lastT); _sd.crossVectors(_t, UP).normalize(); _up.crossVectors(_sd, _t).normalize(); strand(px, py, pz, 0, 0, rootOd, k * 1.1, 1, 0); }
    else if (pts.length) { px = pts[0].x; py = pts[0].y; pz = pts[0].z; }
    for (let i = 0; i < pts.length; i++) {
      const q = pts[i], age = time - q.t; if (age > q.life) { pts.length = i; break; }
      const u = clamp(age / q.life, 0, 1), seg = Math.hypot(px - q.x, py - q.y, pz - q.z); d += seg;
      if (seg > 1e-3) lastT.set((px - q.x) / seg, (py - q.y) / seg, (pz - q.z) / seg);
      _t.copy(lastT); _sd.crossVectors(_t, UP); if (_sd.lengthSq() < 1e-4) _sd.set(1, 0, 0); _sd.normalize(); _up.crossVectors(_sd, _t).normalize();
      px = q.x; py = q.y; pz = q.z;
      // smoke left at speed is wide and lifts into a curl; left at rest it is a small wisp
      const sk = 0.4 + 0.6 * q.st, w = k * (0.32 + 1.0 * Math.pow(1 - u, 0.6)) * sk, curl = k * 0.9 * u * u * q.st, sway = k * 0.4 * u * Math.sin(u * 5 + time * 1.7 + q.seed * 6) * sk;
      const cx = q.x + _up.x * curl + _sd.x * sway, cy = q.y + _up.y * curl + _sd.y * sway, cz = q.z + _up.z * curl + _sd.z * sway;
      const end = fade * (1 - SS(u, 0.7, 1)) * (0.5 + 0.5 * q.st), fadeIn = SS(d, 0, 0.8 * k);
      tail.userData.set(n++, cx, cy, cz, w * (0.7 + 0.6 * q.seed), q.seed * 6.3 + age * 0.5, 0.7 * Math.pow(1 - u, 1.2) * end, 0.85, _t.x, _t.y, _t.z, 0.9 * st * (1 - 0.6 * u));
      strand(cx, cy, cz, u, d, q.od, w, end, fadeIn);
    }
    tail.userData.flush(n); for (const rb of ribbons) rb.userData.flush(nr, time);
    g.userData.trailing = n > 0 || nr > 0;
  };
  return g;
}

export class Player {
  constructor(scene, cranes) {
    const fig = this.fig = new Figure({ kind: 'sword', name: '你', seed: 77, pose: 'rider', lines: {} }), k = this.k = fig.k;
    scene.add(fig.root, fig.cloth);
    // the mounts hang from a pivot at the feet, so they can tip with the climb without leaving them
    // (the mounts were laid out for soles at y −1.03; the AI-modelled rider stands with them at −0.86, so the whole set is raised)
    const pivot = this.pivot = new THREE.Group(), inner = new THREE.Group(); pivot.position.y = -1; inner.position.y = 1.17; pivot.add(inner); fig.root.add(pivot);
    let crane;
    if (CRANE) crane = makeCrane(1.4);
    else { crane = new THREE.InstancedMesh(cranes.geo, cranes.mat, 1); crane.frustumCulled = false; crane.position.set(0, -1.0 - 1.0 / k, 0.4 / k); crane.scale.setScalar(7.5 / k); }   // the flock's crane if the model is missing
    this.rides = { wind: new THREE.Group(), sword: makeMount('sword'), crane: new THREE.Group().add(crane), cloud: makeCloudRide(scene, SUN), wheels: makeWheels() };
    this.crane = crane;
    for (const g of Object.values(this.rides)) { g.visible = false; inner.add(g); }
    this.camD = 1; this._t = new V3(); this._p = new V3(); this._f = new V3();
    this.set(0);
  }
  set(i) {
    this.i = (i + RIDES.length) % RIDES.length; const r = this.ride = RIDES[this.i];
    for (const [id, g] of Object.entries(this.rides)) g.visible = id === r.id;
    this.fig.pose = POSE[r.pose];
    return r;
  }
  // P: the player's flight state (pos = the eye); view: 0 first person … 1 third person
  update(dt, time, P, view, forcePose=false) {
    const fig = this.fig, r = this.ride, k = this.k, sp = clamp(P.speed / 45, 0, 1);
    fig.pos.copy(P.pos); fig.pos.y -= 0.55 * k;
    fig.heading += wrap(P.yaw + Math.PI + (fig.turnToCompanion||0) - fig.heading) * Math.min(1, dt * 8);
    // The departing rig may have banked through the Euler branch cut at π.
    // Feed an absolute yaw to the solo pose before the outgoing pose blends.
    if(forcePose) fig.root.rotation.set(0,fig.heading,0);
    const lean = r.fly ? clamp(0.12 + 0.9 * sp - P.pitch * 0.7 * sp, -0.25, 1.25) : clamp(P.speed / 60, 0, 0.14) * (r.id === 'crane' ? 0.4 : 1);
    fig.lean += (lean - fig.lean) * Math.min(1, dt * 2.4);
    fig.fly = r.fly ? clamp(fig.lean / 0.95, 0, 1) : 0;
    fig.roll += ((P.roll || 0) * (r.fly ? 1.6 : 0.9) - fig.roll) * Math.min(1, dt * 4);
    fig.greet = 0; fig.bow = 0;
    // The mount follows the root in either view. Let the skinned body
    // warm up during the camera blend before it comes on-screen.
    if (forcePose || view > .01 || fig.hold > 0 || fig.hero?.acting()) fig.update(dt,time);
    else fig.root.rotation.y = fig.heading;
    fig.body.visible = view > 0.35;
    // the mount tips with the climb and banks with the turn
    this.pivot.rotation.set(r.fly ? 0 : -clamp(P.pitch, -0.6, 0.6) * 0.3 * sp, 0, r.fly ? 0 : fig.roll * 0.8);
    this.pivot.position.y = -1 + Math.sin((time + fig.ph) * 1.1) * 0.012;
    this.animateRide(dt,time,P);
  }
  animateRide(dt,time,P){
    const w = this.rides.wheels; if (w.visible) w.userData.update(dt, time, P.speed);
    if (this.rides.crane.visible && this.crane.userData.update) this.crane.userData.update(dt, P);
    this.rides.cloud.userData.update(dt, time, P.speed, this.rides.cloud.visible);      // runs while hidden too, so the last wisps thin away
  }
  // third-person camera: behind and a little above the figure, pulled in when scenery is in the way
  camera(P, collide, dt, out) {
    const k = this.k, tgt = this._t.copy(P.pos); tgt.y -= 0.13 * k;
    const f = this._f.set(-Math.sin(P.yaw) * Math.cos(P.pitch), Math.sin(P.pitch), -Math.cos(P.yaw) * Math.cos(P.pitch)), D = this.ride.cam;
    const want = this._p.copy(tgt).addScaledVector(f, -D); want.y += D * 0.16;
    let free = 1; for (let i = 1; i <= 10; i++) { const p = tgt.clone().lerp(want, i / 10); if (collide(p, 1.2)) { free = (i - 1) / 10; break; } }
    this.camD = free < this.camD ? free : this.camD + (free - this.camD) * Math.min(1, dt * 1.5);   // pull in at once, ease back out
    return out.copy(tgt).lerp(want, Math.max(0.12, this.camD));
  }
}
