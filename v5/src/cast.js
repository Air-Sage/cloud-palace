// Who lives in the palace, where they fly, and what happens when the player meets them:
// E greets (they come over, bow, say a line), F takes a fairy's hand and flies with her, G asks her to lead a tour.
import * as THREE from 'three';
import { Figure, PlayerArm, HS } from './people.js';
import { HERO, HeroArm, MOCAP, armSway } from './hero.js';
import { ME, PLAYER, TOUR_LINES, landmarkLine } from './voice.js';
import { LAKE, RING, MOONP, MZ, LANDMARKS } from './world.js';

const V3 = THREE.Vector3, clamp = THREE.MathUtils.clamp, smooth = THREE.MathUtils.smoothstep;
const _g = new V3(), _c = new V3(), _t = new V3(), _u = new V3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _mx = new THREE.Matrix4();
// the captured hold loops (hero.js HOLD): hers in first person, hers side by side in third, and yours beside her (mirrored)
const HOLD_FP = { name: 'fp_lead_her' }, HOLD_TP = { name: 'tp_side_her' }, HOLD_ME = { name: 'tp_side_her', mirror: true }, _sw = new V3();
const wrap = a => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };

// ---------- roster ----------
const FACE_F = { shadow: 0.30, flick: true, lid: true, blush: 0.32 };
const fairy = (name, o, lines) => ({ kind: 'fairy', name, longHair: true, grip: !!o.prop, fly: true, face: { ...FACE_F, mark: o.mark }, ...o, lines });
const ROSTER = [
  fairy('青霓', { top: '#e3f0e6', trim: '#5d9c84', sleeve: 0xdff0e4, band: 0x5d9c84, fab: 0, skirt: 0xffffff, ribbon: 0xbfe6d2, hair: 'loops', prop: 'lantern', flower: 0xf4c6d0, mark: 'plum' },
    { greet: ['初来天阙？随风而行便是。', '我名青霓，在此候迎往来的云客。'], hold: ['握紧了，我带你去看凌霄殿的飞瀑。', '风从袖底过，不必怕高。'] }),
  fairy('绯罗', { top: '#f6dcd4', trim: '#b8392f', sleeve: 0xf8d8d0, band: 0xb8392f, fab: 1, skirt: 0xf2aaa0, ribbon: 0xf3b6ad, hair: 'high', prop: 'lotus', flower: 0xfff0f0, mark: 'drop' },
    { greet: ['瑶池的莲今日开了九十朵，你数过么？', '这一枝是池心亭边折的，还带着水气。'], hold: ['手有些凉——云上向来如此。'] }),
  fairy('缃叶', { top: '#f7edcc', trim: '#c89a3a', sleeve: 0xf8eecd, band: 0xd1a842, fab: 2, skirt: 0xfff3d0, ribbon: 0xf4dd9a, hair: 'triple', prop: 'basket', flower: 0xf4a8b8, mark: 'leaf' },
    { greet: ['环廊一百九十四柱，我每日绕它三匝。', '篮里的花是要撒到云海里去的。'], hold: ['慢些飞，池水才照得见我们的影子。'] }),
  fairy('素笺', { top: '#eef1f8', trim: '#6f86c0', sleeve: 0xeef2fa, band: 0x6f86c0, fab: 3, skirt: 0xffffff, ribbon: 0xc9d4f2, hair: 'loops', prop: 'flute', flower: 0xcfd8ff, mark: 'plum' },
    { greet: ['嘘——池心亭里有人在听笛。', '一曲未了，你便来了。'], hold: ['同行一程，便算相识了。'] }),
  fairy('丹若', { top: '#f5cdc4', trim: '#8f2a26', sleeve: 0xf6cfc6, band: 0x8f2a26, fab: 1, skirt: 0xe88a80, ribbon: 0xf29c8c, hair: 'high', prop: 'fan', flower: 0xffe0a0, mark: 'drop' },
    { greet: ['凌霄殿的瓦是青黛色的，雨后最好看——可惜云上无雨。', '殿檐下的风铃，只有飞近了才听得见。'], hold: ['从檐角下穿过去，敢不敢？'] }),
  fairy('碧漪', { top: '#d6edf0', trim: '#3d8f9c', sleeve: 0xd8eef2, band: 0x3d8f9c, fab: 3, skirt: 0xb8e0ea, ribbon: 0xa8dfe6, hair: 'triple', flower: 0xffffff, mark: 'leaf' },
    { greet: ['殿前那尊铜鼎，已燃了三千年的香。', '台缘的水是从哪里来的？我也不知道。'], hold: ['跟着我，绕殿一周。'] }),
  fairy('月瑶', { top: '#f3f1fb', trim: '#9a86cf', sleeve: 0xf2effc, band: 0x9a86cf, fab: 3, skirt: 0xe4daff, ribbon: 0xdcd0fb, hair: 'high', prop: 'lantern', flower: 0xe0d0ff, mark: 'plum' },
    { greet: ['从璧孔里望出去，月亮恰好嵌在正中。', '这轮玉璧，我每日要穿过它一千次。'], hold: ['来，我们一同穿过这轮玉璧。'] }),
  fairy('棠梨', { top: '#fbe5ea', trim: '#d77a95', sleeve: 0xfbe6ec, band: 0xd77a95, fab: 1, skirt: 0xffdbe4, ribbon: 0xf9c6d4, hair: 'loops', prop: 'lotus', flower: 0xff9fb8, mark: 'drop' },
    { greet: ['浮岛上的海棠终年不谢，落瓣都飘进云里去了。', '塔上的铃一响，松针就落一地。'], hold: ['小心松枝，别勾了你的衣袖。'] }),
  fairy('霜序', { top: '#f3f6fa', trim: '#a5b8cf', sleeve: 0xf4f7fb, band: 0xa5b8cf, fab: 0, skirt: 0xe9f3ff, ribbon: 0xe6eefb, hair: 'high', pose: 'dancer', ribbonN: 20, flower: 0xffffff, mark: 'plum' },
    { greet: ['广寒宫前，只合起舞，不宜多言。', '你看，月亮离这里这样近。'], hold: ['月色这样好，再飞高一些吧。'] }),
  fairy('云岫', { top: '#e9f4ee', trim: '#86a892', sleeve: 0xeaf5ef, band: 0x86a892, fab: 2, skirt: 0xeaf5e4, ribbon: 0xd5eadb, hair: 'triple', pose: 'dancer', ribbonN: 20, flower: 0xf8e0a0, mark: 'leaf' },
    { greet: ['我与霜序在此舞了很久，久到忘了年月。', '长桥那头来的客人，你是今日第一位。'], hold: ['你的手是暖的，像是人间来的。'] }),
  { kind: 'elder', name: '鹤龄翁', top: '#d9b25c', trim: '#8a5a20', sleeve: 0xdcb866, fab: 2, skirt: 0xf0d8a0, belt: 0x7a4a1c, hair: 'bald', prop: 'staff', grip: true, mount: 'cloud', robeK: 6, tailW: 0.30, skin: '#efcfb8', torso: { deep: 0.50 },
    face: { wrinkle: true, crow: true, brow: '#f4f2ee', browOut: 6.5, browLen: 31, browPeak: 15, browW: 2.0, blush: 0.45, blushR: 15, eyeUp: 1.9, eyeLo: 1.1, tilt: 0.6, lip: '#b9645a', lip2: '#c57468', lipW: 5.5, hair: '#f4f2ee', lash: '#3a2a22', lashW: 0.7 },
    lines: { greet: ['呵呵，后生，一千级天阶，老夫是驾云上来的。', '葫芦里是桂花酿，不是丹药，莫要惦记。'], no: ['老夫这把年纪，可跟不上你们年轻人。'] } },
  ...['翊', '霆'].map((nm, i) => ({ kind: 'general', name: '持戟天将·' + nm, seed: 20 + i, top: '#c79a3e', trim: '#7a1e18', armour: true, torso: { scales: true, deep: 0.84, inner: '#7a1e18' }, sleeve: 0x8f2620, fab: -1, skirt: 0x8a221c, belt: 0x5a3a12, broad: 1.22, thick: 1.2, cuff: 0.075,
    hair: 'helmet', pauldron: true, tassets: true, mirror: true, cape: 0x9a2a22, prop: 'halberd', grip: true, mount: 'cloud', robeK: 6, noTails: true, scale: 1.12, skin: '#d9b092', guard: true,
    face: { brow: '#1a1512', browIn: 10, browPeak: 16.5, browOut: 15, browW: 2.6, eyeUp: 2.0, eyeLo: 1.2, tilt: 1.0, blush: 0.12, lip: '#9a5a50', lip2: '#a8665a', hair: '#17130f', beard: true, moustache: true, mLen: 2, mDrop: 3, lashW: 0.9 },
    lines: { greet: i ? ['止步——哦，是云客。请。', '过了此门，便是凌霄。'] : ['天门重地。……不过你且过去罢。', '今日风平，宜登殿。'], no: ['职守在身，恕不能同行。'] } })),
  { kind: 'child', name: '桃童', scale: 0.62, headScale: 1.22, top: '#b8322b', trim: '#e8c56a', sleeve: 0xf6f1e8, fab: 1, skirt: 0xf8f3ea, belt: 0xe8c56a, hair: 'twin', prop: 'tray', mount: 'cloud', robeK: 3, robeSeg: 0.13, hem: [0.27, 0.24], legs: 0xf4efe6, shoes: 0xb8322b, apron: 0xb8322b, cuff: 0.08, noTails: true, hairline: 0.05,
    face: { eyeW: 7.0, eyeUp: 3.6, eyeLo: 2.3, tilt: 0.6, iris: 3.3, blush: 0.5, blushR: 13, mark: 'dot', lipW: 3.8, browW: 1.2, browPeak: 14.2 },
    lines: { greet: ['蟠桃三千年一熟，这盘是给殿上送的，只许看！', '你飞得真快，比我的小云快多了！'], no: ['我手里端着桃呢，腾不出手！'] } },
  { kind: 'scholar', name: '松风先生', top: '#2e3f66', trim: '#d8dce6', sleeve: 0x2f4068, fab: 3, skirt: 0x5a6f9c, belt: 0x1c2740, hair: 'hat', prop: 'foldfan', grip: true, mount: 'crane', robeK: 6, tailW: 0.34, torso: { deep: 0.48, inner: '#f0eee8' }, skin: '#ecd2bd',
    face: { brow: '#1c1814', browIn: 10.4, browPeak: 14.8, browOut: 13, browW: 1.8, eyeUp: 2.0, eyeLo: 1.2, tilt: 1.0, blush: 0.10, lip: '#a8605a', lip2: '#b46c62', hair: '#17130f', moustache: true, mDrop: 2, goatee: true, lashW: 0.8 },
    lines: { greet: ['鹤背上读书，字是不会被风吹走的。', '浮岚岛的松涛，值得你去听一听。'], no: ['鹤只驮得动一人，见谅。'] } },
  { kind: 'sword', name: '凌虚子', top: '#dfe6ee', trim: '#7d92ad', sleeve: 0xdce4ee, fab: 3, skirt: 0xdfe8f2, belt: 0x6d7f99, hair: 'knot', longHair: true, hairBand: 0xf4f4f6, backSword: true, mount: 'sword', robeK: 6, tailW: 0.32, torso: { deep: 0.50, inner: '#f4f2ee' }, skin: '#efd8c6',
    face: { brow: '#1a1512', browIn: 10.2, browPeak: 15.2, browOut: 14.5, browW: 1.7, eyeUp: 2.1, eyeLo: 1.3, tilt: 1.3, blush: 0.10, lip: '#b06a62', lip2: '#bc766c', lashW: 0.85 },
    lines: { greet: ['御剑不过代步，谈不上本事。', '长桥尽头便是广寒，值得一去。'], no: ['剑窄，站不下两人。'] } },
];
const BYE = ['后会有期。', '云上再见。', '下回路过，记得唤我。', '去罢，风会送你。'];

