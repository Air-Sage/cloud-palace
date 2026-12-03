// The modelled fairy (models/hero: MakeHuman base, card hair, cloth-simulated 齐胸襦裙, gold ornaments), one skinned glTF
// cloned per fairy. people.js keeps doing the thinking (arm targets, head turn, lean); this file poses the bones to
// match and lets skirt, veil and long hair trail in the vertex shader.
import * as THREE from 'three';
import { clone as skClone } from 'three/addons/utils/SkeletonUtils.js';

export const HERO = { proto: null, protos: {} };
// AI-generated whole characters (Codex reference → Tripo image-to-3D → auto rig, Unreal bone names): height 0..1, facing +X
const KINDS = ['fairy', 'sword', 'scholar', 'elder', 'general', 'child'];
const HEIGHT = { fairy: 1.65, sword: 1.78, scholar: 1.72, elder: 1.55, general: 1.97, child: 1.06 };   // metres, as briefed
const NEXT = { upperarm_l: 'lowerarm_l', lowerarm_l: 'hand_l', upperarm_r: 'lowerarm_r', lowerarm_r: 'hand_r' };
const HS_M = 0.88;                     // model units per metre of the MakeHuman figure
const V3 = THREE.Vector3, _a = new V3(), _b = new V3(), _c = new V3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _e = new THREE.Euler(0, 0, 0, 'YXZ');

