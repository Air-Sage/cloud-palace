// The look: pale hazy sky with a huge day moon, a ray-marched sea of clouds, aerial-perspective fog,
// and a film-style finish (soft bloom, low saturation, grain).
import * as THREE from 'three';

export const SUN = new THREE.Vector3(-0.70, 0.44, 0.56).normalize();     // toward the sun: south-west, about 26 degrees up
export const MOON = new THREE.Vector3(0.53, 0.20, -0.82).normalize();    // toward the moon: north-east, low over the far palace
const v3 = v => `vec3(${v.x.toFixed(4)}, ${v.y.toFixed(4)}, ${v.z.toFixed(4)})`;

// shared GLSL: the colour of the sky in a direction (no sun disc, no moon) - fog and far clouds fade into exactly this
export const SKY_GLSL = `
const vec3 SUN_DIR = ${v3(SUN)};
const vec3 MOON_DIR = ${v3(MOON)};
vec3 skyBase(vec3 d){
  float h = max(d.y, 0.0);
  vec3 zen = vec3(0.095, 0.215, 0.490), mid = vec3(0.255, 0.420, 0.690), hor = vec3(0.640, 0.715, 0.810);
  vec3 col = mix(hor, mid, smoothstep(0.0, 0.22, h));
  col = mix(col, zen, smoothstep(0.15, 0.95, h));
  float s = max(dot(d, SUN_DIR), 0.0);
  vec3 warm = vec3(1.55, 1.22, 0.90);
  col += warm * (pow(s, 6.0) * 0.16 + pow(s, 40.0) * 0.30);
  col = mix(col, hor * vec3(1.10, 1.02, 0.92), (1.0 - smoothstep(0.0, 0.10, h)) * (0.25 + 0.55 * pow(s, 2.0)));
  return col;
}`;

export const NOISE_GLSL = `
float hash21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1,0)), f.x), mix(hash21(i + vec2(0,1)), hash21(i + vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++){ s += a * vnoise(p); p = p * 2.03 + vec2(17.1, 9.2); a *= 0.5; } return s; }
`;

// Fog for every material: exponential height fog integrated along the view ray, coloured like the sky behind it.
export function installFog() {
  THREE.ShaderChunk.fog_pars_vertex = `#ifdef USE_FOG
  varying vec3 vFogView;
#endif`;
  THREE.ShaderChunk.fog_vertex = `#ifdef USE_FOG
  vFogView = mvPosition.xyz;
#endif`;
  THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG
  uniform vec3 fogColor; varying vec3 vFogView;
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #else
    uniform float fogNear; uniform float fogFar;
  #endif
  ${SKY_GLSL}
#endif`;
  THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
  vec3 fogW = (vec4(vFogView, 0.0) * viewMatrix).xyz;
  float fogD = length(fogW);
  vec3 fogDir = fogW / max(fogD, 1e-4);
  #ifdef FOG_EXP2
    float fy0 = max(cameraPosition.y, -150.0) / 1100.0, fk = fogW.y / 1100.0;
    float fInt = abs(fk) > 1e-3 ? exp(-fy0) * (1.0 - exp(-fk)) / fk : exp(-fy0);
    float fogFactor = 1.0 - exp(-fogDensity * fogD * fInt);
  #else
    float fogFactor = smoothstep(fogNear, fogFar, fogD);
  #endif
  #ifndef FOG_SCALE
    #define FOG_SCALE 1.0
  #endif
  vec3 fogCol = skyBase(normalize(vec3(fogDir.x, max(fogDir.y, 0.0) * 0.55 + 0.02, fogDir.z)));
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogCol, clamp(fogFactor * FOG_SCALE, 0.0, 1.0));
#endif`;
}