// ---------- paths ----------
function loop(pts) { const c = new THREE.CatmullRomCurve3(pts.map(p => new V3(p[0], p[1], p[2])), true, 'catmullrom', 0.5); c.arcLengthDivisions = Math.max(240, pts.length * 48); const len = c.getLength();
  const f = u => { let t = (u / len) % 1; if (t < 0) t += 1; return t; }; return { len, curve: c, at: (u, out) => c.getPointAt(f(u), out), tan: (u, out) => c.getTangentAt(f(u), out) }; }
function orbit(cx, cy, cz, rx, rz, o = {}) { const n = o.n ?? 16, pts = []; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 * (o.dir ?? 1) + (o.a0 ?? 0); pts.push([cx + Math.cos(a) * rx, cy + Math.sin(a * (o.lobes ?? 2) + (o.ph ?? 0)) * (o.wob ?? 0), cz + Math.sin(a) * rz]); } return loop(pts); }
const N = RING.n, SX = -N.z, SZ = N.x;                                       // across the jade ring
const eight = (() => { const pts = []; for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2, al = Math.sin(a) * 340, ac = Math.sin(2 * a) * 150; pts.push([RING.x + N.x * al + SX * ac, RING.y + Math.sin(a * 3) * 8, RING.z + N.z * al + SZ * ac]); } return loop(pts); })();
const lakeOrbit = orbit(LAKE.x, 150, LAKE.z, 420, 420, { wob: 24, lobes: 3 }), hallOrbit = orbit(0, 672, MZ - 60, 390, 265, { wob: 28, lobes: 2 });
const moonC = [MOONP.x - N.x * 175, MOONP.y + 48, MOONP.z - N.z * 175], moonOrbit = orbit(moonC[0], moonC[1], moonC[2], 24, 24, { wob: 7, lobes: 2, n: 8 });
const PLAN = {   // name -> [path, start (m along it), cruise speed m/s, sideways offset]
  '青霓': [orbit(0, 150, 2350, 240, 200, { wob: 24 }), 150, 21], '绯罗': [lakeOrbit, 0, 20], '缃叶': [lakeOrbit, 17, 20, 9], '素笺': [lakeOrbit, 34, 20, -9],
  '丹若': [hallOrbit, 0, 23], '碧漪': [hallOrbit, hallOrbit.len / 2, 23], '月瑶': [eight, 0, 24], '棠梨': [orbit(-900, 868, -1900, 300, 300, { wob: 34, dir: -1 }), 0, 22],
  '霜序': [moonOrbit, 0, 9], '云岫': [moonOrbit, moonOrbit.len / 2, 9],
  '鹤龄翁': [loop([[60, 40, 1780], [75, 105, 1570], [45, 186, 1330], [-45, 186, 1330], [-75, 105, 1570], [-60, 40, 1780]]), 0, 6.5],
  '持戟天将·翊': [null, 0, 0, 0, [-172, 210.5, 1206]], '持戟天将·霆': [null, 0, 0, 0, [172, 210.5, 1206]],
  '桃童': [orbit(0, 523, MZ + 160, 74, 74, { wob: 3 }), 0, 8], '松风先生': [orbit(200, 890, -1600, 1900, 800, { wob: 110, lobes: 3, n: 24 }), 0, 33], '凌虚子': [orbit(2250, 540, 850, 520, 520, { wob: 80, lobes: 2, dir: -1 }), 0, 44],
};
// the guided tour: through the gate arch, round the great hall, over the lake, through the jade ring, along the bridge to the moon, home past the isles
const B0 = [545, 430, MZ - 446], B1 = [MOONP.x - N.x * 300, MOONP.y, MOONP.z - N.z * 300], bz = t => [B0[0] + (B1[0] - B0[0]) * t, B0[1] + (B1[1] - B0[1]) * t + 36, B0[2] + (B1[2] - B0[2]) * t];
const lk = (a, r, y) => [LAKE.x + Math.cos(a) * r, y, LAKE.z + Math.sin(a) * r], rg = (d, y = 0) => [RING.x + N.x * d, RING.y + y, RING.z + N.z * d];
export const TOUR = loop([[0, 150, 2350], [0, 96, 1760], [0, 222, 1330], [0, 236, 1170], [0, 236, 1050], [0, 300, 800], [0, 470, 215], [0, 560, 20], [-150, 590, -120], [-350, 640, -165], [-510, 680, -330], [-1100, 520, 0], [-1560, 250, 420],
  lk(0.22, 733, 128), lk(0.9, 390, 118), lk(1.9, 390, 112), lk(2.9, 390, 112), lk(3.9, 390, 112), lk(4.9, 390, 116), lk(5.65, 430, 122), lk(6.03, 733, 132), [-1300, 300, 560], [-500, 500, 1000], [500, 540, 1250], [1300, 500, 1400], [1800, 465, 1500],
  rg(-420), rg(-150), rg(0), rg(150), rg(420), [2350, 540, -200], [1650, 600, -1100], bz(0.30), bz(0.55), bz(0.80), bz(1.0), [MOONP.x + 190, MOONP.y + 105, MOONP.z + 185], [MOONP.x + 250, MOONP.y + 165, MOONP.z - 130], [MOONP.x - 50, MOONP.y + 185, MOONP.z - 290], [MOONP.x - 300, MOONP.y + 150, MOONP.z - 60],
  [1500, 990, -3200], [0, 930, -2700], [-700, 905, -2260], [-1160, 868, -1900], [-700, 770, -1100], [-280, 650, -720], [-530, 600, -300], [-360, 560, 250], [-310, 480, 1100], [-150, 260, 1900]]);

