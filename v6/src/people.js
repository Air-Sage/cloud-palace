// The people of the palace: fairies and immortals, built from code after the concept sheets c1_fairies / c3_immortals.
// A figure is a jointed doll (torso, head, two-bone arms with hands) under cloth that is simulated in world space:
// the skirt hangs from a verlet chain, sleeves, scarves, hair and capes are verlet ribbons. Faces are painted on a canvas.
// Model space: +Z is the way the figure faces, +X its left, origin at the waist, one unit = one metre of an ordinary person.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { M } from './kit.js';
import { ASSETS, aoMat } from './assets.js';
import { HERO, HeroRig, HPOSE, heroScarfMat } from './hero.js';

export const HS = 2.4;                      // the people of heaven are larger than life: world metres per model unit
const V3 = THREE.Vector3, YAX = new V3(0, 1, 0);
const S = o => new THREE.MeshStandardMaterial(o);
const _a = new V3(), _b = new V3(), _c = new V3(), _d = new V3(), _p = new V3(), _x = new V3(), _y = new V3(), _z = new V3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();

// ---------- textures ----------
const FAB = [0, 1, 2, 3].map(() => { const c = document.createElement('canvas'); c.width = c.height = 512; const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; });
{ const base = ['#bcd8c6', '#eab4b4', '#e6cf96', '#cdd9ee'];
  FAB.forEach((t, i) => { const g = t.image.getContext('2d'); g.fillStyle = base[i]; g.fillRect(0, 0, 512, 512); });
  new THREE.ImageLoader().load('./tex/t6_fabrics.jpg', img => { const w = img.width / 2, h = img.height / 2, m = w * 0.05;
    FAB.forEach((t, i) => { t.image.getContext('2d').drawImage(img, (i % 2) * w + m, (i >> 1) * h + m, w - 2 * m, h - 2 * m, 0, 0, 512, 512); t.needsUpdate = true; }); }); }
const cloth = (fab, color, o = {}) => S({ map: fab >= 0 ? FAB[fab] : null, color, roughness: 0.82, side: THREE.DoubleSide, ...o });
const sheer = color => S({ color, roughness: 0.6, side: THREE.DoubleSide, alphaHash: true, opacity: 0.90, emissive: color, emissiveIntensity: 0.12 });
const canvasTex = (w, h, draw, rep) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };

// the face, painted the gongbi way: flat pale skin, thin brows, long eyes, a small red mouth. The head part (models/build_people.py)
// maps u = 0.25 + bearing / 360 and v linearly with height; the painter's unit d is 1.42 degrees of bearing, so its eyes at +-16.2,
// 2.2 and its mouth at -19.2 land on the carved ones. Only the front of the head is painted (U0..U1, V0..V1); the rest clamps to skin.
const FU0 = 0.10, FU1 = 0.40, FV0 = 0.10, FV1 = 0.90;
function faceTex(o) {
  const t = canvasTex(768, 1024, (g, W, H) => {
    const px = W / ((FU1 - FU0) * 360) * 1.42, cx = W * (0.25 - FU0) / (FU1 - FU0), cy = H * (1 - (0.5 - FV0) / (FV1 - FV0)), X = d => cx + d * px, Y = d => cy - d * px;
    const glow = (x, y, r, rgb, a) => { const gr = g.createRadialGradient(X(x), Y(y), 0, X(x), Y(y), r * px); gr.addColorStop(0, `rgba(${rgb},${a})`); gr.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = gr; g.fillRect(X(x) - r * px, Y(y) - r * px, 2 * r * px, 2 * r * px); };
    g.fillStyle = o.skin; g.fillRect(0, 0, W, H);
    glow(0, 4, 36, '255,247,240', 0.32);
    if (o.wrinkle) { g.strokeStyle = 'rgba(150,100,80,0.30)'; g.lineWidth = 0.4 * px;
      for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(X(-15 + i * 2), Y(22 + i * 5)); g.quadraticCurveTo(X(0), Y(24.5 + i * 5), X(15 - i * 2), Y(22 + i * 5)); g.stroke(); } }
    for (const s of [-1, 1]) {
      glow(s * 22, -9, o.blushR ?? 14, '236,126,120', o.blush ?? 0.34);
      if (o.shadow) glow(s * 23.5, 6.5, 9, '212,86,84', o.shadow);
      // brow
      const b0 = (o.browIn ?? 11.2) - 1.8, bp = (o.browPeak ?? 15.6) - 1.8, b1 = (o.browOut ?? 11.4) - 1.8, bw = o.browW ?? 1.5, bx = o.browLen ?? 27.5;
      g.fillStyle = o.brow ?? '#34302c'; g.beginPath(); g.moveTo(X(s * 6.5), Y(b0)); g.quadraticCurveTo(X(s * 16), Y(bp), X(s * bx), Y(b1)); g.quadraticCurveTo(X(s * 16), Y(bp - bw * 1.2), X(s * 6.8), Y(b0 - bw)); g.closePath(); g.fill();
      // eye
      const ex = s * 16.2, ey = 2.2, hw = o.eyeW ?? 7.4, up = o.eyeUp ?? 2.7, lo = o.eyeLo ?? 1.5, tilt = o.tilt ?? 1.5;
      const inX = X(ex - s * hw), inY = Y(ey - 0.5), outX = X(ex + s * hw), outY = Y(ey + tilt), tcx = X(ex - s * 0.8), tcy = Y(ey + up * 1.9), bcx = X(ex + s * 0.8), bcy = Y(ey - lo * 1.9);
      g.save(); g.beginPath(); g.moveTo(inX, inY); g.quadraticCurveTo(tcx, tcy, outX, outY); g.quadraticCurveTo(bcx, bcy, inX, inY); g.closePath(); g.fillStyle = '#fbf8f4'; g.fill(); g.clip();
      const ir = o.iris ?? 2.7, gr = g.createRadialGradient(X(ex), Y(ey + 0.5), 0, X(ex), Y(ey + 0.5), ir * px); gr.addColorStop(0, '#120b08'); gr.addColorStop(0.45, '#27160f'); gr.addColorStop(1, o.irisCol ?? '#4c3122');
      g.fillStyle = gr; g.beginPath(); g.arc(X(ex), Y(ey + 0.5), ir * px, 0, 7); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.92)'; g.beginPath(); g.arc(X(ex + 0.9), Y(ey + 1.4), 0.62 * px, 0, 7); g.fill();
      g.fillStyle = 'rgba(40,20,20,0.16)'; g.fillRect(X(ex) - 12 * px, Y(ey + up * 2), 24 * px, up * 0.9 * px);
      g.restore();
      g.strokeStyle = o.lash ?? '#1c1512'; g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = (o.lashW ?? 1.0) * px; g.beginPath(); g.moveTo(inX, inY); g.quadraticCurveTo(tcx, tcy, outX, outY);
      if (o.flick) g.quadraticCurveTo(X(ex + s * (hw + 1.6)), Y(ey + tilt + 0.5), X(ex + s * (hw + 3.0)), Y(ey + tilt + 1.6)); g.stroke();
      g.lineWidth = 0.35 * px; g.strokeStyle = 'rgba(60,35,30,0.45)'; g.beginPath(); g.moveTo(inX, inY); g.quadraticCurveTo(bcx, bcy, outX, outY); g.stroke();
      if (o.lid) { g.lineWidth = 0.3 * px; g.strokeStyle = 'rgba(120,70,60,0.45)'; g.beginPath(); g.moveTo(X(ex - s * (hw - 1.5)), Y(ey + 1.7)); g.quadraticCurveTo(X(ex), Y(ey + up * 1.9 + 1.6), X(ex + s * (hw - 0.5)), Y(ey + tilt + 1.6)); g.stroke(); }
      if (o.crow) { g.strokeStyle = 'rgba(150,100,80,0.35)'; g.lineWidth = 0.35 * px; for (let i = -1; i <= 1; i++) { g.beginPath(); g.moveTo(X(ex + s * (hw + 1.5)), Y(ey + 1)); g.lineTo(X(ex + s * (hw + 5.5)), Y(ey + 1 + i * 2.2)); g.stroke(); } }
      g.fillStyle = 'rgba(140,84,74,0.40)'; g.beginPath(); g.ellipse(X(s * 2.4), Y(-9.9), 0.9 * px, 0.5 * px, 0, 0, 7); g.fill();
      if (o.moustache) { g.fillStyle = o.hair; g.beginPath(); g.moveTo(X(s * 0.5), Y(-14.4)); g.quadraticCurveTo(X(s * 6), Y(-13.8), X(s * (9.5 + (o.mLen ?? 0))), Y(-20 - (o.mDrop ?? 0))); g.quadraticCurveTo(X(s * 5), Y(-17.2), X(s * 0.5), Y(-16.8)); g.closePath(); g.fill(); }
    }
    g.strokeStyle = 'rgba(160,104,90,0.35)'; g.lineWidth = 0.4 * px; g.beginPath(); g.arc(X(0), Y(-7.6), 2.2 * px, 0.25 * Math.PI, 0.75 * Math.PI); g.stroke();
    if (o.beard) { g.fillStyle = o.hair; g.beginPath(); g.moveTo(X(-31), Y(-4)); g.quadraticCurveTo(X(-26), Y(-34), X(0), Y(-44)); g.quadraticCurveTo(X(26), Y(-34), X(31), Y(-4)); g.quadraticCurveTo(X(21), Y(-24), X(7), Y(-25.5)); g.quadraticCurveTo(X(0), Y(-23), X(-7), Y(-25.5)); g.quadraticCurveTo(X(-21), Y(-24), X(-31), Y(-4)); g.closePath(); g.fill(); }
    if (o.goatee) { g.fillStyle = o.hair; g.beginPath(); g.moveTo(X(-3.4), Y(-24)); g.quadraticCurveTo(X(0), Y(-22.6), X(3.4), Y(-24)); g.quadraticCurveTo(X(2.4), Y(-34), X(0), Y(-42)); g.quadraticCurveTo(X(-2.4), Y(-34), X(-3.4), Y(-24)); g.closePath(); g.fill(); }
    // mouth
    const ly = -19.2, lw = o.lipW ?? 5.8;
    g.fillStyle = o.lip ?? '#c23a32'; g.beginPath(); g.moveTo(X(-lw), Y(ly)); g.quadraticCurveTo(X(-lw * 0.45), Y(ly + 2.2), X(-0.9), Y(ly + 1.5)); g.quadraticCurveTo(X(0), Y(ly + 0.9), X(0.9), Y(ly + 1.5)); g.quadraticCurveTo(X(lw * 0.45), Y(ly + 2.2), X(lw), Y(ly)); g.quadraticCurveTo(X(0), Y(ly - 0.9), X(-lw), Y(ly)); g.closePath(); g.fill();
    g.fillStyle = o.lip2 ?? '#d2463c'; g.beginPath(); g.moveTo(X(-lw * 0.86), Y(ly - 0.2)); g.quadraticCurveTo(X(0), Y(ly - 5.0), X(lw * 0.86), Y(ly - 0.2)); g.quadraticCurveTo(X(0), Y(ly - 1.1), X(-lw * 0.86), Y(ly - 0.2)); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(110,30,30,0.7)'; g.lineWidth = 0.32 * px; g.beginPath(); g.moveTo(X(-lw - 0.9), Y(ly + 0.8)); g.quadraticCurveTo(X(0), Y(ly - 1.4), X(lw + 0.9), Y(ly + 0.8)); g.stroke();
    glow(0.6, ly - 2.3, 1.7, '255,236,230', 0.5);
    if (o.mark === 'plum') { g.fillStyle = '#c4302a'; for (let i = 0; i < 5; i++) { const a = i * 1.2566 + 1.5708; g.beginPath(); g.arc(X(Math.cos(a) * 1.55), Y(21 + Math.sin(a) * 1.55), 1.0 * px, 0, 7); g.fill(); } g.fillStyle = '#e8c56a'; g.beginPath(); g.arc(X(0), Y(21), 0.55 * px, 0, 7); g.fill(); }
    else if (o.mark === 'drop') { g.fillStyle = '#c4302a'; g.beginPath(); g.moveTo(X(0), Y(24.5)); g.quadraticCurveTo(X(2.0), Y(20.5), X(0), Y(18.6)); g.quadraticCurveTo(X(-2.0), Y(20.5), X(0), Y(24.5)); g.fill(); }
    else if (o.mark === 'dot') { g.fillStyle = '#c4302a'; g.beginPath(); g.arc(X(0), Y(15), 1.3 * px, 0, 7); g.fill(); }
    else if (o.mark === 'leaf') { g.fillStyle = '#c4302a'; for (const s of [-1, 0, 1]) { g.beginPath(); g.ellipse(X(s * 1.9), Y(21 + Math.abs(s) * -0.6), 0.8 * px, 1.9 * px, s * 0.5, 0, 7); g.fill(); } }
  });
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.repeat.set(1 / (FU1 - FU0), 1 / (FV1 - FV0)); t.offset.set(-FU0 / (FU1 - FU0), -FV0 / (FV1 - FV0)); return t;
}
// the upper garment: a V collar showing the neck, with a trim band
function torsoTex(top, trim, skin, o = {}) {
  return canvasTex(256, 256, (g, W, H) => { const U = u => u * W, Vv = v => (1 - v) * H, deep = o.deep ?? 0.60;
    g.fillStyle = top; g.fillRect(0, 0, W, H);
    if (o.scales) { g.strokeStyle = 'rgba(70,45,10,0.55)'; g.lineWidth = 1.4; for (let r = 0; r < 22; r++) for (let c = 0; c < 26; c++) { g.beginPath(); g.arc(c * 10 + (r % 2) * 5, r * 9 + 30, 5.4, 0.1, Math.PI - 0.1); g.stroke(); } }
    g.fillStyle = skin; g.fillRect(0, 0, W, H * 0.12);
    g.beginPath(); g.moveTo(U(0.5 - 0.10), Vv(0.89)); g.lineTo(U(0.5 + 0.10), Vv(0.89)); g.lineTo(U(0.5), Vv(deep)); g.closePath(); g.fillStyle = o.inner ?? skin; g.fill();
    g.strokeStyle = trim; g.lineWidth = 9; g.lineCap = 'butt'; g.beginPath(); g.moveTo(U(0.5 - 0.115), Vv(0.915)); g.lineTo(U(0.5 + 0.012), Vv(deep - 0.03)); g.moveTo(U(0.5 + 0.115), Vv(0.915)); g.lineTo(U(0.5 - 0.035), Vv(deep + 0.085)); g.stroke();
    g.fillStyle = trim; g.fillRect(0, Vv(0.925), W * 0.36, 7); g.fillRect(W * 0.64, Vv(0.925), W * 0.36, 7); });
}

