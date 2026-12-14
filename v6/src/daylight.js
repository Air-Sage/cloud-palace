// Sky, visibility and direct light use the same solar geometry. The direct
// beam was integrated and removed by tools/cook-dawn.mjs before downsampling.
import * as THREE from 'three';
const el=12.82809453*Math.PI/180,az=-1.05;
export const SUN=new THREE.Vector3(Math.cos(el)*Math.sin(az),Math.sin(el),Math.cos(el)*Math.cos(az));
export const MOON=new THREE.Vector3(.53,.20,-.82).normalize();
const gl=v=>'vec3('+v.toArray().map(x=>x.toFixed(7)).join(',')+')';
export const SKY_GLSL=`
const vec3 SUN_DIR=${gl(SUN)};
const vec3 MOON_DIR=${gl(MOON)};
float forwardScatter(float mu){
  // Normalised forward lobe of a hazy atmosphere, bounded at the sun.
  float t=.061+.95*(1.-mu);
  return .0151/(t*sqrt(t));
}
vec3 skyBase(vec3 d){
  float mu=clamp(dot(d,SUN_DIR),-1.,1.);
  float h=max(d.y,0.);
  vec3 blue=mix(vec3(.32,.386,.51),vec3(.082,.145,.277),1.-exp(-h*4.1));
  vec3 haze=vec3(1.13,.89,.62)*(.27*max(mu,0.)*max(mu,0.)+1.26*forwardScatter(mu));
  return blue*(.97+.07*mu*mu)+haze;
}`;
export async function getDawn() {
  const tex=await new THREE.TextureLoader().loadAsync('./tex/daybreak.webp');
  tex.wrapS=THREE.RepeatWrapping;tex.colorSpace=THREE.NoColorSpace;
  tex.anisotropy=4;
  return tex;
}

export function makeSky(tex){
  const mat=new THREE.ShaderMaterial({
    side:THREE.BackSide,depthWrite:false,depthTest:true,fog:false,
    uniforms:{uTime:{value:0},uEnv:{value:0},dawn:{value:tex}},
    vertexShader:`varying vec3 vDir;
      void main(){vDir=position; gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww;}`,
    fragmentShader:`varying vec3 vDir; uniform sampler2D dawn; uniform float uTime,uEnv;
    ${SKY_GLSL}
    vec3 upper(vec3 d){
      float mu=dot(d,SUN_DIR);
      float lon=atan(d.x,d.z);
      float h=asin(clamp(d.y,0.,1.));
      vec2 uv=vec2(.63749088+(${az.toFixed(6)} - lon)*.15915494,h*.63661977);
      // Drift the high veil slowly, around a still horizon and solar bloom.
      float drift=sin(uTime*.0083)*.010*smoothstep(.01,.5,1.-mu)*smoothstep(.03,.53,h);
      uv+=vec2(drift,.44*drift*sin(3.*lon+.4));
      vec2 dx=dFdx(uv),dy=dFdy(uv);
      dx.x-=round(dx.x);dy.x-=round(dy.x);
      vec3 L=textureGrad(dawn,uv,dx,dy).rgb;
      vec3 sky=exp2((L*255.-153.)/26.);
      vec3 hz=skyBase(normalize(vec3(d.x,.016,d.z)));
      sky=sky*vec3(1.92,1.86,1.69);
      sky=mix(hz,sky,smoothstep(.0,.117,d.y));
      // The day moon retains its bearing over the jade gate. Direct
      // sunlight reaches the visible part of the sphere under a thin veil.
      vec3 edge=d-MOON_DIR;
      float dm=length(edge)/.018;
      float aa=clamp(fwidth(dm),.005,.25);
      if(dm<1.3){
        vec3 m=edge/.018-MOON_DIR*sqrt(max(1.-dm*dm,0.));
        float phase=max(dot(m,SUN_DIR),0.);
        float veil=mix(.75,.22,smoothstep(.14,.36,sky.r));
        sky+=vec3(.72,.67,.58)*veil*(.34+.66*phase)*(1.-smoothstep(1.-aa,1.+aa,dm));
      }
      float r=length(d-SUN_DIR);
      float disc=1.-smoothstep(.0041,.0054,r);
      sky+=vec3(1.,.84,.62)*(disc*32.+1.9*exp(-26.*r))*(1.-uEnv);
      return sky;
    }
    void main(){
      vec3 d=normalize(vDir);
      vec3 col=upper(d);
      vec3 bounce=mix(vec3(.07,.061,.058),vec3(.255,.252,.25),smoothstep(-1.,0.,d.y));
      gl_FragColor=vec4(mix(col,bounce,smoothstep(.0,.3,-d.y)),1.);
    }`
  });
  const mesh=new THREE.Mesh(new THREE.SphereGeometry(1,36,22),mat);
  mesh.frustumCulled=false;mesh.renderOrder=100;
  return mesh;
}
