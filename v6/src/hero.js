// Tripo meshes, rebound in models/flight-rig. The original 80 joint names
// anchor the body. Each rig also has its own sleeve, hem, hair or cape
// chains. people.js supplies intent and IK targets. This layer coordinates
// the gesture, shoulders, hand contact, legs, head and damped wind response.
//
// The new rigs carry the major motion on bones so it can go into glTF and
// Blender. The shader adds fine ripples. Legacy bodies without flightChains
// fall back to the per-vertex hang estimate. The arm-only view also uses it.
import * as THREE from 'three';
import { LightBearer } from './qingni-lamp.js';
import { trailingBraid } from './qingni-tail.js';
import { coiled } from './qingni-coil.js';
import { shoes } from './qingni-shoes.js';
import { overdress } from './qingni-silk.js';
import { cut, installPalm, loadPalms, drivePalm, wristContact } from './palms.js';
import { Performance } from './qingni.js';
import { Drapery } from './drape.js';
import { Phrase, softenKeys } from './choreography.js';
import { clone as skClone } from 'three/addons/utils/SkeletonUtils.js';

const DBG = { value: 0 };              // HERO.debug(true) paints looseness red, hang green
export const HERO = { protos: {}, debug(on) { DBG.value = on ? 1 : 0; } };
const KINDS = ['fairy', 'sword', 'scholar', 'elder', 'general', 'child'];
const HEIGHT = { fairy: 1.65, sword: 1.78, scholar: 1.72, elder: 1.55, general: 1.97, child: 1.06 };   // metres, as briefed
// how much each kind gives to the wind: armour and a child's short jacket barely move, silk and long hair do
const CLOTH = { fairy: { flut: 1, trail: 1, hang: 0.75 }, sword: { flut: 0.9, trail: 1, hang: 0.7 }, scholar: { flut: 0.8, trail: 0.85, hang: 0.7 },
  elder: { flut: 0.8, trail: 0.85, hang: 0.7 }, general: { flut: 0.35, trail: 0.4, hang: 0.45 }, child: { flut: 0.5, trail: 0.5, hang: 0.5 } };
const NEXT = { upperarm_l: 'lowerarm_l', lowerarm_l: 'hand_l', upperarm_r: 'lowerarm_r', lowerarm_r: 'hand_r',
  thigh_l: 'calf_l', calf_l: 'foot_l', foot_l: 'ball_l', thigh_r: 'calf_r', calf_r: 'foot_r', foot_r: 'ball_r' };
const HS_M = 0.88;                     // body units per metre (the scale the first modelled fairy used)
const V3 = THREE.Vector3, _a = new V3(), _b = new V3(), _c = new V3(), _d = new V3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _e = new THREE.Euler(0, 0, 0, 'YXZ');
const X = new V3(1, 0, 0), Y = new V3(0, 1, 0), Z = new V3(0, 0, 1);
const _eh = new THREE.Euler(0, 0, 0, 'XYZ'), _eh2 = new THREE.Euler(0, 0, 0, 'XYZ');   // the head lifts toward the horizon first, then turns: on a figure lying on the wind the
                                               // body's own up runs forward, and turning about it first would roll the head onto a shoulder
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// The small silhouettes are sampled from the same posed bodies. Keep them
// separate from the full rigs so off-screen bones don't walk the scene graph.
async function loadDistance(load) {
  if (new URLSearchParams(location.search).has('bake')) return;
  const {scene} = await load('distant');
  scene.updateMatrixWorld(true);
  HERO.distant = {};
  for (const mesh of scene.children) {
    const src=mesh.geometry, xyz=src.getAttribute('position');
    const geo=new THREE.BufferGeometry();
    const p=new THREE.BufferAttribute(new Float32Array(xyz.count*3),3);
    for (let i=0;i<xyz.count;i++) p.setXYZ(i,xyz.getX(i),xyz.getY(i),xyz.getZ(i));
    geo.setAttribute('position',p); geo.setAttribute('color',src.attributes.color);
    geo.setIndex(src.index); geo.applyMatrix4(mesh.matrixWorld); geo.computeVertexNormals();
    HERO.distant[mesh.name]=geo;
  }
}

export async function loadHero(load) {
  await Promise.all([...KINDS, "qingni"].map(async k => {
    const special = k === 'qingni';
    const query = new URLSearchParams(location.search);
    // Normal flight uses the same rig as the shot. Preserve explicit
    // historical study pages and the older portrait as a load fallback.
    const tryP2=special && (query.has('p2') || query.has('lingyun') || !(query.has('qingni') || query.has('rain')));
    const requested=tryP2 ? load('qingni_p2').catch(err=>{
      console.warn('青霓 P2 加载失败，改用雨霁版本',err);return load('qingni');
    }) : load(special?k:'hero_'+k);
    const g = await requested.catch(e=>{ if(!special)throw e; console.warn('青霓特写模型未加载',e); });
    if(!g)return;
    g.scene.traverse(o => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = false; } if (o.name === 'Icosphere') o.visible = false; });
    g.scene.updateMatrixWorld(true);
    g.scene.traverse(o => { if (o.isSkinnedMesh && (!special || o.material.name==='QingniSilk')) { looseness(o); armMask(o); cuffToSleeve(o); } });
    HERO.protos[k] = g.scene;
  }).concat(
    // the player's first-person arm, modelled on its own (models/fparm/build_fparm.py); without it HeroArm cuts the arm
    // out of the swordsman
    load('fparm').then(g => { g.scene.traverse(o => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = false; } }); g.scene.updateMatrixWorld(true); HERO.fparm = g.scene; }, () => {}), loadMocap(), loadDistance(load), loadPalms(load)));
  return HERO.protos;
}

// --- per-vertex looseness from the bind pose ---------------------------------------------------------------------
// distance to the nearest bone "capsule" (radius by body part); hair is told apart by its dark, unsaturated texels
function segR(n) {
  if (/^(pelvis|spine)/.test(n)) return 0.095;
  if (/^neck/.test(n)) return 0.05;
  if (/^clavicle/.test(n)) return 0.05;
  if (/^upperarm/.test(n)) return 0.042;
  if (/^lowerarm/.test(n)) return 0.036;
  if (/^hand/.test(n)) return 0.026;
  if (/^(thumb|index|middle|ring|pinky)/.test(n)) return 0.012;
  if (/^thigh/.test(n)) return 0.075;
  if (/^calf/.test(n)) return 0.05;
  if (/^(foot|ball)/.test(n)) return 0.035;
  return null;
}
function texSampler(tex) {
  const img = tex && tex.image; if (!img || !img.width) return null;
  const W = 512, cv = document.createElement('canvas'); cv.width = cv.height = W; const cx = cv.getContext('2d', { willReadFrequently: true });
  cx.drawImage(img, 0, 0, W, W); const px = cx.getImageData(0, 0, W, W).data;
  return (u, v) => { const x = Math.min(W - 1, Math.max(0, (u - Math.floor(u)) * W | 0)), y = Math.min(W - 1, Math.max(0, (v - Math.floor(v)) * W | 0)), i = (y * W + x) * 4; return [px[i] / 255, px[i + 1] / 255, px[i + 2] / 255]; };
}
function looseness(mesh) {
  const geo = mesh.geometry; if (geo.getAttribute('aLoose')) return;
  const fabric = geo.getAttribute('_silk');
  if (fabric) {
    const L = new Float32Array(fabric.count), H = new Float32Array(fabric.count);
    for(let i=0;i<fabric.count;i++){L[i]=fabric.getX(i);H[i]=fabric.getY(i);}
    geo.setAttribute('aLoose',new THREE.BufferAttribute(L,1));
    geo.setAttribute('aHang',new THREE.BufferAttribute(H,1));
    geo.userData.cuffDone=true;
    return;
  }
  const sk = mesh.skeleton, bi = mesh.bindMatrixInverse, pos = new Map();
  sk.bones.forEach((b, i) => pos.set(b, new V3().applyMatrix4(_m.copy(sk.boneInverses[i]).invert()).applyMatrix4(bi)));
  const segs = [];
  for (const b of sk.bones) { const p = b.parent; if (!p || !p.isBone || !pos.has(p)) continue; const r = segR(p.name); if (r == null) continue; segs.push([pos.get(p), pos.get(b), r]); }
  const head = sk.bones.find(b => b.name === 'head'), neck = sk.bones.find(b => b.name === 'neck_01');
  const hp = pos.get(head), hc = hp.clone().add(new V3(0.008, 0.05, 0));      // the middle of the skull (the model faces +X)
  segs.push([hp, hp.clone().add(new V3(0, 0.11, 0)), 0.068]);
  const neckY = pos.get(neck).y, headX = hc.x;
  const P = geo.getAttribute('position'), UV = geo.getAttribute('uv'), N = P.count, L = new Float32Array(N), H = new Float32Array(N);
  const tex = texSampler(mesh.material.map), v = new V3(), ab = new V3(), av = new V3();
  for (let i = 0; i < N; i++) {
    v.fromBufferAttribute(P, i); let d = 1e9;
    for (const [s0, s1, r] of segs) { ab.subVectors(s1, s0); av.subVectors(v, s0); const t = Math.min(1, Math.max(0, av.dot(ab) / Math.max(ab.lengthSq(), 1e-9))); const q = av.addScaledVector(ab, -t).length() - r; if (q < d) d = q; }
    let loose = sstep(0.0, 0.07, d), hang = Math.min(0.25, Math.max(0, d));
    // hair and hat ties: dark grey texels above the shoulders or behind the neck, freer the farther from the skull
    if (tex && UV && v.y > neckY - 0.32) { const c = tex(UV.getX(i), UV.getY(i)), mx = Math.max(c[0], c[1], c[2]), mn = Math.min(c[0], c[1], c[2]);
      if (mx < 0.47 && mx - mn < 0.1 && (v.y > neckY || v.x < headX - 0.04)) { const dh = v.distanceTo(hc) - 0.075; loose = Math.max(loose, sstep(0.0, 0.14, dh)); hang = Math.max(hang, Math.min(0.3, Math.max(0, dh))); } }
    L[i] = loose; H[i] = hang;
  }
  geo.setAttribute('aLoose', new THREE.BufferAttribute(L, 1)); geo.setAttribute('aHang', new THREE.BufferAttribute(H, 1));
}

