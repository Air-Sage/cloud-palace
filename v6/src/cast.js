// Who lives in the palace, where they fly, and what happens when the player meets them:
// E greets (they come over, bow, say a line), F takes a fairy's hand and flies with her, G asks her to lead a tour.
import {begin,perform} from './yinshou.js';
import { selectGrip, frameFor, witnessed, margin, marginTP, drivePalm } from './palms.js';
import * as THREE from 'three';
import { Figure, PlayerArm, HS } from './people.js';
import { HERO, HeroArm, MOCAP, armSway, closePalms } from './hero.js';
import { ME, PLAYER, TOUR_LINES, landmarkLine } from './voice.js';
import { LAKE, RING, MOONP, MZ, LANDMARKS } from './world.js';

const V3 = THREE.Vector3, clamp = THREE.MathUtils.clamp, smooth = THREE.MathUtils.smoothstep;
const _g = new V3(), _c = new V3(), _t = new V3(), _u = new V3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _mx = new THREE.Matrix4();
// the captured hold loops (hero.js HOLD): hers in first person, hers side by side in third, and yours beside her (mirrored)
const HOLD_FP = { name: 'fp_lead_her' }, HOLD_TP = { name: 'tp_side_her' }, HOLD_ME = { name: 'tp_side_her', mirror: true }, _sw = new V3();
// Surface centre, not wrist-joint centre. Read the solved pose, including
// animated forearm roll, so a lifted shoulder cannot open the clasp.
const _touchA=new V3(),_touchB=new V3(),_touchD=new V3(),_touchQ=new THREE.Quaternion();
function palmPoint(figure, right, out) {
  const rig=figure?.hero, kit=rig?.hk?.[right?1:0], hand=rig?.bones[right?'hand_r':'hand_l'];
  if(!kit||!hand)return false;
  hand.getWorldQuaternion(_touchQ);
  out.copy(kit.f).multiplyScalar(kit.pc*figure.k).addScaledVector(kit.n,kit.ht*figure.k)
     .addScaledVector(_u.crossVectors(kit.n,kit.f),(kit.lat||0)*figure.k)
     .applyQuaternion(_touchQ).add(hand.getWorldPosition(_touchD));
  return true;
}
const forwardPitch=q=>Math.asin(clamp(2*(q.w*q.x-q.y*q.z),-1,1));
const fwYaw=q=>Math.atan2(2*(q.x*q.z+q.w*q.y),1-2*(q.x*q.x+q.y*q.y));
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