// Unity-style critically damped follow
function damp(pos, vel, goal, st, maxSp, dt) { const om = 2 / st, x = om * dt, ex = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x); _c.subVectors(pos, goal); const l = _c.length(), mx = maxSp * st; if (l > mx) _c.multiplyScalar(mx / l);
  _t.copy(pos).sub(_c); _u.copy(vel).addScaledVector(_c, om).multiplyScalar(dt); vel.addScaledVector(_u, -om).multiplyScalar(ex); pos.copy(_t).add(_c.add(_u).multiplyScalar(ex)); }

// petals: a pool of small quads that write depth like everything else
class Petals {
  constructor(n = 420) { this.n = n; const m = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }); this.mesh = new THREE.InstancedMesh(new THREE.CircleGeometry(0.13, 6).scale(1, 0.62, 1), m, n); this.mesh.frustumCulled = false;
    this.p = []; for (let i = 0; i < n; i++) this.p.push({ pos: new V3(), vel: new V3(), life: 0, max: 1, ax: new V3(1, 0, 0), sp: 1, s: 1 }); this.next = 0; this.col = new THREE.Color(); this.dummy = new THREE.Object3D();
    for (let i = 0; i < n; i++) { this.mesh.setColorAt(i, this.col.set(0xffffff)); this.mesh.setMatrixAt(i, _mx.makeScale(0, 0, 0)); } }
  emit(at, count, color, spread = 2.5, speed = 4, life = 4.5) { for (let k = 0; k < count; k++) { const i = this.next = (this.next + 1) % this.n, p = this.p[i];
      p.pos.set(at.x + (Math.random() - 0.5) * spread, at.y + (Math.random() - 0.5) * spread, at.z + (Math.random() - 0.5) * spread); p.vel.set((Math.random() - 0.5) * speed, Math.random() * speed * 0.7, (Math.random() - 0.5) * speed);
      p.life = p.max = life * (0.6 + Math.random() * 0.6); p.ax.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(); p.sp = 2 + Math.random() * 5; p.s = 0.7 + Math.random() * 0.9;
      this.col.set(color).multiplyScalar(1.25).lerp(new THREE.Color(1.3, 1.3, 1.3), Math.random() * 0.4); this.mesh.setColorAt(i, this.col); } this.mesh.instanceColor.needsUpdate = true; }
  update(dt, time) { const d = this.dummy; for (let i = 0; i < this.n; i++) { const p = this.p[i]; if (p.life <= 0) continue; p.life -= dt;
      if (p.life <= 0) { this.mesh.setMatrixAt(i, _mx.makeScale(0, 0, 0)); continue; }
      p.vel.multiplyScalar(Math.exp(-dt * 1.2)); p.vel.y -= 1.6 * dt; p.vel.x += Math.sin(time * 2 + i) * dt * 1.5; p.pos.addScaledVector(p.vel, dt);
      d.position.copy(p.pos); d.quaternion.setFromAxisAngle(p.ax, time * p.sp + i); d.scale.setScalar(p.s * Math.min(1, p.life / (p.max * 0.3)) * Math.min(1, (p.max - p.life) * 4)); d.updateMatrix(); this.mesh.setMatrixAt(i, d.matrix); }
    this.mesh.instanceMatrix.needsUpdate = true; }
}