// aArm: how much of each vertex the right arm carries (upper arm, forearm, hand, fingers), so the first-person arm
// (HeroArm) can show the player's own sleeve and hand and cut away the rest
function armMask(mesh) {
  const geo = mesh.geometry; if (geo.getAttribute('aArm')) return;
  const bones = mesh.skeleton.bones, up = bones.find(b => b.name === 'upperarm_r'), on = bones.map(b => { for (let p = b; p; p = p.parent) if (p === up) return 1; return 0; });
  const SI = geo.getAttribute('skinIndex'), SW = geo.getAttribute('skinWeight'), A = new Float32Array(geo.getAttribute('position').count);
  if (SI && SW && up) for (let i = 0; i < A.length; i++) A[i] = on[SI.getX(i)] * SW.getX(i) + on[SI.getY(i)] * SW.getY(i) + on[SI.getZ(i)] * SW.getZ(i) + on[SI.getW(i)] * SW.getW(i);
  geo.setAttribute('aArm', new THREE.BufferAttribute(A, 1));
}
// sleeve cloth that the auto-rig tied to the hand bone (cuff linings: loose vertices, away from the hand) goes with the
// sleeve instead (lowerarm_twist_01, which carries the rest of it), so turning the hand, as in holding hands, does not
// swing a flap of sleeve across it
function cuffToSleeve(mesh) {
  const geo = mesh.geometry, SI = geo.getAttribute('skinIndex'), SW = geo.getAttribute('skinWeight'), LO = geo.getAttribute('aLoose');
  if (!SI || !SW || !LO || geo.userData.cuffDone) return; geo.userData.cuffDone = true;
  const bones = mesh.skeleton.bones;
  for (const s of ['l', 'r']) { const h = bones.findIndex(b => b.name === 'hand_' + s), t = bones.findIndex(b => b.name === 'lowerarm_twist_01_' + s); if (h < 0 || t < 0) continue;
    for (let i = 0; i < SI.count; i++) { if (LO.getX(i) < 0.3) continue;
      let hj = -1, tj = -1; for (let j = 0; j < 4; j++) { const b = SI.getComponent(i, j); if (b === h && SW.getComponent(i, j) > 0) hj = j; else if (b === t) tj = j; }
      if (hj < 0) continue;
      if (tj >= 0) { SW.setComponent(i, tj, SW.getComponent(i, tj) + SW.getComponent(i, hj)); SW.setComponent(i, hj, 0); } else SI.setComponent(i, hj, t); } }
  SI.needsUpdate = SW.needsUpdate = true;
}