// ---------- geometry ----------
function lathe(pr, seg = 20, zs = 1) {      // profile [radius, y] from the bottom up; the front (+Z) is at u = 0.5
  const pos = [], uv = [], idx = [], n = pr.length, y0 = pr[0][1], y1 = pr[n - 1][1];
  for (let i = 0; i < n; i++) for (let j = 0; j <= seg; j++) { const a = (j / seg - 0.5) * Math.PI * 2; pos.push(Math.sin(a) * pr[i][0], pr[i][1], Math.cos(a) * pr[i][0] * zs); uv.push(j / seg, (pr[i][1] - y0) / (y1 - y0)); }
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < seg; j++) { const a = i * (seg + 1) + j, b = a + seg + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const nor = g.attributes.normal; for (let i = 0; i < n; i++) { const a = i * (seg + 1), b = a + seg; _a.set(nor.getX(a) + nor.getX(b), nor.getY(a) + nor.getY(b), nor.getZ(a) + nor.getZ(b)).normalize(); nor.setXYZ(a, _a.x, _a.y, _a.z); nor.setXYZ(b, _a.x, _a.y, _a.z); }
  return g;
}
const limb = (r0, r1, len, rad = 10, open = true) => new THREE.CylinderGeometry(r1, r0, len, rad, 1, open).translate(0, len / 2, 0);   // along +Y from the origin
const ball = (r, sx = 1, sy = 1, sz = 1, x = 0, y = 0, z = 0, w = 14, h = 10) => new THREE.SphereGeometry(r, w, h).scale(sx, sy, sz).translate(x, y, z);
const merge = list => mergeGeometries(list.map(g => { const n = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') n.deleteAttribute(k); return n; }));
const rot = (g, x = 0, y = 0, z = 0) => g.applyMatrix4(_m.makeRotationFromEuler(new THREE.Euler(x, y, z, 'YXZ')));

// a hand: +Y along the fingers, +Z out of the palm; the thumb is on -X for a left hand
function handProc(left, curl) {      // stand-in until the modelled hands are loaded
  const ts = left ? -1 : 1, parts = [ball(1, 0.036, 0.043, 0.0125, 0, 0.040, 0, 12, 8)];
  const lens = [0.062, 0.070, 0.064, 0.050], c1 = curl ? [1.0, 1.05, 1.1, 1.15] : [0.14, 0.40, 0.48, 0.10], c2 = curl ? [0.95, 0.95, 0.95, 0.9] : [0.22, 0.42, 0.45, 0.16];
  for (let i = 0; i < 4; i++) { const L1 = lens[i] * 0.55, L2 = lens[i] * 0.45, bx = ts * (0.0225 - i * 0.0150), by = 0.076 - (i === 3 ? 0.006 : 0) - (i === 0 ? 0.002 : 0), fan = ts * (0.10 - i * 0.07);
    const m1 = new THREE.Matrix4().makeTranslation(bx, by, 0).multiply(new THREE.Matrix4().makeRotationZ(-fan)).multiply(new THREE.Matrix4().makeRotationX(c1[i]));
    const m2 = m1.clone().multiply(new THREE.Matrix4().makeTranslation(0, L1, 0)).multiply(new THREE.Matrix4().makeRotationX(c2[i]));
    parts.push(limb(0.0082, 0.0074, L1, 8).applyMatrix4(m1), ball(0.0078, 1, 1, 1, 0, 0, 0, 8, 6).applyMatrix4(m2), limb(0.0074, 0.0058, L2, 8).applyMatrix4(m2), ball(0.0058, 1, 1, 1, 0, L2, 0, 8, 6).applyMatrix4(m2)); }
  const t1 = new THREE.Matrix4().makeTranslation(ts * 0.030, 0.026, 0.004).multiply(new THREE.Matrix4().makeRotationZ(-ts * (curl ? 0.55 : 0.80))).multiply(new THREE.Matrix4().makeRotationX(curl ? 0.75 : 0.30));
  const t2 = t1.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.030, 0)).multiply(new THREE.Matrix4().makeRotationX(curl ? 0.6 : 0.2)).multiply(new THREE.Matrix4().makeRotationZ(ts * 0.25));
  parts.push(limb(0.0105, 0.0088, 0.030, 8).applyMatrix4(t1), ball(0.0090, 1, 1, 1, 0, 0, 0, 8, 6).applyMatrix4(t2), limb(0.0088, 0.0068, 0.026, 8).applyMatrix4(t2), ball(0.0068, 1, 1, 1, 0, 0.026, 0, 8, 6).applyMatrix4(t2));
  parts.push(limb(0.021, 0.027, 0.03, 10).scale(1, 1, 0.62).translate(0, -0.012, 0));     // wrist
  return merge(parts);
}

// ---------- parts modelled in Blender (models/build_people.py) ----------
const PART = n => ASSETS['p_' + n]?.parts ?? [];
// a rigid part: one mesh per material, each dressed from mats by the material's name
function part(n, mats, parent) { const g = new THREE.Group(); for (const p of PART(n)) g.add(new THREE.Mesh(p.geo, mats[p.name] ?? mats.skin)); parent.add(g); return g; }
function handGeo(n) { return PART('hand_' + n)[0]?.geo ?? handProc(n[0] === 'l', n[1] === '1'); }
function scalesTex(col) { return canvasTex(256, 256, (g, W, H) => { g.fillStyle = col; g.fillRect(0, 0, W, H); g.strokeStyle = 'rgba(70,45,10,0.55)'; g.lineWidth = 1.4;
  for (let r = 0; r < 30; r++) for (let c = 0; c < 26; c++) { g.beginPath(); g.arc(c * 10 + (r % 2) * 5, r * 9, 5.4, 0.1, Math.PI - 0.1); g.stroke(); } }, true); }
// the materials the parts are cut into, in one figure's colours; occlusion is baked into the parts' vertex colours
function dress(s, skin, face = true) {
  const A = (o, ao = 0.6) => aoMat({ roughness: 0.8, ...o }, ao), fab = s.fab ?? -1, pale = c => new THREE.Color(c).lerp(new THREE.Color(0xffffff), 0.45);
  return {
    face: face ? A({ map: faceTex({ skin, ...s.face }), roughness: 0.58 }, 0.5) : null, skin: A({ color: skin, roughness: 0.6 }, 0.5),
    hair: A({ color: 0x15120f, roughness: 0.42 }, 0.7), white: A({ color: 0xf2f0ea, roughness: 0.9 }), black: A({ color: 0x17171b, roughness: 0.55 }),
    gold: A({ color: 0xdcb45c, metalness: 1, roughness: 0.32 }, 0.5), pearl: A({ color: 0xf6f1e8, roughness: 0.25 }, 0.4), jade: A({ color: 0x9ccfb2, roughness: 0.22, emissive: 0x1c3a2b, emissiveIntensity: 0.5 }, 0.4),
    flower: A({ color: s.flower ?? 0xf0a8b8, roughness: 0.75 }, 0.5), red: A({ color: 0xb32a22, roughness: 0.85 }, 0.5), helm: A({ color: 0xcfa24a, metalness: 1, roughness: 0.36 }, 0.5),
    top: s.armour ? A({ map: scalesTex(s.top), metalness: 0.75, roughness: 0.45 }, 0.5) : A({ map: fab >= 0 ? FAB[fab] : null, color: s.top, roughness: 0.82 }),
    trim: A({ color: s.trim ?? '#8a8a8a', roughness: 0.7 }, 0.5), band: A({ map: fab >= 0 ? FAB[fab] : null, color: s.band ?? s.trim, roughness: 0.6 }, 0.5),
    inner: A({ color: s.torso?.inner ?? '#f4f2ee' }), belt: A({ color: s.belt ?? 0x6d5a3a, roughness: 0.5, metalness: s.armour ? 0.6 : 0 }, 0.5),
    sleeve: A({ color: s.sleeve ?? s.top, roughness: 0.82, side: THREE.DoubleSide }), lining: A({ color: pale(s.sleeve ?? s.top) }),
  };
}

// ---------- cloth ----------
// a ribbon: a chain of points that follows its anchor through still air
export class Strip {
  constructor(n, seg, w0, w1, mat, o = {}) {
    this.n = n; this.seg = seg; this.w0 = w0; this.w1 = w1; this.grav = o.grav ?? 4; this.drag = o.drag ?? 3.2; this.flut = o.flut ?? 1; this.twist = o.twist ?? 0; this.ph = o.ph ?? 0; this.stiff = o.stiff ?? 0;
    this.p = []; this.q = []; for (let i = 0; i < n; i++) { this.p.push(new V3()); this.q.push(new V3()); }
    const g = new THREE.BufferGeometry(), uv = [], idx = [];
    for (let i = 0; i < n; i++) { const v = i / (n - 1) * (o.vRep ?? 1); uv.push(0, v, o.uRep ?? 1, v); if (i < n - 1) idx.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2); }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 6), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.fresh = true;
  }
  step(dt, time, anchor, dir, wAxis, guard=null, radius=0) {
    const p = this.p, q = this.q, n = this.n, seg = this.seg;
    if (this.fresh || anchor.distanceToSquared(p[0]) > 2500) { for (let i = 0; i < n; i++) { p[i].copy(anchor).addScaledVector(dir, seg * i); q[i].copy(p[i]); } this.fresh = false; }
    const calm = 1 - Math.min(1, anchor.distanceTo(p[0]) / Math.max(dt, 1e-3) / 6);      // in still air a ribbon hangs; it only flutters when carried along
    p[0].copy(anchor); const k = Math.exp(-dt * this.drag), h2 = dt * dt, fl = this.flut * h2 * (1 - 0.8 * calm), gr = this.grav + 6 * calm;
    for (let i = 1; i < n; i++) { const a = p[i], b = q[i], s = i / n, vx = (a.x - b.x) * k, vy = (a.y - b.y) * k, vz = (a.z - b.z) * k; b.copy(a);
      a.x += vx + Math.sin(time * 3.1 + i * 0.9 + this.ph) * fl * s * 30; a.y += vy - gr * h2 + Math.cos(time * 2.3 + i * 1.3 + this.ph * 1.7) * fl * s * 22; a.z += vz + Math.sin(time * 2.7 + i * 1.1 + this.ph * 0.6) * fl * s * 30; }
    if (this.stiff) for (let i = 1; i < n; i++) { _a.copy(anchor).addScaledVector(dir, seg * i); p[i].lerp(_a, Math.min(1, this.stiff * dt / i)); }
    for (let i = 1; i < n; i++) { _a.subVectors(p[i], p[i - 1]); const l = _a.length() || 1e-4; p[i].copy(p[i - 1]).addScaledVector(_a, seg / l); }
    // Project the left stole out of the clasp. Transfer the displacement
    // to Verlet history too; otherwise the collision creates a whip.
    if(guard&&radius>.01)for(let i=1;i<n;i++){
      const a=p[i],b=p[i-1];
      _c.copy(a);
      _a.subVectors(a,b).normalize();
      a.copy(b).addScaledVector(_a,seg);
      const r=radius+.54*this.w1,ds=a.distanceToSquared(guard);
      if(ds<r*r){
        _b.subVectors(guard,b);
        const d=Math.max(1.e-6,_b.length());
        _b.multiplyScalar(1/d);
        const c=THREE.MathUtils.clamp((d*d+seg*seg-r*r)/(2*d*seg),-1,1);
        _a.addScaledVector(_b,-_b.dot(_a));
        if(_a.lengthSq()<.00001)_a.crossVectors(_b,wAxis);
        _a.normalize();
        a.copy(b).addScaledVector(_b,c*seg).addScaledVector(_a,Math.sqrt(1-c*c)*seg);
      }
      q[i].add(_c.subVectors(a,_c));
    }
    this.write(time, wAxis);
  }
  curve(A, C, B, time, wAxis) {              // no simulation: lay the ribbon along a bezier (the scarf across the back)
    const n = this.n; for (let i = 0; i < n; i++) { const t = i / (n - 1), u = 1 - t; this.p[i].set(0, 0, 0).addScaledVector(A, u * u).addScaledVector(C, 2 * u * t).addScaledVector(B, t * t); }
    this.write(time, wAxis);
  }
  write(time, wAxis) {
    const p = this.p, n = this.n, pos = this.mesh.geometry.attributes.position, nor = this.mesh.geometry.attributes.normal;
    for (let i = 0; i < n; i++) { const s = i / (n - 1);
      _a.subVectors(p[Math.min(n - 1, i + 1)], p[Math.max(0, i - 1)]).normalize();
      _b.copy(wAxis).addScaledVector(_a, -wAxis.dot(_a)); if (_b.lengthSq() < 1e-5) _b.set(1, 0, 0); _b.normalize();
      if (this.twist) { const an = this.twist * s * (0.6 + Math.sin(time * 1.3 + i * 0.5 + this.ph)); _c.crossVectors(_a, _b); _b.multiplyScalar(Math.cos(an)).addScaledVector(_c, Math.sin(an)); }
      const hw = (this.w0 + (this.w1 - this.w0) * s) * 0.5; _c.crossVectors(_b, _a);
      pos.setXYZ(2 * i, p[i].x - _b.x * hw, p[i].y - _b.y * hw, p[i].z - _b.z * hw); pos.setXYZ(2 * i + 1, p[i].x + _b.x * hw, p[i].y + _b.y * hw, p[i].z + _b.z * hw);
      nor.setXYZ(2 * i, _c.x, _c.y, _c.z); nor.setXYZ(2 * i + 1, _c.x, _c.y, _c.z); }
    pos.needsUpdate = true; nor.needsUpdate = true;
  }
}
// a skirt or robe: a few rings fixed to the body, the rest strung on a chain that trails behind
class Skirt {
  constructor(rows0, K, seg, r0, r1, mat, o = {}) {
    this.rows0 = rows0; this.K = K; this.seg = seg; this.r0 = r0; this.r1 = r1; this.N = o.N ?? 20; this.pleat = o.pleat ?? 0.07; this.pleats = o.pleats ?? 10; this.flut = o.flut ?? 0.10; this.grav = o.grav ?? 5; this.ph = o.ph ?? 0;
    this.p = []; this.q = []; for (let i = 0; i <= K; i++) { this.p.push(new V3()); this.q.push(new V3()); }
    const N = this.N, R = this.R = rows0.length + K, uv = [], idx = [];
    for (let i = 0; i < R; i++) for (let j = 0; j <= N; j++) uv.push(j / N * (o.uRep ?? 3), i / (R - 1) * (o.vRep ?? 2));
    for (let i = 0; i < R - 1; i++) for (let j = 0; j < N; j++) { const a = i * (N + 1) + j, b = a + N + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(R * (N + 1) * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(R * (N + 1) * 3), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.fresh = true;
  }
  step(dt, time, body, k, fly = 0) {
    const e = body.matrixWorld.elements, p = this.p, q = this.q, K = this.K, seg = this.seg, r0 = this.rows0, n0 = r0.length;
    _x.set(e[0], e[1], e[2]).normalize(); _y.set(e[4], e[5], e[6]).normalize(); _z.set(e[8], e[9], e[10]).normalize();
    const anchor = _p.set(0, r0[n0 - 1][0], 0).applyMatrix4(body.matrixWorld);
    if (this.fresh || anchor.distanceToSquared(p[0]) > 2500) { for (let i = 0; i <= K; i++) { p[i].copy(anchor).addScaledVector(_y, -seg * i); q[i].copy(p[i]); } this.fresh = false; }
    const sway = Math.min(1, anchor.distanceTo(p[0]) / Math.max(dt, 1e-3) / 16) * 34 * dt * dt;
    p[0].copy(anchor); const kd = Math.exp(-dt * 3.0), h2 = dt * dt;
    for (let i = 1; i <= K; i++) { const a = p[i], b = q[i], vx = (a.x - b.x) * kd, vy = (a.y - b.y) * kd, vz = (a.z - b.z) * kd, sw = Math.sin(time * 2.6 - i * 0.8 + this.ph) * sway * i / K, sv = Math.cos(time * 2.1 - i * 0.7 + this.ph) * sway * 0.6 * i / K; b.copy(a);
      a.x += vx + _x.x * sw + _z.x * sv; a.y += vy - this.grav * h2 + _x.y * sw + _z.y * sv; a.z += vz + _x.z * sw + _z.z * sv;
      _a.copy(anchor).addScaledVector(_y, -seg * i); a.lerp(_a, Math.min(1, dt * 9 / (i * i))); }
    for (let i = 1; i <= K; i++) { _a.subVectors(p[i], p[i - 1]); const l = _a.length() || 1e-4; p[i].copy(p[i - 1]).addScaledVector(_a, seg / l); }
    const N = this.N, pos = this.mesh.geometry.attributes.position, nor = this.mesh.geometry.attributes.normal; let v = 0;
    for (let i = 0; i < this.R; i++) {
      let rx, rz, s = i / (this.R - 1), fo = 0;
      if (i < n0) { _a.set(0, r0[i][0], 0).applyMatrix4(body.matrixWorld); _b.copy(_x); _c.copy(_z); rx = r0[i][1] * k; rz = r0[i][2] * k; }
      else { const c = i - n0 + 1, t = Math.pow(c / K, 0.85); _a.copy(p[c]); _d.subVectors(p[Math.min(K, c + 1)], p[c - 1]).normalize();
        _b.copy(_x).addScaledVector(_d, -_x.dot(_d)).normalize(); _c.crossVectors(_d, _b); rx = this.r0[0] + (this.r1[0] * (1 - 0.30 * fly) - this.r0[0]) * t; rz = this.r0[1] + (this.r1[1] * (1 - 0.50 * fly) - this.r0[1]) * t; fo = (c / K) * (c / K) * this.flut; }
      for (let j = 0; j <= N; j++, v++) { const an = (j / N - 0.5) * Math.PI * 2, sx = Math.sin(an), cz = Math.cos(an), pl = 1 + this.pleat * s * Math.cos(an * this.pleats) + fo * Math.sin(an * 2 + time * 3.4 + this.ph + i * 0.7);
        pos.setXYZ(v, _a.x + (_b.x * sx * rx + _c.x * cz * rz) * pl, _a.y + (_b.y * sx * rx + _c.y * cz * rz) * pl, _a.z + (_b.z * sx * rx + _c.z * cz * rz) * pl);
        const nx = _b.x * sx * rz + _c.x * cz * rx, ny = _b.y * sx * rz + _c.y * cz * rx, nz = _b.z * sx * rz + _c.z * cz * rx, nl = 1 / (Math.hypot(nx, ny, nz) || 1); nor.setXYZ(v, nx * nl, ny * nl, nz * nl); } }
    pos.needsUpdate = true; nor.needsUpdate = true;
  }
}

function ik2(Sh, T, a, b, pole, E, H) {      // two-bone reach from shoulder Sh to target T; elbow E bends toward the pole
  _d.subVectors(T, Sh); let L = _d.length(); const reach = a + b - 1e-3; if (L > reach) L = reach; if (L < Math.abs(a - b) + 0.02) L = Math.abs(a - b) + 0.02; _d.normalize();
  const ca = (a * a + L * L - b * b) / (2 * a * L), sa = Math.sqrt(Math.max(0, 1 - ca * ca));
  _p.copy(pole).addScaledVector(_d, -pole.dot(_d)); if (_p.lengthSq() < 1e-6) _p.set(0, 0, -1); _p.normalize();
  E.copy(Sh).addScaledVector(_d, a * ca).addScaledVector(_p, a * sa); H.copy(Sh).addScaledVector(_d, L);
}
function place(mesh, A, B) { _d.subVectors(B, A); const l = _d.length() || 1e-4; mesh.position.copy(A); mesh.quaternion.setFromUnitVectors(YAX, _d.multiplyScalar(1 / l)); mesh.scale.set(1, l / mesh.userData.len, 1); }
// a forearm sleeve: like place, but rolled so its bag (the part's +Z) hangs toward dn, which is down in the parent's space
const DN = new V3(0, -1, -0.3).normalize();
function hang(mesh, A, B, dn = DN) { _d.subVectors(B, A); const l = _d.length() || 1e-4; _y.copy(_d).multiplyScalar(1 / l); _z.copy(dn).addScaledVector(_y, -dn.dot(_y)); if (_z.lengthSq() < 1e-4) _z.set(0, 0, -1).addScaledVector(_y, _y.z); _z.normalize(); _x.crossVectors(_y, _z);
  mesh.quaternion.setFromRotationMatrix(_m.makeBasis(_x, _y, _z)); mesh.position.copy(A); mesh.scale.set(1, l / mesh.userData.len, 1); }
function aim(mesh, A, B, palm) { _y.subVectors(B, A).normalize(); _z.copy(palm).addScaledVector(_y, -palm.dot(_y)); if (_z.lengthSq() < 1e-6) _z.set(0, 0, 1); _z.normalize(); _x.crossVectors(_y, _z); mesh.quaternion.setFromRotationMatrix(_m.makeBasis(_x, _y, _z)); mesh.position.copy(B); }

const UA = 0.27, FA = 0.25, HANDLEN = 0.075;
const HAIR = S({ color: 0x15120f, roughness: 0.42 }), GOLD = S({ color: 0xdcb45c, metalness: 1, roughness: 0.32 }), SKINM = c => S({ color: c, roughness: 0.6 });
// arm poses: wrist targets [left, right] in body space; "fly" is the stretched-out pose of a body lying on the wind
export const POSE = {
  // the player: standing on a mount with hands behind the back, balancing on the wheels, or lying on the wind with one arm forward
  rider: { idle: [[0.05, -0.03, -0.15], [-0.05, -0.02, -0.15]], fly: [[0.05, -0.03, -0.15], [-0.05, -0.02, -0.15]], greet: [[0.03, 0.26, 0.25], [-0.03, 0.25, 0.26]] },
  wheels: { idle: [[0.27, 0.0, 0.10], [-0.27, 0.02, 0.08]], fly: [[0.27, 0.0, 0.10], [-0.27, 0.02, 0.08]], greet: [[0.03, 0.26, 0.25], [-0.03, 0.25, 0.26]] },
  flyer: { idle: [[0.05, -0.03, -0.15], [-0.05, -0.02, -0.15]], fly: [[0.34, 0.06, -0.06], [-0.10, 0.80, 0.12]], greet: [[0.03, 0.26, 0.25], [-0.03, 0.25, 0.26]] },
  fairy: { idle: [[0.10, 0.03, 0.21], [-0.11, 0.06, 0.21]], fly: [[0.43, 0.06, -0.06], [-0.11, 0.84, 0.10]], greet: [[-0.03, 0.07, 0.22], [-0.10, 0.05, 0.20]] },
  dancer: { idle: [[0.36, 0.30, 0.16], [-0.34, 0.52, 0.10]], fly: [[0.46, 0.30, -0.02], [-0.20, 0.82, 0.08]], greet: [[-0.03, 0.07, 0.22], [-0.10, 0.05, 0.20]] },
  elder: { idle: [[0.07, 0.10, 0.22], [-0.30, 0.20, 0.17]], fly: [[0.07, 0.10, 0.22], [-0.30, 0.20, 0.17]], greet: [[0.02, 0.27, 0.185], [-0.30, 0.20, 0.17]] },
  general: { idle: [[0.20, 0.03, 0.14], [-0.33, 0.16, 0.12]], fly: [[0.20, 0.03, 0.14], [-0.33, 0.16, 0.12]], greet: [[-0.04, 0.26, 0.20], [-0.33, 0.16, 0.12]] },
  child: { idle: [[0.11, 0.10, 0.25], [-0.11, 0.10, 0.25]], fly: [[0.11, 0.10, 0.25], [-0.11, 0.10, 0.25]], greet: [[0.11, 0.24, 0.30], [-0.11, 0.24, 0.30]] },
  scholar: { idle: [[0.05, 0.04, 0.20], [-0.10, 0.20, 0.24]], fly: [[0.05, 0.04, 0.20], [-0.10, 0.20, 0.24]], greet: [[0.03, 0.26, 0.25], [-0.03, 0.25, 0.26]] },
  sword: { idle: [[0.05, -0.03, -0.15], [-0.05, -0.02, -0.15]], fly: [[0.05, -0.03, -0.15], [-0.05, -0.02, -0.15]], greet: [[0.03, 0.26, 0.25], [-0.03, 0.25, 0.26]] },
};

// what a figure rides, in its model space (feet at about y -1): a small cloud or a flying sword; null makes an empty group
export function makeMount(type, seed = 1) {
  const mt = new THREE.Group(), s = { seed }, add = (geo, mat, parent) => { const m = new THREE.Mesh(geo, mat); parent.add(m); return m; };
  if (type === 'cloud') { const g = [], rr = (i, j) => { const v = Math.sin(i * 12.9898 + j * 78.233 + (s.seed || 1)) * 43758.5453; return v - Math.floor(v); };
      for (let i = 0; i < 11; i++) { const a = i * 0.62, r = i < 4 ? 0.14 : 0.36 + rr(i, 1) * 0.16; g.push(ball(0.20 + rr(i, 2) * 0.14, 1, 0.62, 1, Math.cos(a) * r, -1.06 + rr(i, 3) * 0.05 - (i < 4 ? 0 : 0.05), Math.sin(a) * r * 0.85, 12, 9)); }
      add(merge(g), M.cloud, mt); }
    else if (type === 'sword') { const bl = S({ color: 0xdff2ff, emissive: 0x8fd0ff, emissiveIntensity: 1.6, metalness: 0.6, roughness: 0.2 }); const sh = new THREE.Shape(); sh.moveTo(-0.055, -0.75); sh.lineTo(0.055, -0.75); sh.lineTo(0.05, 0.62); sh.lineTo(0, 0.95); sh.lineTo(-0.05, 0.62); sh.closePath();
      add(new THREE.ExtrudeGeometry(sh, { depth: 0.014, bevelEnabled: false }).rotateX(1.5708).translate(0, -1.03, 0), bl, mt); add(new THREE.BoxGeometry(0.2, 0.03, 0.035).translate(0, -1.04, -0.75), GOLD, mt); add(new THREE.CylinderGeometry(0.016, 0.016, 0.22, 8).rotateX(1.5708).translate(0, -1.04, -0.87), S({ color: 0x1b1e26, roughness: 0.6 }), mt); }
  return mt;
}

export class Figure {
  constructor(spec) {
    const s = this.spec = spec, k = this.k = HS * (s.scale || 1), kind = s.kind, fairy = kind === 'fairy', hero = !!HERO.protos[kind];
    this.root = new THREE.Group(); this.root.scale.setScalar(k); this.body = new THREE.Group(); this.body.rotation.order = 'ZXY'; this.root.add(this.body);
    this.cloth = new THREE.Group(); this.pos = this.root.position; this.heading = 0; this.lean = 0; this.roll = 0; this.ph = (s.seed || 1) * 2.399;
    this.fly = 0; this.greet = 0; this.hold = 0; this.bow = 0; this.holdPoint = new V3(); this.look = null; this.headYaw = 0; this.headPitch = 0;
    this.headYawV = 0; this.headPitchV = 0; this.lookW = 1; this.lookSide = 0;     // head spring; how much the look target counts, and which shoulder to look back over
    this.pose = hero && fairy ? HPOSE[s.pose || 'fairy'] : POSE[s.pose || kind]; this.ua = UA; this.fa = FA; this.tL = new V3(), this.tR = new V3(); this.strips = [];
    const skin = s.skin || '#ecd0bd', skinM = hero ? null : SKINM(skin), sleeveM = hero ? null : cloth(-1, s.sleeve || s.top), mats = this.mats = hero ? null : dress(s, skin);
    const add = (geo, mat, parent = this.body) => { const m = new THREE.Mesh(geo, mat); m.receiveShadow = false; parent.add(m); return m; };
    // torso and neck: rigid parts modelled in Blender, dressed in this figure's colours
    const W = s.broad || 1;
    if (!hero) part(fairy || s.high ? 'torso_f' : 'torso_m', mats, this.body).scale.set(W, 1, W);
    // head
    const head = this.head = new THREE.Group(); head.position.set(0, 0.44, 0); head.rotation.order = 'XYZ'; this.body.add(head); head.scale.setScalar(s.headScale || 1);
    if (!hero) part({ fairy: 'head_f', elder: 'head_e', child: 'head_c' }[kind] || 'head_m', mats, head); if (!hero) part('hair_' + s.hair, mats, head);
    // arms
    this.sh = [new V3(0.168 * W, 0.35, 0), new V3(-0.168 * W, 0.35, 0)]; this.el = [new V3(), new V3()]; this.wr = [new V3(), new V3()]; this.arm = [];
    const thick = s.thick || 1;
    if (hero) for (let i = 0; i < 2; i++) { const up = new THREE.Group(), fo = new THREE.Group(), h0 = new THREE.Group(), h1 = new THREE.Group(); up.userData.len = UA; fo.userData.len = FA; this.body.add(up, fo, h0, h1); h1.visible = false; this.arm.push({ up, fo, h0, h1 }); }
    else     for (let i = 0; i < 2; i++) { const up = new THREE.Group(), fo = new THREE.Group(); up.userData.len = UA; fo.userData.len = FA; this.body.add(up, fo);
      const fs = s.armour ? 0.55 : 1; part('sleeve_up', mats, up).scale.set(thick, 1, thick); part(s.armour ? 'sleeve_fo_t' : 'sleeve_fo', mats, fo).scale.set(thick * fs, 1, thick * fs); if (s.armour) part('bracer', mats, fo); add(limb(0.024, 0.020, FA + 0.01, 8), skinM, fo);
      const h0 = add(handGeo(i ? 'r0' : 'l0'), mats.skin), h1 = add(handGeo(i ? 'r1' : 'l1'), mats.skin); h1.visible = false; this.arm.push({ up, fo, h0, h1 }); }
    this.grip = !!s.grip; if (this.grip) { this.arm[1].h0.visible = false; this.arm[1].h1.visible = true; }
    // the robe below, and everything that flutters
    const fabM = hero ? null : cloth(s.fab, s.skirt, { roughness: 0.78 });
    const ta = s.tassets ? 0.86 : 1, rows0 = fairy || s.high ? [[0.185, 0.146, 0.110], [0.06, 0.168, 0.140], [-0.10, 0.205, 0.172]] : [[0.045, 0.133 * W, 0.104 * W], [-0.10, 0.19 * W * ta, 0.16 * W * ta]];
    const K = s.robeK ?? (fairy ? 8 : 7), hem = s.hem ?? (fairy ? [0.47, 0.41] : [0.36, 0.31]);
    if (!hero) this.skirt = new Skirt(rows0, K, (s.robeSeg ?? 0.16) * k, [0.235 * k * W * ta * ta, 0.20 * k * W * ta * ta], [hem[0] * k * ta, hem[1] * k * ta], fabM, { ph: this.ph, N: 44, pleats: fairy ? 18 : 12, pleat: fairy ? 0.06 : 0.035, flut: fairy ? 0.11 : 0.06 }); if (this.skirt) this.cloth.add(this.skirt.mesh);
    const strip = (n, seg, w0, w1, mat, o) => { const st = new Strip(n, seg * k, w0 * k, w1 * k, mat, { ph: this.ph + this.strips.length, ...o }); this.strips.push(st); this.cloth.add(st.mesh); return st; };
    if (!s.noTails && !hero) this.tails = [0, 1].map(() => strip(6, s.tailSeg ?? 0.105, 0.10, (s.tailW ?? 0.34) * 0.6, sleeveM, { grav: 6, flut: 0.6, drag: 3.6 }));
    if (s.ribbon && hero && !(s.name==='青霓' && HERO.protos.qingni)) { const rm = heroScarfMat(s), n = s.ribbonN ?? 16;   // a real-width 披帛 for the modelled fairies
      this.rib = [0, 1].map(i => strip(11, 0.058, 0.045, 0.075, rm, { grav: 2.2, flut: 1.2, twist: 0.7, drag: 2.8, ph: this.ph + i * 3 })); this.ribBack = strip(9, 0.1, 0.06, 0.06, rm, { vRep: 1 }); }
    else if (s.ribbon && !hero) { const rm = sheer(s.ribbon), n = s.ribbonN ?? 16;
      this.rib = [0, 1].map(i => strip(n, 0.18, 0.15, 0.24, rm, { grav: 1.4, flut: 1.9, twist: 0.9, drag: 2.4, ph: this.ph + i * 3 })); this.ribBack = strip(9, 0.1, 0.15, 0.15, rm, {}); }
    if (s.longHair && !hero) this.backHair = strip(8, 0.075, 0.125, 0.05, HAIR, { grav: 7, flut: 0.35, drag: 4.2 });
    if (s.cape && !hero) this.cape = strip(9, 0.15, 0.40, 0.70, cloth(-1, s.cape, { roughness: 0.7 }), { grav: 5, flut: 0.8, drag: 3.0, stiff: 1.5 });
    if (s.beardLen && !hero) this.beard = strip(6, s.beardLen / 5, 0.12, 0.02, S({ color: 0xf2f0ea, roughness: 0.9, side: THREE.DoubleSide }), { grav: 7, flut: 0.3, drag: 5, stiff: 6 });
    if (s.hairBand && !hero) this.bands = [0, 1].map(i => strip(8, 0.06, 0.022, 0.03, cloth(-1, s.hairBand), { grav: 2, flut: 1.2, twist: 1.0, ph: i * 2 }));
    this.heroKind = hero; this._props(s, add);
    if (hero) { this.hero = new HeroRig(this, s, FAB); this.sh = this.hero.sh; this.ua = this.hero.ua; this.fa = this.hero.fa; }
  }
  _props(s, add) {
    const R = this.arm[1], B = this.body; let hand = R.h1; const wood = S({ color: 0x5b4532, roughness: 0.8 });
    const P = s.prop;
    if (P === 'lantern') { add(new THREE.CylinderGeometry(0.006, 0.006, 0.42, 6).rotateX(1.5708).translate(0, 0.045, 0.19), wood, hand); const g = new THREE.Group(); g.position.set(0, 0.045, 0.40); hand.add(g); this.dangle = g;
      const lamp=ASSETS.silk_lamp;
      if(lamp){
        const shell=new THREE.Group();
        shell.name='绢灯';
        shell.scale.set(.197,.212,.197);
        shell.rotation.y=.32;
        const unit=new THREE.Group();
        unit.matrix.copy(lamp.basis);unit.matrixAutoUpdate=false;
        for(const part of lamp.parts)add(part.geo,part.mat,unit);
        shell.add(unit);g.add(shell);
      }else{
      add(new THREE.CylinderGeometry(0.002, 0.002, 0.08, 4).translate(0, -0.04, 0), wood, g); add(ball(0.075, 1, 1.12, 1, 0, -0.165, 0, 16, 12), S({ color: 0xfff1d0, emissive: 0xffc878, emissiveIntensity: 2.6, roughness: 0.7 }), g);
      add(new THREE.CylinderGeometry(0.04, 0.04, 0.012, 12).translate(0, -0.085, 0), GOLD, g); add(new THREE.CylinderGeometry(0.036, 0.036, 0.012, 12).translate(0, -0.248, 0), GOLD, g); add(limb(0.012, 0.004, 0.13, 6).rotateX(Math.PI).translate(0, -0.25, 0), S({ color: 0xb8322b, roughness: 0.8 }), g); }
    }
    else if (P === 'lotus') { const hand0 = hand; hand = new THREE.Group(); hand.position.set(0, 0.045, 0.02); hand0.add(hand); this.dangle = hand; add(new THREE.CylinderGeometry(0.005, 0.005, 0.40, 6).translate(0, 0.15, 0.03), S({ color: 0x5d8a55, roughness: 0.8 }), hand);
      const pet = []; for (let r = 0; r < 2; r++) for (let i = 0; i < 8; i++) { const a = i * 0.785 + r * 0.39; pet.push(rot(ball(1, 0.022, 0.058, 0.008, 0, 0.05, 0), 0.5 + r * 0.45, 0, 0).applyMatrix4(_m.makeRotationY(a))); }
      add(merge(pet).translate(0, 0.35, 0.03), S({ color: 0xf6b6c6, roughness: 0.7, emissive: 0x50202c, emissiveIntensity: 0.4 }), hand); add(ball(0.018, 1, 0.8, 1, 0, 0.365, 0.03), S({ color: 0xe6c860, roughness: 0.7 }), hand); }
    else if (P === 'basket') { const g = new THREE.Group(); g.position.set(0, 0.045, 0.03); hand.add(g); this.dangle = g; add(new THREE.TorusGeometry(0.085, 0.006, 6, 20, Math.PI).translate(0, -0.085, 0), wood, g);
      add(new THREE.SphereGeometry(0.095, 16, 8, 0, 6.3, 1.5708, 1.5708).scale(1, 0.8, 1).translate(0, -0.09, 0), S({ color: 0x9a7a4e, roughness: 0.9, side: THREE.DoubleSide }), g);
      const cols = [0xf2a6b8, 0xf6e08a, 0xd8b6f0, 0xffffff, 0xf2a6b8, 0xf6c0a0]; cols.forEach((c, i) => add(ball(0.03, 1, 0.8, 1, Math.cos(i * 1.05) * 0.05, -0.085, Math.sin(i * 1.05) * 0.05, 8, 6), S({ color: c, roughness: 0.8 }), g)); }
    else if (P === 'flute') { const g = new THREE.Group(); g.position.set(0, 0.045, 0.02); hand.add(g); this.dangle = g; add(new THREE.CylinderGeometry(0.009, 0.009, 0.5, 8).rotateZ(0.5).translate(-0.06, 0.10, 0), S({ color: 0x8fb08a, roughness: 0.4 }), g); add(limb(0.008, 0.003, 0.14, 6).rotateX(Math.PI).translate(0.055, -0.115, 0), S({ color: 0xb8322b, roughness: 0.8 }), g); }
    else if (P === 'fan') { const g = new THREE.Group(); g.position.set(0, 0.045, 0.02); hand.add(g); this.dangle = g; add(new THREE.CylinderGeometry(0.005, 0.005, 0.2, 6).translate(0, 0.08, 0), wood, g); add(new THREE.CircleGeometry(0.105, 24).scale(1, 1.1, 1).translate(0, 0.27, 0), S({ color: s.fanCol || 0xf6ecd8, roughness: 0.8, side: THREE.DoubleSide, map: FAB[s.fab] }), g); add(new THREE.TorusGeometry(0.105, 0.005, 6, 28).scale(1, 1.1, 1).translate(0, 0.27, 0), wood, g); }
    else if (P === 'foldfan') { add(new THREE.CircleGeometry(0.24, 20, 0.45, 2.24).translate(0, 0.03, 0.035), S({ color: 0xf4eedc, roughness: 0.85, side: THREE.DoubleSide }), hand); add(new THREE.CircleGeometry(0.07, 12, 0.45, 2.24).translate(0, 0.03, 0.037), wood, hand); }
    else if (P === 'staff') { const pts = []; for (let i = 0; i <= 24; i++) { const t = i / 24, y = -0.95 + t * 1.75, cu = Math.max(0, t - 0.86) / 0.14; pts.push(new V3(Math.sin(t * 9) * 0.015 - Math.sin(cu * 3.6) * 0.09, y - cu * cu * 0.07, Math.cos(t * 7) * 0.012 + (1 - Math.cos(cu * 3.6)) * 0.07)); }
      const st = new THREE.Group(); st.position.set(-0.30, 0.02, 0.17); B.add(st); add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.017, 7), wood, st);
      for (const [x, y, sc] of [[0.03, 0.56, 1], [-0.04, 0.50, 0.75]]) { add(ball(0.045 * sc, 1, 1, 1, x, y, 0.09), S({ color: 0xd9a54a, roughness: 0.45 }), st); add(ball(0.03 * sc, 1, 1, 1, x, y + 0.058 * sc, 0.09), S({ color: 0xd9a54a, roughness: 0.45 }), st); }
      add(limb(0.014, 0.004, 0.16, 6).rotateX(Math.PI).translate(0.0, 0.47, 0.09), S({ color: 0xb8322b, roughness: 0.8 }), st); }
    else if (P === 'halberd') { const st = new THREE.Group(); st.position.set(-0.33, 0.0, 0.12); B.add(st); const steel = S({ color: 0xd8dde4, metalness: 1, roughness: 0.25 });
      add(new THREE.CylinderGeometry(0.014, 0.014, 2.5, 8).translate(0, 0.15, 0), S({ color: 0x5a1f1a, roughness: 0.6 }), st); add(new THREE.ConeGeometry(0.035, 0.26, 4).scale(1, 1, 0.3).translate(0, 1.56, 0), steel, st);
      const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.quadraticCurveTo(0.20, 0.06, 0.16, 0.30); sh.quadraticCurveTo(0.10, 0.14, 0.02, 0.16); sh.closePath(); add(new THREE.ExtrudeGeometry(sh, { depth: 0.012, bevelEnabled: false }).translate(0.01, 1.22, -0.006), steel, st);
      add(new THREE.CylinderGeometry(0.03, 0.022, 0.07, 8).translate(0, 1.4, 0), GOLD, st); add(limb(0.035, 0.008, 0.2, 8).rotateX(Math.PI).translate(0, 1.36, 0), S({ color: 0xb8322b, roughness: 0.85 }), st); add(new THREE.ConeGeometry(0.02, 0.09, 6).rotateX(Math.PI).translate(0, -1.14, 0), GOLD, st); }
    else if (P === 'tray') { const tr = new THREE.Group(); tr.position.set(0, 0.105, 0.30); B.add(tr); this.tray = tr; add(new THREE.CylinderGeometry(0.17, 0.13, 0.025, 20), S({ color: 0x9c6b2f, metalness: 0.7, roughness: 0.4 }), tr);
      for (const [x, z, y] of [[-0.065, 0.02, 0.06], [0.065, 0.02, 0.06], [0, -0.05, 0.06], [0, 0.0, 0.155]]) { const pg = new THREE.SphereGeometry(0.062, 14, 10), pp = pg.attributes.position; for (let i = 0; i < pp.count; i++) { const yy = pp.getY(i); if (yy > 0) pp.setY(i, yy * (1 + 0.5 * Math.pow(yy / 0.062, 3))); } pg.computeVertexNormals();
        const peach = add(pg.translate(x, y, z), S({ color: 0xf7b9a4, roughness: 0.6, emissive: 0x5a1a14, emissiveIntensity: 0.25 }), tr); peach.rotation.z = x * 2; add(ball(1, 0.03, 0.004, 0.016, x + 0.045, y - 0.03, z + 0.03, 6, 4), S({ color: 0x5d8a55, roughness: 0.8 }), tr); } }
    if (s.pauldron && !this.heroKind) for (const sx of [-1, 1]) { const g = new THREE.Group(); g.position.set(sx * 0.168 * (s.broad || 1), 0.35, 0); B.add(g); part(sx > 0 ? 'pauldron_l' : 'pauldron_r', this.mats, g); }
    if (s.tassets && !this.heroKind) part('tassets', this.mats, B).scale.set(s.broad || 1, 1, s.broad || 1);
    if (s.mirror) { add(ball(1, 0.075, 0.075, 0.02, 0, 0.245, 0.103, 14, 10), S({ color: 0xe8d9a0, metalness: 1, roughness: 0.18 })); add(ball(1, 0.05, 0.04, 0.03, 0, 0.03, 0.10, 10, 8), GOLD); }
    if (s.backSword) { const sw = new THREE.Group(); sw.position.set(0.02, 0.22, -0.13); sw.rotation.z = 0.5; B.add(sw); add(new THREE.BoxGeometry(0.035, 0.74, 0.016), S({ color: 0x2c3340, roughness: 0.4 }), sw); add(new THREE.BoxGeometry(0.11, 0.022, 0.03).translate(0, 0.38, 0), GOLD, sw); add(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 8).translate(0, 0.47, 0), S({ color: 0x1b1e26, roughness: 0.6 }), sw); }
    if (s.legs) for (const sx of [-1, 1]) { add(limb(0.07, 0.05, 0.78, 10).rotateX(Math.PI).translate(sx * 0.075, -0.10, 0), S({ color: s.legs, roughness: 0.85 })); add(ball(1, 0.05, 0.035, 0.085, sx * 0.075, -0.90, 0.035, 10, 8), S({ color: s.shoes || 0xb8322b, roughness: 0.7 })); }
    if (s.apron) add(new THREE.PlaneGeometry(0.17, 0.36).translate(0, -0.21, 0.185), S({ color: s.apron, roughness: 0.8, side: THREE.DoubleSide }));
    // what the figure rides
    const mt = this.mount = makeMount(s.mount, s.seed); this.root.add(mt);
  }
  // dt seconds; everything else (pos, heading, lean, roll, fly/greet/hold weights, look target) is set by whoever drives the figure
  update(dt, time) {
    const B = this.body, s = this.spec, k = this.k, t = time + this.ph;
    this.root.rotation.y = this.heading; B.rotation.set(this.lean + this.bow * 0.22, 0, this.roll); B.position.y = Math.sin(t * 1.1) * 0.012 - this.bow * 0.07;
    // head: lift it back toward the horizon (less in flight, where it lies along the body and looks ahead), then turn it toward
    // whatever it is looking at, weighted by lookW, on a soft spring so it eases in and out. A target behind is looked at over one
    // shoulder (lookSide, else the one the head already turned to) instead of whipping across from one side to the other.
    let yaw = Math.sin(t * 0.31) * 0.12, pitch = 0;
    if (this.look && this.lookW > 0) { _a.copy(this.look).sub(this.root.position); const dx = _a.x * Math.cos(this.heading) - _a.z * Math.sin(this.heading), dz = _a.x * Math.sin(this.heading) + _a.z * Math.cos(this.heading);
      // lookMax: how far round the head may come (hero.js passes a turn past 1.15 rad on down the spine)
      const mx = this.lookMax || 1.15; let a = Math.atan2(dx, dz); const side = this.lookSide || Math.sign(this.headYaw) || 1; if (Math.abs(a) > mx && a * side < 0) a = -a;
      yaw += (THREE.MathUtils.clamp(a, -mx, mx) - yaw) * this.lookW; pitch = THREE.MathUtils.clamp(Math.atan2(_a.y - 0.55 * k, Math.hypot(dx, dz)), -0.5, 0.5) * this.lookW; }
    const om = 5.5, sdt = Math.min(dt, 0.05);
    this.headYawV += ((yaw - this.headYaw) * om * om - 2 * om * this.headYawV) * sdt; this.headYaw += this.headYawV * sdt;
    this.headPitchV += ((pitch - this.headPitch) * om * om - 2 * om * this.headPitchV) * sdt; this.headPitch += this.headPitchV * sdt;
    this.head.rotation.set(-this.lean * (0.86 - 0.3 * this.fly) - this.headPitch + this.bow * 0.30, this.headYaw, Math.sin(t * 0.47) * 0.04 + this.headYaw * 0.10);
    this.root.updateMatrixWorld(true);
    const bw = B.matrixWorld, e = bw.elements, Xw = _x.set(e[0], e[1], e[2]).normalize().clone(), Yw = _y.set(e[4], e[5], e[6]).normalize().clone(), Zw = _z.set(e[8], e[9], e[10]).normalize().clone();
    // arms
    const P = this.pose, f = this.fly, g = this.greet, sw = Math.sin(t * 0.9), sw2 = Math.cos(t * 0.7);
    for (let i = 0; i < 2; i++) { const T = i ? this.tR : this.tL, a = P.idle[i], b = P.fly[i], c = P.greet[i], sx = i ? -1 : 1;
      T.set(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f); T.x += sw * 0.012 * sx; T.y += (i ? sw2 : sw) * (0.012 + 0.03 * f); T.z += sw2 * 0.01;
      T.x += (c[0] - T.x) * g; T.y += (c[1] - T.y) * g; T.z += (c[2] - T.z) * g; }
    const palmL = _c.set(-0.9, 0, 0.45), hold = this.hold;
    // holding a hand: with a grip from cast.js (where the palms meet, the way the fingers point and the palm faces; world, or
    // body space when local) the wrist goes where this hand's palm lands on it and hero.js turns the hand to it; without one,
    // a plain reach to holdPoint
    if (hold > 0.001) { const hs = this.holdSide || 0, G = this.hgrip, K = this.hero && this.hero.hk[hs];
      if (G && K) { const gn = this._gn || (this._gn = new V3()), gf = this._gf || (this._gf = new V3()); _a.copy(G.p); gn.copy(G.n); gf.copy(G.f);
        if (!G.local) { _m.copy(bw).invert(); _a.applyMatrix4(_m); gn.transformDirection(_m); gf.transformDirection(_m); }
        _a.addScaledVector(gn, -K.ht).addScaledVector(gf, -K.pc); if(K.lat)_a.addScaledVector(_c.crossVectors(gn,gf),-K.lat); }
      else { _a.copy(this.holdPoint); _a.y += 0.014 * k; _a.applyMatrix4(_m.copy(bw).invert()); _b.subVectors(_a, this.sh[hs]).normalize(); _a.addScaledVector(_b, -HANDLEN * 0.7); }
      (hs ? this.tR : this.tL).lerp(_a, hold); }
    for (let i = 0; i < 2; i++) { const A = this.arm[i], sx = i ? -1 : 1, pole = _a.set(sx * 0.55, -0.75 + f * 0.3, -0.45 + (i === 0 ? hold * 0.3 : 0));
      ik2(this.sh[i], i ? this.tR : this.tL, this.ua, this.fa, pole, this.el[i], this.wr[i]); place(A.up, this.sh[i], this.el[i]); hang(A.fo, this.el[i], this.wr[i]);
      let palm; if (i === 0) { palm = palmL; if (f > 0) palm.lerp(_b.set(0, -0.2, 1), f); if (hold > 0) { _b.set(0, -1, 0).transformDirection(_m.copy(bw).invert()); palm.lerp(_b, hold); } } else palm = _c.set(this.grip ? 0.3 : 0.9, 0, this.grip ? 1 : 0.45).lerp(_b.set(0, -0.2, 1), this.grip ? 0 : f);
      aim(A.h0, this.el[i], this.wr[i], palm); A.h1.position.copy(A.h0.position); A.h1.quaternion.copy(A.h0.quaternion); }
    const hl = hold > 0.5; if (!this.holdSide) { this.arm[0].h0.visible = !hl; this.arm[0].h1.visible = hl; }
    if (this.dangle) { const dg = this.dangle; dg.parent.updateWorldMatrix(true, false); dg.parent.getWorldQuaternion(_q).invert(); dg.quaternion.copy(_q).multiply(_q2.setFromAxisAngle(YAX, this.heading)); dg.rotateX(Math.sin(t * 1.7) * 0.10 - this.fly * 0.45); }
    // cloth, in world space
    const down = _d.set(0, -1, 0).clone(), back = Zw.clone().multiplyScalar(-1);
    if (this.skirt) this.skirt.step(dt, time, B, k, this.fly);
    if (this.hero) this.hero.update(this, dt, time);
    if (this.tails) for (let i = 0; i < 2; i++) { _a.lerpVectors(this.el[i], this.wr[i], 0.80).addScaledVector(_c.set(0, 0, 1).applyQuaternion(this.arm[i].fo.quaternion), 0.17 * (this.spec.thick || 1)).applyMatrix4(bw); _b.subVectors(this.wr[i], this.el[i]).transformDirection(bw); this.tails[i].step(dt, time, _a.clone(), down, _b.clone()); }
    if (this.rib) { const eL = this.el[0].clone().applyMatrix4(bw), eR = this.el[1].clone().applyMatrix4(bw), mid = new V3(0, this.hero ? 0.31 : 0.27, this.hero ? -0.13 : -0.20).applyMatrix4(bw);
      const guard=this.hold>.025?this.holdPoint:null;
      const radius=.165*k*THREE.MathUtils.smoothstep(this.hold,.025,.72);
      this.rib[0].step(dt, time, eL, back, Yw,guard,radius); this.rib[1].step(dt, time, eR, back, Yw,guard,radius); this.ribBack.curve(eL, mid, eR, time, Yw); }
    const hw = this.head.matrixWorld;
    if (this.backHair) { const he = hw.elements; this.backHair.step(dt, time, new V3(0, 0.07, -0.085).applyMatrix4(hw), Yw.clone().multiplyScalar(-1), new V3(he[0], he[1], he[2]).normalize()); }
    if (this.cape) this.cape.step(dt, time, new V3(0, 0.37, -0.115).applyMatrix4(bw), Yw.clone().multiplyScalar(-1).addScaledVector(Zw, -0.35).normalize(), Xw);
    if (this.beard) { const he = hw.elements; this.beard.step(dt, time, new V3(0, 0.045, 0.092).applyMatrix4(hw), new V3(-he[4], -he[5], -he[6]).normalize().addScaledVector(Zw, 0.12).normalize(), new V3(he[0], he[1], he[2]).normalize()); }
    if (this.bands) for (let i = 0; i < 2; i++) this.bands[i].step(dt, time, new V3((i ? -1 : 1) * 0.02, 0.26, -0.04).applyMatrix4(hw), back, Xw);
    if (this.tray) this.tray.position.y = 0.105 + this.greet * 0.14;
    this.mount.position.y = Math.sin(t * 1.1) * 0.012;
  }
  // world position of a point given in body space (for callers that need the shoulder, the head...)
  bodyPoint(x, y, z, out) { return out.set(x, y, z).applyMatrix4(this.body.matrixWorld); }
}