export class Cast {
  // say(who, text, seconds) shows (and speaks) one line; talk([[who, text, seconds], …]) an exchange, line after line;
  // voiceLen(who, text) is a line's recorded length in seconds (0 when it has no clip)
  constructor({ scene, camera, cranes, say, talk, voiceLen, onMeet }) {
    this.camera = camera; this.say = say; this.talk = talk || (seq => { for (const [w, t, d] of seq) say(w, t, d); }); this.voiceLen = voiceLen || (() => 0); this.onMeet = onMeet; this.npcs = []; this.held = null; this.tour = null; this.hq = new THREE.Quaternion(); this.clasp = new V3(); this.near = null;
    this.petals = new Petals(); scene.add(this.petals.mesh); // first person: your own arm, cut from your own model (the old drawn arm only if the model is missing)
    this.arm = HERO.protos.sword ? new HeroArm(camera, { kind: 'sword', name: '你', seed: 77, pose: 'rider', lines: {} }, HS) : new PlayerArm(camera); scene.add(this.arm.cloth);
    ROSTER.forEach((spec, i) => { spec.seed = spec.seed ?? i + 1; const fig = new Figure(spec), [path, u0, cruise, side, home] = PLAN[spec.name];
      const n = { spec, fig, name: spec.name, path, u: u0, cruise, side: side || 0, home: home ? new V3(...home) : null, vel: new V3(), state: 'path', timer: 0, met: false, li: 0, hi: 0, fairy: spec.kind === 'fairy', vdir: new V3(), burst: false, rate: 0, t0: 0, rel: new V3(), relVel: new V3() };
      if (path) path.at(n.u, fig.pos); else fig.pos.copy(n.home);
      if (spec.mount === 'crane') { n.crane = new THREE.InstancedMesh(cranes.geo, cranes.mat, 1); n.crane.frustumCulled = false; scene.add(n.crane); }
      scene.add(fig.root, fig.cloth); this.npcs.push(n); });
    this.total = this.npcs.length; this.metCount = 0;
    this.player = null; this.tp = false;     // main.js hands over the player's own figure; tp: seen in third person, so its own hand holds hers
    // first person, hand in hand, framed like the reference video: the view narrows to holdFov (vertical degrees; main.js eases
    // to it, 62 otherwise) so she fills the frame when she looks back, and the hands meet at claspFP (camera space × HS, x × the
    // aspect factor), which with that fov lands low and a little right of the middle (≈ 55 % across, 84 % down)
    this.claspFP = [0.05, -0.18, -0.66];
    this.holdFov = 44;
    this.lookTurn = 1.2;                      // in a look back her whole body turns this far toward you (radians; a third less at full speed), besides the chest and head
    this.gripBias = 0.5;                      // holding hands: which way the palms turn when both arms disagree (see holdStep)
    this.lookMix = 0.5;                       // first person, captured look back: how much of the procedural look back (body, chest and head toward you) rides on it
    this.armSwayK = 1.5;                      // first person: how much of the captured pull on your arm (fp_arm_me) moves the clasp
  }
  // inp: { e, f, g } key presses this frame; P: the player { pos, vel, speed, yaw, pitch }
  update(dt, time, P, inp) {
    const cam = this.camera, cp = P.pos; let best = null, bestS = 1e9;
    const fw = _g.set(-Math.sin(P.yaw) * Math.cos(P.pitch), Math.sin(P.pitch), -Math.cos(P.yaw) * Math.cos(P.pitch)).clone();
    for (const n of this.npcs) { if (n === this.held) continue; this.step(n, dt, time, P);
      const d = n.fig.pos.distanceTo(cp); n.dist = d; if (d < 75) { _c.subVectors(n.fig.pos, cp).normalize(); const ang = Math.acos(clamp(_c.dot(fw), -1, 1)); if (ang < 0.75 || d < 22) { const sc = d * (1 + ang * 1.5); if (sc < bestS) { bestS = sc; best = n; } } } }
    this.near = best; let drive = null;
    // keys
    if (inp.e && best) this.greet(best, P, fw);
    if (inp.f) { if (this.held) this.release(); else if (best) { if (best.fairy) this.take(best, P, time); else { this.talk([[ME, PLAYER.ask, 2.5], [best.name, best.spec.lines.no[0], 4]]); best.fig.look = cp; best.fig.hero?.play('talk', { force: true, to: 5.2 }); } } }
    if (inp.g && this.held) { if (this.tour) this.endTour(TOUR_LINES.stop, PLAYER.stop); else this.startTour(P); }
    if (this.held) drive = this.holdStep(dt, time, P);
    else { this.arm.update(dt, time, this.clasp, 0); if (this.player) this.player.fig.hold = Math.max(0, this.player.fig.hold - dt * 3); }
    this.petals.update(dt, time);
    // what the HUD should offer
    const prompt = [];
    if (this.held) { prompt.push(['F', '松手'], ['G', this.tour ? '停下' : '请她带路']); }
    else if (best) { prompt.push(['E', '问候 ' + best.name]); if (best.fairy) prompt.push(['F', '牵手']); }
    return { prompt, drive };
  }
  greet(n, P, fw) {
    n.gest = n.met ? 'talk' : 'greet_bow';      // a bow the first time you meet; after that you just talk
    if (!n.met) { n.met = true; this.metCount++; this.onMeet(this.metCount, this.total, n); }
    // a short exchange: you speak first, they answer (and, meeting again, their chatting gesture starts with the answer)
    const L = n.spec.lines.greet, mine = n.gest === 'talk' ? PLAYER.again : PLAYER.greet[n.spec.kind] || PLAYER.greet.fairy, theirs = L[n.li++ % L.length];
    const a = this.voiceLen(ME, mine), b = this.voiceLen(n.name, theirs); n.replyAt = a ? a + 0.3 : 0.9; n.visitEnd = Math.max(7.5, n.replyAt + (b || 4) + 1.5);
    this.talk([[ME, mine, 2.5], [n.name, theirs, 6]]); n.state = 'visit'; n.timer = 0; n.burst = false; n.acted = 0;
    n.vdir.set(fw.x, 0, fw.z); if (n.vdir.lengthSq() < 1e-4) n.vdir.set(0, 0, -1); n.vdir.normalize();
  }
  take(n, P, time) {
    if (!n.met) { n.met = true; this.metCount++; this.onMeet(this.metCount, this.total, n); }
    this.held = n; n.state = 'hold'; n.t0 = time; n.fix = null; n.rel.subVectors(n.fig.pos, P.pos); n.relVel.copy(n.vel).sub(P.vel); this.hq.copy(this.camera.quaternion); const L = n.spec.lines.hold; this.talk([[ME, PLAYER.ask, 2.5], [n.name, L[n.hi++ % L.length], 6]]); n.fig.greet = 0; n.fig.bow = 0;
    n.glance = { next: time + 0.6, t0: -1, dur: 0 };      // she looks back at you as soon as she has your hand
  }
  release() { const n = this.held; if (!n) return; if (this.tour) this.tour = null; this.held = null; n.state = 'path'; n.fig.lookW = 1; n.fig.lookSide = 0; n.fig.lookMax = 0;
    n.fig.holdClip = null; if (this.player) this.player.fig.holdClip = null; this.talk([[ME, PLAYER.bye, 2.5], [n.name, BYE[(n.hi + n.li) % BYE.length], 3.5]]); this.petals.emit(n.fig.pos, 26, n.spec.ribbon, 3, 5);
    n.fig.hero?.play('wave_hello', { force: true }); }     // she waves goodbye
  startTour(P) { let bu = 0, bd = 1e12; for (let i = 0; i < 600; i++) { const u = i / 600 * TOUR.len; TOUR.at(u, _c); const d = _c.distanceToSquared(P.pos); if (d < bd) { bd = d; bu = u; } }
    this.tour = { u: bu + 60, u0: bu, told: new Set(), v: 20 }; this.talk([[ME, PLAYER.tour, 2.5], [this.held.name, TOUR_LINES.start, 5]]);
    // 牵手引路, mirrored: she holds you with her left hand, so she looks back over her left shoulder and points ahead with the right
    this.held.fig.hero?.play('lead_hand', { force: true, mirror: !this.held.fig.holdSide }); }
  endTour(line, mine) { this.tour = null; if (line && this.held) this.talk([...(mine ? [[ME, mine, 2.5]] : []), [this.held.name, line, 4]]); }

