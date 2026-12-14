// Atmospheric transport, the cloud deck, planar water and display transform.
import * as THREE from 'three';
import {Contact} from './contact.js';
import {CEILING,volumeFragment} from './vapour.js';
import {SUN,MOON,SKY_GLSL} from './daylight.js';
export {SUN,MOON,SKY_GLSL,makeSky,getDawn} from './daylight.js';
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
    float extinction=fogDensity * fogD * (.21+.79*fInt);
    // An inversion sits over the sea, separating low foothills from the
    // more saturated crests. Only distant ridges use the extra path.
    float elev=cameraPosition.y+fogW.y;
    extinction+=smoothstep(3100.,13750.,fogD)*(.19+1.04*exp(-max(0.,elev)/460.));
    float fogFactor = 1.0 - exp(-extinction);
  #else
    float fogFactor = smoothstep(fogNear, fogFar, fogD);
  #endif
  #ifndef FOG_SCALE
    #define FOG_SCALE 1.0
  #endif
  vec3 fogCol = skyBase(normalize(vec3(fogDir.x, max(fogDir.y, 0.0) * 0.55 + 0.02, fogDir.z)));
  vec3 scatter=vec3(fogFactor);
  #ifdef FOG_EXP2
    scatter = 1.-exp(-extinction*vec3(.9,1.,1.18));
  #endif
  gl_FragColor.rgb=mix(gl_FragColor.rgb,fogCol,clamp(scatter*FOG_SCALE,0.,1.));
#endif`;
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
  NZ = { size, R, G, A };
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) { data[i * 4] = R[i] * 255; data[i * 4 + 1] = G[i] * 255; data[i * 4 + 2] = Bc[i] * 255; data[i * 4 + 3] = A[i] * 255; }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

// A waterfall lifts the sea here and the lake cuts into it there. These broad
// offsets stay put while the noise flows. Bake their sum once into an R16F
// map instead of evaluating every Gaussian at every step of every ray.
function puffField(puffs) {
  const size = puffs.length ? 768 : 1;
  const bounds = new THREE.Box2();
  for (const p of puffs) {
    bounds.expandByPoint(new THREE.Vector2(p.x-4*p.z,p.y-4*p.z));
    bounds.expandByPoint(new THREE.Vector2(p.x+4*p.z,p.y+4*p.z));
  }
  if (!puffs.length) bounds.set(new THREE.Vector2(),new THREE.Vector2(1,1));
  const span = bounds.getSize(new THREE.Vector2()), min = bounds.min;
  const rect = new THREE.Vector4(min.x,min.y,1/span.x,1/span.y);
  const heights = new Float32Array(size*size), xWeight = new Float32Array(size);
  for (const p of puffs) {
    for (let x=0;x<size;x++) {
      const dx = (min.x+(x+.5)*span.x/size-p.x)/p.z;
      xWeight[x] = Math.exp(-dx*dx);
    }
    for (let y=0;y<size;y++) {
      const dy = (min.y+(y+.5)*span.y/size-p.y)/p.z;
      if (Math.abs(dy)>4) continue;
      const w = p.w * Math.exp(-dy*dy);
      for (let x=0;x<size;x++) heights[y*size+x]+=xWeight[x]*w;
    }
  }
  const values = new Uint16Array(heights.length);
  for (let i=0;i<values.length;i++) values[i] = THREE.DataUtils.toHalfFloat(heights[i]);
  const map = new THREE.DataTexture(values, size, size, THREE.RedFormat, THREE.HalfFloatType);
  map.minFilter=map.magFilter=THREE.LinearFilter;
  map.needsUpdate=true;
  return {rect,map};
}

// The cloud sea is a height field: broad swells, billowy mounds, smaller lumps on the mounds. Explicit LOD everywhere,
// because these lookups happen inside the march loop where the GPU cannot work out a mip level by itself.
export const CLOUD_TOP_GLSL = `
uniform sampler2D tN, tPuffs; uniform vec2 uWind; uniform vec4 uPuffRect;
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
float cloudPuffs(vec2 xz){
  return textureLod(tPuffs,(xz-uPuffRect.xy)*uPuffRect.zw,0.).r;
}`;