// Cupped blossom petals with a split lip. Batch only live instances. Opaque
// geometry writes depth before the cloud pass, including close to the camera.
function corolla(){
  const g=new THREE.BufferGeometry(),pos=[],rgb=[],idx=[];
  const rows=[[-1,.02],[-.77,.21],[-.23,.53],[.37,.73],[.78,.61],[.91,.39]];
  rows.forEach(([v,w],j)=>{
    for(let k=0;k<=6;k++){
      const t=k/3-1, lip=j===5?.12-.23*(1-Math.abs(t))**3-.1*t*t:0;
      const cup=.25*v*v+.21*t*t*w-.18*v*t;
      pos.push(.05*t*w,.05*(v+lip),.05*cup);
      const f=Math.min(1,.35+j*.14+.14*Math.abs(t));
      rgb.push(.94*f+.08,.28+.71*f,.35+.63*f);
      const i=j*7+k;if(k&&j)idx.push(i-8,i-7,i-1,i-1,i-7,i);
    }
  });
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  g.setIndex(idx);g.computeVertexNormals();return g;
}
class Petals {
  constructor(n=240){
    const m=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,
      roughness:.88,emissive:0xfce6ce,emissiveIntensity:.13});
    // At a near plane of 47 mm a petal crossing the lens could hide
    // both hands. Let it dissolve around the real, interpolated eye.
    m.onBeforeCompile=shader=>{
      shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 eyeSpace=(modelViewMatrix*instanceMatrix[3]).xyz;
          transformed*=smoothstep(.74,2.52,-eyeSpace.z);
        #endif`);
    };
    m.customProgramCacheKey=()=>'petal-approach';
    this.mesh=new THREE.InstancedMesh(corolla(),m,n);
    this.mesh.frustumCulled=false;this.mesh.visible=false;this.mesh.count=0;
    this.p=Array.from({length:n},()=>({pos:new V3(),vel:new V3(),ax:new V3(),col:new THREE.Color(),life:0}));
    this.next=0;this.dummy=new THREE.Object3D();this.blossom=new THREE.Color(0xffeadf);
  }
  emit(at,count,color,spread=2.5,speed=2,life=4.5){
    for(let k=0;k<count;k++){
      const p=this.p[this.next++%this.p.length];
      p.pos.set(at.x+(Math.random()-.5)*spread,at.y+(Math.random()-.5)*spread,at.z+(Math.random()-.5)*spread);
      p.vel.set((Math.random()-.5)*speed,Math.random()*speed*.5,(Math.random()-.5)*speed);
      p.life=p.max=life*(.68+Math.random()*.54);
      p.ax.set(Math.random()-.5,Math.random()-.5,Math.random()-.5).normalize();
      p.sp=1.3+Math.random()*3;p.s=.49+Math.random()*.82;
      p.col.set(color).lerp(this.blossom,.42+Math.random()*.45);
    }
    this.mesh.visible=true;
  }
  update(dt,time){
    const {dummy:d,mesh:m}=this;if(!m.visible)return;
    let n=0;const drag=Math.exp(-dt*1.35);
    for(let i=0;i<this.p.length;i++){
      const p=this.p[i];if(p.life<=0||(p.life-=dt)<=0)continue;
      const tilt=time*p.sp+i,flutter=Math.sin(tilt);
      p.vel.multiplyScalar(drag);
      p.vel.y-=(.96+.33*Math.sin(2*tilt))*dt;
      p.vel.x+=(.46+flutter)*dt;p.vel.z+=Math.cos(tilt)*.4*dt;
      p.pos.addScaledVector(p.vel,dt);
      d.position.copy(p.pos);d.quaternion.setFromAxisAngle(p.ax,tilt+.47*flutter);
      d.scale.setScalar(p.s*smooth(p.life,0,p.max*.33)*smooth(p.max-p.life,0,.35));
      d.updateMatrix();m.setMatrixAt(n,d.matrix);m.setColorAt(n,p.col);n++;
    }
    m.count=n;m.visible=n>0;
    if(n){m.instanceMatrix.needsUpdate=m.instanceColor.needsUpdate=true}
  }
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
      const proxy = HERO.distant?.[spec.kind];
      if (proxy) {
        const tint = new THREE.Color(0xffffff);
        if (n.fairy) tint.lerp(new THREE.Color(spec.ribbon), .45);
        n.proxy = new THREE.Mesh(proxy, new THREE.MeshStandardMaterial({vertexColors:true,color:tint,roughness:.78}));
        n.proxy.name = n.name + '/distant';
        n.proxy.visible = false;
        fig.root.add(n.proxy);
      }
      scene.add(fig.root, fig.cloth); this.npcs.push(n); });
    this.total = this.npcs.length;
    this.detailActors = this.npcs.filter(n => n.fig.hero?.portrait?.locks);
    this.frustum = new THREE.Frustum();
    this.vp = new THREE.Matrix4(); this.focus = new THREE.Sphere(); this.metCount = 0;
    this.player = null; this.tp = false;     // main.js hands over the player's own figure; tp: seen in third person, so its own hand holds hers
    // first person, hand in hand, framed like the reference video: the view narrows to holdFov (vertical degrees; main.js eases
    // to it, 62 otherwise) so she fills the frame when she looks back, and the hands meet at claspFP (camera space × HS, x × the
    // aspect factor), which with that fov lands low and a little right of the middle (≈ 55 % across, 84 % down)
    this.claspFP = [0.05, -0.18, -0.66];
    this.forearmSupport = .41;
    this.holdFov = 44;
    this.lookTurn = 1.2;                      // in a look back her whole body turns this far toward you (radians; a third less at full speed), besides the chest and head
    this.gripBias = 0.5;                      // holding hands: which way the palms turn when both arms disagree (see holdStep)
    this.lookMix = 0.5;                       // first person, captured look back: how much of the procedural look back (body, chest and head toward you) rides on it
    this.armSwayK = 1.5;                      // first person: how much of the captured pull on your arm (fp_arm_me) moves the clasp
  }
  // inp: { e, f, g } key presses this frame; P: the player { pos, vel, speed, yaw, pitch }
  // Set the guide at the edge of the first composition while the player
  // gets their bearings. Leave the controls, voice and destination to them.
  welcome(n,P) {
    const {camera:c}=this, d=11.7;
    const side=-d*Math.min(.45,Math.tan(c.fov*Math.PI/360)*c.aspect*.53);
    const sn=Math.sin(P.yaw),cs=Math.cos(P.yaw);
    n.station=P.pos.clone().add(new V3(side*cs-d*sn,.38,-side*sn-d*cs));
    n.fig.pos.copy(n.station);
    n.fig.heading=Math.atan2(P.pos.x-n.station.x,P.pos.z-n.station.z)-.26;
    n.state='arrive';n.timer=0;n.vel.set(0,0,0);
    this.showActor(n,'near');
  }
  update(dt, time, P, inp) {
    const cam = this.camera, cp = P.pos;
    this.frustum.setFromProjectionMatrix(this.vp.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse));
    this.focal = .5 * (this.renderHeight || window.innerHeight) * cam.projectionMatrix.elements[5]; let best = null, bestS = 1e9;
    const fw = _g.set(-Math.sin(P.yaw) * Math.cos(P.pitch), Math.sin(P.pitch), -Math.cos(P.yaw) * Math.cos(P.pitch)).clone();
    for (const n of this.npcs) { if (n === this.held||n===this.parting) continue; this.step(n, dt, time, P);
      const d = n.fig.pos.distanceTo(cp); n.dist = d; if (d < 75) { _c.subVectors(n.fig.pos, cp).normalize(); const ang = Math.acos(clamp(_c.dot(fw), -1, 1)); if (ang < 0.75 || d < 22) { const sc = d * (1 + ang * 1.5); if (sc < bestS) { bestS = sc; best = n; } } } }
    // Only the P2 close-up has a separate strand pass. Fade finishes
    // within 24 units of the lens; allow for third-person follow distance.
    for(const n of this.detailActors){
      n.fig.hero.portrait.locks.visible=n===this.held||n.fig.pos.distanceToSquared(cam.position)<32*32;
    }
    if(this.parting)best=this.parting;
    this.near = best; let drive = null;
    // keys
    if (inp.e && best && !this.held && !this.duet?.active) this.greet(best, P, fw);
    if (inp.f) { if (this.held) this.release(); else if (best) { if (best.fairy) this.take(best, P, time); else { this.talk([[ME, PLAYER.ask, 2.5], [best.name, best.spec.lines.no[0], 4]]); best.fig.look = cp; best.fig.hero?.play('talk', { force: true, to: 5.2 }); } } }
    if (inp.g && this.held && (!this.duet?.active||this.duet.joined)) { if (this.tour) this.endTour(TOUR_LINES.stop, PLAYER.stop); else this.startTour(P); }
    if (this.held||this.parting) drive = this.holdStep(dt, time, P);
    else {
      let reach=0;
      // A released hand relaxes and drops below frame. Keep the withdrawal
      // camera-relative so a boost cannot leave the wrist behind in space.
      const pose=this.withdraw;
      if(pose && !this.tp && this.arm.grip){
        pose.t+=dt;
        const g=this.arm.grip,q=this.camera.quaternion;
        g.p.copy(pose.p).applyQuaternion(q).add(this.camera.position);
        g.f.copy(pose.f).applyQuaternion(q);g.n.copy(pose.n).applyQuaternion(q);
        reach=pose.amount*(1-smooth(pose.t,0,.39));
      }
      if(!reach) this.withdraw=null;
      this.arm.update(dt, time, this.clasp, reach);
      if (this.player) this.player.fig.hold = Math.max(0, this.player.fig.hold - dt * 3);
    }
    this.petals.update(dt, time);
    // what the HUD should offer
    const prompt = [];
    if (this.held) {
      if(this.duet?.active&&!this.duet.joined)prompt.push(['F','取消']);
      else prompt.push(['F', '松手'], ['G', this.tour ? '自由同飞' : '请她带路']);
    }
    else if(this.duet?.active) prompt.push(['F','重新牵手']);
    else if (best) { prompt.push(['E', '问候 ' + best.name]); if (best.fairy) prompt.push(['F', '牵手']); }
    return { prompt, drive };
  }
  greet(n, P, fw) {
    if(this.parting===n){this.parting=null;n.fig.performance=null;}
    n.gest = n.met ? 'talk' : 'greet_bow';      // a bow the first time you meet; after that you just talk
    if (!n.met) { n.met = true; this.metCount++; this.onMeet(this.metCount, this.total, n); }
    // a short exchange: you speak first, they answer (and, meeting again, their chatting gesture starts with the answer)
    const L = n.spec.lines.greet, mine = n.gest === 'talk' ? PLAYER.again : PLAYER.greet[n.spec.kind] || PLAYER.greet.fairy, theirs = L[n.li++ % L.length];
    const a = this.voiceLen(ME, mine), b = this.voiceLen(n.name, theirs); n.replyAt = a ? a + 0.3 : 0.9; n.visitEnd = Math.max(7.5, n.replyAt + (b || 4) + 1.5);
    this.talk([[ME, mine, 2.5], [n.name, theirs, 6]]); n.state = 'visit'; n.timer = 0; n.burst = false; n.acted = 0;
    n.vdir.set(fw.x, 0, fw.z); if (n.vdir.lengthSq() < 1e-4) n.vdir.set(0, 0, -1); n.vdir.normalize();
  }
  take(n, P, time) {
    const retake=this.parting===n;
    if(this.duet?.supports(n)){
      this.parting=this.withdraw=null;
      if(!n.met){n.met=true;this.onMeet(++this.metCount,this.total,n)}
      this.showActor(n,'near');
      this.held=n;n.state='hold';n.t0=time;n.yin=null;
      this.duet.start(n,P);
      this.farewell=null;
      if(!retake){
        const lines=n.spec.lines.hold;
        this.talk([[ME,PLAYER.ask,2.5],[n.name,lines[n.hi++%lines.length],6]]);
      }
      return;
    }
    if(n.fig.hero?.portrait?.p2&&n.fig.hero?.hk[0]?.detail&&this.arm.hk?.detail&&!this.legacyStudy)begin(n,retake);
    else n.yin=null;
    for(const k of [n.fig.hero?.hk[0],this.arm.hk,this.player?.fig.hero?.hk[1]])selectGrip(k,!!n.yin);
    this.parting=null;
    if(!retake){
      n.join=0;n.offer=null;
    }else n.offer={start:time,weight:this.player?.fig.hold||0};
    this.withdraw=null;
    if (!n.met) { n.met = true; this.metCount++; this.onMeet(this.metCount, this.total, n); }
    this.showActor(n,'near'); this.held = n; n.state = 'hold';
    // A quick second F reverses the easing, it doesn't start a new chase.
    // n.fig.pos is from the PREVIOUS frame and includes the contact offset.
    // Rebuilding n.rel from it at speed places her a whole frame behind us.
    if(!retake){
      n.t0 = time; n.fix = null;
      n.rel.subVectors(n.fig.pos,P.pos);n.relVel.copy(n.vel).sub(P.vel);
      this.hq.copy(this.camera.quaternion);
    }
    const L = n.spec.lines.hold; if(!this.playback)this.talk([[ME, PLAYER.ask, 2.5], [n.name, L[n.hi++ % L.length], 6]]); n.fig.greet = 0; n.fig.bow = 0;
    if(!retake||!n.glance||n.glance.t0<0)n.glance = { next: time + 0.6, t0: -1, dur: 0 };      // she looks back at you as soon as she has your hand
  }
  release() { const n = this.held; if (!n) return; if (this.tour) this.tour = null; this.held = null; n.state = 'path'; n.fig.lookW = 1; n.fig.lookSide = 0; n.fig.lookMax = 0;
    if(this.duet?.n===n){
      n.state='parting';this.parting=n;
      const together=this.duet.joined;
      this.duet.release();
      this.farewell=together?()=>this.talk([[ME,PLAYER.bye,2.5],[n.name,BYE[(n.hi+n.li)%BYE.length],3.5]]):null;
      if(together)this.petals.emit(n.fig.pos,14,n.spec.ribbon,2,3,2.7);
      else this.talk([]);
      return;
    }
    n.fig.cloth.position.setScalar(0);
    if((n.join||0)>.01&&n.fig.hero?.hk[0]?.detail){
      // Retain her co-moving frame just until the fingers have parted.
      this.parting=n;
      n.state='parting';
      if(n.glance)n.glance.next=Infinity;
    }else if(this.arm.k>.01 && this.arm.grip && !this.tp){
      const g=this.arm.grip,inv=this.camera.quaternion.clone().invert();
      this.withdraw={amount:this.arm.k,t:0,p:g.p.clone().sub(this.camera.position).applyQuaternion(inv),
                     f:g.f.clone().applyQuaternion(inv),n:g.n.clone().applyQuaternion(inv)};
    }
    n.fig.holdClip = null; if (this.player) this.player.fig.holdClip = null; this.talk([[ME, PLAYER.bye, 2.5], [n.name, BYE[(n.hi + n.li) % BYE.length], 3.5]]); this.petals.emit(n.fig.pos, 26, n.spec.ribbon, 3, 5);
    if(!this.parting)n.fig.performance=null;
    n.fig.hero?.play('wave_hello', { force: true }); }     // she waves goodbye
  startTour(P) { let bu = 0, bd = 1e12; for (let i = 0; i < 600; i++) { const u = i / 600 * TOUR.len; TOUR.at(u, _c); const d = _c.distanceToSquared(P.pos); if (d < bd) { bd = d; bu = u; } }
    this.tour = { u: bu + 60, u0: bu, told: new Set(), v: 20 }; this.talk([[ME, PLAYER.tour, 2.5], [this.held.name, TOUR_LINES.start, 5]]);
    // 牵手引路, mirrored: she holds you with her left hand, so she looks back over her left shoulder and points ahead with the right
    if(this.duet?.active)return;
    this.held.fig.hero?.play('lead_hand', { force: true, mirror: !this.held.fig.holdSide }); }
  endTour(line, mine) { this.tour = null; if (line && this.held) this.talk([...(mine ? [[ME, mine, 2.5]] : []), [this.held.name, line, 4]]); }

  step(n, dt, time, P) {
    if (n.freeze) { if (n.level !== 'near') this.showActor(n,'near'); n.fig.update(dt, time); return; }      // test pages pose a figure by hand
    const fig = n.fig, cp = P.pos, d = fig.pos.distanceTo(cp), goal = _g; let st = 0.55, maxSp = n.cruise * 2.4 + 34, face = null, greet = 0, bow = 0;
    if(n.state==='arrive' && (d>55 || (!this.duet && n.timer>15.5) || (n.met && time>=(n.waitUntil||0)))){
      n.state='path';n.timer=0;n.depart=time;
    }
    if(n.state==='arrive'){
      const t=n.timer+=dt;
      goal.copy(n.station);goal.y+=Math.sin(1.17*t)*.23;
      goal.x+=Math.sin(.78*t)*.31;goal.z+=Math.sin(.84*t)*.51;
      face=Math.atan2(cp.x-fig.pos.x,cp.z-fig.pos.z)-.26;
      fig.look=cp;
      if(t>.54) this.gestures(n,d,time,cp);
    }
    else if (n.state === 'visit') { n.timer += dt; const t = n.timer;
      if (n.spec.guard) goal.copy(n.home); else goal.copy(cp).addScaledVector(n.vdir, 2.5 * HS).setY(cp.y - 0.52 * fig.k);
      st = 0.75; maxSp = 80; face = Math.atan2(cp.x - fig.pos.x, cp.z - fig.pos.z); fig.look = cp;
      greet = smooth(t, 0.9, 1.6) * (1 - smooth(t, 3.6, 4.4)); bow = Math.sin(Math.PI * clamp((t - 1.3) / 1.9, 0, 1));
      // a captured 作揖 (mocap/) replaces the hand-made greeting and bow when there is one
      // (meeting again: a captured chat with the hands instead)
      if (!n.acted && t > (n.gest === 'talk' ? n.replyAt ?? 0.9 : 0.9)) n.acted = fig.hero ? (fig.hero.play(n.gest || 'greet_bow', { force: true, to: n.gest === 'talk' ? 7.4 : undefined }) ? 1 : -1) : -1;
      if (n.acted === 1) { greet = 0; bow = 0; }
      if (!n.burst && t > 1.2) { n.burst = true; this.petals.emit(_c.copy(fig.pos).setY(fig.pos.y + 1), n.fairy ? 23 : 12, n.spec.ribbon || n.spec.skirt || 0xffffff, 4, 6); }
      if (t > (n.visitEnd ?? 7.5) || d > 95) { n.state = 'path'; fig.look = null; } }
    else { if (n.path) { const slow = clamp((d - 28) / 110, 0.22, 1); n.u += n.cruise * slow * dt; n.path.at(n.u, goal);
        if (n.side) { n.path.tan(n.u, _c); goal.x += -_c.z * n.side; goal.z += _c.x * n.side; } } else { goal.copy(n.home); face = 0; }
      fig.look = d < 85 ? cp : null;
      this.gestures(n, d, time, cp); }
    if(n.depart!=null&&n.state==='path'){
      maxSp*=.07+.93*smooth(time-n.depart,0,2.05);
      if(time-n.depart>2.05)n.depart=null;
    }
    damp(fig.pos, n.vel, goal, st, maxSp, dt);
    const sh = Math.hypot(n.vel.x, n.vel.z); if (face === null) face = sh > 2 ? Math.atan2(n.vel.x, n.vel.z) : fig.heading;
    const dh = wrap(face - fig.heading) * Math.min(1, dt * 3.2); fig.heading += dh; n.rate += (dh / Math.max(dt, 1e-3) - n.rate) * Math.min(1, dt * 4);
    const fl = n.spec.fly ? clamp((sh - 1.5) / 17, 0, 1) : 0, leanT = n.spec.fly ? fl * 1.02 + clamp(-n.vel.y / 40, -0.25, 0.25) * fl : clamp(sh / 60, 0, 0.14);
    fig.lean += (leanT - fig.lean) * Math.min(1, dt * 2.4); fig.fly = n.spec.fly ? clamp(fig.lean / 0.95, 0, 1) : 0; fig.roll += (clamp(-n.rate * 0.4, -0.45, 0.45) * (n.spec.fly ? fl : 0.4) - fig.roll) * Math.min(1, dt * 3);
    fig.greet += (greet - fig.greet) * Math.min(1, dt * 3.6); fig.bow += (bow - fig.bow) * Math.min(1, dt * 3.6); fig.hold = Math.max(0, fig.hold - dt * 3);
    // Navigation and interactions run every tick. Off-camera actors don't need
    // skinning or cloth. Animate far silhouettes less often, still moving every tick.
    const far = d > 125 && n.state === 'path';
    const sphere = this.focus; sphere.center.copy(fig.pos); sphere.radius = n.crane ? 18 : 9;
    let level='near';
    if (far) {
      const pixels = this.focal * 1.5 * fig.k / Math.max(1,fig.pos.distanceTo(this.camera.position));
      if (!this.frustum.intersectsSphere(sphere) || (pixels < .68 && !n.crane)) level='off';
      else if (n.proxy && pixels < (n.level === 'far' ? 17 : 14)) level='far';
    }
    if (level !== n.level) this.showActor(n,level);
    if (level === 'off') return;
    if (level === 'far') {
      fig.root.rotation.y = fig.heading;
      n.proxy.rotation.set(fig.lean,0,fig.roll,'ZXY');
      n.proxy.position.y = Math.sin((time+fig.ph)*1.1)*.012;
      if (n.fairy) n.proxy.geometry = fig.fly>.52 ? HERO.distant.flying : HERO.distant.fairy;
    } else fig.update(dt, time);
    if (n.crane) { const s = 7.5; _e.set(0, fig.heading, fig.roll * 0.6); _q.setFromEuler(_e); _c.set(0, -1.0 * fig.k - 1.0, 0.4).applyQuaternion(_q).add(fig.pos); _mx.compose(_c, _q, _u.set(s, s, s)); n.crane.setMatrixAt(0, _mx); n.crane.instanceMatrix.needsUpdate = true; }
  }

  showActor(n, level) {
    n.level=level;
    const {root,body,cloth} = n.fig;
    root.visible = level !== 'off';
    cloth.visible = level === 'near';
    // THREE updates bones of invisible descendants too. Detach just the
    // skinned subtree while the lightweight pose (or nothing) is on screen.
    if (level === 'near' && body.parent !== root) root.add(body);
    else if (level !== 'near' && body.parent === root) root.remove(body);
    if (n.proxy) n.proxy.visible = level === 'far';
    if (n.crane) n.crane.visible = root.visible;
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
    const n = this.held||this.parting, fig = n.fig, k = fig.k, cam = this.camera, cp = P.pos; let drive = null;
    const leaving=this.parting===n, refit=!!(fig.hero?.hk[0]?.detail&&this.arm.hk?.detail);
    const take=n.yin&&perform(n,dt,leaving,this.playback,n.rel.length()<4.9||n.join>.4);
    const m=take?.out;
    fig.performance=m;
    const offset=n.airGap||(n.airGap=new V3());
    if (this.tour) { const T = this.tour, tg = TOUR.tan(T.u, _c).clone(); let near = 1e9; for (const L of LANDMARKS) { const d = L.pos.distanceTo(cp); if (d < near) near = d; if (d < L.r && !T.told.has(L.id)) { T.told.add(L.id); this.say(n.name, landmarkLine(L), 7); } }
      const want = 44 + 50 * smooth(near, 500, 1500); T.v += (want - T.v) * Math.min(1, dt * 0.8); const lead = TOUR.at(T.u, _t).distanceTo(cp); if (lead < 90) T.u += T.v * dt;
      drive = { pos: TOUR.at(T.u, new V3()), yaw: Math.atan2(-tg.x, -tg.z), pitch: Math.asin(clamp(tg.y, -1, 1)) }; _e.set(drive.pitch, drive.yaw, 0); _q.setFromEuler(_e);
      if (T.u - T.u0 > TOUR.len) this.endTour(TOUR_LINES.done); }
    else _q.copy(cam.quaternion);
    if(this.duet?.n===n){
      this.duet.step(dt,time,P);
      return drive;
    }
    // The linked arm may trail a turn a few degrees, but never swing a
    // half second behind the eye. Transport the converged pair around the
    // player on yaw. Do not transform the approaching flyer from a distance.
    const lag=this.hq.angleTo(_q),latched=refit&&!this.tour?smooth(fig.hold,.48,.93):0;
    const lookDelta=latched*(1-smooth(this.viewMix||0,.025,.7));
    const respond=8+lookDelta*10*smooth(lag,.022,.19);
    const yaw0=fwYaw(this.hq),elev0=forwardPitch(this.hq);
    const residual=lag*Math.exp(-dt*respond);
    const bound=.14*Math.tanh(residual/.14);
    const r=residual+lookDelta*(bound-residual);
    this.hq.slerp(_q,lag>1e-7?clamp(1-r/lag,0,1):1);
    if(latched>0.001){
      const amount=latched*.86*wrap(fwYaw(this.hq)-yaw0);
      const rot=_touchQ.setFromAxisAngle(_u.set(0,1,0),amount);
      n.rel.applyQuaternion(rot);
      n.relVel.applyQuaternion(rot);
      if(n.fix)n.fix.applyQuaternion(rot);
      fig.heading+=amount;
      // Bank around the shoulder instead of the waist: at the end of a
      // dive the old elbow should not rise between the wearer and the hand.
      const dPitch=lookDelta*.92*(forwardPitch(this.hq)-elev0);
      if(Math.abs(dPitch)>1.e-6){
        const yaw=fwYaw(this.hq),A=_u.set(Math.cos(yaw),0,-Math.sin(yaw));
        const turn=_touchQ.setFromAxisAngle(A,dPitch);
        const start=fig.lean,end=clamp(start-.57*dPitch,-.18,1.32);
        const shoulder=size=>{
          const x=.168*k,z=.35*k*Math.sin(size),c=Math.cos(fig.heading),s=Math.sin(fig.heading);
          return _c.set(x*c+z*s,.35*k*Math.cos(size),-x*s+z*c);
        };
        n.rel.add(shoulder(start)).applyQuaternion(turn).sub(shoulder(end));
        n.relVel.applyQuaternion(turn);
        if(n.fix)n.fix.applyQuaternion(turn);
        fig.lean=end;
      }
    }
    const fw = new V3(0, 0, -1).applyQuaternion(this.hq), heading = Math.atan2(fw.x, fw.z), pitch = Math.asin(clamp(fw.y, -1, 1)), sp = clamp(P.speed / 45, 0, 1), ax = clamp(cam.aspect / 1.78, 0.72, 1);
    const lean = clamp(0.28 + 0.75 * sp - pitch * 0.6, -0.15, 1.3);
    // where the hands meet: in first person ahead and right of the eye, where the drawn arm reaches; in third person by the figure's right hand
    // (third person: low, ahead and a little out from your right hip, so your own arm hangs bent toward her rather than stretched)
    const pf=this.player?.fig;
    const share=pf?smooth(this.viewMix??(this.tp?1:0),.004,.35):0;
    // In a vertical frame, leave room beside the face for her hair.
    // Shift both actors, not their shared palm contact.
    const narrow=refit&&this.forearmSupport ? 1-smooth(cam.aspect,.48,.98) : 0;
    const paired=share>0 && pf.hold>(refit?.12:.43) && palmPoint(pf,true,_touchB);
    if(paired){
      const right=pf.hero.hk[1];
      if(refit&&right?.detail){
        const progress=take?.join??clamp((n.join||0)+(leaving?-dt/.435:dt/.93),0,1);
        const next=clamp((progress-.59)/.41,0,1);
        // Bend away *before* the two frames disagree. Do not interpolate
        // the waiting arc through the other palm on the way out.
        const gate=take?smooth(progress,.461,.589):smooth(progress,.40,.577);
        const reach=_u.set(.127,.032,-.141).applyQuaternion(this.hq).multiplyScalar(HS);
        marginTP(offset,right,next,HS);
        // During an offer stay above the receptive palm. Interpolating a
        // far world-space target across the hand can clip the index finger.
        if(take){
          reach.set(.158,.149,-.12).multiplyScalar(HS).applyQuaternion(this.hq);
          reach.add(offset);
        }
        _touchB.add(reach.lerp(offset,gate));
        if(pf.hold<.4)_touchB.lerp(pf.bodyPoint(-.26,.14,.45,_t),1-smooth(pf.hold,.12,.4));
      }else if(pf.hold<.9)_touchB.lerp(pf.bodyPoint(-.20,.12,.25,_t),1-smooth(pf.hold,.43,.90));
    }
    if (this.tp && pf) {
      if(paired)this.clasp.copy(_touchB);
      else pf.bodyPoint(-0.20, 0.12, 0.25, this.clasp);
    }
    // (first person: low and only a little right of the middle, as in the reference video, so she is led from the middle of the view)
    else { this.clasp.set((this.claspFP[0]-(refit?.072*sp+.018:0))*ax-.028*narrow, this.claspFP[1], this.claspFP[2]-(refit?.071*sp:0));
      // your arm drawn along by hers, as captured (fp_arm_me): the take faces +z with x its left, the view faces -z with x right
      const sw = armSway(time - n.t0, 0.26, 0.25, _sw); if(m){
        const a=m.weight*(1-.68*sp)*(1-.55*narrow);
        this.clasp.x+=a*ax*(-.18+.78*m.dx);
        this.clasp.y+=a*(.063-.48*m.dy);
        this.clasp.z+=a*.056;
      }
      if (sw&&!m) this.clasp.addScaledVector(sw.set(-sw.x, sw.y, -sw.z), this.armSwayK * fig.hold);
      this.clasp.multiplyScalar(HS).applyQuaternion(this.hq).add(cp);
      if(paired)this.clasp.lerp(_touchB,share);
    }
    const sx = 0.168 * k, sy = 0.35 * k * Math.cos(fig.lean), sz = 0.35 * k * Math.sin(fig.lean), ch = Math.cos(heading), shn = Math.sin(heading);
    // her shoulder ahead of the clasp, her arm reaching back to it; in first person a little nearer the middle of the view, so a glance back is seen whole
    // (as far from the clasp as her arm, a little bent, plus her hand reaches: farther, and the hands could never meet)
    const H = fig.hero, rch = (H && H.hk ? 0.88 * (H.ua + H.fa) + H.hk[0].pc : 0.36) * k, gd = n.gd || (n.gd = new V3()), gn = n.gn || (n.gn = new V3());
    // Leave a corridor between the near sleeve and her trailing hem.
    // Keep her right of the eye line as the torso leans into cruise.
    const turn=n.glance?.w||0;
    const sideRoom=refit?.097+.33*sp+.05*turn-narrow*(.136+.1*sp):-.033;
    const flow=m?.weight||0;
    const reachSide=flow*(.36-.24*sp-.13*narrow);
    const rise=m?flow*(.15-m.other*.53):0;
    gd.set(sideRoom+reachSide,.245+rise,-.958).lerp(_t.set(.85,.12+.61*rise,-.54),share).normalize().applyQuaternion(this.hq);
    const goal = _g.copy(gd).multiplyScalar(rch).add(this.clasp); goal.x -= sx * ch + sz * shn; goal.y -= sy; goal.z -= -sx * shn + sz * ch;
    // her captured lean and chest turn (fp_lead_her, tp_side_her) can take her shoulder out of reach of the clasp: her body
    // moves, slowly, by what her hand still lacks (hero.js reachErr, last frame), and drifts back when it lacks nothing
    const fx = n.fix || (n.fix = new V3()), re = fig.hold > 0.5 && H && H.reachErr;
    if (re) fx.addScaledVector(re, Math.min(1, dt * 2.5)); fx.multiplyScalar(1 - Math.min(1, dt * 0.3)); if (fx.length() > 0.25 * k) fx.setLength(0.25 * k);
    goal.add(fx);
    goal.sub(cp); const far = n.rel.distanceTo(goal); damp(n.rel, n.relVel, goal, far > 3 ? 0.30 : 0.07, far > 3 ? 90 : 500, dt); fig.pos.copy(cp).add(n.rel); n.vel.copy(P.vel);
    const gw0 = n.glance ? n.glance.w || 0 : 0;     // in a look back her whole body turns a little toward you as well (last frame's weight)
    fig.heading += wrap(heading + this.lookTurn * (1 - 0.35 * sp) * gw0 - fig.heading) * Math.min(1, dt * 9); fig.lean += (lean - fig.lean) * Math.min(1, dt * 4); fig.fly = clamp(fig.lean / 0.95, 0, 1) * 0.92; fig.roll += ((P.roll || 0) * 0.8 - fig.roll) * Math.min(1, dt * 4);
    n.join=take?.join??clamp((n.join||0)+(leaving?-dt/.435:far<2.2||n.join>.65?dt/.93:-dt*1.5),0,1);
    const phase=clamp((n.join-.59)/.41,0,1);
    // The upper arm arrives first. Leave enough time to open the hand
    // before entering the final 10 cm of the shared contact path.
    fig.hold=refit?smooth(n.join,.015,.605)*(.96+.04*phase**5):
                    clamp(fig.hold+(far<2.2?dt*2.25:-dt*2.2),0,1);
    fig.holdPoint.copy(this.clasp); fig.greet += (0 - fig.greet) * Math.min(1, dt * 6); fig.bow *= 1 - Math.min(1, dt * 6);
    // she looks where she is leading you. Once, just after she takes your hand, she looks right back at you over her left
    // shoulder (the side of the hand she holds), as the fairy in the reference video does: body, chest and head come round
    // together (lookMax ≈ 112°, plus the body turn) so you see her face, for two or three seconds, easing in and out; not while
    // banking hard. After that she keeps her eyes ahead (user, 2026-12-05: "不要一直回头…一开始回头一次，后面就不用了").
    const gl = n.glance || (n.glance = { next: time + 0.6, t0: -1, dur: 0 });
    // captured, each view its own (user, 2026-12-05): in first person she loops fp_lead_her, and her one look back is the
    // captured fp_lookback_her (the procedural turn below only adds lookMix of itself); in third person she loops
    // tp_side_her, and the one look at you beside her stays the procedural one (that take's look came out the wrong way).
    const C = MOCAP.on ? MOCAP.clips : {};
    fig.holdClip = m ? null : this.tp ? (C.tp_side_her ? HOLD_TP : null) : (C.fp_lead_her ? HOLD_FP : null);
    const capLook = !this.tp && H && C.fp_lookback_her;
    if (!m && gl.t0 < 0 && time > gl.next && fig.hold > 0.9 && Math.abs(P.roll || 0) < 0.25) { gl.t0 = time; gl.dur = 2.4 + Math.random() * 1.0;
      if (capLook && H.play('fp_lookback_her', { force: true, mirror: false })) { gl.cap = true; gl.dur = H.mc.act.to - H.mc.act.from; }
      // Only the local review camera sets this timing. In play the gesture
      // keeps the duration of the take, also when changing flight modes.
      if (gl.shotDuration) gl.dur=gl.shotDuration;
    }
    let gw = 0; if (gl.t0 >= 0) { const u = time - gl.t0; gw = smooth(u, 0, 0.7) * (1 - smooth(u, gl.dur - 0.7, gl.dur)); if (u > gl.dur) { gl.t0 = -1; gl.next = Infinity; } }
    if (gl.cap) gw *= this.lookMix;
    gl.w = gw; fig.look = gw > 0 ? cp : null; fig.lookW = gw; fig.lookSide = 1; fig.lookMax = 1.95;
    if(m){
      const view=n.eyeTarget??=new V3();
      view.copy(cp);
      if(pf&&share>0)view.lerp(pf.bodyPoint(0,.57,.045,_t),share);
      view.lerp(this.clasp,(1-m.lift)*.75);
      view.y-=.52*(1-m.lift);
      view.addScaledVector(_t.set(-1,0,0).applyQuaternion(this.hq),.32*(1-m.lift));
      gl.w=(.46+.058*m.lift)*m.gaze;
      fig.look=m.gaze>.005?view:null;fig.lookW=m.gaze*(.695+.136*m.lift);
    }
    if (fig.hold > 0.9 && Math.random() < dt * (0.6 + sp * 2.5)) this.petals.emit(_t.copy(fig.pos).addScaledVector(fw, -3), 1, n.spec.ribbon, 2.5, 2, 3.5);
    // A single carried frame, independent of the A-pose palm signs.
    // The partner's fingers drape over the player's supporting hand.
    const tilt=m?flow*(m.roll+.24):0;
    const want=_t.set(-.16+tilt,-.95,-.3+.24*flow*(1-share)).applyQuaternion(this.hq);
    want.addScaledVector(gd,-want.dot(gd));
    if(want.lengthSq()<.0001)want.set(0,-1,0).addScaledVector(gd,gd.y);
    gn.copy(want).normalize();
    const hg = fig.hgrip || (fig.hgrip = { p: new V3(), f: new V3(), n: new V3() }); hg.p.copy(this.clasp); hg.f.copy(gd).negate(); hg.n.copy(gn);
    if (this.arm.hk) { const ag = this.arm.grip || (this.arm.grip = { p: new V3(), f: new V3(), n: new V3() }); ag.p.copy(this.clasp); ag.f.copy(gd); ag.n.copy(gn).negate(); }
    const left=H?.hk?.[0],right=pf?.hero?.hk?.[1],eye=this.arm.hk;
    const refined=left?.detail&&eye?.detail&&this.arm.grip;
    // Blend the two wrist solvers over the whole shoulder dolly. Switching
    // ownership at a threshold flips her forearm while the clasp is intact.
    // Keep a share of the palm orientation on the player's forearm
    // during free flight. The bell cuff otherwise covers the fingertips
    // when a partner approaches from the left. The dolly still reaches
    // full ownership, and the fixed portrait keeps its authored framing.
    const support=(this.forearmSupport+.42*flow)*(1-.56*smooth(sp,.34,.91));
    hg.follower=refined?THREE.MathUtils.lerp(support,1,paired?Math.sqrt(share):0):0;
    this.arm.transfer=paired?share*smooth(pf.hold,.12,.57):0;
    if(refined){
      left.detail.phase=eye.detail.phase=phase;
      // An answer to her glance: the thumb settles by about 4 mm.
      // Pulse is shared by the two partners and both viewpoints.
      const beat=gl.t0>=0?time-gl.t0:-1;
      const pulse=(beat>0?smooth(beat,.26,1.12)*(1-smooth(beat,1.46,2.32)):0);
      const breath=.18+.13*Math.sin(1.86*(time-n.t0))+.05*Math.sin(.68*time);
      n.squeeze=THREE.MathUtils.damp(n.squeeze||0,(m?m.press:Math.max(breath,pulse))*smooth(phase,.73,1.),9,dt);
      left.detail.pulse=eye.detail.pulse=n.squeeze;
      if(right?.detail)right.detail.pulse=n.squeeze;
      if(right?.detail)right.detail.phase=phase;
      hg.f.copy(gd);hg.n.copy(gn).negate();
      frameFor(hg,left);
      frameFor(this.arm.grip,eye);
      if(paired)witnessed(right,left,hg,share*smooth(fig.hold,.21,.92));
    }else closePalms(H,this.arm,hg,this.arm.grip,share,this.handProfile);
    fig.update(dt, time);
    // Preserve the two-bone lengths. In close view the camera arm can
    // meet the real palm. In wide view both arms are already constrained,
    // so take up the small residual by moving the flying partner. Apply
    // the same translation to world-space silk, never to the spring state.
    const lock=smooth(fig.hold,refined?(this.tp?.18:.52):.69,refined?(this.tp?.53:.958):1);
    fig.cloth.position.setScalar(0);
    if(lock>0 && this.arm.hk && palmPoint(fig,false,_touchA)){
      const residual=_touchD.subVectors(this.clasp,_touchA).clampLength(0,.36*k)
                              .multiplyScalar(lock*(.24+.76*Math.max(share,.86*lookDelta*smooth(lag,.028,.18))));
      fig.pos.add(residual);fig.cloth.position.copy(residual);
      if(!this.tp){
        const rest=_touchA.add(residual);
        if(refined){
          witnessed(left,eye,this.arm.grip,lock);
          rest.sub(margin(offset,this.arm.grip,eye,phase,HS));
        }
        this.arm.grip.p.lerp(rest,lock);
        if(refined){
          // Reach up from below. Before the shared grasp can take over,
          // the open palm must pass underneath her crossing fingertips
          // rather than slide through them or touch and recoil.
          const cradle=smooth(fig.hold,.41,.755)*(1-smooth(fig.hold,.778,.949));
          _u.set(.072,-.116,.033).applyQuaternion(this.hq);
          this.arm.grip.p.addScaledVector(_u,cradle*HS*(1-share));
        }
      }
    }
    if (pf) { pf.holdSide = 1; pf.holdPoint.copy(this.clasp);
      // Pre-position the full avatar's hand before it comes into view.
      // The player initiates by offering a hand immediately, even
      // while she is still flying in from a distance.
      if(refined){
        const lead=n.offer?THREE.MathUtils.lerp(n.offer.weight,1,
             smooth(time-n.offer.start,0,.39)):smooth(time-n.t0,.018,.51);
        const joining=Math.max(lead,1-(1-fig.hold)**1.58);
        pf.hold=leaving?Math.min(pf.hold,1-(1-fig.hold)**1.58):joining;
      }else pf.hold=fig.hold;
      pf.holdClip = this.tp && fig.holdClip ? HOLD_ME : null;     // you beside her: her loop, mirrored
      if (this.arm.hk && !this.arm.src) this.arm.src = pf.hero;
      if (pf.body) { const pg = pf.hgrip || (pf.hgrip = { p: new V3(), f: new V3(), n: new V3(), local: true }); _mx.copy(pf.body.matrixWorld).invert();
        pg.upper ||= new V3(); pg.fore ||= new V3();
        const pitch=m?flow*(m.up-1.23):0;
        const arc=m?flow*(.23-m.fore-1.1*m.sy):0;
        pg.upper.set( .56-pitch-.048*flow,-.79-.06*flow,-.27+.34*sp).normalize().applyQuaternion(this.hq).transformDirection(_mx);
        pg.fore.set(.87,.03+arc,-.49).normalize().applyQuaternion(this.hq).transformDirection(_mx);
        pg.f.set(.81,.10+arc-.148*flow*share,-.57-.036*flow).normalize().applyQuaternion(this.hq).transformDirection(_mx);
        pg.n.set(.16-tilt,.95,.30-.08*flow).applyQuaternion(this.hq).transformDirection(_mx);
        pg.n.addScaledVector(pg.f,-pg.n.dot(pg.f)).normalize();
        if(refined){
          frameFor(pg,right);pg.fore.lerp(pg.f,.79).normalize();
        }
        pg.p.set(-.20,.12,.25); } }
    this.arm.update(dt, time, this.clasp, this.tp ? 0 : fig.hold);
    if(refined&&right?.detail&&this.tp)drivePalm(right.detail,fig.hold,0,time,dt);
    if(leaving&&n.join<=0){
      this.parting=null;n.state='path';n.depart=time;fig.performance=null;n.yin=null;
      fig.holdClip=null;fig.cloth.position.setScalar(0);
      if(pf)pf.holdClip=null;
    }
    return drive;
  }
  // for the test page: do any of the flight paths run into the scenery?
  checkPaths(collide) { const bad = []; const probe = (name, p) => { for (let i = 0; i < 500; i++) { p.at(i / 500 * p.len, _t); const q = _t.clone(); if (collide(q, 9)) { bad.push(`${name} @ ${_t.x | 0},${_t.y | 0},${_t.z | 0}`); break; } } };
    for (const n of this.npcs) if (n.path) probe(n.name, n.path); probe('tour', TOUR); return bad; }
}