  step(n, dt, time, P) {
    if (n.freeze) { n.fig.update(dt, time); return; }      // test pages pose a figure by hand
    const fig = n.fig, cp = P.pos, d = fig.pos.distanceTo(cp), goal = _g; let st = 0.55, maxSp = n.cruise * 2.4 + 34, face = null, greet = 0, bow = 0;
    if (n.state === 'visit') { n.timer += dt; const t = n.timer;
      if (n.spec.guard) goal.copy(n.home); else goal.copy(cp).addScaledVector(n.vdir, 2.5 * HS).setY(cp.y - 0.52 * fig.k);
      st = 0.75; maxSp = 80; face = Math.atan2(cp.x - fig.pos.x, cp.z - fig.pos.z); fig.look = cp;
      greet = smooth(t, 0.9, 1.6) * (1 - smooth(t, 3.6, 4.4)); bow = Math.sin(Math.PI * clamp((t - 1.3) / 1.9, 0, 1));
      // a captured 作揖 (mocap/) replaces the hand-made greeting and bow when there is one
      // (meeting again: a captured chat with the hands instead)
      if (!n.acted && t > (n.gest === 'talk' ? n.replyAt ?? 0.9 : 0.9)) n.acted = fig.hero ? (fig.hero.play(n.gest || 'greet_bow', { force: true, to: n.gest === 'talk' ? 7.4 : undefined }) ? 1 : -1) : -1;
      if (n.acted === 1) { greet = 0; bow = 0; }
      if (!n.burst && t > 1.2) { n.burst = true; this.petals.emit(_c.copy(fig.pos).setY(fig.pos.y + 1), n.fairy ? 44 : 22, n.spec.ribbon || n.spec.skirt || 0xffffff, 4, 6); }
      if (t > (n.visitEnd ?? 7.5) || d > 95) { n.state = 'path'; fig.look = null; } }
    else { if (n.path) { const slow = clamp((d - 28) / 110, 0.22, 1); n.u += n.cruise * slow * dt; n.path.at(n.u, goal);
        if (n.side) { n.path.tan(n.u, _c); goal.x += -_c.z * n.side; goal.z += _c.x * n.side; } } else { goal.copy(n.home); face = 0; }
      fig.look = d < 85 ? cp : null;
      this.gestures(n, d, time, cp); }
    damp(fig.pos, n.vel, goal, st, maxSp, dt);
    const sh = Math.hypot(n.vel.x, n.vel.z); if (face === null) face = sh > 2 ? Math.atan2(n.vel.x, n.vel.z) : fig.heading;
    const dh = wrap(face - fig.heading) * Math.min(1, dt * 3.2); fig.heading += dh; n.rate += (dh / Math.max(dt, 1e-3) - n.rate) * Math.min(1, dt * 4);
    const fl = n.spec.fly ? clamp((sh - 1.5) / 17, 0, 1) : 0, leanT = n.spec.fly ? fl * 1.02 + clamp(-n.vel.y / 40, -0.25, 0.25) * fl : clamp(sh / 60, 0, 0.14);
    fig.lean += (leanT - fig.lean) * Math.min(1, dt * 2.4); fig.fly = n.spec.fly ? clamp(fig.lean / 0.95, 0, 1) : 0; fig.roll += (clamp(-n.rate * 0.4, -0.45, 0.45) * (n.spec.fly ? fl : 0.4) - fig.roll) * Math.min(1, dt * 3);
    fig.greet += (greet - fig.greet) * Math.min(1, dt * 3.6); fig.bow += (bow - fig.bow) * Math.min(1, dt * 3.6); fig.hold = Math.max(0, fig.hold - dt * 3);
    fig.update(dt, time);
    if (n.crane) { const s = 7.5; _e.set(0, fig.heading, fig.roll * 0.6); _q.setFromEuler(_e); _c.set(0, -1.0 * fig.k - 1.0, 0.4).applyQuaternion(_q).add(fig.pos); _mx.compose(_c, _q, _u.set(s, s, s)); n.crane.setMatrixAt(0, _mx); n.crane.instanceMatrix.needsUpdate = true; }
  }