// CPU copy (without the finest octave) so the player can skim over the mounds instead of sinking into them
const texel = (ch, u, v, n=NZ.size) => { const x = (u - Math.floor(u)) * n - 0.5, y = (v - Math.floor(v)) * n - 0.5, x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
  const X0 = (x0 + n) % n, X1 = (x0 + 1 + n) % n, Y0 = (y0 + n) % n, Y1 = (y0 + 1 + n) % n, a = ch[Y0 * n + X0], b = ch[Y0 * n + X1], c = ch[Y1 * n + X0], d = ch[Y1 * n + X1];
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy; };
export function cloudTopCPU(x, z, wind, puffs) {
  if (!NZ) return 0; const wx = x + wind.x, wz = z + wind.y;
  if(NZ.top){
    const a=texel(NZ.R,wx/12000,wz/12000)-.5,b=texel(NZ.A,wx/12000,wz/12000)-.5;
    let h=texel(NZ.top,(wx+410*a)/3200,(wz+410*b)/3200,208)+a*106+b*62;
    for(const p of puffs||[]){const dx=(x-p.x)/p.z,dz=(z-p.y)/p.z;h+=p.w*Math.exp(-dx*dx-dz*dz);}
    return h;
  }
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

const SEA_CEILING = CEILING;
// Scene (HDR + depth), optional cloud sea and particles, bloom and final grade.
export class Post {
  constructor(renderer, noiseTex, puffs=[], volume=null, sunlight=null) {
    this.r = renderer; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.sceneQ = new THREE.Scene(); this.sceneQ.add(this.quad);
    this.cloudScale = 0.5; this.rays = 0.16; this.time = 0; this.wind = new THREE.Vector2();
    this.puffs = puffs;
    this.cloudProjection = new THREE.Matrix4();
    const field = puffField(puffs);
    const vs = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
    const M = (fs, uniforms) => new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false });
    this.mCloud = M(`precision highp float; varying vec2 vUv;
      uniform sampler2D tDepth; uniform mat4 uInvProj, uCamWorld; uniform vec3 uCam; uniform float uNear, uFar, uTime, uPix;
      ${SKY_GLSL} ${CLOUD_TOP_GLSL}
      float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      const float Y1 = ${SEA_CEILING.toFixed(1)}; const float SOFT = 16.0;
      void main(){
        float depth = texture2D(tDepth, vUv).r;
        vec4 c = uInvProj * vec4(vUv * 2.0 - 1.0, 1.0, 1.0); vec3 dv = normalize(c.xyz / c.w);
        vec3 rd = normalize((uCamWorld * vec4(dv, 0.0)).xyz);
        float sceneD = 1e9;
        if (depth < 0.9999999) { float zn = depth * 2.0 - 1.0; float zv = 2.0 * uNear * uFar / (uFar + uNear - zn * (uFar - uNear)); sceneD = zv / max(-dv.z, 1e-4); }
        vec3 ro = uCam; float t = 0.0;
        if (ro.y > Y1) { if (rd.y > -1e-4) { gl_FragColor = vec4(0.0); return; } t = (Y1 - ro.y) / rd.y; }
        float tEnd = min(sceneD, 90000.0);
        if (t>=tEnd) { gl_FragColor=vec4(0.0); return; }
        t += hash(gl_FragCoord.xy) * max(3.0, t * 0.008);
        vec3 acc = vec3(0.0); float trans = 1.0; float tHit = -1.0; bool spent = true;
        vec3 sunCol=vec3(.92,.786,.60),amb=vec3(.245,.295,.39);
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
        uCam: { value: new THREE.Vector3() }, uNear: { value: 1 }, uFar: { value: 1 }, uTime: { value: 0 }, uPix: { value: 0.002 }, uWind: { value: this.wind }, tPuffs: { value: field.map }, uPuffRect: { value: field.rect } });
    if(volume) {
      NZ.top=volume.top;
      this.light=sunlight;
      this.mCloud.fragmentShader=volumeFragment;
      Object.assign(this.mCloud.uniforms,{
        vapour:{value:volume.body},froth:{value:volume.detail},
        spacing:{value:1},fieldShadow:{value:sunlight.shadow.matrix},tShadow:{value:null}
      });
    }
    // composite: put the clouds over the scene, picking the half-size cloud texel whose depth matches (no halos on roof edges)
    this.mComp = M(`varying vec2 vUv; uniform sampler2D t, tCloud, tDepth; uniform vec2 uCRes; uniform vec4 uAbove;
      void main(){ vec3 s = texture2D(t, vUv).rgb; float d0 = texture2D(tDepth, vUv).r;
        // Both camera and visible surface are above the highest possible
        // cloud. A full-resolution roof edge must never pull in cloud colour.
        vec4 hit = vec4(vUv*2.-1., d0*2.-1., 1.);
        if(dot(uAbove,hit)>.002) { gl_FragColor = vec4(s,1.); return; }
        vec2 px = 1.0 / uCRes; vec2 base = (floor(vUv * uCRes - 0.5) + 0.5) * px; vec4 best = vec4(0.0); float wsum = 0.0;
        vec2 f = fract(vUv * uCRes - 0.5);
        for (int j = 0; j < 2; j++) for (int i = 0; i < 2; i++){ vec2 uv = base + vec2(float(i), float(j)) * px; float d = texture2D(tDepth, uv).r;
          float w = (i == 0 ? 1.0 - f.x : f.x) * (j == 0 ? 1.0 - f.y : f.y) + 1e-3; float sky0 = step(0.9999999, d0), sky1 = step(0.9999999, d);
          w *= mix(1.0, 0.02, abs(sky0 - sky1)); best += texture2D(tCloud, uv) * w; wsum += w; }
        vec4 c = best / wsum;
        gl_FragColor = vec4(s * (1.0 - c.a) + c.rgb, 1.0); }`, { t: { value: null }, tCloud: { value: null }, tDepth: { value: null }, uCRes: { value: new THREE.Vector2() }, uAbove: { value:new THREE.Vector4() } });
    // Prevent one invalid half-float on a subpixel silhouette from
    // poisoning both bloom pyramids or travelling along a light shaft.
    const brightInput=`vec3 c=texture2D(t,vUv).rgb;
      if(any(isnan(c))||any(isinf(c)))c=vec3(0.);
      float l=dot(c,vec3(.3,.59,.11));`;
    this.mBright = M(`varying vec2 vUv; uniform sampler2D t; void main(){ ${brightInput}
      gl_FragColor = vec4(c * smoothstep(1.05, 2.4, l), 1.0); }`, { t: { value: null } });
    this.mBlur = M(`varying vec2 vUv; uniform sampler2D t; uniform vec2 d; void main(){ vec3 c = texture2D(t, vUv).rgb * 0.227;
      c += (texture2D(t, vUv + d * 1.385).rgb + texture2D(t, vUv - d * 1.385).rgb) * 0.316;
      c += (texture2D(t, vUv + d * 3.231).rgb + texture2D(t, vUv - d * 3.231).rgb) * 0.070; gl_FragColor = vec4(c, 1.0); }`, { t: { value: null }, d: { value: new THREE.Vector2() } });
    this.mRayMask = M(`varying vec2 vUv; uniform sampler2D t, tDepth; uniform vec2 uSun; uniform float uAsp; void main(){ ${brightInput}
      float r = length((vUv - uSun) * vec2(uAsp, 1.0)); float w = exp(-r * r * 14.0);
      gl_FragColor = vec4(c * smoothstep(1.1, 2.6, l) * w * step(0.9999999, texture2D(tDepth, vUv).r), 1.0); }`, { t: { value: null }, tDepth: { value: null }, uSun: { value: new THREE.Vector2() }, uAsp: { value: 1 } });
    this.mRays = M(`varying vec2 vUv; uniform sampler2D t; uniform vec2 uSun; uniform float uK;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main(){ vec2 d = (uSun - vUv) / 30.0; vec2 uv = vUv + d * hash(gl_FragCoord.xy); vec3 acc = vec3(0.0); float w = 1.0, ws = 0.0;
        for (int i = 0; i < 30; i++){ vec2 e = step(vec2(0.0), uv) * step(uv, vec2(1.0)); acc += texture2D(t, uv).rgb * w * e.x * e.y; ws += w; w *= 0.95; uv += d; }
        gl_FragColor = vec4(acc / ws * uK, 1.0); }`, { t: { value: null }, uSun: { value: new THREE.Vector2() }, uK: { value: 0 } });
    // Portrait review only. Separated depth-rejected taps keep the backdrop out of the face.
    this.portraitBlur = M(`varying vec2 vUv; uniform vec2 delta, focus; uniform sampler2D t, depth;
      void main(){
        vec3 col=texture2D(t,vUv).rgb;
        float d0=texture2D(depth,vUv).r;
        if(d0>focus.x){
          vec3 sharp=col;
          float w=1.;
          for(int i=1;i<=12;++i){
            vec2 dx=delta*float(i); float k=exp(-.014*float(i*i));
            vec2 u1=vUv+dx, u2=vUv-dx;
            float a=step(focus.x,texture2D(depth,u1).r)*k,b=step(focus.x,texture2D(depth,u2).r)*k;
            col+=a*texture2D(t,u1).rgb+b*texture2D(t,u2).rgb;
            w+=a+b;
          }
          col=mix(sharp,col/w,smoothstep(focus.x,focus.y,d0));
        }
        gl_FragColor=vec4(col,1.);
      }`,{t:{value:null},depth:{value:null},delta:{value:new THREE.Vector2()},focus:{value:new THREE.Vector2()}});
    this.mOut = M(`varying vec2 vUv; uniform sampler2D t, b1, b2, tRays; uniform float uTime, uExposure, uFade, uPortrait, uSharp, uShaft, uEdgeBlend; uniform vec2 uTexel;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      // Bounded local contrast in linear light. Leave silhouettes, speculars
      // and the portrait's out-of-focus background alone.
      vec3 clarity(vec3 c) {
        vec2 dx = vec2(uTexel.x,0.), dy = vec2(0.,uTexel.y);
        vec3 n = texture2D(t,vUv+dy).rgb, s = texture2D(t,vUv-dy).rgb;
        vec3 e = texture2D(t,vUv+dx).rgb, w = texture2D(t,vUv-dx).rgb;
        vec3 lo = min(min(n,s),min(e,w)), hi = max(max(n,s),max(e,w));
        float span = dot(hi-lo,vec3(0.27,0.62,0.11));
        vec3 limit = .14 * (min(c,vec3(0.85))+.015);
        float gain = uSharp * (1.0 - 0.75*uPortrait) * (1.0-smoothstep(.22,.9,span));
        vec3 avg = (n+s+e+w)*.25;
        vec3 crisp = c + clamp((c-avg)*gain,-limit,limit);
        // For devices without multisampling use the same four taps to soften
        // diagonal high-contrast steps. Protect straight edges and textural grain.
        if(uEdgeBlend>0.) {
          vec3 weights=vec3(.27,.62,.11);
          float ax=abs(dot(e-w,weights)), ay=abs(dot(n-s,weights));
          float diag=2.*min(ax,ay)/max(.001,ax+ay);
          float contrast=smoothstep(.14,.5,span);
          crisp=mix(crisp, min(avg,c+vec3(.42)),.34*diag*contrast);
        }
        return crisp;
      }
      void main(){
        vec3 c = texture2D(t, vUv).rgb;
        if (uSharp>0.) {
          vec3 sharp=clarity(c);
          if(!any(isnan(sharp))&&!any(isinf(sharp)))c=sharp;
        }
        c += texture2D(b1, vUv).rgb * 0.07 + texture2D(b2, vUv).rgb * 0.092;
        if(uShaft>0.) c += texture2D(tRays, vUv).rgb * vec3(1.0, 0.9, 0.74);
        c *= uExposure;
        // Soft camera response, including a short toe for shaded wood and a
        // long shoulder for mist. Compress chroma gently near saturation.
        c=max(c,0.);
        float l=dot(c,vec3(.2126,.7152,.0722));
        c=mix(vec3(l),c,.94);
        c=c*(c+.045)/(c*(c+.56)+.167);
        c+=vec3(.001,.0015,.0022);
        c*=1.-.14*pow(length(vUv-.5)*1.3,2.6);
        // Dither once at display precision. Film grain in linear shadows used
        // to bury roof details in changing black and white flecks.
        float noise = fract(52.982*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715))));
        c = pow(clamp(c*uFade,0.0,1.0),vec3(1.0/2.2));
        gl_FragColor = vec4(c + (noise-.5)/255.0, 1.0); }`,
      { t: { value: null }, b1: { value: null }, b2: { value: null }, tRays: { value: null }, uTime: { value: 0 }, uExposure: { value: 1.04 }, uTexel: {value: new THREE.Vector2()}, uSharp: {value: 0.46}, uEdgeBlend: {value: 0}, uShaft: {value: 0}, uPortrait: { value: 0 }, uFade: { value: 1 } });
    this.samples=4;this.occlusion=640000;this.contact=new Contact(M,this.mComp);
  }
  resize() {
    const s = this.r.getDrawingBufferSize(new THREE.Vector2()), w = Math.max(2, s.x), h = Math.max(2, s.y);
    const rt = (W, H, o = {}) => new THREE.WebGLRenderTarget(Math.max(2, W | 0), Math.max(2, H | 0), { type: THREE.HalfFloatType, depthBuffer: false, ...o });
    this.contact.resize(w,h,this.occlusion);
    const cw=Math.max(2,w*this.cloudScale|0), ch=Math.max(2,h*this.cloudScale|0);
    if (this.cloud?.width !== cw || this.cloud.height !== ch) {
      this.cloud?.dispose();
      this.cloud=rt(cw,ch);
      this.cloud.texture.minFilter=this.cloud.texture.magFilter=THREE.NearestFilter;
    }
    if(this.scene?.width===w && this.scene.height===h && this.scene.samples===this.samples)return;
    for (const k of ['scene', 'comp', 'half', 'q1', 'q2', 'e1', 'e2', 'r1', 'r2', 'r3']) this[k] && this[k].dispose();
    const dt = new THREE.DepthTexture(w, h); dt.type = THREE.UnsignedIntType; dt.minFilter = dt.magFilter = THREE.NearestFilter;
    this.scene = rt(w, h, { depthBuffer: true, samples: this.samples, depthTexture: dt });
    this.portraitBuffer?.dispose(); this.portraitBuffer=null;
    this.comp = rt(w, h);
    this.mOut.uniforms.uTexel.value.set(1/w,1/h);
    this.half = rt(w / 2, h / 2); this.q1 = rt(w / 4, h / 4); this.q2 = rt(w / 4, h / 4); this.e1 = rt(w / 8, h / 8); this.e2 = rt(w / 8, h / 8); this.r1 = rt(w / 4, h / 4); this.r2 = rt(w / 4, h / 4); this.r3 = rt(w / 4, h / 4);
  }
  pass(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.sceneQ, this.cam); }
  render(scene, camera, dt = 0) {
    const r = this.r; this.time += dt; this.wind.set(this.time * 5.5, this.time * 2.2);
    this.beforeScene?.(r);
    r.setRenderTarget(this.scene); r.render(scene, camera);
    const u = this.mCloud.uniforms; u.tDepth.value = this.scene.depthTexture; u.uInvProj.value.copy(camera.projectionMatrixInverse); u.uCamWorld.value.copy(camera.matrixWorld);
    u.uCam.value.setFromMatrixPosition(camera.matrixWorld); u.uNear.value = camera.near; u.uFar.value = camera.far; u.uTime.value = this.time; u.uPix.value = 2 * Math.tan(camera.fov * Math.PI / 360) / this.cloud.height;
    if(this.light){
      u.tShadow.value=this.light.shadow.map?.texture;
      u.spacing.value=this.cloudScale<.46?1.42:this.cloudScale>.62?.82:1.;
    }
    const zoom=camera.userData.portrait||0;
    const c = this.mComp.uniforms, plane = c.uAbove.value;
    plane.set(0,0,0,0);
    if (u.uCam.value.y>SEA_CEILING) {
      const m = this.cloudProjection.multiplyMatrices(camera.matrixWorld,camera.projectionMatrixInverse);
      plane.set(0,1,0,-SEA_CEILING).applyMatrix4(m.transpose());
    }
    // If the entire view volume is above the cloud layer the untouched HDR
    // scene can feed bloom/tonemapping directly. Particles need a writable copy.
    const clear = plane.w-Math.abs(plane.x)-Math.abs(plane.y)-Math.abs(plane.z)>.002;
    let colour=this.scene.texture;
    // At altitude with no ground or cloud in front, contact cannot have
    // any effect on the sky. The overlay and portrait remain independent.
    const clearSky=clear && u.uCam.value.y>1430.;
    if (!clear || this.overlay || zoom>.01 || this.occlusion>0 && !clearSky) {
      this.contact.run(this,camera);
      if(!clear)this.pass(this.mCloud,this.cloud);
      c.t.value = this.scene.texture;
      c.tCloud.value = this.cloud.texture;
      c.tDepth.value = this.scene.depthTexture;
      c.uCRes.value.set(this.cloud.width,this.cloud.height);
      this.pass(this.mComp,this.comp);
      colour=this.comp.texture;
    }
    if (this.overlay) {
      OVERLAY.depth.value = this.scene.depthTexture;
      OVERLAY.res.value.set(this.comp.width, this.comp.height);
      OVERLAY.nf.value.set(camera.near, camera.far);
      const lm = camera.layers.mask, ac = r.autoClear;
      camera.layers.set(OVERLAY.layer);
      r.autoClear = false;
      try {
        r.setRenderTarget(this.comp);
        r.render(scene, camera);
      } finally { r.autoClear=ac; camera.layers.mask=lm; }
    }
    this.mOut.uniforms.uPortrait.value=zoom;
    if(zoom>.01) {
      this.portraitBuffer??=this.comp.clone();
      const u=this.portraitBlur.uniforms, h=zoom*.0025;
      // Keep the viewed fingers and the entire width of the hem in
      // focus even when changing the lens near plane or moving in.
      const focus=camera.userData.focus;
      if(focus){
        const A=camera.far/(camera.far-camera.near),B=A*camera.near;
        u.focus.value.set(A-B/focus[0],A-B/focus[1]);
      }else u.focus.value.set(.979,.97901);
      u.depth.value=this.scene.depthTexture;u.delta.value.set(h/camera.aspect,0);
      u.t.value=this.comp.texture; this.pass(this.portraitBlur,this.portraitBuffer);
      u.delta.value.set(0,h);u.t.value=this.portraitBuffer.texture;this.pass(this.portraitBlur,this.comp);
    }
    this.mBright.uniforms.t.value = colour; this.pass(this.mBright, this.half);
    const blur = (src, tmp, dst) => { const b = this.mBlur.uniforms; b.t.value = src.texture; b.d.value.set(1 / tmp.width, 0); this.pass(this.mBlur, tmp);
      b.t.value = tmp.texture; b.d.value.set(0, 1 / dst.height); this.pass(this.mBlur, dst); };
    blur(this.half, this.q1, this.q2); blur(this.q2, this.e1, this.e2);
    // shafts: only when the sun is in front; two smears, the second one stretching the first
    const sp = this._sp || (this._sp = new THREE.Vector3()); sp.setFromMatrixPosition(camera.matrixWorld).addScaledVector(SUN, 1e5).project(camera);
    const fwd = this._fw || (this._fw = new THREE.Vector3()); camera.getWorldDirection(fwd); const facing = fwd.dot(SUN), su = sp.x * 0.5 + 0.5, sv = sp.y * 0.5 + 0.5;
    const off = Math.max(0, Math.max(Math.abs(sp.x), Math.abs(sp.y)) - 1), rk = this.rays > 0 && facing > 0.05 ? Math.min(1, (facing - 0.05) * 4) * Math.max(0, 1 - off * 1.1) : 0;
    if (rk > 0.002) { const m = this.mRayMask.uniforms; m.uSun.value.set(su, sv); m.uAsp.value = camera.aspect; m.t.value = this.scene.texture;     // Use the sky before cloud compositing.
      m.tDepth.value = this.scene.depthTexture; this.pass(this.mRayMask, this.r1);
      const y = this.mRays.uniforms; y.uSun.value.set(su, sv); y.uK.value = 1; y.t.value = this.r1.texture; this.pass(this.mRays, this.r2); y.uK.value = rk * this.rays; y.t.value = this.r2.texture; this.pass(this.mRays, this.r3); }
    this.mOut.uniforms.uShaft.value = rk > 0.002 ? 1 : 0;
    const o = this.mOut.uniforms; o.tRays.value = this.r3.texture; o.t.value = colour; o.b1.value = this.q2.texture; o.b2.value = this.e2.texture; o.uTime.value = this.time;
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
    this.vp = new THREE.Matrix4(); this.frustum = new THREE.Frustum();
    this.lastView = new THREE.Matrix4(); this.lastProjection = new THREE.Matrix4(); this.lastTime = -1;
    this.extent = new THREE.Box3(new THREE.Vector3(cx-840, y-1, cz-840), new THREE.Vector3(cx+840, y+2, cz+840));
  }
  patch(mat, o = {}) {
    const mix = (o.mix ?? 0.8).toFixed(3), rip = (o.ripple ?? 0).toFixed(4), tint = o.tint ?? [1, 1, 1];
    const compile=mat.onBeforeCompile, key=mat.customProgramCacheKey();
    mat.onBeforeCompile = (sh,renderer) => { compile.call(mat,sh,renderer); Object.assign(sh.uniforms, { tRefl: { value: this.rt.texture }, uTM: this.tm, uOn: this.on, uTimeM: this.time });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 uTM; varying vec4 vRefl; varying vec3 vWorldM;')
        .replace('#include <project_vertex>', '#include <project_vertex>\n vec4 wm = modelMatrix * vec4(transformed, 1.0); vWorldM = wm.xyz; vRefl = uTM * wm;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tRefl; uniform float uOn, uTimeM; varying vec4 vRefl; varying vec3 vWorldM;\n' + NOISE_GLSL)
        .replace('#include <opaque_fragment>', `{ vec3 vv = cameraPosition - vWorldM; float dd = length(vv); vv /= dd; vec2 rp = vWorldM.xz;
          vec2 rg = vec2(vnoise(rp * 0.09 + uTimeM * vec2(0.20, 0.12)) - vnoise(rp * 0.09 + vec2(3.1, 1.7) - uTimeM * vec2(0.16, 0.19)), vnoise(rp * 0.11 + 5.0 + uTimeM * vec2(-0.14, 0.18)) - vnoise(rp * 0.08 + 9.0 + uTimeM * vec2(0.11, -0.15))) * (${rip} / (1.0 + dd * 0.0015));
          vec3 rc = uOn > 0.0 ? texture2D(tRefl, clamp(vRefl.xy / max(1e-5,vRefl.w) + rg + (grainNR.xy-.5)*.032, 0.002, 0.998)).rgb * vec3(${tint.map(v => v.toFixed(3)).join(', ')}) : vec3(0.0);
          float fr = pow(1.0 - clamp(vv.y, 0.0, 1.0), 4.0);
          outgoingLight = mix(outgoingLight, rc, uOn * (${mix} + 0.275 * fr)*(.38+.57*finish+.46*(1.-grainNR.z))); }
        #include <opaque_fragment>`); };
    mat.customProgramCacheKey = () => key+'mirror' + mix + rip + tint.join(); return mat;
  }
  update(renderer, scene, camera, time) {
    this.time.value = time; this.drawn = false;
    const cp = _a.setFromMatrixPosition(camera.matrixWorld), d = Math.hypot(cp.x-this.cx,cp.z-this.cz);
    this.frustum.setFromProjectionMatrix(this.vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    // Reflect only the visible surface. A new view always gets a fresh texture before sampling.
    if (renderer.shadowMap.needsUpdate || d >= this.reach || cp.y <= this.y+0.5 || !this.frustum.intersectsBox(this.extent)) {
      this.on.value = 0; this.lastTime = -1; return;
    }
    this.on.value = 1-THREE.MathUtils.smoothstep(d,this.reach*0.71,this.reach);
    if (time-this.lastTime < 1/12 && this.lastView.equals(camera.matrixWorld) &&
        this.lastProjection.equals(camera.projectionMatrix) && this.rt.width === (renderer.domElement.width*this.scale|0)) return;
    this.lastTime=time; this.lastView.copy(camera.matrixWorld); this.lastProjection.copy(camera.projectionMatrix);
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