// --- material: matte printed cloth, wind in the vertex shader, fairy dress recoloured -------------------------------
const col = c => new THREE.Color(c);
function heroMaterial(m0, spec) {
  const m = new THREE.MeshStandardMaterial({ map: m0.map, roughness: 0.74, metalness: 0, envMapIntensity: 0.8 });
  if (m.map) { m.map.anisotropy = 8; m.map.colorSpace = THREE.SRGBColorSpace; }
  const fairy = spec.kind === 'fairy' && spec.name !== '青霓', hsl = {}; col(spec.trim || '#5d9c84').getHSL(hsl);
  const u = m.userData.u = { uTrail: { value: new V3() }, uFall: { value: new V3(0, -1, 0) }, uWave: { value: 0 }, uFlut: { value: 0 }, uHangK: { value: 0.7 }, uPh: { value: 0 },
    uHue: { value: hsl.h }, uSat: { value: hsl.s }, uDbg: DBG, uArmOnly: { value: 0 } };
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = 'attribute float aLoose, aHang, aArm; uniform vec3 uTrail, uFall; uniform float uWave, uFlut, uHangK, uPh; varying float vLoose, vHang, vArm;\n' +
      sh.vertexShader.replace('#include <skinning_vertex>', `#include <skinning_vertex>
      {
        float L = aLoose * aLoose; vLoose = aLoose; vHang = aHang; vArm = aArm;
      #ifdef USE_SKINNING
        vec3 posedDown = normalize(mat3(skinMatrix) * vec3(0.0, -1.0, 0.0));
      #else
        vec3 posedDown = vec3(0.0, -1.0, 0.0);
      #endif
        // free cloth falls back toward gravity + wind, whichever way its bone has turned it
        transformed += (uFall - posedDown) * (aHang * uHangK * aLoose);
        // ripples start at the seam and run out to the hem; the trail streams it all behind the motion
        float ph = uWave - aHang * 26.0 - aLoose * 3.0 + uPh;
        vec3 fl = vec3(sin(ph + position.y * 9.0), 0.55 * sin(ph * 1.31 + position.x * 7.0 + 1.7), cos(ph * 0.87 + position.z * 8.0 + 0.4));
        transformed += uTrail * L + fl * (uFlut * L);
      }`);
    sh.fragmentShader = 'uniform float uHue, uSat, uDbg, uArmOnly; varying float vLoose, vHang, vArm;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      if (uArmOnly > 0.5 && vArm < 0.5) discard;      // the first-person arm: only the right arm is drawn
      ${fairy ? `{ // the fairies share one model: turn the greens of her dress toward this one's own colour
        vec3 c = diffuseColor.rgb; float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b)), d = mx - mn, sat = d / max(mx, 1e-4);
        float h = 0.0; if (d > 1e-4) { if (mx == c.r) h = mod((c.g - c.b) / d, 6.0); else if (mx == c.g) h = (c.b - c.r) / d + 2.0; else h = (c.r - c.g) / d + 4.0; h /= 6.0; }
        float w = smoothstep(0.06, 0.13, sat) * (1.0 - smoothstep(0.035, 0.075, abs(h - 0.27)));
        float s2 = min(1.0, sat * mix(1.0, 0.4 + uSat * 1.4, w));
        vec3 k = clamp(abs(mod(uHue * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
        diffuseColor.rgb = mix(c, mx * mix(vec3(1.0), k, s2), w); }` : ''}
      if (uDbg > 0.5) diffuseColor.rgb = vec3(vLoose, min(1.0, vHang * 5.0), 0.05);`);
  };
  m.customProgramCacheKey = () => 'hero' + (fairy ? 'f' : '');
  return m;
}

// wrist targets in body space for the fairies (their arms are shorter than the old rigid ones)
export const HPOSE = {
  fairy: { idle: [[0.07, 0.08, 0.17], [-0.08, 0.10, 0.17]], fly: [[0.40, 0.20, -0.07], [-0.15, 0.66, 0.12]], greet: [[0.0, 0.16, 0.19], [-0.05, 0.15, 0.18]] },
  dancer: { idle: [[0.36, 0.30, 0.18], [-0.33, 0.52, 0.10]], fly: [[0.43, 0.29, -0.02], [-0.17, 0.67, 0.08]], greet: [[0.0, 0.16, 0.19], [-0.05, 0.15, 0.18]] },
};
// the 披帛 scarf people.js hangs from a fairy's elbows
export function heroScarfMat(spec) {
  const m = new THREE.MeshPhysicalMaterial({ color: col(spec.ribbon ?? 0xf0e8ff), transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide, roughness: 0.6, sheen: 0.6, sheenRoughness: 0.4, sheenColor: col(0xffffff) });
  // gone right in front of the eye (nearer than about 0.35–0.6 m, world 0.8–1.5): in first person the 披帛 on the arm
  // she holds you with streams back at the view and would cut across it in front of the clasped hands
  m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n  gl_FragColor.a *= smoothstep(0.8, 1.5, vViewPosition.z);'); };
  m.customProgramCacheKey = () => 'heroScarfNearFade';
  return m;
}

// --- captured motion --------------------------------------------------------------------------------------------
// Clips come from the two-view motion capture in mocap/: a 即梦 Seedance take shows the same performance from the front
// and from the side; MediaPipe reads the joints in each half and mocap/solve.mjs triangulates them into
// play/mocap/<name>.json (33 joints a frame; x = the actor's left, y up, z forward; standing height ≈ 1). Here every
// frame becomes body-space directions (torso, shoulder and hip lines, upper and lower limbs, head) plus the pelvis
// offset, and HeroRig lays them over the procedural pose with a weight: legs, spine and head always, arms only when
// the hand holds nothing.
export const MOCAP = { clips: {}, on: true };
// one-shot gestures: the stretch of the take to play (the actor stands a beat before starting), the fade-out, the speed,
// and the hand that makes the gesture in the take ('r'): a figure whose right hand holds something plays it mirrored
export const GEST = {
  greet_bow: {},
  wave_hello: { from: 0.7, to: 4.9, hand: 'r' },
  talk: { from: 1.0, to: 9.6, fo: 0.8, hand: 'r' },
  lead_hand: { from: 1.3, to: 5.0, fo: 0.7 },
  hands_behind: { from: 0.3, fo: 1.2, rate: 0.75 },
  sleeve_sweep: { from: 0.6, to: 5.0, hand: 'r' },
  fp_lookback_her: { from: 0.4, to: 5.0, fo: 0.9 },     // first person: her one look back, just after she takes your hand
};
// holding hands, captured separately for each view (user, 2026-12-05: "第一人称和第三人称应该分开…分开做动作捕捉"):
// a loop that stands in for the idle while fig.holdClip names it. from: where it starts (default the loop's start);
// loop: the stretch that then repeats, its end cross-faded into its start; legs: false leaves the legs to the figure.
// fp_arm_me is not played on a body: it sways the first-person clasp (armSway), as your arm is drawn along by hers.
export const HOLD = {
  fp_lead_her: { from: 1.0, loop: [1.5, 10.0] },
  // the take's opening look at the one beside her disagrees between its two views (front: to her right; side: to her left),
  // so it is left out; the actor walked in place from 4 s, and she hovers, so legs stay her own
  tp_side_her: { loop: [3.2, 10.0], legs: false },
  fp_arm_me: { loop: [2.2, 5.04] },                    // the arm is up and reaching from 2.2 s
};
const CD = 12, CLEN = CD * 3 + 3;      // directions per frame, then the pelvis offset
// play/mocap/index.json lists the clips there ({"clips": [...]}); ?mocaptest plays the exam clips in play/mocap/test/
export async function loadMocap(base = /[?&]mocaptest\b/.test(location.search) ? './mocap/test/' : './mocap/') {
  let names = []; try { const r = await fetch(base + 'index.json', { cache: 'no-cache' }); if (r.ok) names = (await r.json()).clips || []; } catch (e) { /* none yet */ }
  await Promise.all(names.map(async n => {
    try { const r = await fetch(base + n + '.json', { cache: 'no-cache' }); if (r.ok) MOCAP.clips[n] = prepClip(await r.json(), n); } catch (e) { /* not captured yet */ }
  }));
  return MOCAP.clips;
}
const basis = (lat, up, q = new THREE.Quaternion()) => { const y = _a.copy(up).normalize(), x = _b.copy(lat).addScaledVector(y, -lat.dot(y)).normalize(), z = _c.crossVectors(x, y);
  return q.setFromRotationMatrix(_m.makeBasis(x, y, z)); };
function prepClip(js, name) {
  const ix = Object.fromEntries(js.joints.map((n, i) => [n, i])), T = js.frames.length, loop = !(name in GEST) && !(name in HOLD) && !/^(greet|wave|bow)/.test(name);
  const raw = (f, n) => new V3().fromArray(js.frames[f][ix[n]]);
  // face +z: turn away the take's average facing (forward = hip line × up)
  let fx = 0, fz = 0; for (let f = 0; f < T; f++) { const L = raw(f, 'hip_l').sub(raw(f, 'hip_r')); fx -= L.z; fz += L.x; }
  const rot = new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), -Math.atan2(fx, fz));
  const P = (f, n) => raw(f, n).applyQuaternion(rot), mid = (f, a, b) => P(f, a).add(P(f, b)).multiplyScalar(0.5);
  const hips = [...Array(T)].map((_, f) => mid(f, 'hip_l', 'hip_r')), med = k => hips.map(v => v[k]).sort((a, b) => a - b)[T >> 1];
  const h0 = new V3(med('x'), med('y'), med('z')), qC = new THREE.Quaternion(), heads = [];
  let frames = hips.map((hm, f) => {
    const sm = mid(f, 'shoulder_l', 'shoulder_r'), em = mid(f, 'ear_l', 'ear_r'), at = n => typeof n === 'string' ? P(f, n) : n.clone();
    const dir = (a, b) => at(b).sub(at(a)).normalize(), o = new Float32Array(CLEN);
    const D = [dir(hm, sm), dir('hip_r', 'hip_l'), dir('shoulder_r', 'shoulder_l'), dir('shoulder_l', 'elbow_l'), dir('elbow_l', 'wrist_l'), dir('shoulder_r', 'elbow_r'),
      dir('elbow_r', 'wrist_r'), dir('hip_l', 'knee_l'), dir('knee_l', 'ankle_l'), dir('hip_r', 'knee_r'), dir('knee_r', 'ankle_r'), dir(em, 'nose')];
    D.forEach((v, i) => v.toArray(o, i * 3)); hm.clone().sub(h0).toArray(o, CD * 3);
    heads.push(D[11].clone().applyQuaternion(basis(D[2], D[0], qC).invert()));   // the head's aim in the chest's own frame
    return o; });
  // the head at rest = its median aim, so a take's habitual chin-down does not become a nod
  const hr = new V3(...['x', 'y', 'z'].map(k => heads.map(v => v[k]).sort((a, b) => a - b)[T >> 1])).normalize();
  // loops: cross-fade the last 0.6 s into the first, so the end runs on into the start without a jump
  const m = loop ? Math.min(Math.floor(T / 3), Math.round(0.6 * js.fps)) : 0;
  if (m > 1) { const F = frames; frames = F.slice(0, T - m).map((fr, i) => i < m ? fr.map((v, k) => F[T - m + i][k] + (v - F[T - m + i][k]) * (i / m)) : fr); }
  frames=softenKeys(frames,js.fps,loop);
  return { name, fps: js.fps, frames, loop, dur: frames.length / js.fps, headRest: hr };
}
// the same clip made with the other side of the body: x turns over and left and right swap (the hip and shoulder lines,
// which point from the right to the left, also turn round)
const SWAP = [0, 1, 2, 5, 6, 3, 4, 9, 10, 7, 8, 11];
function mirrored(c) {
  if (c.mir) return c.mir;
  const frames = c.frames.map(F => { const o = new Float32Array(CLEN);
    for (let i = 0; i < CD; i++) { const j = SWAP[i] * 3, s = i === 1 || i === 2 ? -1 : 1; o[i * 3] = -F[j] * s; o[i * 3 + 1] = F[j + 1] * s; o[i * 3 + 2] = F[j + 2] * s; }
    o[CD * 3] = -F[CD * 3]; o[CD * 3 + 1] = F[CD * 3 + 1]; o[CD * 3 + 2] = F[CD * 3 + 2]; return o; });
  return c.mir = { ...c, frames, headRest: c.headRest.clone().setX(-c.headRest.x) };
}
function sampleClip(c, t, out) {
  const n = c.frames.length, x = t * c.fps, i = Math.floor(x), u = x - i, at = j => c.frames[c.loop ? ((j % n) + n) % n : Math.min(n - 1, Math.max(0, j))];
  const P=at(i-1), A=at(i), B=at(i+1), D=at(i+2);
  const v=1-u,h=u*u*(3-2*u);
  for(let k=0;k<CLEN;k++)out[k]=A[k]+(B[k]-A[k])*h+.5*u*v*((B[k]-P[k])*v-(D[k]-A[k])*u);
  return out;
}
// a HOLD loop at time t (seconds since it started): from h.from on to the end of h.loop, then round the loop again; its
// last XF seconds fade into the loop's start, so the next round begins XF in, where the fade left off
const XF = 0.6, _hb = new Float32Array(CLEN);
function holdTime(h, c, t) { const [a, b0] = h.loop, b = Math.min(b0, c.dur), f = h.from ?? a, per = b - a - XF;
  return f + t < b ? f + t : a + XF + ((f + t - b) % per); }
function sampleHold(h, c, t, out) { const u = holdTime(h, c, t), b = Math.min(h.loop[1], c.dur);
  sampleClip(c, u, out); if (u > b - XF) { const w = sstep(b - XF, b, u); sampleClip(c, h.loop[0] + u - (b - XF), _hb); for (let k = 0; k < CLEN; k++) out[k] += (_hb[k] - out[k]) * w; }
  return out; }
// the first-person arm drawn along by her (fp_arm_me): the quick part of the take's right-wrist motion, in its chest's
// frame (x its left, y up, z forward), for an arm of upper length ua and forearm fa; null without the clip. Only the
// quick part: the actor slowly turned her chest to the right as she reached, which slides the wrist 20 cm sideways
// in the chest's frame, so a 1 s moving average is taken off, leaving the tugs (about ±1.5 cm). Played forward and
// back (from the trimmed middle of the loop), so it never jumps.
const _sa = new V3(), _sb = new V3(), _sq = new THREE.Quaternion();
export function armSway(t, ua, fa, out) {
  const c = MOCAP.on && MOCAP.clips.fp_arm_me, h = HOLD.fp_arm_me; if (!c) return null;
  if (!c.tug || c.tugL !== ua + fa) { const a = Math.round(h.loop[0] * c.fps), b = Math.min(c.frames.length, Math.round(h.loop[1] * c.fps)), R = Math.round(0.5 * c.fps);
    const w = []; for (let f = a; f < b; f++) { const F = c.frames[f];
      w.push(new V3().fromArray(F, 15).normalize().multiplyScalar(ua).add(_d.fromArray(F, 18).normalize().multiplyScalar(fa))
        .applyQuaternion(basis(_sa.fromArray(F, 6), _sb.fromArray(F, 0), _sq).invert())); }
    c.tug = []; for (let i = R; i < w.length - R; i++) { const m = new V3(); for (let j = i - R; j <= i + R; j++) m.add(w[j]); c.tug.push(w[i].clone().sub(m.multiplyScalar(1 / (2 * R + 1)))); }
    c.tugL = ua + fa; }
  const N = c.tug.length; if (N < 2) return out.set(0, 0, 0);
  const x = (t * c.fps) % (2 * (N - 1)), u = x < N - 1 ? x : 2 * (N - 1) - x, i = Math.min(N - 2, Math.floor(u));
  return out.copy(c.tug[i]).lerp(c.tug[i + 1], u - i);
}

// two-bone reach in body space: hip H to foot target T, knee toward the pole
function reach(H, T, a, b, pole, K) {
  const d = _d.subVectors(T, H), len = Math.min(d.length(), (a + b) * 0.995); d.normalize();
  const ca = THREE.MathUtils.clamp((a * a + len * len - b * b) / (2 * a * len), -1, 1), sa = Math.sqrt(1 - ca * ca);
  const p = _c.copy(pole).addScaledVector(d, -pole.dot(d)).normalize();
  return K.copy(H).addScaledVector(d, a * ca).addScaledVector(p, a * sa);
}

// --- holding hands ------------------------------------------------------------------------------------------------
// A grip is { p, f, n, local }: the point where the palms meet, the way the fingers point and the way the palm faces
// (world, or body space when local). Cast gives her hand fingers back along her arm to you and yours the opposite, the
// palms facing each other, turned so that neither wrist twists far from how its arm already holds the hand (K.nat: the
// palm's facing with the hand bone at rest, world, kept here each frame for Cast).
// handKit: what a hand needs for that: its finger and palm directions in the hand bone's own space, how far the middle of
// the palm sits from the wrist, and half the hand's thickness (body units; Q gives a bone's position in body space)
function handKit(B, s, Q) {
  const h = B['hand_' + s], m = B['middle_01_' + s], i = B['index_01_' + s], p = B['pinky_01_' + s], t = B['thumb_03_' + s] || B['thumb_02_' + s];
  if (!h || !m || !i || !p) return null;
  const W = b => b.getWorldPosition(new V3()), toL = h.getWorldQuaternion(new THREE.Quaternion()).invert();
  const fd = W(m).sub(W(h)).normalize(), n = new V3().crossVectors(fd, W(p).sub(W(i)).normalize()).normalize();
  if (t && n.dot(W(t).sub(W(h))) < 0) n.negate();          // the thumb sits on the palm side
  const len = Q(m.name).distanceTo(Q(h.name));
  return { f: fd.applyQuaternion(toL), n: n.applyQuaternion(toL), pc: 0.62 * len, ht: 0.2 * len };
}
// the wrist (body space) that puts this hand's palm on the grip: G, F, N already in body space
function gripWrist(K, G, F, N, out) { out.copy(G).addScaledVector(N, -K.ht).addScaledVector(F, -K.pc); if(K.lat)out.addScaledVector(_gc.crossVectors(N,F),-K.lat);return out; }
// turn the hand bone to the grip by weight w (F, N world) and close the fingers round the other hand
const _gm = new THREE.Matrix4(), _gm2 = new THREE.Matrix4(), _gf = new V3(), _gn = new V3(), _gc = new V3(), _gq = new THREE.Quaternion();
function gripHand(B, s, K, fingers, F, N, w) {
  const b = B['hand_' + s]; if (!b) return;
  if (w > 0 && K && F && N) {
    b.parent.updateWorldMatrix(true, false); const pq = b.parent.getWorldQuaternion(_q2);
    (K.nat || (K.nat = new V3())).copy(K.n).applyQuaternion(_gq.copy(pq).multiply(b.userData.restQ));
    const f = _gf.copy(F).normalize(), n = _gn.copy(N).addScaledVector(f, -N.dot(f)).normalize();
    _gm.makeBasis(f, n, _gc.crossVectors(f, n)); _gm2.makeBasis(K.f, K.n, _gc.crossVectors(K.f, K.n)).transpose();
    _gq.setFromRotationMatrix(_gm.multiply(_gm2));
    const to=pq.invert().multiply(_gq);
    b.quaternion.copy(b.userData.restQ).slerp(to,sstep(.015,.97,w));
  } else b.quaternion.copy(b.userData.restQ);
  for (const j of fingers) j.b.quaternion.copy(j.q0).multiply(_q.setFromAxisAngle(j.ax, j.grip * w));
}

// Rotate around the radius/ulna axis. Counter-rotate the wrist locally
// so its world-space pose is unchanged. No change in bone lengths.
function shareRoll(lower,wrist,fraction){
  const axis=lower.userData.dir;
  const r=_gq.copy(wrist.quaternion).multiply(_q2.copy(wrist.userData.restQ).invert());
  const sin=axis.x*r.x+axis.y*r.y+axis.z*r.z;
  const t=2*Math.atan2(sin*Math.sign(r.w||1),Math.abs(r.w));
  const q=_q.setFromAxisAngle(axis,t*fraction);
  lower.quaternion.multiply(q);
  wrist.quaternion.premultiply(q.invert());
}
// Finger targets in the palm frame. Both hands keep their own rest joints.
// t is the phalanx bend, the last two controls are thumb opposition and pad curl.
function pairedPose(rig,left,controls) {
  const side=left?'l':'r',K=left?rig.hk[0]:rig.hk;
  const V=THREE.Vector3,Q=THREE.Quaternion;
  const fingers=rig.fingers[left?0:1],goals=[];
  for(let i=0;i<12;i++){
    const {b,q0,ax}=fingers[i],j=i%3,d=i/3|0;
    const delta=[.69,.99,.61][j]*controls[d]-[.25,.375,.242][j]*(1+.105*d);
    const to=q0.clone().multiply(new Q().setFromAxisAngle(ax,delta));
    goals.push({b,to,rest:q0});
  }
  const {f,n}=K,out=new V().crossVectors(f,n).normalize().multiplyScalar(left?-1:1);
  const root=controls[4],pad=controls[5];
  const cfg=[
    [.65-.28*root,.34+.68*root,.76-.66*root],
    [.78-.40*pad,.44+.48*root,.33-.71*pad],
    [.93-.52*pad,.27+.21*root-.54*pad,.12-1.06*pad]
  ];
  for(let j=0;j<3;j++){
    const B=rig.bones,b=B['thumb_0'+(j+1)+'_'+side],base=b.userData.restQ;
    const axis=(B['thumb_0'+(j+2)+'_'+side]?.position||b.position).clone().normalize();
    const [along,normal,lean]=cfg[j];
    const parent=new Q();
    if(j===0){
      const tmp=b.parent;
      if(tmp.name!=='hand_'+side)parent.copy(tmp.quaternion);
      goals.parent=parent;
    }
    const rot=goals.parent;
    const want=f.clone().multiplyScalar(along).addScaledVector(n,normal).addScaledVector(out,lean)
       .normalize().applyQuaternion(rot.clone().invert());
    const to=new Q().setFromUnitVectors(axis.applyQuaternion(base),want).multiply(base);
    rot.multiply(to);
    goals.push({b,to,rest: j===0?base:fingers[11+j].q0});
  }
  return goals;
}
function settlePads(targets,w) {
  for(let i=0;i<targets.length;i++){
    const {b,to}=targets[i];
    const delay=i<12?(i%3)*.08:.11+(i-12)*.10;
    b.quaternion.slerp(to,sstep(.07+delay,.80+.55*delay,w));
  }
}

export {pairedPose};
// [palmar yaw, pitch, wrist to pad, thickness, four flexions, thumb]
// Offline surface fit in centimetres at the game's reference actor scale.
export const contactFit=[
  -.14,.035,8.5,1.94,.13,.17,.18,.22,.14,
  .13,.015,9.0,2.15,.26,.31,.32,.31,.14
];
export function closePalms(rig,other,hg,ag,blend,profile=contactFit){
  if(!other.fp||!other.hk||!ag)return;
  const can=rig?.portrait?.p2;
  const alpha=can?1-blend:0;
  for(let i=can?0:1;i<2;i++){
    const K=i?other.hk:rig.hk[0];
    if(!alpha&&!K.pair)continue;
    if(!K.pair||K.pair.profile!==profile){
      const hand=i?other:rig;
      K.pair={profile,ht:K.pair?.ht??K.ht,pc:K.pair?.pc??K.pc,
        goals:pairedPose(hand,!i,profile.slice(9*i+4,9*i+9).concat(profile[9*i+8])),
        vector:new V3()};
    }
    const a=K.pair,g=i?ag:hg;
    a.blend=alpha;
    K.pc=a.pc+alpha*(profile[9*i+2]*.0088-a.pc);
    K.ht=a.ht+alpha*(profile[9*i+3]*.0088-a.ht);
    if(!alpha)continue;
    g.f.applyAxisAngle(g.n,(i?1:-1)*alpha*profile[9*i]);
    const axis=a.vector.crossVectors(g.f,g.n).normalize();
    const angle=alpha*profile[9*i+1];
    g.f.applyAxisAngle(axis,angle);
    g.n.applyAxisAngle(axis,angle);
  }
}
export class HeroRig {
  constructor(fig, spec, fabrics) {
    const special=spec.name==='青霓' && HERO.protos.qingni;
    const kind = this.kind = spec.kind, model = this.model = skClone(special || HERO.protos[kind]);
    const seen = new Map(); model.traverse(o => { if (o.isMesh && (!special || o.material.name==="QingniSilk")) { if (!seen.has(o.material)) seen.set(o.material, heroMaterial(o.material, spec)); o.material = seen.get(o.material); if (o.isSkinnedMesh) this.mesh = o; } });
    this.mats = [...seen.values()]; this.cl = CLOTH[kind];
    this.mats.forEach(m => { m.userData.u.uPh.value = fig.ph * 3.7; m.userData.u.uHangK.value = this.cl.hang; });
    const bones = this.bones = {}; model.traverse(o => { if (o.isBone) { bones[o.name] = o; o.userData.restQ = o.quaternion.clone(); } });
    if(special){
      this.portrait=new Performance(model,bones);
      if(this.portrait.p2){
        // The P2 mesh keeps the source PBR maps, including the 4K atlas.
        // Its sleeve and trailing hair are moved by the secondary chains.
        model.traverse(o=>{if(o.isSkinnedMesh&&o.material.name==='P2Silk')this.mesh=o});
      }
    }
    this.drape=bones.root?.userData.flightChains ? new Drapery(bones) : null;
    if(this.drape)for(const m of this.mats)m.userData.u.uHangK.value=0;
    this.sc = HEIGHT[kind] * HS_M / (spec.scale || 1);   // body units: the figure root then scales by HS × spec.scale
    model.scale.setScalar(this.sc); model.rotation.y = -Math.PI / 2;   // face +Z with the left on +X, like the body group
    fig.body.add(model); fig.body.updateWorldMatrix(true, true);
    // where the joints sit in body space, so people.js can aim the arms with this figure's own lengths
    const inv = _m.copy(fig.body.matrixWorld).invert(), P = n => bones[n].getWorldPosition(new V3()).applyMatrix4(inv);
    model.position.y += 0.35 - P('upperarm_l').y; fig.body.updateWorldMatrix(true, true);
    const inv2 = _m.copy(fig.body.matrixWorld).invert(), Q = n => bones[n].getWorldPosition(new V3()).applyMatrix4(inv2);
    this.sh = [Q('upperarm_l'), Q('upperarm_r')]; this.sh0 = this.sh.map(v => v.clone());
    this.ua = Q('upperarm_l').distanceTo(Q('lowerarm_l')); this.fa = Q('lowerarm_l').distanceTo(Q('hand_l'));
    // legs at rest, in body space
    this.leg = ['l', 'r'].map(s => { const hip = Q('thigh_' + s), knee = Q('calf_' + s), ank = Q('foot_' + s), ball = Q('ball_' + s);
      return { s, hip, ank, a: hip.distanceTo(knee), b: knee.distanceTo(ank), foot: ball.clone().sub(ank), fl: ball.distanceTo(ank), K: new V3(), T: new V3() }; });
    // rest data for aiming: direction to the next joint, in the bone's own space
    for (const n of Object.keys(NEXT)) { const b = bones[n], ch = bones[NEXT[n]]; if (b && ch) b.userData.dir = ch.position.clone().normalize(); }
    this.spine = ['pelvis', 'spine_01', 'spine_02', 'spine_03'].map(n => bones[n]);
    // the head turns relative to the body: keep its rest orientation relative to the body group
    const bq = fig.body.getWorldQuaternion(new THREE.Quaternion()).invert();
    for (const n of ['head', 'neck_01']) bones[n].userData.restRel = bq.clone().multiply(bones[n].getWorldQuaternion(new THREE.Quaternion()));
    this.curlFingers(spec);
    this.hk = [handKit(bones, 'l', Q), handKit(bones, 'r', Q)]; this.gw = 0;    // holding hands (see gripHand)
    if(this.portrait?.p2&&this.hk[0]){
      this.hk[0].ht*=1.12;
      this.hk[0].pc*=1.20;
    }
    if(this.portrait?.p2){
      installPalm(this,'l','p2');
      if(spec.prop==='lantern'&&fig.dangle&&this.hk[1]){
        const hand=installPalm(this,'r','p2');
        if(hand)this.light=new LightBearer(fig,hand);
      }
      const island=this.mesh.geometry.getAttribute('_island');
      if(island){
        this.knot=coiled(this.mesh,this.portrait.locks);
        if(this.knot)cut(this.mesh,i=>Math.round(island.getX(i))===5);
        this.tresses=trailingBraid(this.mesh);
        if(this.tresses)cut(this.mesh,i=>[11,17,18].includes(Math.round(island.getX(i))));
      }
      if(fabrics?.[0]){
        this.robe=overdress(this.mesh,fabrics[0]);
        const id=this.mesh.geometry.getAttribute('_island');
        if(this.robe){
          const covered=shoes(this.mesh)?[1,8,9,13,16]:[1,13,16];
          cut(this.mesh,i=>covered.includes(Math.round(id.getX(i))));
        }
      }
     }else if(kind==='fairy'){
      const style=this.portrait?.rain?'rain':'court';
      installPalm(this,'l',style);
      if(!new URLSearchParams(location.search).has('qingni'))installPalm(this,'r',style,true);
    }
    if(spec.name==='你'){
      installPalm(this,'r','sword');
      const query=new URLSearchParams(location.search);
      if(query.has('lingyun')||!query.has('qingni'))installPalm(this,'l','sword',true);
    }
    this.phrase = new Phrase(this);
    this.armQ = {}; this.last = new V3(); this.fresh = true;
    this.tr = new V3(); this.trv = new V3(); this.fall = new V3(0, -1, 0); this.wave = fig.ph * 5; this.m3 = new THREE.Matrix3();
    this.bent = Math.round(fig.ph * 10) % 2;     // which leg bends back in flight
    // captured motion: the rig's own torso frames at rest, the spine bones' rest turn relative to the body, leg scale
    const hipM = Q('thigh_l').add(Q('thigh_r')).multiplyScalar(0.5), upR = Q('upperarm_l').add(Q('upperarm_r')).multiplyScalar(0.5).sub(hipM);
    for (const n of ['pelvis', 'spine_01', 'spine_02', 'spine_03']) bones[n].userData.restRel = bq.clone().multiply(bones[n].getWorldQuaternion(new THREE.Quaternion()));
    bones.pelvis.userData.restPos = bones.pelvis.position.clone();
    this.mc = { restP: basis(Q('thigh_l').sub(Q('thigh_r')), upR).invert(), restC: basis(Q('upperarm_l').sub(Q('upperarm_r')), upR).invert(), pel: Q('pelvis'),
      legK: (this.leg[0].a + this.leg[0].b) / 0.5, idle: spec.pose === 'rider' ? 'sword_stance' : 'idle_stand', t: fig.ph * 7.3, rate: 0.92 + (fig.ph * 13.7 % 1) * 0.16,
      wi: 0, act: null, W: 0, buf: new Float32Array(CLEN), buf2: new Float32Array(CLEN), buf3: new Float32Array(CLEN), hn: '', wh: 0, th: 0,
      free: [spec.prop !== 'tray', !spec.grip && !spec.prop] };   // props and the sword sit in the right hand (the tray needs both): those arms keep their procedural pose
  }
  // play a one-shot captured gesture (GEST); true if it started. It does not cut another gesture short unless o.force.
  // o: { from, to, fo, rate, mirror } override GEST. A right-hand gesture is mirrored when the right hand holds something,
  // and skipped when neither hand is free.
  play(name, o = {}) {
    const c = MOCAP.clips[name], g = GEST[name] || {}, mc = this.mc; if (!MOCAP.on || !c || (mc.act && !o.force)) return false;
    let mir = o.mirror; if (mir === undefined) { if (g.hand && !mc.free[0] && !mc.free[1]) return false; mir = !!g.hand && !mc.free[1]; }
    const from = o.from ?? g.from ?? 0;
    const old=mc.act;
    mc.act = { name, c: mir ? mirrored(c) : c, mir, t: from, from, to: Math.min(c.dur, o.to ?? g.to ?? c.dur), fo: o.fo ?? g.fo ?? 0.45, rate: o.rate ?? g.rate ?? 1 };
    // Interrupting a look-back with F or a pointing cue with G used to
    // drop the old ribcage pose in one tick. Keep the last evaluated take
    // including its weight so repeated interrupts need one snapshot only.
    if(old?.strength>.001){
      mc.act.outgoing=mc.buf2.slice();
      mc.act.prior=old.strength;
    }
    return true;
  }
  acting() { return !!this.mc.act; }
  // this frame's captured pose (directions + pelvis offset) and its weight, or null
  mocapFrame(fig, dt) {
    const mc = this.mc, C = MOCAP.clips;
    const hs = MOCAP.on && fig.holdClip, hn = hs && C[hs.name] && HOLD[hs.name] ? hs.name + (hs.mirror ? '~' : '') : '';
    const idle = MOCAP.on && C[mc.idle] ? (1 - fig.fly) * (1 - Math.min(1, fig.hold * 1.5)) : 0;
    mc.wi += (idle - mc.wi) * Math.min(1, dt * 2.5); mc.t += dt * mc.rate;
    // holding hands: the view's own captured loop (HOLD) in place of the idle, from the start each time she takes a hand
    if (hn && hn !== mc.hn) {
      if(mc.hn&&mc.wh>.02){mc.previousHold=mc.buf3.slice();mc.blendHold=0;}
      mc.hn = hn; mc.hc = hs.mirror ? mirrored(C[hs.name]) : C[hs.name]; mc.hh = HOLD[hs.name]; mc.th = 0; }
    mc.wh += ((hn ? Math.min(1, fig.hold * 1.5) : 0) - mc.wh) * Math.min(1, dt * 2.5);
    if (!hn && mc.wh < 1e-3) mc.hn = '';
    let hf = null; if (mc.hn && mc.wh > 1e-3) { mc.th += dt; hf = sampleHold(mc.hh, mc.hc, mc.th, mc.buf3); }
    if(hf&&mc.previousHold){
      mc.blendHold=Math.min(1,mc.blendHold+dt/.46);
      const old=mc.previousHold,w=sstep(0,1,mc.blendHold);
      for(let k=0;k<CLEN;k++)hf[k]=old[k]+(hf[k]-old[k])*w;
      if(mc.blendHold>=1)mc.previousHold=null;
    }
    let wa = 0, fr = null; mc.hr = C[mc.idle]?.headRest;
    if (hf && (!mc.hr || mc.wh > mc.wi)) mc.hr = mc.hc.headRest;
    if (mc.act) { const a = mc.act, c = a.c; if (!mc.hr || (mc.wi < 0.5 && !hf)) mc.hr = c.headRest; a.t += dt * a.rate; const t = a.t;
      wa = sstep(a.from, a.from + 0.35 * a.rate, t) * (1 - sstep(a.to - a.fo * a.rate, a.to, t)); if (t >= a.to) mc.act = null; else fr = sampleClip(c, t, mc.buf2);
      if(fr&&a.outgoing){
        const u=sstep(0,.345,(t-a.from)/a.rate);
        const w0=(1-u)*a.prior;
        const ratio=w0/Math.max(1e-8,w0+wa);
        for(let k=0;k<CLEN;k++)fr[k]+=(a.outgoing[k]-fr[k])*ratio;
        wa=wa+(1-wa)*w0;
        if(u>=1)a.outgoing=null;
      }
      a.strength=wa;
    }
    const wh = hf ? mc.wh : 0, wb = Math.min(1, mc.wi + wh);
    mc.W = wb + (1 - wb) * wa;
    mc.WL = Math.min(1, mc.wi + (mc.hh && mc.hh.legs === false ? 0 : wh) * (1 - fig.fly)) + (1 - wb) * wa * (1 - fig.fly);     // legs and hips: a gesture made in flight leaves the flying legs as they are
    if (mc.W < 1e-3) return null;
    let base = C[mc.idle] && mc.wi > 1e-3 ? sampleClip(C[mc.idle], mc.t, mc.buf) : null;
    if (hf) { if (base) { const u = wh / (mc.wi + wh); for (let k = 0; k < CLEN; k++) base[k] += (hf[k] - base[k]) * u; } else base = hf; }
    if (!base) base = fr;
    if (fr && base !== fr) for (let k = 0; k < CLEN; k++) base[k] += (fr[k] - base[k]) * wa;
    return base;
  }
  // relaxed hands instead of the flat modelling pose: each finger joint turns toward the palm. Each joint is kept with
  // its turning axis and how much further it closes when the hand holds another (this.fingers[0 left, 1 right])
  curlFingers(spec) {
    const B = this.bones, W = n => B[n].getWorldPosition(new V3()); this.fingers = [[], []];
    for (const s of ['l', 'r']) {
      if (!B['hand_' + s] || !B['middle_01_' + s] || !B['index_01_' + s] || !B['pinky_01_' + s]) continue;
      const hand = W('hand_' + s), fd = W('middle_01_' + s).sub(hand).normalize(), lat = W('pinky_01_' + s).sub(W('index_01_' + s)).normalize();
      const palm = new V3().crossVectors(fd, lat).normalize();
      if (B['thumb_03_' + s] && palm.dot(W('thumb_03_' + s).sub(hand)) < 0) palm.negate();   // the thumb sits on the palm side
      const p2=this.portrait?.p2 && s==='l';
      const grip = s === 'r' && spec.grip, amt = grip ? [0.95, 1.1, 0.7] : p2?[.212,.315,.188]:[0.28, 0.42, 0.3];
      const turn = (n, nn, ang, more = 0) => { const b = B[n]; if (!b) return; const p = W(n), q = nn && B[nn] ? W(nn) : null, d = q ? q.sub(p).normalize() : fd;
        const ax = new V3().crossVectors(d, palm).normalize().applyQuaternion(b.getWorldQuaternion(new THREE.Quaternion()).invert());
        b.quaternion.multiply(_q.setFromAxisAngle(ax, ang)); b.updateWorldMatrix(false, true);
        if (!grip) this.fingers[s === 'l' ? 0 : 1].push({ b, ax, q0: b.quaternion.clone(), grip: more }); };
      const hold = p2?[.071,.375,.241]:[0.55, 0.6, 0.4];      // how much further each joint closes round a held hand
      ['index', 'middle', 'ring', 'pinky'].forEach((f, fi) => { for (let j = 1; j <= 3; j++) turn(`${f}_0${j}_${s}`, `${f}_0${j + 1}_${s}`, amt[j - 1] * (1 + fi * 0.12), hold[j - 1] * (1 + fi * 0.08)); });
      turn('thumb_02_' + s, 'thumb_03_' + s, grip ? 0.45 : 0.18, 0.3); turn('thumb_03_' + s, null, grip ? 0.4 : 0.15, 0.3);
    }
  }
  aim(b, targetW) {
    b.parent.updateWorldMatrix(true, false); b.updateWorldMatrix(false, false);
    const head = b.getWorldPosition(_a), pq = b.parent.getWorldQuaternion(_q2);
    const want = _b.subVectors(targetW, head).normalize().applyQuaternion(_q.copy(pq).invert());     // in parent space
    const rest = _c.copy(b.userData.dir).applyQuaternion(b.userData.restQ);
    b.quaternion.setFromUnitVectors(rest, want).multiply(b.userData.restQ);
  }
  // turn a bone about an axis given in body space, on top of its current pose
  bend(b, axisBody, ang, bq) {
    if (!b || !ang) return; b.parent.updateWorldMatrix(true, false);
    const ax = _a.copy(axisBody).applyQuaternion(bq).applyQuaternion(_q.copy(b.parent.getWorldQuaternion(_q2)).invert());
    b.quaternion.premultiply(_q.setFromAxisAngle(ax, ang));
  }
  update(fig, dt, time) {
    const B = fig.body, bw = B.matrixWorld, bones = this.bones, t = time + fig.ph, f = fig.fly, ground = 1 - f;
    const bq = B.getWorldQuaternion(new THREE.Quaternion()), toW = v => v.applyMatrix4(bw);
    // breath (about 4 s), a slow weight shift from one leg to the other, an arched back when lying on the wind
    const phr=this.phrase;phr.prepare(fig,t,dt);
    const br = Math.sin(t * 1.6), cw = Math.sin(t * 0.42) * ground;
    for (const b of this.spine) if (b) b.quaternion.copy(b.userData.restQ);
    const [pel, s1, s2, s3] = this.spine;
    this.bend(pel, Z, 0.022 * cw, bq);
    this.bend(s1, Z, -0.016 * cw, bq); this.bend(s1, X, -0.03 * f, bq);
    this.bend(s2, X, -0.012 * br - 0.05 * f + fig.bow * 0.06, bq); this.bend(s2, Z, -0.01 * cw + fig.roll * 0.12, bq);
    this.bend(s3, X, -0.016 * br - 0.04 * f + fig.bow * 0.08, bq);
    // the chest turns a little with the head; a look back past 1.15 rad (a fairy holding your hand, fig.lookMax) carries
    // the rest of the turn down the spine, so her face comes round over the shoulder the way a real look back does
    const hyB = THREE.MathUtils.clamp(fig.headYaw, -1.15, 1.15), hyX = fig.headYaw - hyB;
    this.bend(s1, Y, 0.30 * hyX, bq); this.bend(s2, Y, 0.10 * hyB + 0.33 * hyX, bq); this.bend(s3, Y, 0.14 * hyB + 0.37 * hyX, bq);
    this.bend(s3, Z, -0.12 * hyX, bq);     // and the shoulder she looks over drops a little
    if (this.portrait?.rain) {
      // Start the look in the shoulder girdle. Both clavicles and the
      // two-bone hand solution below see this rotation on the same tick.
      const amount = sstep(.38,1.26,Math.abs(fig.headYaw)) * Math.sign(fig.headYaw);
      for(const b of [bones.spine_04,bones.spine_05]) {
        b.quaternion.copy(b.userData.restQ);
        this.bend(b,Y,.138*amount,bq);
      }
      this.bend(bones.spine_04,Z,-.098*Math.abs(amount),bq);
      bones.neck_02.quaternion.copy(bones.neck_02.userData.restQ);
    }
    phr.torso(fig,bq);
    // captured motion over that: hips and chest turned to the take's frames, the turn shared up the spine, pelvis moved
    const M = this.mocapFrame(fig, dt), W = this.mc.W, WL = this.mc.WL, I = new THREE.Quaternion();
    let Dc = I, qh = I; bones.pelvis.position.copy(bones.pelvis.userData.restPos);
    if (M) {
      const V = i => new V3().fromArray(M, i * 3).normalize(), up = V(0);
      const Dp = I.clone().slerp(basis(V(1), up).multiply(this.mc.restP), W); Dc = I.clone().slerp(basis(V(2), up).multiply(this.mc.restC), W);
      // Captured bows can include a step forward. Keep weight over the
      // supporting leg, sharing the nod between the spine and the neck.
      if(phr.name==='greet_bow'){
        Dp.slerp(I,.95*phr.mix);
        Dc.slerp(I,.70*phr.mix);
      }else if(phr.name==='lead_hand'){
        Dp.slerp(I,.8*phr.mix);Dc.slerp(I,.70*phr.mix);
      }
      const bqi = bq.clone().invert(), procW = this.spine.map(b => b.getWorldQuaternion(new THREE.Quaternion()));
      this.spine.forEach((b, k) => { const R = Dp.clone().slerp(Dc, k / 3), want = bq.clone().multiply(R).multiply(bqi).multiply(procW[k]);
        b.quaternion.copy(b.parent.getWorldQuaternion(_q2).invert().multiply(want)); b.updateWorldMatrix(false, false); });
      const d = new V3().fromArray(M, CD * 3).multiplyScalar(this.mc.legK * WL); d.x *= 0.6; d.z *= 0.6;
      if(phr.name==='greet_bow')d.multiplyScalar(1-.82*phr.mix);
      d.y-=.034*phr.dip;
      const pel = bones.pelvis; pel.parent.updateWorldMatrix(true, false); pel.position.copy(pel.parent.worldToLocal(d.add(this.mc.pel).applyMatrix4(bw)));
      // the head's aim in the take's chest frame, against its resting aim
      const hl = V(11).applyQuaternion(basis(V(2), up).invert()); qh = I.clone().slerp(new THREE.Quaternion().setFromUnitVectors(this.mc.hr || hl, hl), W);
    }
    // the spine moved the shoulders: carry the arm targets (and the props in the hands) with them
    const inv = _m.copy(bw).invert();
    for (let i = 0; i < 2; i++) { const b = bones[i ? 'upperarm_r' : 'upperarm_l']; b.updateWorldMatrix(true, false);
      const shp = b.getWorldPosition(new V3()).applyMatrix4(inv), dlt = shp.clone().sub(this.sh0[i]), A = fig.arm[i];
      const hw = i === (fig.holdSide || 0) ? fig.hold : 0, keep = hw > 0 ? fig.wr[i].clone() : null;
      fig.el[i].add(dlt); fig.wr[i].add(dlt); for (const g of [A.up, A.fo, A.h0, A.h1]) g.position.add(dlt);
      // except the hand that holds yours: it stays on the clasp, reached again from where the turned chest put the shoulder
      if (keep) { fig.el[i].lerp(reach(shp, keep, this.ua, this.fa, new V3(i ? -0.55 : 0.55, -0.75, -0.15), new V3()), hw); fig.wr[i].lerp(keep, hw); } }
    if (M) for (let i = 0; i < 2; i++) { const w = W * (this.mc.free[i] ? 1 : 0) * (i === (fig.holdSide || 0) ? 1 - fig.hold : 1); if (w < 1e-3) continue;
      const sh = bones[i ? 'upperarm_r' : 'upperarm_l'].getWorldPosition(new V3()).applyMatrix4(inv);
      const el = sh.addScaledVector(new V3().fromArray(M, (3 + 2 * i) * 3).normalize(), this.ua), wr = el.clone().addScaledVector(new V3().fromArray(M, (4 + 2 * i) * 3).normalize(), this.fa);
      fig.el[i].lerp(el, w); fig.wr[i].lerp(wr, w); }
    phr.place(fig,inv,reach);
    // A second flyer should reach sideways from the shoulder, not reach
    // across his own waist while trying to point his palm outwards.
    const link=fig.hgrip;
    if(fig.holdSide===1&&fig.hold>0&&link?.upper){
      const c=sstep(.02,.96,fig.hold);
      const elbow=bones.upperarm_r.getWorldPosition(new V3()).applyMatrix4(inv)
                         .addScaledVector(link.upper,this.ua);
      fig.el[1].lerp(elbow,c);
      fig.wr[1].lerp(elbow.addScaledVector(link.fore,this.fa),c);
    }
    this.light?.carry(this,fig,inv,time);
    // arms: upper arm toward the elbow, forearm toward the wrist that people.js solved for, eased a little
    const ease = 1 - Math.exp(-dt * 16);
    // Rate-limit singular IK configurations before the pose enters the
    // skin. A held wrist keeps its full positional response.
    const settle=(b,gain,maxRate)=>{
      const last=this.armQ[b.name] ||= b.quaternion.clone();
      if(this.fresh){last.copy(b.quaternion);return;}
      const da=Math.max(.00001,last.angleTo(b.quaternion));
      b.quaternion.copy(last.slerp(b.quaternion,Math.min(gain,dt*maxRate/da)));
    };
    for (let i = 0; i < 2; i++) { const s = i ? 'r' : 'l';
      for (const [n, tgt] of [['upperarm_' + s, fig.el[i]], ['lowerarm_' + s, fig.wr[i]]]) { const b = bones[n];
        this.aim(b, toW(tgt.clone()));
        settle(b,ease,5.15+(fig.hgrip?1.18:0)*sstep(.975,1,fig.hold)); } }
    // how far the hand that holds another falls short of its wrist target (world): a captured lean or turn of the chest can
    // carry the shoulder out of reach of the clasp, and cast.js then moves the body by it
    const re = this.reachErr || (this.reachErr = new V3());
    if (fig.hold > 0.001) { const hb = bones[(fig.holdSide || 0) ? 'hand_r' : 'hand_l']; hb.updateWorldMatrix(true, false); re.copy(toW(fig.wr[fig.holdSide || 0].clone())).sub(hb.getWorldPosition(_a)); }
    else re.set(0, 0, 0);
    // a hand holding another (people.js put the wrist from fig.hgrip): palm and fingers turned to the grip, fingers closed round it
    const gs = fig.holdSide || 0, gw = fig.hgrip && fig.hold > 0.001 ? fig.hold : 0;
    if (gw > 0 || this.gw > 0) { const G = fig.hgrip, F = G && new V3().copy(G.f), N = G && new V3().copy(G.n);
      if (G && G.local) { F.transformDirection(bw); N.transformDirection(bw); }
      gripHand(bones, gs ? 'r' : 'l', this.hk[gs], this.fingers[gs], F, N, gw); this.gw = gw; }
    phr.wrists(fig,bq);
    this.light?.wrist(this,fig,dt);
    for(let j=0;j<2;j++)if(this.hk[j]?.detail){
      wristContact(this,this.hk[j],j===gs?fig.hgrip:null,j===gs?gw:0,dt);
      drivePalm(this.hk[j].detail,j===gs?gw:0,phr.arms[j].open,time,dt);
    }
    const claspPose=this.hk[0]?.pair;
    if(claspPose?.blend&&gw>0)settlePads(claspPose.goals,gw*claspPose.blend);
    // On Rain the four moving hem chains define a tube, and the stocking
    // must remain in that tube even when a captured step moves the ankle.
    const rain = this.portrait?.rain && bones.hem_l_f_04;
    let anchors;
    if (rain) {
      this.wind(fig,dt,time);
      const local = new THREE.Matrix4().copy(bw).invert();
      anchors=['l','r'].map(side=>{
        const edge=layer=>{
          const n=bones['hem_'+side+'_'+layer+'_04'];n.updateWorldMatrix(true,false);
          return new V3(0,-202/1485,0).applyMatrix4(n.matrixWorld).applyMatrix4(local);
        };
        const front=edge('f'),back=edge('b');
        return {center:back.clone().lerp(front,.475),axis:front.sub(back).normalize()};
      });
    }
    // legs: standing, feet drawn in under the hips and one knee resting; flying, legs together, one bent back, drifting
    const pole = new V3(0, 0, 1), kick = Math.sin(t * 0.8);
    for (let i = 0; i < 2; i++) { const L = this.leg[i], H = L.hip, len = L.a + L.b, rest = Math.max(0, i ? -cw : cw), bentLeg = i === this.bent;
      const Tg = new V3(H.x + (L.ank.x - H.x) * 0.45, L.ank.y + 0.05 * len * rest, L.ank.z + 0.03 * len * rest);
      const Tf = bentLeg ? new V3(H.x * 0.35, H.y - len * 0.62, H.z - len * (0.48 + 0.06 * kick)) : new V3(H.x * 0.5, H.y - len * 0.95, H.z - len * (0.13 - 0.05 * kick));
      if (this.drape && ['fairy','sword','elder','scholar'].includes(this.kind)) {
        // Long robes enclose the leg. Keep the shoes just under the hem;
        // flex at the knee without a heel punching through the back panel.
        const trailing=bentLeg?.23:.104;
        Tf.set(H.x*.78,H.y-len*(bentLeg?.922:.979),H.z-len*(trailing+.030*kick));
      }
      L.T.copy(Tg).lerp(Tf, f);
      reach(H, L.T, L.a, L.b, pole, L.K);
      if (M) { const hip = bones['thigh_' + L.s].getWorldPosition(new V3()).applyMatrix4(inv), Km = hip.addScaledVector(new V3().fromArray(M, (7 + 2 * i) * 3).normalize(), L.a);
        L.K.lerp(Km, WL); L.T.lerp(Km.clone().addScaledVector(new V3().fromArray(M, (8 + 2 * i) * 3).normalize(), L.b), WL); }
      if(rain){
        const hip=bones['thigh_'+L.s].getWorldPosition(new V3()).applyMatrix4(new THREE.Matrix4().copy(bw).invert());
        const {center,axis}=anchors[i];
        const foot=center.clone().lerp(anchors[1-i].center,.17);
        L.T.lerp(foot,.903);
        const dist=len*(.994-.012*rest-f*(bentLeg?.024:.005));
        L.T.sub(hip).normalize().multiplyScalar(dist).add(hip);
        reach(hip,L.T,L.a,L.b,axis,L.K);
      }
      for (const n of ['thigh_', 'calf_', 'foot_']) { const b = bones[n + L.s]; b.quaternion.copy(b.userData.restQ); }
      const legEase=1-Math.exp(-dt*24);
      this.aim(bones['thigh_' + L.s], toW(L.K.clone()));
      settle(bones['thigh_'+L.s],legEase,4.1);
      this.aim(bones['calf_' + L.s], toW(L.T.clone()));
      settle(bones['calf_'+L.s],legEase,4.45);
      const legDir = new V3().subVectors(L.T, L.K).normalize(), fd = L.foot.clone().normalize().lerp(legDir, 0.8 * f).normalize();
      if(rain)fd.lerp(anchors[i].axis,.43*(1-f)).normalize();
      this.aim(bones['foot_' + L.s], toW(L.T.clone().addScaledVector(fd, L.fl)));
      settle(bones['foot_'+L.s],1-Math.exp(-dt*17),4.7); }
    // head and neck share the turn people.js asked for
    if(phr.name==='lead_hand'||phr.name==='greet_bow')qh.slerp(I,phr.mix*.78);
    const turn = _eh.set(-fig.lean * (0.86 - 0.3 * f) - fig.headPitch + fig.bow * .22 + phr.dip*.46 - .068*phr.wave, fig.headYaw+phr.focus, Math.sin(t * 0.47) * 0.04 + fig.headYaw * 0.10);
    // the neck takes 0.4 of an ordinary turn; in a look back it sits between the turned chest and the head
    const full = new THREE.Quaternion().setFromEuler(turn), half = hyX ? new THREE.Quaternion().setFromEuler(_eh2.set(turn.x * 0.4, 0.4 * hyB + 1.15 * hyX, turn.z * 0.4)) : new THREE.Quaternion().slerp(full, 0.4);
    const qn = I.clone().slerp(qh, 0.4);
    for (const [n, q, h] of [['neck_01', half, qn], ['head', full, qh]]) { const b = bones[n]; b.parent.updateWorldMatrix(true, false);
      const want = bq.clone().multiply(Dc).multiply(h).multiply(q).multiply(b.userData.restRel); b.quaternion.copy(b.parent.getWorldQuaternion(_q2).invert().multiply(want)); }
    this.portrait?.update(fig, dt, time);
    if(!rain)this.wind(fig, dt, time);
    this.fresh = false;
  }
  // the air on this figure: its own motion plus a light breeze with gusts, turned into the mesh's own space
  wind(fig, dt, time) {
    const p = fig.root.position, t = time + fig.ph, cl = this.cl;
    if (this.fresh) this.last.copy(p);
    const vel = new V3().subVectors(p, this.last).multiplyScalar(1 / Math.max(dt, 1e-3)); this.last.copy(p);
    const jump=vel.lengthSq()>160000;
    if (jump) vel.set(0, 0, 0);                                    // teleports are not wind
    const gust = 0.75 + 0.25 * Math.sin(t * 0.63) * Math.sin(t * 1.7 + 1.3);
    const air = new V3(1.6, 0, 1.0).multiplyScalar(gust).sub(vel);             // world units per second
    const speed = air.length(), s = this.s = Math.max(1 - Math.exp(-speed / 12), fig.fly * 0.75);
    this.drape?.update(this,fig,dt,time,air,speed,this.fresh||jump);
    this.light?.update(fig,air,dt,time);
    this.tresses?.update(this,fig,dt,air,this.fresh||jump);
    this.mesh.updateWorldMatrix(true, false); const m3 = this.m3.setFromMatrix4(this.mesh.matrixWorld).invert();
    const dirL = air.applyMatrix3(m3).normalize(), downL = new V3(0, -1, 0).applyMatrix3(m3).normalize();
    this.robe?.update(this,fig,dt,dirL);
    // cloth streams behind on a soft spring, so it overshoots a little when the figure stops or turns
    const target = dirL.clone().multiplyScalar((0.012 + 0.075 * s) * cl.trail);
    this.trv.addScaledVector(target.sub(this.tr), 16 * dt).multiplyScalar(Math.max(0, 1 - 4.6 * dt));
    this.tr.addScaledVector(this.trv, dt);
    // where free cloth hangs: down when still, more and more along the wind when moving fast
    this.fall.lerp(downL.addScaledVector(dirL, 0.12 + 0.9 * s).normalize(), Math.min(1, dt * 3)).normalize();
    this.wave += dt * (2.6 + 7 * s) * (0.85 + 0.3 * gust);
    const flut = (0.004 + 0.016 * s) * cl.flut * gust;
    // Keep just the fine travelling ripples when joints own the drape.
    for (const m of this.mats) { const u = m.userData.u;
      u.uTrail.value.copy(this.tr).multiplyScalar(this.drape?.10:1); u.uFall.value.copy(this.fall);
      u.uWave.value = this.wave; u.uFlut.value = flut * (this.drape?.54:1); }
  }
}

// --- the player's own arm in first person -------------------------------------------------------------------------
// Its own model, HERO.fparm (models/fparm/build_fparm.py: a real hand with every finger joint and a fitted sleeve that
// closes on the wrist, in the swordsman's robe colours; metres, facing +Z), scaled so its arm is as long as the
// swordsman's. Without that file: a second copy of the player's model with everything but the right arm cut away in the
// shader (aArm). It hangs on the camera, and each frame its shoulder is put below the
// bottom edge of the view, down, right and back from the wrist by 0.88 of the arm, so the arm reaches up for the clasp
// wherever Cast puts it, the elbow a little bent, and the hand takes the grip Cast gives it (this.grip, world). It moves its
// sleeve with the wind the player's figure feels (this.src: that figure's HeroRig). The same interface as people.js
// PlayerArm: update(dt, time, clasp, k), cloth, k.
const FP_DROP = new V3(0.26, -0.72, 0.64).normalize();     // from the wrist to the shoulder, camera space
export class HeroArm {
  constructor(camera, spec, HS) {
    const kind = spec.kind, fp = this.fp = !!HERO.fparm, model = this.model = skClone(fp ? HERO.fparm : HERO.protos[kind]), g = this.group = new THREE.Group();
    g.scale.setScalar(HS); camera.add(g); g.visible = false; this.cloth = new THREE.Group(); this.camera = camera; this.HS = HS; this.k = 0; this.grip = null; this.src = null;
    const seen = new Map();
    model.traverse(o => { if (!o.isMesh) return; o.castShadow = false;
      if (!seen.has(o.material)) { let m;
        if (fp) {
          m=o.material.clone();m.envMapIntensity=.8;m.metalness=0;
          if(m.map)m.map.anisotropy=8;
          if(m.name==='FPTrim')m.color.setRGB(.61,.75,.82);
          if(m.name==='FPSleeve')m.color.setRGB(.86,.89,.92);
        }      // its own skin, sleeve and trim
        else { m = heroMaterial(o.material, spec); m.userData.u.uArmOnly.value = 1; m.userData.u.uHangK.value = CLOTH[kind].hang; }
        seen.set(o.material, m); }
      o.material = seen.get(o.material); });
    this.mats = [...seen.values()];
    const B = this.bones = {}; model.traverse(o => { if (o.isBone) { B[o.name] = o; o.userData.restQ = o.quaternion.clone(); } });
    for (const n of ['upperarm_r', 'lowerarm_r']) B[n].userData.dir = B[NEXT[n]].position.clone().normalize();
    // this close to the eye the wide cuff round the wrist hides both hands: the sleeve is slimmed toward the forearm there
    // (the forearm twist bones carry it; the forearm runs along their own Y, and they have no children; the own model has none)
    this.cuff = [0.6, 0.82]; [['lowerarm_twist_01_r', 0], ['lowerarm_twist_02_r', 1]].forEach(([n, i]) => B[n] && B[n].scale.set(this.cuff[i], 1, this.cuff[i]));
    if (fp) {   // metres, facing +Z: turned to face the way the camera looks (−Z), scaled so the arm is as long as the swordsman's
      const P = HERO.protos[kind], arm = o => { const W = n => o.getObjectByName(n).getWorldPosition(new V3()); return W('upperarm_r').distanceTo(W('lowerarm_r')) + W('lowerarm_r').distanceTo(W('hand_r')); };
      model.updateMatrixWorld(true); const s = P ? HEIGHT[kind] * HS_M * arm(P) / arm(model) : HS_M;
      model.scale.setScalar(s); model.rotation.y = Math.PI;
    } else { model.scale.setScalar(HEIGHT[kind] * HS_M); model.rotation.y = Math.PI / 2; }     // body units, facing the way the camera looks (−Z)
    g.add(model); g.updateWorldMatrix(true, true);
    const Q = n => B[n].getWorldPosition(new V3()).applyMatrix4(_m.copy(g.matrixWorld).invert());
    this.base = model.position.clone(); this.sh0 = Q('upperarm_r'); this.sh = this.sh0.clone(); this.ua = this.sh.distanceTo(Q('lowerarm_r')); this.fa = Q('lowerarm_r').distanceTo(Q('hand_r'));
    HeroRig.prototype.curlFingers.call(this, spec); this.hk = handKit(B, 'r', Q);
    // The close-up hand has an opposing thumb. Solve it in its own palm
    // frame, independently of how the two wrists bank while flying.
    if (fp && this.hk && B.thumb_01_r?.parent === B.hand_r && B.thumb_03_r) {
      const { f, n } = this.hk, side = new V3().crossVectors(f,n).normalize(), Q = THREE.Quaternion;
      const cfg = [[.552,.67,.515],[.737,.655,.025],[.945,.22,-.22]];
      const parent = new Q();
      this.opposition = cfg.map(([along,palm,out],j) => {
        const b=B['thumb_0'+(j+1)+'_r'], base=b.quaternion.clone();
        const axis=(B['thumb_0'+(j+2)+'_r']?.position || b.position).clone().normalize();
        const from=axis.applyQuaternion(base);
        const want=new V3().copy(f).multiplyScalar(along).addScaledVector(n,palm).addScaledVector(side,out)
          .normalize().applyQuaternion(parent.clone().invert());
        const end=new Q().setFromUnitVectors(from,want).multiply(base);
        parent.multiply(end);
        return { b, base, end };
      });
    }
    if(fp)installPalm(this,'r','arm');
    this.el = new V3(); this.wr = new V3(); this.T = new V3(); this.pole = new V3(0.8, -0.45, 0.25).normalize();
    this.drop=FP_DROP.clone();
    this.leanFromCuff=new V3(.155,-.818,.552).normalize();
  }
  update(dt, time, clasp, k) {
    const g = this.group; this.k = k; g.visible = k > 0.01; if (!g.visible) return;
    this.camera.updateMatrixWorld(true); g.updateWorldMatrix(true, false);
    const mw = g.matrixWorld, inv = _m.copy(mw).invert(), G = this.grip, K = this.hk, S = this.sh, T = this.T;
    // the wrist that puts the palm on the grip, in the group's body units; lowered out of view as k falls
    if (G && K) gripWrist(K, _a.copy(G.p).applyMatrix4(inv), _b.copy(G.f).transformDirection(inv), _c.copy(G.n).transformDirection(inv), T);
    else T.copy(clasp).applyMatrix4(inv);
    // Aim the forearm into the clasp. Moving a shoulder on a fixed line
    // behind the wrist causes a right angle when the camera banks.
    const entry=sstep(.05,.96,k), F=G&&K?_b:this.drop.set(0,.28,-1).normalize();
    const fore=this.drop.set(-.28,.67,-.70).normalize().lerp(F,.57).normalize();
    const upper=this.pole.set(.065,-.24,-.965).normalize();
    // During a dolly the visible wrist becomes the avatar wrist. Follow
    // its actual elbow direction instead of crossing the clasp in one tick.
    if(this.transfer>0&&this.src?.bones){
      const B=this.src.bones,lo=B.lowerarm_r;
      const v=lo.getWorldPosition(_c),b=B.hand_r.getWorldPosition(_d);
      fore.lerp(b.sub(v).transformDirection(inv),this.transfer).normalize();
      // The close model stops at the shoulder. Follow the real forearm
      // but run the hidden upper arm out of frame at the lower edge.
      upper.lerp(_a.set(.52,.66,-.55).normalize(),this.transfer).normalize();
    }
    if(G&&K?.detail){
      const theta=F.angleTo(fore);
      if(theta>.302)fore.lerp(F,1-.302/theta).normalize();
    }
    T.addScaledVector(_d.set(.23,-.35,.13),1-entry);
    this.el.copy(T).addScaledVector(fore,-this.fa);
    // The camera can see into the cut at the base of the study arm
    // in a fast bank. Keep its open ring below the lower frustum plane.
    // Raise the upper arm's aim, never move the hand to hide the seam.
    if(this.fp){
      const slope=Math.tan(this.camera.fov*Math.PI/360);
      const y0=upper.y-slope*upper.z;
      const target=(.118+this.el.y-slope*this.el.z)/this.ua;
      if (target>y0-.07){
         const x=upper.x, yz=Math.sqrt(Math.max(0,1-x*x));
         const slopeR=Math.atan(slope);
         const d=target-y0;
         const need=y0+(d>=.07?d:(d+.07)**2/.28);
         const angle=Math.asin(Math.min(.988,need/(yz*Math.hypot(slope,1))))-slopeR;
         upper.set(x,yz*Math.sin(angle),-yz*Math.cos(angle));
      }
    }
    S.copy(this.el).addScaledVector(upper,-this.ua);
    this.wr.copy(T);
    this.model.position.copy(this.base).add(S).sub(this.sh0); g.updateWorldMatrix(false,true);
    HeroRig.prototype.aim(this.bones.upperarm_r, this.el.clone().applyMatrix4(mw));
    HeroRig.prototype.aim(this.bones.lowerarm_r, this.wr.clone().applyMatrix4(mw));
    // Offer the hand palm-up. Relax the fingers individually as the
    // sleeve recedes, without rolling the entire palm through 110°.
    const openPalm=K?.detail?.mode==='arm'?.735:0;
    const intent=openPalm+(1-openPalm)*Math.min(1,k*1.05);
    gripHand(this.bones, 'r', K, this.fingers[1], G && G.f, G && G.n, G ? intent : 0);
    if(G&&this.fp)shareRoll(this.bones.lowerarm_r,this.bones.hand_r,.83);
    if(K?.detail)drivePalm(K.detail,G?k:0,.35,time,dt);
    if (this.opposition) {
      // The pad settles last, after the fingers have found the other hand.
      for (let i=0;i<3;i++) {
        const seg=this.opposition[i];
        seg.b.quaternion.copy(seg.base).slerp(seg.end,sstep(.14+i*.12,.86+i*.07,G?k:0));
      }
    }
    if(K?.pair?.blend&&G)settlePads(K.pair.goals,k*K.pair.blend);
    // the sleeve moves with the wind the player's own figure feels (both models face the way the player looks)
    const src = !this.fp && this.src && this.src.mats; if (src) this.mats.forEach((m, i) => { const a = m.userData.u, b = src[Math.min(i, src.length - 1)].userData.u;
      a.uTrail.value.copy(b.uTrail.value); a.uFall.value.copy(b.uFall.value); a.uWave.value = b.uWave.value; a.uFlut.value = b.uFlut.value; a.uPh.value = b.uPh.value; });
  }
}