  // captured gestures while the player is near enough to see them: someone you have not met yet waves when you come up
  // ahead of them; the two dancers at the moon sweep their sleeves; the old man, the scholar and the swordsman now and then
  // stand with their hands behind the back, looking out
  gestures(n, d, time, cp) {
    const H = n.fig.hero; if (d > 140) n.waved = false;
    if (!H || d > 85 || H.acting()) return;
    const fig = n.fig, ahead = Math.sin(fig.heading) * (cp.x - fig.pos.x) + Math.cos(fig.heading) * (cp.z - fig.pos.z) > 0;
    if (!n.met && !n.waved && !n.spec.guard && d < 45 && ahead) { n.waved = H.play('wave_hello'); return; }
    if (time < (n.gt ??= time + 4 + fig.ph % 5)) return;
    const g = n.spec.pose === 'dancer' ? 'sleeve_sweep' : ['elder', 'scholar', 'sword'].includes(n.spec.kind) ? 'hands_behind' : null;
    if (g) H.play(g); n.gt = time + (g === 'sleeve_sweep' ? 6 : 12) + Math.random() * 6;
  }

  // hand in hand: she flies just ahead on the right and reaches back; the hands meet at the clasp point
  holdStep(dt, time, P) {
    const n = this.held, fig = n.fig, k = fig.k, cam = this.camera, cp = P.pos; let drive = null;
    if (this.tour) { const T = this.tour, tg = TOUR.tan(T.u, _c).clone(); let near = 1e9; for (const L of LANDMARKS) { const d = L.pos.distanceTo(cp); if (d < near) near = d; if (d < L.r && !T.told.has(L.id)) { T.told.add(L.id); this.say(n.name, landmarkLine(L), 7); } }
      const want = 44 + 50 * smooth(near, 500, 1500); T.v += (want - T.v) * Math.min(1, dt * 0.8); const lead = TOUR.at(T.u, _t).distanceTo(cp); if (lead < 90) T.u += T.v * dt;
      drive = { pos: TOUR.at(T.u, new V3()), yaw: Math.atan2(-tg.x, -tg.z), pitch: Math.asin(clamp(tg.y, -1, 1)) }; _e.set(drive.pitch, drive.yaw, 0); _q.setFromEuler(_e);
      if (T.u - T.u0 > TOUR.len) this.endTour(TOUR_LINES.done); }
    else _q.copy(cam.quaternion);
    this.hq.slerp(_q, 1 - Math.exp(-dt * 8));
    const fw = new V3(0, 0, -1).applyQuaternion(this.hq), heading = Math.atan2(fw.x, fw.z), pitch = Math.asin(clamp(fw.y, -1, 1)), sp = clamp(P.speed / 45, 0, 1), ax = clamp(cam.aspect / 1.78, 0.72, 1);
    const lean = clamp(0.28 + 0.75 * sp - pitch * 0.6, -0.15, 1.3);
    // where the hands meet: in first person ahead and right of the eye, where the drawn arm reaches; in third person by the figure's right hand
    // (third person: low, ahead and a little out from your right hip, so your own arm hangs bent toward her rather than stretched)
    if (this.tp && this.player) this.player.fig.bodyPoint(-0.20, 0.12, 0.25, this.clasp);
    // (first person: low and only a little right of the middle, as in the reference video, so she is led from the middle of the view)
    else { this.clasp.set(this.claspFP[0] * ax, this.claspFP[1], this.claspFP[2]);
      // your arm drawn along by hers, as captured (fp_arm_me): the take faces +z with x its left, the view faces -z with x right
      const sw = armSway(time - n.t0, 0.26, 0.25, _sw); if (sw) this.clasp.addScaledVector(sw.set(-sw.x, sw.y, -sw.z), this.armSwayK * fig.hold);
      this.clasp.multiplyScalar(HS).applyQuaternion(this.hq).add(cp); }
    const sx = 0.168 * k, sy = 0.35 * k * Math.cos(fig.lean), sz = 0.35 * k * Math.sin(fig.lean), ch = Math.cos(heading), shn = Math.sin(heading);
    // her shoulder ahead of the clasp, her arm reaching back to it; in first person a little nearer the middle of the view, so a glance back is seen whole
    // (as far from the clasp as her arm, a little bent, plus her hand reaches: farther, and the hands could never meet)
    const H = fig.hero, rch = (H && H.hk ? 0.88 * (H.ua + H.fa) + H.hk[0].pc : 0.36) * k, gd = n.gd || (n.gd = new V3()), gn = n.gn || (n.gn = new V3());
    gd.set(this.tp ? 0.26 : 0.02, 0.14, -0.48).normalize().applyQuaternion(this.hq);
    const goal = _g.copy(gd).multiplyScalar(rch).add(this.clasp); goal.x -= sx * ch + sz * shn; goal.y -= sy; goal.z -= -sx * shn + sz * ch;
    // her captured lean and chest turn (fp_lead_her, tp_side_her) can take her shoulder out of reach of the clasp: her body
    // moves, slowly, by what her hand still lacks (hero.js reachErr, last frame), and drifts back when it lacks nothing
    const fx = n.fix || (n.fix = new V3()), re = fig.hold > 0.5 && H && H.reachErr;
    if (re) fx.addScaledVector(re, Math.min(1, dt * 2.5)); fx.multiplyScalar(1 - Math.min(1, dt * 0.3)); if (fx.length() > 0.25 * k) fx.setLength(0.25 * k);
    goal.add(fx);
    goal.sub(cp); const far = n.rel.distanceTo(goal); damp(n.rel, n.relVel, goal, far > 3 ? 0.30 : 0.07, far > 3 ? 90 : 500, dt); fig.pos.copy(cp).add(n.rel); n.vel.copy(P.vel);
    const gw0 = n.glance ? n.glance.w || 0 : 0;     // in a look back her whole body turns a little toward you as well (last frame's weight)
    fig.heading += wrap(heading + this.lookTurn * (1 - 0.35 * sp) * gw0 - fig.heading) * Math.min(1, dt * 9); fig.lean += (lean - fig.lean) * Math.min(1, dt * 4); fig.fly = clamp(fig.lean / 0.95, 0, 1) * 0.92; fig.roll += ((P.roll || 0) * 0.8 - fig.roll) * Math.min(1, dt * 4);
    fig.hold = clamp(fig.hold + (far < 2.2 ? dt * 2.6 : -dt * 2.2), 0, 1); fig.holdPoint.copy(this.clasp); fig.greet += (0 - fig.greet) * Math.min(1, dt * 6); fig.bow *= 1 - Math.min(1, dt * 6);
    // she looks where she is leading you. Once, just after she takes your hand, she looks right back at you over her left
    // shoulder (the side of the hand she holds), as the fairy in the reference video does: body, chest and head come round
    // together (lookMax ≈ 112°, plus the body turn) so you see her face, for two or three seconds, easing in and out; not while
    // banking hard. After that she keeps her eyes ahead (user, 2026-12-05: "不要一直回头…一开始回头一次，后面就不用了").
    const gl = n.glance || (n.glance = { next: time + 0.6, t0: -1, dur: 0 });
    // captured, each view its own (user, 2026-12-05): in first person she loops fp_lead_her, and her one look back is the
    // captured fp_lookback_her (the procedural turn below only adds lookMix of itself); in third person she loops
    // tp_side_her, and the one look at you beside her stays the procedural one (that take's look came out the wrong way).
    const C = MOCAP.on ? MOCAP.clips : {};
    fig.holdClip = this.tp ? (C.tp_side_her ? HOLD_TP : null) : (C.fp_lead_her ? HOLD_FP : null);
    const capLook = !this.tp && H && C.fp_lookback_her;
    if (gl.t0 < 0 && time > gl.next && fig.hold > 0.9 && Math.abs(P.roll || 0) < 0.25) { gl.t0 = time; gl.dur = 2.4 + Math.random() * 1.0;
      if (capLook && H.play('fp_lookback_her', { force: true, mirror: false })) { gl.cap = true; gl.dur = H.mc.act.to - H.mc.act.from; } }
    let gw = 0; if (gl.t0 >= 0) { const u = time - gl.t0; gw = smooth(u, 0, 0.7) * (1 - smooth(u, gl.dur - 0.7, gl.dur)); if (u > gl.dur) { gl.t0 = -1; gl.next = Infinity; } }
    if (gl.cap) gw *= this.lookMix;
    gl.w = gw; fig.look = gw > 0 ? cp : null; fig.lookW = gw; fig.lookSide = 1; fig.lookMax = 1.95;
    if (fig.hold > 0.9 && Math.random() < dt * (0.6 + sp * 2.5)) this.petals.emit(_t.copy(fig.pos).addScaledVector(fw, -3), 1, n.spec.ribbon, 2.5, 2, 3.5);
    // the grip: her fingers point back along her arm to you, yours on toward her, the palms meet at the clasp and each hand's
    // fingers close over the other's. Which way the palms face: halfway between how her arm already holds her hand and how
    // yours holds yours (K.nat, last frame), so neither wrist twists far; both arms hold the hand palm down, so the tie goes
    // to her palm turned toward your right and yours toward your left, thumbs up (gripBias), not yours flipped palm up under
    // hers. Yours is given in your body's own space (third person), so it moves with you in the same frame and does not
    // trail behind in fast flight.
    const PH = this.tp ? this.player && this.player.fig.hero : this.arm, Kh = H && H.hk && H.hk[0], Kp = PH && PH.hk && (Array.isArray(PH.hk) ? PH.hk[1] : PH.hk);
    const want = Kh && Kh.nat && Kp && Kp.nat ? _t.copy(Kh.nat).sub(Kp.nat) : _t.set(0, -1, 0);
    want.addScaledVector(_u.set(1, 0, 0).applyQuaternion(this.hq), this.gripBias).addScaledVector(gd, -want.dot(gd));
    if (want.lengthSq() < 1e-8) want.set(0, -1, 0).addScaledVector(gd, gd.y);
    gn.lerp(want.normalize(), gn.lengthSq() > 0.5 ? Math.min(1, dt * 6) : 1); gn.addScaledVector(gd, -gn.dot(gd)).normalize();
    const hg = fig.hgrip || (fig.hgrip = { p: new V3(), f: new V3(), n: new V3() }); hg.p.copy(this.clasp); hg.f.copy(gd).negate(); hg.n.copy(gn);
    if (this.arm.hk) { const ag = this.arm.grip || (this.arm.grip = { p: new V3(), f: new V3(), n: new V3() }); ag.p.copy(this.clasp); ag.f.copy(gd); ag.n.copy(gn).negate(); }
    fig.update(dt, time);
    if (this.player) { const pf = this.player.fig; pf.holdSide = 1; pf.holdPoint.copy(this.clasp); pf.hold = this.tp ? fig.hold : 0;
      pf.holdClip = this.tp && fig.holdClip ? HOLD_ME : null;     // you beside her: her loop, mirrored
      if (this.arm.hk && !this.arm.src) this.arm.src = pf.hero;
      if (this.tp && pf.body) { const pg = pf.hgrip || (pf.hgrip = { p: new V3(), f: new V3(), n: new V3(), local: true }); _mx.copy(pf.body.matrixWorld).invert();
        pg.p.set(-0.20, 0.12, 0.25); pg.f.copy(gd).transformDirection(_mx); pg.n.copy(gn).negate().transformDirection(_mx); } }
    this.arm.update(dt, time, this.clasp, this.tp ? 0 : fig.hold);
    return drive;
  }
  // for the test page: do any of the flight paths run into the scenery?
  checkPaths(collide) { const bad = []; const probe = (name, p) => { for (let i = 0; i < 500; i++) { p.at(i / 500 * p.len, _t); const q = _t.clone(); if (collide(q, 9)) { bad.push(`${name} @ ${_t.x | 0},${_t.y | 0},${_t.z | 0}`); break; } } };
    for (const n of this.npcs) if (n.path) probe(n.name, n.path); probe('tour', TOUR); return bad; }
}
