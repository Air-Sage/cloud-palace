// Models built in Blender (models/build_*.py) and the materials they wear in the game.
// Every model is one mesh split by material name; occlusion is baked into its vertex colours.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { TEX, M } from './kit.js';

export const ASSETS = {}, AM = {};

const img = url => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
function normalFromHeight(H, w, h, k) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), d = g.createImageData(w, h), o = d.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const l = H[y * w + (x - 1 + w) % w], r = H[y * w + (x + 1) % w], u = H[((y - 1 + h) % h) * w + x], dn = H[((y + 1) % h) * w + x];
    let nx = (l - r) * k, ny = (dn - u) * k, nz = 1; const n = Math.hypot(nx, ny, nz), i = (y * w + x) * 4;
    o[i] = (nx / n * 0.5 + 0.5) * 255; o[i + 1] = (ny / n * 0.5 + 0.5) * 255; o[i + 2] = (nz / n * 0.5 + 0.5) * 255; o[i + 3] = 255;
  }
  g.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
// carved look from a picture: brightness, slightly blurred, read as height
async function normalFromPicture(name, k = 2.5, w = 1024, h = 1024) {
  const im = await img(`./tex/${name}.jpg`), c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true });
  g.filter = 'blur(1.2px)'; g.drawImage(im, 0, 0, w, h); const s = g.getImageData(0, 0, w, h).data, H = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) H[i] = (s[i * 4] * 0.3 + s[i * 4 + 1] * 0.59 + s[i * 4 + 2] * 0.11) / 255;
  return normalFromHeight(H, w, h, k);
}
function heightTex(fn, w, h, k) { const H = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) H[y * w + x] = fn((x + 0.5) / w, 1 - (y + 0.5) / h); return normalFromHeight(H, w, h, k); }
function courseMap(base, seed = 7) {      // glazed tile courses: each a little lighter or darker, darker where the next one overlaps it
  const w = 64, h = 512, c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); let s = seed;
  const R = () => (s = (s * 16807) % 2147483647) / 2147483647, col = new THREE.Color(base);
  for (let i = 0; i < 8; i++) { const k = 0.82 + R() * 0.36, gr = g.createLinearGradient(0, i * 64, 0, i * 64 + 64), cc = f => `rgb(${col.r * 255 * k * f | 0},${col.g * 255 * k * f | 0},${col.b * 255 * k * f | 0})`;
    gr.addColorStop(0, cc(0.62)); gr.addColorStop(0.22, cc(0.95)); gr.addColorStop(1, cc(1.12)); g.fillStyle = gr; g.fillRect(0, i * 64, w, 64); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.repeat.set(1, 1 / 8); return t;
}
function grainMap(base, amp = 0.1, seed = 3, size = 256) {      // faint mottling so large plain surfaces are not flat colour
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'), d = g.createImageData(size, size), o = d.data, col = new THREE.Color(base); let s = seed;
  const R = () => (s = (s * 16807) % 2147483647) / 2147483647, N = 32, grid = new Float32Array(N * N).map(() => R());
  const at = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, a = grid[(yi % N) * N + xi % N], b = grid[(yi % N) * N + (xi + 1) % N], cc = grid[((yi + 1) % N) * N + xi % N], dd = grid[((yi + 1) % N) * N + (xi + 1) % N]; return a + (b - a) * fx + (cc - a) * fy + (a - b - cc + dd) * fx * fy; };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const n = at(x / size * N, y / size * N) * 0.6 + at(x / size * N * 4 % N, y / size * N * 4 % N) * 0.25 + R() * 0.15, k = 1 + (n - 0.5) * 2 * amp, i = (y * size + x) * 4;
    o[i] = Math.min(255, col.r * 255 * k); o[i + 1] = Math.min(255, col.g * 255 * k); o[i + 2] = Math.min(255, col.b * 255 * k); o[i + 3] = 255; }
  g.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