export function makeSky() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
    uniforms: { uTime: { value: 0 }, uEnv: { value: 0 } },
    vertexShader: `varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }`,
    fragmentShader: `varying vec3 vDir; uniform float uTime, uEnv; ${NOISE_GLSL} ${SKY_GLSL}
    void main(){
      vec3 d = normalize(vDir);
      vec3 col = skyBase(d);
      float s = max(dot(d, SUN_DIR), 0.0);
      // thin high cirrus
      vec2 uv = d.xz / (max(d.y, 0.0) + 0.22);
      float c = fbm(uv * vec2(0.9, 2.6) + vec2(uTime * 0.003, 2.0));
      c = smoothstep(0.52, 0.80, c) * smoothstep(0.04, 0.30, d.y) * (0.55 + 0.6 * fbm(uv * 5.0 + 7.0));
      col = mix(col, vec3(0.92, 0.94, 0.97) + vec3(0.5, 0.36, 0.2) * pow(s, 3.0), clamp(c, 0.0, 1.0) * 0.42);
      // the day moon: huge, pale, its dark seas let the sky show through
      float md = dot(d, MOON_DIR);
      float mr = 0.9925;                                   // cos of the angular radius (about 7 degrees)
      if (md > mr - 0.004) {
        vec3 mx = normalize(cross(MOON_DIR, vec3(0.0, 1.0, 0.0))), my = cross(mx, MOON_DIR);
        vec2 q = vec2(dot(d, mx), dot(d, my)) / sqrt(1.0 - mr * mr);
        float r = length(q);
        float seas = fbm(q * 2.3 + 4.0) * 0.65 + fbm(q * 6.0 + 1.0) * 0.35;
        float crat = smoothstep(0.55, 0.75, fbm(q * 11.0 + 9.0));
        float lum = 0.98 - smoothstep(0.42, 0.62, seas) * 0.30 + crat * 0.06;
        lum *= 1.0 - 0.20 * r * r;
        float edge = 1.0 - smoothstep(0.985, 1.0, r);
        vec3 moon = vec3(0.90, 0.93, 0.98) * 1.22 * lum;
        float fadeLow = smoothstep(-0.02, 0.10, d.y);
        col = mix(col, moon, edge * 0.80 * fadeLow);
        col += vec3(0.55, 0.62, 0.75) * 0.07 * pow(1.0 - smoothstep(0.9, 2.2, r), 2.0) * fadeLow;   // halo
      }
      // the sun
      col += vec3(1.6, 1.3, 1.0) * (pow(s, 300.0) * 0.9 + smoothstep(0.99955, 0.9998, s) * 14.0) * (1.0 - uEnv);
      if (d.y < 0.0) col = mix(col, vec3(0.80, 0.83, 0.88), smoothstep(0.0, -0.12, d.y));   // clouds below (for reflections)
      gl_FragColor = vec4(col, 1.0);
    }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), mat);
  mesh.frustumCulled = false; mesh.renderOrder = -100;
  return mesh;
}

let NZ = null;
// tileable noise for the cloud deck: R smooth, G billowy (puffy mounds with creases), B fine, A smooth (other seed)
export function makeNoiseTex(size = 256) {
  const lat = (period, seed) => { const g = new Float32Array(period * period); let s = seed * 9301 + 49297;
    for (let i = 0; i < g.length; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; g[i] = s / 0x7fffffff; } return g; };
  const sample = (g, P, x, y) => { const x0 = Math.floor(x), y0 = Math.floor(y); let fx = x - x0, fy = y - y0; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const a = g[(y0 % P) * P + (x0 % P)], b = g[(y0 % P) * P + ((x0 + 1) % P)], c = g[((y0 + 1) % P) * P + (x0 % P)], d = g[((y0 + 1) % P) * P + ((x0 + 1) % P)];
    return (a + (b - a) * fx) + ((c + (d - c) * fx) - (a + (b - a) * fx)) * fy; };
  const chan = (base, oct, seed, billow) => { const lats = []; for (let o = 0; o < oct; o++) lats.push(lat(base << o, seed + o * 7));
    const out = new Float32Array(size * size); let mn = 1e9, mx = -1e9;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { let v = 0, a = 0.5;
      for (let o = 0; o < oct; o++) { const P = base << o; let n = sample(lats[o], P, x / size * P, y / size * P); if (billow) n = Math.abs(2 * n - 1); v += a * n; a *= 0.5; }
      out[y * size + x] = v; if (v < mn) mn = v; if (v > mx) mx = v; }
    for (let i = 0; i < out.length; i++) out[i] = (out[i] - mn) / (mx - mn); return out; };
  const R = chan(4, 5, 1, false), G = chan(8, 4, 31, true), Bc = chan(16, 3, 57, false), A = chan(4, 5, 91, false);
  NZ = { size, R, G };
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) { data[i * 4] = R[i] * 255; data[i * 4 + 1] = G[i] * 255; data[i * 4 + 2] = Bc[i] * 255; data[i * 4 + 3] = A[i] * 255; }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

// The cloud sea is a height field: broad swells, billowy mounds, smaller lumps on the mounds. Explicit LOD everywhere,
// because these lookups happen inside the march loop where the GPU cannot work out a mip level by itself.
export const CLOUD_TOP_GLSL = `
uniform sampler2D tN; uniform vec2 uWind; uniform vec4 uPuffs[8];
float cloudBase(vec2 xz, float L, out float rel){
  vec2 w = xz + uWind;
  float big = textureLod(tN, w / 11000.0, L - 5.4).r;
  float mid = textureLod(tN, w / 3300.0 + 0.31, L - 3.7).g;
  float sml = textureLod(tN, w / 870.0 + 0.77, L - 1.8).g;
  float tiny = textureLod(tN, w / 230.0 + 0.53, L + 0.15).g;
  rel = mid * 135.0 + sml * (0.35 + 0.9 * mid) * 40.0 + tiny * 7.0;
  float top = -98.0 + (big - 0.5) * 70.0 + rel;
  return top - max(top - 38.0, 0.0) * 0.72;
}
float cloudPuffs(vec2 xz){ float a = 0.0;
  for (int i = 0; i < 8; i++){ vec2 dd = xz - uPuffs[i].xy; a += uPuffs[i].w * exp(-dot(dd, dd) / (uPuffs[i].z * uPuffs[i].z)); }
  return a; }`;

// CPU copy (without the finest octave) so the player can skim over the mounds instead of sinking into them
const texel = (ch, u, v) => { const n = NZ.size; const x = (u - Math.floor(u)) * n - 0.5, y = (v - Math.floor(v)) * n - 0.5, x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
  const X0 = (x0 + n) % n, X1 = (x0 + 1 + n) % n, Y0 = (y0 + n) % n, Y1 = (y0 + 1 + n) % n, a = ch[Y0 * n + X0], b = ch[Y0 * n + X1], c = ch[Y1 * n + X0], d = ch[Y1 * n + X1];
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy; };
export function cloudTopCPU(x, z, wind, puffs) {
  if (!NZ) return 0; const wx = x + wind.x, wz = z + wind.y;
  const big = texel(NZ.R, wx / 11000, wz / 11000), mid = texel(NZ.G, wx / 3300 + 0.31, wz / 3300 + 0.31), sml = texel(NZ.G, wx / 870 + 0.77, wz / 870 + 0.77);
  let top = -98 + (big - 0.5) * 70 + mid * 135 + sml * (0.35 + 0.9 * mid) * 40 + 3; top -= Math.max(top - 38, 0) * 0.72;
  if (puffs) for (const p of puffs) { const dx = x - p.x, dz = z - p.y; top += p.w * Math.exp(-(dx * dx + dz * dz) / (p.z * p.z)); }
  return top;
}

// Soft effects that must sit over the ray-marched cloud sea (the ride's cloud and its wisps, wheel flames): put them on
// OVERLAY.layer and give their shaders OVERLAY_GLSL; Post draws them after the sea goes in, depth-tested by hand against
// the scene, with a soft fade where they meet geometry.
export const OVERLAY = { layer: 3, depth: { value: null }, res: { value: new THREE.Vector2(1, 1) }, nf: { value: new THREE.Vector2(0.3, 60000) } };
export const OVERLAY_GLSL = `uniform sampler2D tSceneDepth; uniform vec2 uRes, uNF;
  float ovLin(float d) { return uNF.x * uNF.y / (uNF.y - d * (uNF.y - uNF.x)); }
  float ovFade(float soft) { float sd = texture2D(tSceneDepth, gl_FragCoord.xy / uRes).r; if (gl_FragCoord.z > sd) return -1.0;
    return clamp((ovLin(sd) - ovLin(gl_FragCoord.z)) / soft, 0.0, 1.0); }`;
export const overlayUniforms = () => ({ tSceneDepth: OVERLAY.depth, uRes: OVERLAY.res, uNF: OVERLAY.nf });

// Post chain: scene (HDR, depth) -> cloud sea ray-march (half size) -> composite -> overlay -> bloom -> tone map, grade, grain.
export class Post {
  constructor(renderer, noiseTex) {
    this.r = renderer; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.sceneQ = new THREE.Scene(); this.sceneQ.add(this.quad);
    this.cloudScale = 0.5; this.rays = 0.4; this.time = 0; this.wind = new THREE.Vector2();
    this.puffs = []; for (let i = 0; i < 8; i++) this.puffs.push(new THREE.Vector4(0, 0, 1, 0));
    const vs = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
    const M = (fs, uniforms) => new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false });
    this.mCloud = M(`precision highp float; varying vec2 vUv;
      uniform sampler2D tDepth; uniform mat4 uInvProj, uCamWorld; uniform vec3 uCam; uniform float uNear, uFar, uTime, uPix;
      ${SKY_GLSL} ${CLOUD_TOP_GLSL}
      float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      const float Y1 = 92.0; const float SOFT = 16.0;
      void main(){
        float depth = texture2D(tDepth, vUv).r;
        vec4 c = uInvProj * vec4(vUv * 2.0 - 1.0, 1.0, 1.0); vec3 dv = normalize(c.xyz / c.w);
        vec3 rd = normalize((uCamWorld * vec4(dv, 0.0)).xyz);
        float sceneD = 1e9;
        if (depth < 0.9999999) { float zn = depth * 2.0 - 1.0; float zv = 2.0 * uNear * uFar / (uFar + uNear - zn * (uFar - uNear)); sceneD = zv / max(-dv.z, 1e-4); }
        vec3 ro = uCam; float t = 0.0;
        if (ro.y > Y1) { if (rd.y > -1e-4) { gl_FragColor = vec4(0.0); return; } t = (Y1 - ro.y) / rd.y; }
        float tEnd = min(sceneD, 90000.0);
        t += hash(gl_FragCoord.xy) * max(3.0, t * 0.008);
        vec3 acc = vec3(0.0); float trans = 1.0; float tHit = -1.0; bool spent = true;
        vec3 sunCol = vec3(1.46, 1.36, 1.20), amb = vec3(0.36, 0.45, 0.63);
        float sdot = max(dot(rd, SUN_DIR), 0.0), r2;
        for (int i = 0; i < 96; i++){
          if (t > tEnd || trans < 0.02) { spent = false; break; }
          vec3 p = ro + rd * t;
          if (p.y > Y1 + 2.0 && rd.y > 0.0) { spent = false; break; }
          float L = log2(max(t * uPix, 0.2)), rel;
          float base = cloudBase(p.xz, L, rel), top = base + cloudPuffs(p.xz);
          float d = top - p.y;
          float ms = max(3.0, t * 0.009);
          if (d > -SOFT - 12.0) {
            float det = textureLod(tN, (p.xz + uWind * 1.6) / 190.0 + p.y * 0.007, L + 0.4).b;
            float dens = smoothstep(-SOFT, 7.0, d + (det - 0.5) * 24.0);
            float stp = ms * 1.35;
            float a = 1.0 - exp(-dens * dens * 0.12 * stp);
            if (a > 0.002) {
              float e = 9.0 + t * 0.004;
              vec3 n = normalize(vec3(base - cloudBase(p.xz + vec2(e, 0.0), L, r2), e * 0.85, base - cloudBase(p.xz + vec2(0.0, e), L, r2)));
              float diff = smoothstep(-0.30, 0.85, dot(n, SUN_DIR));
              vec3 q = p + SUN_DIR * 34.0; float sh = smoothstep(-4.0, 14.0, cloudBase(q.xz, L, r2) - q.y);
              q = p + SUN_DIR * 95.0; sh = max(sh, smoothstep(-6.0, 26.0, cloudBase(q.xz, L + 1.0, r2) - q.y));
              q = p + SUN_DIR * 240.0; sh = max(sh, smoothstep(-8.0, 50.0, cloudBase(q.xz, L + 2.0, r2) - q.y));
              float ao = smoothstep(8.0, 100.0, rel), deep = clamp(d / 60.0, 0.0, 1.0);
              vec3 col = sunCol * diff * (1.0 - 0.92 * sh) * (1.0 + 0.5 * pow(sdot, 4.0)) + amb * (0.40 + 0.60 * ao) * (0.75 + 0.25 * n.y);
              col *= 1.0 - 0.25 * deep;
              acc += trans * a * col; trans *= 1.0 - a;
              if (tHit < 0.0) tHit = t;
            }
            t += stp;
          } else {
            t += max((-d - SOFT - 12.0) * 0.75, ms);
          }
        }
        // ran out of steps on a grazing ray: whatever is left is cloud too, seen through a lot of air
        if (spent && rd.y < 0.0 && trans > 0.02) { acc += trans * (sunCol * 0.42 + amb * 0.8); trans = 0.0; if (tHit < 0.0) tHit = t; }
        float al = 1.0 - trans;
        if (tHit < 0.0) tHit = t;
        // far clouds fade into the horizon colour of the sky
        float f = 1.0 - exp(-pow(tHit / 40000.0, 1.2) * 3.0);
        vec3 hz = skyBase(normalize(vec3(rd.x, 0.02, rd.z)));
        acc = mix(acc, hz * al, f);
        gl_FragColor = vec4(acc, al);
      }`, { tDepth: { value: null }, tN: { value: noiseTex }, uInvProj: { value: new THREE.Matrix4() }, uCamWorld: { value: new THREE.Matrix4() },
        uCam: { value: new THREE.Vector3() }, uNear: { value: 1 }, uFar: { value: 1 }, uTime: { value: 0 }, uPix: { value: 0.002 }, uWind: { value: this.wind }, uPuffs: { value: this.puffs } });
    // composite: put the clouds over the scene, picking the half-size cloud texel whose depth matches (no halos on roof edges)
    this.mComp = M(`varying vec2 vUv; uniform sampler2D t, tCloud, tDepth; uniform vec2 uCRes;
      void main(){ vec3 s = texture2D(t, vUv).rgb; float d0 = texture2D(tDepth, vUv).r;
        vec2 px = 1.0 / uCRes; vec2 base = (floor(vUv * uCRes - 0.5) + 0.5) * px; vec4 best = vec4(0.0); float wsum = 0.0;
        vec2 f = fract(vUv * uCRes - 0.5);
        for (int j = 0; j < 2; j++) for (int i = 0; i < 2; i++){ vec2 uv = base + vec2(float(i), float(j)) * px; float d = texture2D(tDepth, uv).r;
          float w = (i == 0 ? 1.0 - f.x : f.x) * (j == 0 ? 1.0 - f.y : f.y) + 1e-3; float sky0 = step(0.9999999, d0), sky1 = step(0.9999999, d);
          w *= mix(1.0, 0.02, abs(sky0 - sky1)); best += texture2D(tCloud, uv) * w; wsum += w; }
        vec4 c = best / wsum;
        gl_FragColor = vec4(s * (1.0 - c.a) + c.rgb, 1.0); }`, { t: { value: null }, tCloud: { value: null }, tDepth: { value: null }, uCRes: { value: new THREE.Vector2() } });
    this.mBright = M(`varying vec2 vUv; uniform sampler2D t; void main(){ vec3 c = texture2D(t, vUv).rgb; float l = dot(c, vec3(0.3, 0.59, 0.11));
      gl_FragColor = vec4(c * smoothstep(1.05, 2.4, l), 1.0); }`, { t: { value: null } });
    this.mBlur = M(`varying vec2 vUv; uniform sampler2D t; uniform vec2 d; void main(){ vec3 c = texture2D(t, vUv).rgb * 0.227;
      c += (texture2D(t, vUv + d * 1.385).rgb + texture2D(t, vUv - d * 1.385).rgb) * 0.316;
      c += (texture2D(t, vUv + d * 3.231).rgb + texture2D(t, vUv - d * 3.231).rgb) * 0.070; gl_FragColor = vec4(c, 1.0); }`, { t: { value: null }, d: { value: new THREE.Vector2() } });
    this.mRayMask = M(`varying vec2 vUv; uniform sampler2D t, tDepth; uniform vec2 uSun; uniform float uAsp; void main(){ vec3 c = texture2D(t, vUv).rgb; float l = dot(c, vec3(0.3, 0.59, 0.11));
      float r = length((vUv - uSun) * vec2(uAsp, 1.0)); float w = exp(-r * r * 14.0);
      gl_FragColor = vec4(c * smoothstep(1.1, 2.6, l) * w * step(0.9999999, texture2D(tDepth, vUv).r), 1.0); }`, { t: { value: null }, tDepth: { value: null }, uSun: { value: new THREE.Vector2() }, uAsp: { value: 1 } });
    this.mRays = M(`varying vec2 vUv; uniform sampler2D t; uniform vec2 uSun; uniform float uK;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main(){ vec2 d = (uSun - vUv) / 30.0; vec2 uv = vUv + d * hash(gl_FragCoord.xy); vec3 acc = vec3(0.0); float w = 1.0, ws = 0.0;
        for (int i = 0; i < 30; i++){ vec2 e = step(vec2(0.0), uv) * step(uv, vec2(1.0)); acc += texture2D(t, uv).rgb * w * e.x * e.y; ws += w; w *= 0.95; uv += d; }
        gl_FragColor = vec4(acc / ws * uK, 1.0); }`, { t: { value: null }, uSun: { value: new THREE.Vector2() }, uK: { value: 0 } });
    this.mOut = M(`varying vec2 vUv; uniform sampler2D t, b1, b2, tRays; uniform float uTime, uExposure, uFade;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main(){ vec3 c = texture2D(t, vUv).rgb; c += texture2D(b1, vUv).rgb * 0.22 + texture2D(b2, vUv).rgb * 0.30 + texture2D(tRays, vUv).rgb * vec3(1.0, 0.9, 0.74);
        c *= uExposure;
        c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14);
        float l = dot(c, vec3(0.299, 0.587, 0.114));
        c = mix(vec3(l), c, 1.08);                                              // colour kept: vermilion, teal tile and gold are the palette
        c = mix(c, c * c * (3.0 - 2.0 * c), 0.32);                              // a little more contrast
        c = mix(c, c * vec3(0.95, 1.0, 1.07), (1.0 - smoothstep(0.0, 0.45, l)) * 0.6);      // cool shadows
        c = mix(c, c * vec3(1.04, 1.01, 0.95), smoothstep(0.55, 1.0, l) * 0.6);             // warm highlights
        c = c * 0.982 + 0.012;                                                  // slightly lifted blacks, like a print
        c *= 1.0 - 0.22 * pow(length(vUv - 0.5) * 1.3, 2.6);
        c += (hash(vUv * 913.0 + fract(uTime) * 37.0) - 0.5) * 0.030 * (1.0 - 0.5 * l);   // grain
        c *= uFade;
        gl_FragColor = vec4(pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)), 1.0); }`,
      { t: { value: null }, b1: { value: null }, b2: { value: null }, tRays: { value: null }, uTime: { value: 0 }, uExposure: { value: 0.78 }, uFade: { value: 1 } });
    this.resize();
  }
  resize() {
    const s = this.r.getDrawingBufferSize(new THREE.Vector2()), w = Math.max(2, s.x), h = Math.max(2, s.y);
    const rt = (W, H, o = {}) => new THREE.WebGLRenderTarget(Math.max(2, W | 0), Math.max(2, H | 0), { type: THREE.HalfFloatType, depthBuffer: false, ...o });
    for (const k of ['scene', 'cloud', 'comp', 'half', 'q1', 'q2', 'e1', 'e2', 'r1', 'r2', 'r3']) this[k] && this[k].dispose();
    const dt = new THREE.DepthTexture(w, h); dt.type = THREE.UnsignedIntType; dt.minFilter = dt.magFilter = THREE.NearestFilter;
    this.scene = rt(w, h, { depthBuffer: true, samples: 4, depthTexture: dt });
    this.cloud = rt(w * this.cloudScale, h * this.cloudScale); this.cloud.texture.minFilter = this.cloud.texture.magFilter = THREE.NearestFilter;
    this.comp = rt(w, h);
    this.half = rt(w / 2, h / 2); this.q1 = rt(w / 4, h / 4); this.q2 = rt(w / 4, h / 4); this.e1 = rt(w / 8, h / 8); this.e2 = rt(w / 8, h / 8); this.r1 = rt(w / 4, h / 4); this.r2 = rt(w / 4, h / 4); this.r3 = rt(w / 4, h / 4);
  }
  pass(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.sceneQ, this.cam); }
  render(scene, camera, dt = 0) {
    const r = this.r; this.time += dt; this.wind.set(this.time * 5.5, this.time * 2.2);
    r.setRenderTarget(this.scene); r.render(scene, camera);
    const u = this.mCloud.uniforms; u.tDepth.value = this.scene.depthTexture; u.uInvProj.value.copy(camera.projectionMatrixInverse); u.uCamWorld.value.copy(camera.matrixWorld);
    u.uCam.value.setFromMatrixPosition(camera.matrixWorld); u.uNear.value = camera.near; u.uFar.value = camera.far; u.uTime.value = this.time; u.uPix.value = 2 * Math.tan(camera.fov * Math.PI / 360) / this.cloud.height;
    this.pass(this.mCloud, this.cloud);
    const c = this.mComp.uniforms; c.t.value = this.scene.texture; c.tCloud.value = this.cloud.texture; c.tDepth.value = this.scene.depthTexture; c.uCRes.value.set(this.cloud.width, this.cloud.height);
    this.pass(this.mComp, this.comp);
    OVERLAY.depth.value = this.scene.depthTexture; OVERLAY.res.value.set(this.comp.width, this.comp.height); OVERLAY.nf.value.set(camera.near, camera.far);
    const lm = camera.layers.mask, ac = r.autoClear; camera.layers.set(OVERLAY.layer); r.autoClear = false; r.setRenderTarget(this.comp); r.render(scene, camera); r.autoClear = ac; camera.layers.mask = lm;
    this.mBright.uniforms.t.value = this.comp.texture; this.pass(this.mBright, this.half);
    const blur = (src, tmp, dst) => { const b = this.mBlur.uniforms; b.t.value = src.texture; b.d.value.set(1 / tmp.width, 0); this.pass(this.mBlur, tmp);
      b.t.value = tmp.texture; b.d.value.set(0, 1 / dst.height); this.pass(this.mBlur, dst); };
    blur(this.half, this.q1, this.q2); blur(this.q2, this.e1, this.e2);
    // shafts: only when the sun is in front; two smears, the second one stretching the first
    const sp = this._sp || (this._sp = new THREE.Vector3()); sp.setFromMatrixPosition(camera.matrixWorld).addScaledVector(SUN, 1e5).project(camera);
    const fwd = this._fw || (this._fw = new THREE.Vector3()); camera.getWorldDirection(fwd); const facing = fwd.dot(SUN), su = sp.x * 0.5 + 0.5, sv = sp.y * 0.5 + 0.5;
    const off = Math.max(0, Math.max(Math.abs(sp.x), Math.abs(sp.y)) - 1), rk = facing > 0.05 ? Math.min(1, (facing - 0.05) * 4) * Math.max(0, 1 - off * 1.1) : 0;
    if (rk > 0.002) { const m = this.mRayMask.uniforms; m.uSun.value.set(su, sv); m.uAsp.value = camera.aspect; m.t.value = this.scene.texture;     // before the clouds go in: the cloud sea has no depth and must not glow m.tDepth.value = this.scene.depthTexture; this.pass(this.mRayMask, this.r1);
      const y = this.mRays.uniforms; y.uSun.value.set(su, sv); y.uK.value = 1; y.t.value = this.r1.texture; this.pass(this.mRays, this.r2); y.uK.value = rk * this.rays; y.t.value = this.r2.texture; this.pass(this.mRays, this.r3); }
    else if (this._rk > 0.002) { r.setRenderTarget(this.r3); r.clear(); }
    this._rk = rk;
    const o = this.mOut.uniforms; o.tRays.value = this.r3.texture; o.t.value = this.comp.texture; o.b1.value = this.q2.texture; o.b2.value = this.e2.texture; o.uTime.value = this.time;
    this.pass(this.mOut, null);
  }
}

// Planar mirror for the lake and the polished floor round it: whatever is tagged with layer 1, seen from under the plane.
// Standard materials are patched to mix that picture into their own shading, so shadows, fog and the sky fallback stay.
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _n = new THREE.Vector3(), _o = new THREE.Vector3(), _rot = new THREE.Matrix4(), _pl = new THREE.Plane(), _cl = new THREE.Vector4(), _q = new THREE.Vector4(), _sz = new THREE.Vector2();
export class Mirror {
  constructor(y, cx, cz, reach, scale = 0.6) {
    this.y = y; this.cx = cx; this.cz = cz; this.reach = reach; this.scale = scale; this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 2 });
    this.cam = new THREE.PerspectiveCamera(); this.cam.layers.set(1); this.tm = { value: new THREE.Matrix4() }; this.on = { value: 0 }; this.time = { value: 0 }; this.drawn = false;
  }
  patch(mat, o = {}) {
    const mix = (o.mix ?? 0.8).toFixed(3), rip = (o.ripple ?? 0).toFixed(4), tint = o.tint ?? [1, 1, 1];
    mat.onBeforeCompile = sh => { Object.assign(sh.uniforms, { tRefl: { value: this.rt.texture }, uTM: this.tm, uOn: this.on, uTimeM: this.time });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 uTM; varying vec4 vRefl; varying vec3 vWorldM;')
        .replace('#include <project_vertex>', '#include <project_vertex>\n vec4 wm = modelMatrix * vec4(transformed, 1.0); vWorldM = wm.xyz; vRefl = uTM * wm;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tRefl; uniform float uOn, uTimeM; varying vec4 vRefl; varying vec3 vWorldM;\n' + NOISE_GLSL)
        .replace('#include <opaque_fragment>', `{ vec3 vv = cameraPosition - vWorldM; float dd = length(vv); vv /= dd; vec2 rp = vWorldM.xz;
          vec2 rg = vec2(vnoise(rp * 0.09 + uTimeM * vec2(0.20, 0.12)) - vnoise(rp * 0.09 + vec2(3.1, 1.7) - uTimeM * vec2(0.16, 0.19)), vnoise(rp * 0.11 + 5.0 + uTimeM * vec2(-0.14, 0.18)) - vnoise(rp * 0.08 + 9.0 + uTimeM * vec2(0.11, -0.15))) * (${rip} / (1.0 + dd * 0.0015));
          vec3 rc = texture2D(tRefl, clamp(vRefl.xy / vRefl.w + rg, 0.002, 0.998)).rgb * vec3(${tint.map(v => v.toFixed(3)).join(', ')});
          float fr = pow(1.0 - clamp(vv.y, 0.0, 1.0), 4.0);
          outgoingLight = mix(outgoingLight, rc, uOn * (${mix} + (1.0 - ${mix}) * fr)); }
        #include <opaque_fragment>`); };
    mat.customProgramCacheKey = () => 'mirror' + mix + rip + tint.join(); return mat;
  }
  update(renderer, scene, camera, time) {
    this.time.value = time; const cp = _a.setFromMatrixPosition(camera.matrixWorld), near = Math.hypot(cp.x - this.cx, cp.z - this.cz) < this.reach && cp.y > this.y + 0.5;
    this.on.value += ((near ? 1 : 0) - this.on.value) * 0.1; if (!near && this.on.value < 0.01) { this.on.value = 0; return; }
    renderer.getDrawingBufferSize(_sz); const w = Math.max(4, _sz.x * this.scale | 0), h = Math.max(4, _sz.y * this.scale | 0); if (this.rt.width !== w || this.rt.height !== h) this.rt.setSize(w, h);
    const n = _n.set(0, 1, 0), o = _o.set(0, this.y, 0), vc = this.cam;
    _rot.extractRotation(camera.matrixWorld); _b.set(0, 0, -1).applyMatrix4(_rot).add(cp); _c.subVectors(o, _b).reflect(n).negate().add(o);
    vc.position.subVectors(o, cp).reflect(n).negate().add(o); vc.up.set(0, 1, 0).applyMatrix4(_rot).reflect(n); vc.lookAt(_c);
    vc.near = camera.near; vc.far = camera.far; vc.updateMatrixWorld(); vc.projectionMatrix.copy(camera.projectionMatrix);
    this.tm.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(vc.projectionMatrix).multiply(vc.matrixWorldInverse);
    // slanted near plane: nothing under the mirror gets into the picture
    _pl.setFromNormalAndCoplanarPoint(n, o).applyMatrix4(vc.matrixWorldInverse); _cl.set(_pl.normal.x, _pl.normal.y, _pl.normal.z, _pl.constant); const pm = vc.projectionMatrix.elements;
    _q.set((Math.sign(_cl.x) + pm[8]) / pm[0], (Math.sign(_cl.y) + pm[9]) / pm[5], -1, (1 + pm[10]) / pm[14]); _cl.multiplyScalar(2 / _cl.dot(_q));
    pm[2] = _cl.x; pm[6] = _cl.y; pm[10] = _cl.z + 1 - 0.003; pm[14] = _cl.w; vc.projectionMatrixInverse.copy(vc.projectionMatrix).invert();
    const old = renderer.getRenderTarget(), sa = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(this.rt); renderer.clear(); renderer.render(scene, vc); renderer.setRenderTarget(old); renderer.shadowMap.autoUpdate = sa; this.drawn = true;
  }
}