// the player's own right arm, seen in first person while holding hands: a wide sleeve and a hand, hung on the camera
export class PlayerArm {
  constructor(camera) {
    const g = this.group = new THREE.Group(); g.scale.setScalar(HS); camera.add(g); g.visible = false;
    // the sleeve is the player's own robe (ride.js gives the player the swordsman's pale robe), as white as the sleeve in the reference video
    const sl = cloth(-1, 0xdfe6ee), skin = SKINM('#ecd0bd'), U2 = this.U2 = 0.42, F2 = this.F2 = 0.40;
    const mats = dress({ top: '#dfe6ee', sleeve: 0xdfe6ee, trim: '#7d92ad' }, '#ecd0bd', false);
    this.up = new THREE.Group(); this.fo = new THREE.Group(); this.up.userData.len = UA; this.fo.userData.len = FA; part('sleeve_up', mats, this.up); part('sleeve_fo', mats, this.fo);
    this.fo.add(new THREE.Mesh(limb(0.026, 0.021, FA + 0.01, 8), skin)); this.hand = new THREE.Mesh(handGeo('r1'), mats.skin); g.add(this.up, this.fo, this.hand);
    this.tail = new Strip(6, 0.09 * HS, 0.16 * HS, 0.24 * HS, sl, { grav: 6, flut: 0.6, drag: 3.6 }); this.cloth = this.tail.mesh;
    this.sh = new V3(0.24, -0.62, 0.0); this.el = new V3();     // low under the view, so the arm rises into it and your hand shows above the cuff this.wr = new V3(); this.k = 0; this.camera = camera;
  }
  // clasp: where the two hands meet, in world space; k 0..1 raises the arm
  update(dt, time, clasp, k) {
    this.k = k; this.group.visible = k > 0.01; this.cloth.visible = this.group.visible; if (!this.group.visible) { this.tail.fresh = true; return; }
    const cam = this.camera; cam.updateMatrixWorld(true); this.group.updateMatrixWorld(true);
    const T = _a.copy(clasp).setY(clasp.y - 0.014 * HS).applyMatrix4(_m.copy(this.group.matrixWorld).invert()).clone(), rest = _b.set(0.34, -0.62, -0.22); T.lerpVectors(rest, T, k);
    _b.subVectors(T, this.sh).normalize(); T.addScaledVector(_b, -HANDLEN * 0.7);
    ik2(this.sh, T, this.U2, this.F2, _c.set(0.5, -0.8, 0.2), this.el, this.wr); place(this.up, this.sh, this.el); hang(this.fo, this.el, this.wr); aim(this.hand, this.el, this.wr, _c.set(-0.25, 1, 0.1));
    this.group.updateMatrixWorld(true); const mw = this.group.matrixWorld;
    this.tail.step(dt, time, _a.lerpVectors(this.el, this.wr, 0.55).applyMatrix4(mw).clone(), _d.set(0, -1, 0).clone(), _b.subVectors(this.wr, this.el).transformDirection(mw).clone());
  }
}