function ashlarMat() {    // courses of dressed stone blocks, joints staggered from course to course
  const n = 512, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), H = new Float32Array(n * n).fill(1); let s = 7;
  const R = () => (s = (s * 16807) % 2147483647) / 2147483647, rows = 4, cols = 2, ch = n / rows, cw = n / cols;
  for (let j = 0; j < rows; j++) for (let i = -1; i < cols; i++) { const k = 214 + R() * 20 | 0, x0 = i * cw + (j % 2) * cw / 2; g.fillStyle = `rgb(${k + 5},${k + 2},${k - 7})`; g.fillRect(x0, j * ch, cw, ch); g.fillRect(x0 + n, j * ch, cw, ch); }
  for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(120,112,98,${R() * 0.07})`; g.fillRect(R() * n, R() * n, 1 + R() * 3, 1 + R() * 9); }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const j = Math.floor(y / ch), xx = ((x - (j % 2) * cw / 2) % cw + cw) % cw, dx = Math.min(xx, cw - xx), dy = Math.min(y % ch, ch - y % ch); H[y * n + x] = Math.min(1, Math.min(dx, dy) / 4); }
  const d = g.getImageData(0, 0, n, n); for (let i = 0; i < n * n; i++) { const k = 0.6 + 0.4 * H[i]; d.data[i * 4] *= k; d.data[i * 4 + 1] *= k; d.data[i * 4 + 2] *= k; } g.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map: t, normalMap: normalFromHeight(H, n, n, 2.2), roughness: 0.62 });
}
function paveMat() {      // square stone slabs with fine joints, a few of them a shade lighter or darker
  const n = 512, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), H = new Float32Array(n * n).fill(1); let s = 99;
  const R = () => (s = (s * 16807) % 2147483647) / 2147483647, N = 6, cell = n / N;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = 216 + R() * 22 | 0; g.fillStyle = `rgb(${k + 4},${k + 1},${k - 6})`; g.fillRect(i * cell, j * cell, cell, cell); }
  g.strokeStyle = 'rgba(96,94,90,0.75)'; g.lineWidth = 2;
  for (let i = 0; i <= N; i++) { g.beginPath(); g.moveTo(i * cell, 0); g.lineTo(i * cell, n); g.stroke(); g.beginPath(); g.moveTo(0, i * cell); g.lineTo(n, i * cell); g.stroke(); }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const dx = Math.min(x % cell, cell - x % cell), dy = Math.min(y % cell, cell - y % cell); H[y * n + x] = Math.min(1, Math.min(dx, dy) / 3); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map: t, normalMap: normalFromHeight(H, n, n, 1.6), roughness: 0.42 });
}

// baked occlusion darkens the surface colour, but not all the way: the painted brackets under the eaves should still read
export function aoMat(o, ao = 0.8) { return S(o, ao); }
function S(o, ao = 0.8) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
  m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `#ifdef USE_COLOR\n float aoBake = dot(vColor.rgb, vec3(0.3333)); diffuseColor.rgb *= mix(1.0, aoBake, ${ao.toFixed(2)});\n#endif`)
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n#ifdef USE_COLOR\n roughnessFactor = mix(roughnessFactor, 1.0, (1.0 - aoBake) * 0.5);\n#endif`); };
  m.customProgramCacheKey = () => 'ao' + ao.toFixed(2); return m;
}