export async function loadHero(load) {
  await Promise.all(KINDS.map(async k => {
    const g = await load('hero_' + k);
    g.scene.traverse(o => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = true; } if (o.name === 'Icosphere') o.visible = false; });
    HERO.protos[k] = g.scene;
  }));
  return HERO.protos;
}
// one printed texture per character: matte cloth, and for the fairies the green of the dress turned toward each one's own colour
function tripoMaterial(m0, spec) {
  const m = new THREE.MeshStandardMaterial({ map: m0.map, roughness: 0.74, metalness: 0, envMapIntensity: 0.8 });
  if (m.map) { m.map.anisotropy = 8; m.map.colorSpace = THREE.SRGBColorSpace; }
  if (spec.kind === 'fairy') {
    const t = col(spec.trim || '#5d9c84'), hsl = {}; t.getHSL(hsl);
    m.userData.hue = { uHue: { value: hsl.h }, uSat: { value: hsl.s } };
    const prev = m.onBeforeCompile;
    m.onBeforeCompile = sh => { prev && prev.call(m, sh); Object.assign(sh.uniforms, m.userData.hue);
      sh.fragmentShader = 'uniform float uHue, uSat;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        { vec3 c = diffuseColor.rgb; float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b)), d = mx - mn, sat = d / max(mx, 1e-4);
          float h = 0.0; if (d > 1e-4) { if (mx == c.r) h = mod((c.g - c.b) / d, 6.0); else if (mx == c.g) h = (c.b - c.r) / d + 2.0; else h = (c.r - c.g) / d + 4.0; h /= 6.0; }
          float w = smoothstep(0.06, 0.13, sat) * (1.0 - smoothstep(0.035, 0.075, abs(h - 0.27)));   // the dress greens sit at hue 0.22–0.31; cream and skin at 0.05–0.17
          float s2 = min(1.0, sat * mix(1.0, 0.4 + uSat * 1.4, w));
          vec3 k = clamp(abs(mod(uHue * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
          vec3 shifted = mx * mix(vec3(1.0), k, s2);
          diffuseColor.rgb = mix(c, shifted, w); }`);
    };
  }
  return m;
}

// wrist targets in body space for the modelled figure (her arms are shorter than the old rigid ones)
export const HPOSE = {
  fairy: { idle: [[0.07, 0.08, 0.17], [-0.08, 0.10, 0.17]], fly: [[0.40, 0.20, -0.07], [-0.15, 0.66, 0.12]], greet: [[0.0, 0.16, 0.19], [-0.05, 0.15, 0.18]] },
  dancer: { idle: [[0.36, 0.30, 0.18], [-0.33, 0.52, 0.10]], fly: [[0.43, 0.29, -0.02], [-0.17, 0.67, 0.08]], greet: [[0.0, 0.16, 0.19], [-0.05, 0.15, 0.18]] },
};

const SWAY = `
uniform vec3 uTrail; uniform float uTime, uTop, uLen, uPh, uWave;
`;
function swayMat(m, top, len, wave) {
  m.userData.u = { uTrail: { value: new V3() }, uTime: { value: 0 }, uTop: { value: top }, uLen: { value: len }, uPh: { value: 0 }, uWave: { value: wave } };
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = sh => {
    if (m.userData.hue) prev.call(m, sh);
    Object.assign(sh.uniforms, m.userData.u);
    sh.vertexShader = SWAY + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float hh = clamp((uTop - position.y) / uLen, 0.0, 1.0), h2 = hh * hh;
      transformed += uTrail * h2 + vec3(sin(uTime * 1.7 + position.y * 7.0 + uPh) * 0.8, 0.0, cos(uTime * 1.3 + position.x * 6.0 + position.y * 3.0 + uPh)) * (uWave * h2);`);
  };
  m.customProgramCacheKey = () => 'sway' + (m.userData.hue ? 'h' : '');
}

const col = c => new THREE.Color(c);
// the 披帛 scarf people.js hangs from her elbows: the same printed gauze as her over-skirt, smooth see-through, no dither
export function heroScarfMat(spec) {

  return new THREE.MeshPhysicalMaterial({ color: col(spec.ribbon ?? 0xf0e8ff), transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide, roughness: 0.6, sheen: 0.6, sheenRoughness: 0.4, sheenColor: col(0xffffff) });
}
function dressMaterials(root, spec) {
  const out = [], seen = new Map();
  root.traverse(o => {
    if (!o.isMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const nm = mats.map(m0 => {
      if (seen.has(m0)) return seen.get(m0);
      const name = m0.name, P = { map: m0.map, name };
      let m;
      if (name === 'Skin') m = new THREE.MeshPhysicalMaterial({ ...P, roughness: 0.52, sheen: 0.35, sheenRoughness: 0.75, sheenColor: col(0xff9a84) });
      else if (name === 'Eye') m = new THREE.MeshStandardMaterial({ ...P, roughness: 0.55, envMapIntensity: 0.25 });
      else if (name === 'Cornea') m = new THREE.MeshStandardMaterial({ name, color: col(0x000000), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, roughness: 0.06, envMapIntensity: 0.8 });   // highlights only
      else if (name === 'Brow') m = new THREE.MeshStandardMaterial({ ...P, transparent: true, depthWrite: false, alphaTest: 0.02, roughness: 0.9 });
      else if (name === 'Lash') m = new THREE.MeshStandardMaterial({ ...P, alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.9 });
      else if (name === 'Hair') { m = new THREE.MeshPhysicalMaterial({ ...P, color: col(0x3b322d), vertexColors: true, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.42, sheen: 0.6, sheenRoughness: 0.35, sheenColor: col(0x8a7a70) }); swayMat(m, 1.26, 0.55, 0.010); }
      else if (name === 'HairCap') m = new THREE.MeshStandardMaterial({ color: col(0x231c19), roughness: 0.6 });
      else if (name === 'Silk.top') m = new THREE.MeshPhysicalMaterial({ ...P, color: col(spec.top || '#ffffff'), roughness: 0.62, sheen: 0.7, sheenRoughness: 0.5, sheenColor: col(0xffffff) });
      else if (name === 'Silk.skirt') { m = new THREE.MeshPhysicalMaterial({ ...P, color: col(spec.skirt ?? 0xf2c0c8), roughness: 0.66, sheen: 0.8, sheenRoughness: 0.45, sheenColor: col(0xffffff), side: THREE.DoubleSide }); swayMat(m, 0.95, 1.05, 0.018); }
      else if (name === 'Gauze.veil') { m = new THREE.MeshPhysicalMaterial({ ...P, color: col(spec.ribbon ?? 0xf0e8ff), transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: 0.6, sheen: 0.5, sheenColor: col(0xffffff) }); swayMat(m, 0.95, 1.05, 0.026); }
      else if (name === 'Gauze.sleeve') { m = new THREE.MeshPhysicalMaterial({ ...P, color: col(spec.sleeve ?? 0xffffff), transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: 0.6, sheen: 0.5, sheenColor: col(0xffffff) }); }
      else if (name === 'Silk.sash') { m = new THREE.MeshPhysicalMaterial({ ...P, roughness: 0.5, sheen: 0.5, sheenColor: col(0xffd0a0), side: THREE.DoubleSide }); swayMat(m, 1.0, 0.7, 0.012); }
      else if (name === 'Silk.tie') { m = new THREE.MeshStandardMaterial({ color: col(spec.band ?? 0xa0141a), roughness: 0.5, side: THREE.DoubleSide }); swayMat(m, 1.3, 0.4, 0.008); }
      else if (name === 'Gold') m = new THREE.MeshStandardMaterial({ color: col(0xf0c070), metalness: 1, roughness: 0.26 });
      else if (name === 'Pearl') m = new THREE.MeshPhysicalMaterial({ color: col(0xf4efe6), roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.1, iridescence: 0.4 });
      else if (name === 'Jade') m = new THREE.MeshPhysicalMaterial({ color: col(0x7cc4a4), roughness: 0.12, clearcoat: 1, transmission: 0.0 });
      else if (name === 'Blossom') m = new THREE.MeshStandardMaterial({ color: col(spec.flower ?? 0xf8c4d0), roughness: 0.55, side: THREE.DoubleSide });
      else m = m0.clone();
      if (m.map) m.map.anisotropy = 8;
      m.name = name;
      seen.set(m0, m); out.push(m); return m;
    });
    o.material = Array.isArray(o.material) ? nm : nm[0];
  });
  return out;
}

export class HeroRig {
  constructor(fig, spec) {
    const kind = spec.kind, proto = HERO.protos[kind];
    const model = this.model = skClone(proto);
    const seen = new Map(); model.traverse(o => { if (o.isMesh) { if (!seen.has(o.material)) seen.set(o.material, tripoMaterial(o.material, spec)); o.material = seen.get(o.material); } });
    this.mats = [...seen.values()];
    // the robe below the hip trails with the motion; armour and trousers barely
    this.tw = kind === 'general' || kind === 'child' ? 0.35 : 1;
    this.mats.forEach(m => swayMat(m, 0.56, 0.56, kind === 'fairy' ? 0.014 : 0.008));
    this.sway = this.mats.filter(m => m.userData.u);
    this.sway.forEach(m => { m.userData.u.uPh.value = fig.ph; });
    const bones = this.bones = {}; model.traverse(o => { if (o.isBone) { bones[o.name] = o; o.userData.restQ = o.quaternion.clone(); } });
    this.sc = HEIGHT[kind] * HS_M / (spec.scale || 1);   // body units: the figure root then scales by HS × spec.scale
    model.scale.setScalar(this.sc); model.rotation.y = -Math.PI / 2;   // face +Z with her left on +X, like the body group
    fig.body.add(model); fig.body.updateWorldMatrix(true, true);
    // where her joints sit in body space, so people.js can aim the arms with her own lengths
    const inv = _m.copy(fig.body.matrixWorld).invert(), P = n => bones[n].getWorldPosition(new V3()).applyMatrix4(inv);
    const lift = 0.35 - P('upperarm_l').y; model.position.y += lift / 1; fig.body.updateWorldMatrix(true, true);
    const inv2 = _m.copy(fig.body.matrixWorld).invert(), Q = n => bones[n].getWorldPosition(new V3()).applyMatrix4(inv2);
    this.sh = [Q('upperarm_l'), Q('upperarm_r')];
    this.ua = Q('upperarm_l').distanceTo(Q('lowerarm_l')); this.fa = Q('lowerarm_l').distanceTo(Q('hand_l'));
    // rest data for aiming: direction to the child, in the bone's own space
    for (const n of ['upperarm_l', 'lowerarm_l', 'upperarm_r', 'lowerarm_r', 'sleeve_l', 'sleeve_r']) { const b = bones[n], ch = b && (NEXT[n] ? bones[NEXT[n]] : b.children.find(c => c.isBone)); if (ch) b.userData.dir = ch.position.clone().normalize(); }
    this.sd = [new V3(0, -1, 0), new V3(0, -1, 0)];   // where each sleeve bag hangs (world), eased so it swings
    // the head turns relative to the body: keep its rest orientation relative to the body group
    const bq = fig.body.getWorldQuaternion(new THREE.Quaternion()).invert();
    for (const n of ['head', 'neck_01']) bones[n].userData.restRel = bq.clone().multiply(bones[n].getWorldQuaternion(new THREE.Quaternion()));
    // a soft finger curl so the hands are not splayed out like the modelling pose
    if (false) for (const [n, b] of Object.entries(bones)) { const m = /^(index|middle|ring|pinky)_0(\d)_/.exec(n); if (m) b.quaternion.multiply(_q.setFromAxisAngle(new V3(0, 0, 1), (n.endsWith('_l') ? -1 : 1) * (0.25 + 0.12 * +m[2]))); if (n.startsWith('thumb_02')) b.quaternion.multiply(_q.setFromAxisAngle(new V3(0, 0, 1), (n.endsWith('_l') ? -1 : 1) * 0.3)); }
    this.last = new V3(); this.trail = new V3(); this.fresh = true;
  }
  aim(b, targetW) {
    b.parent.updateWorldMatrix(true, false); b.updateWorldMatrix(false, false);
    const head = b.getWorldPosition(_a), pq = b.parent.getWorldQuaternion(_q2);
    const want = _b.subVectors(targetW, head).normalize().applyQuaternion(_q.copy(pq).invert());     // in parent space
    const rest = _c.copy(b.userData.dir).applyQuaternion(b.userData.restQ);
    b.quaternion.setFromUnitVectors(rest, want).multiply(b.userData.restQ);
  }
  update(fig, dt, time) {
    const B = fig.body, bw = B.matrixWorld, bones = this.bones;
    // arms: upper arm toward the elbow, forearm toward the wrist that people.js solved for
    for (let i = 0; i < 2; i++) { const s = i ? 'r' : 'l';
      bones['upperarm_' + s].quaternion.copy(bones['upperarm_' + s].userData.restQ); bones['lowerarm_' + s].quaternion.copy(bones['lowerarm_' + s].userData.restQ);
      this.aim(bones['upperarm_' + s], _a.copy(fig.el[i]).applyMatrix4(bw).clone());
      this.aim(bones['lowerarm_' + s], _a.copy(fig.wr[i]).applyMatrix4(bw).clone()); }
    // 大袖 bags: a pendulum bone under each forearm, mostly toward gravity, a little with the arm, pushed by the wind
    const bq0 = B.getWorldQuaternion(_q2).clone(), tw = this.trail.clone().applyQuaternion(bq0).multiplyScalar(fig.k * 0.9);
    for (let i = 0; i < 2; i++) { const b = bones[i ? 'sleeve_r' : 'sleeve_l']; if (!b || !b.userData.dir) continue;
      b.quaternion.copy(b.userData.restQ); b.updateWorldMatrix(true, false);
      const head = b.getWorldPosition(new V3()), follow = b.userData.dir.clone().applyQuaternion(b.getWorldQuaternion(new THREE.Quaternion()));
      const want = follow.multiplyScalar(0.25).add(new V3(0, -0.85, 0)).add(tw).normalize();
      this.sd[i].lerp(want, Math.min(1, dt * 4)).normalize();
      this.aim(b, head.addScaledVector(this.sd[i], 0.2)); }
    // head and neck share the turn people.js asked for
    const bq = B.getWorldQuaternion(new THREE.Quaternion());
    const turn = _e.set(-fig.lean * 0.86 - fig.headPitch + fig.bow * 0.30, fig.headYaw, Math.sin((time + fig.ph) * 0.47) * 0.04 + fig.headYaw * 0.10);
    const full = new THREE.Quaternion().setFromEuler(turn), half = new THREE.Quaternion().slerp(full, 0.4);
    for (const [n, q] of [['neck_01', half], ['head', full]]) { const b = bones[n]; b.parent.updateWorldMatrix(true, false);
      const want = bq.clone().multiply(q).multiply(b.userData.restRel); b.quaternion.copy(b.parent.getWorldQuaternion(_q2).invert().multiply(want)); }
    // cloth and hair trail: the way she moves, in her own space, plus a lift when she lies on the wind
    const p = fig.root.position;
    if (this.fresh) { this.last.copy(p); this.fresh = false; }
    const v = _a.subVectors(p, this.last).multiplyScalar(1 / Math.max(dt, 1e-3)); this.last.copy(p);
    v.applyQuaternion(_q.copy(bq).invert()).multiplyScalar(-0.018 / fig.k);
    v.z -= 0.30 * fig.fly; v.y += 0.08 * fig.fly;
    if (v.length() > 0.55) v.setLength(0.55);
    this.trail.lerp(v, Math.min(1, dt * 2.5));
    for (const m of this.sway) { const u = m.userData.u; u.uTrail.value.set(this.trail.z, this.trail.y, -this.trail.x).multiplyScalar(this.tw / this.sc); u.uTime.value = time; }   // trail: body space → the model's own (it faces +X)
  }
}