// meshopt-packed models carry quantised positions and normals (scaled back by the node matrix): unpack them to floats before the
// node matrix is baked in, or the baked values would be clamped to the quantised range
function deq(geo) {
  for (const k of ['position', 'normal']) { const a = geo.attributes[k]; if (!a || (a.array instanceof Float32Array && !a.isInterleavedBufferAttribute && !a.normalized)) continue;
    const f = new Float32Array(a.count * 3); for (let i = 0; i < a.count; i++) { f[3 * i] = a.getX(i); f[3 * i + 1] = a.getY(i); f[3 * i + 2] = a.getZ(i); } geo.setAttribute(k, new THREE.BufferAttribute(f, 3)); }
  return geo;
}
// the published build (build_dist.sh) ships each model as base64 inside a .json file, a type the artifact host serves; it marks
// its page with <meta name="packed-models">. The dev server serves the .glb files as they are.
const PACKED = !!document.querySelector('meta[name="packed-models"]');
async function loadModel(loader, n) {
  if (!PACKED) return loader.loadAsync(`./models/${n}.glb`);
  const b64 = (await (await fetch(`./models/${n}.json`)).json()).glb, bin = atob(b64), u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return loader.parseAsync(u8.buffer, './models/');
}
export function loadGLB(n) { const l = new GLTFLoader(); l.setMeshoptDecoder(MeshoptDecoder); return loadModel(l, n); }
export async function loadAssets(names, onStep) {
  const [nMarble, nDoors, nCaihua, nDragon, dims] = await Promise.all([normalFromPicture('t2_marble_dragon', 3.2), normalFromPicture('t3_doors', 3.0, 1024, 576), normalFromPicture('t1_caihua', 1.4, 1024, 576), normalFromPicture('t5_red_dragon', 2.4, 512, 768),
    fetch('./models/dims.json').then(r => r.json())]);
  const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const tileN = heightTex((u, v) => 0.55 * Math.pow(Math.abs(2 * u - 1), 1.6) + 0.45 * (1 - (v % 1)), 64, 64, 2.2);
  const rowN = heightTex((u, v) => 0.35 * (1 - (v % 1)) + 0.65 * sm(0, 0.06, Math.min(v % 1, 1 - (v % 1))), 16, 64, 1.6);
  const marbleN = heightTex((u, v) => 0.5 + 0.5 * Math.sin(u * 37 + Math.sin(v * 23) * 2) * Math.sin(v * 31 + Math.sin(u * 17) * 2), 128, 128, 0.35);
  Object.assign(AM, {
    marble: S({ map: grainMap(0xe9e5db, 0.07), roughness: 0.48, normalMap: marbleN, normalScale: new THREE.Vector2(0.4, 0.4) }),
    stone: S({ map: grainMap(0xd6d1c5, 0.1, 5), roughness: 0.7 }),
    relief: S({ color: 0xe6e2d8, map: TEX.marble, normalMap: nMarble, roughness: 0.55 }),
    red: S({ map: grainMap(0xa8372b, 0.09, 11), roughness: 0.82 }),
    col: S({ color: 0x8f2118, roughness: 0.3 }),
    col_dragon: S({ map: TEX.redDragon, normalMap: nDragon, roughness: 0.34, metalness: 0.25 }),
    caihua: S({ map: TEX.caihua, normalMap: nCaihua, roughness: 0.5, metalness: 0.2 }, 0.6),
    dg_green: S({ color: 0x1f8a63, roughness: 0.55 }, 0.6), dg_blue: S({ color: 0x2450b4, roughness: 0.55 }, 0.6),
    tile: S({ map: courseMap(0x245860), normalMap: tileN, roughness: 0.3, envMapIntensity: 1.5 }),
    tilerow: S({ map: courseMap(0x2f6d78, 13), normalMap: rowN, roughness: 0.24, envMapIntensity: 1.6 }),
    ridge: S({ color: 0x24545e, roughness: 0.3, envMapIntensity: 1.4 }),
    gold: S({ color: 0xe2ab45, metalness: 1, roughness: 0.3, envMapIntensity: 1.7 }, 0.55),
    doors: S({ map: TEX.doors, normalMap: nDoors, roughness: 0.5, metalness: 0.15 }, 0.7),
    soffit: S({ color: 0x74261b, roughness: 0.85 }, 0.6),
    bronze: S({ color: 0x6b5632, metalness: 0.9, roughness: 0.42, envMapIntensity: 1.4 }),
    plaque: S({ color: 0x14307f, roughness: 0.4 }, 0.5),
    jade: S({ color: 0x9ccfb2, roughness: 0.22, emissive: 0x1c3a2b, emissiveIntensity: 0.5 }),
    rock: S({ map: TEX.rock, color: 0xc8ccd0, roughness: 0.95 }), moss: S({ color: 0x66794d, roughness: 1 }), pine: S({ color: 0x3a5c40, roughness: 0.9 }), bark: S({ color: 0x4d3d33, roughness: 1 }),
    glow: new THREE.MeshBasicMaterial({ color: 0xffd9a0 }), blossom: S({ color: 0xf2bccd, roughness: 0.9 }),
  });
  AM.moss.map = grainMap(0x7f9560, 0.22, 21); AM.moss.color.set(0xffffff);
  // the procedural parts built in kit.js share the same stone
  M.marble.map = grainMap(0xe9e5db, 0.07); M.marble.color.set(0xffffff); M.marble.normalMap = marbleN; M.marble.normalScale = new THREE.Vector2(0.4, 0.4); M.marble.needsUpdate = true;
  M.relief.bumpMap = null; M.relief.normalMap = nMarble; M.relief.needsUpdate = true;
  M.pave = paveMat(); AM.pave = M.pave; M.ashlar = ashlarMat();
  const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
  await Promise.all(names.map(async n => {
    const g = await loadModel(loader, n), parts = []; g.scene.updateMatrixWorld(true);
    g.scene.traverse(o => { if (!o.isMesh) return; deq(o.geometry).applyMatrix4(o.matrixWorld); parts.push({ geo: o.geometry, name: o.material.name, mat: AM[o.material.name] ?? AM.marble }); if (!AM[o.material.name] && !n.startsWith("p_")) console.warn('no material for', n, o.material.name); });
    ASSETS[n] = { parts, slices: dims[n]?.slices ?? [], height: dims[n]?.slices?.at(-1)?.[1] ?? 0 }; onStep?.(n);
  }));
}
