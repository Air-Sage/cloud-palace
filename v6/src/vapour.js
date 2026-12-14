// Wind-advected vapour. One repeated 3-D R/G field stores the signed
// boundary and transmission. A second isotropic volume erodes its contour.
// Weather and advection use the same coordinate system as the skimming camera.
import * as THREE from 'three';
import {SKY_GLSL} from './daylight.js';
const N=208,H=44,D=64;
export const CEILING=245;
function tex3(bytes,n,h,channels,wrap){
  const t=new THREE.Data3DTexture(bytes,n,n,h);
  t.format=channels===1?THREE.RedFormat:THREE.RGFormat;
  t.type=THREE.UnsignedByteType;t.wrapS=t.wrapT=THREE.RepeatWrapping;
  t.wrapR=wrap?THREE.RepeatWrapping:THREE.ClampToEdgeWrapping;
  t.magFilter=t.minFilter=THREE.LinearFilter;t.unpackAlignment=1;
  t.needsUpdate=true;
  return t;
}

export async function loadVapour(){
  if(!globalThis.DecompressionStream)return null;
  const packed=!!document.querySelector('meta[name="packed-models"]');
  const f=await fetch(packed?'./tex/vapour.json':'./tex/vapour.bin');
  if(!f.ok)return null;
  let src;
  if(!packed)src=new Uint8Array(await f.arrayBuffer());
  else {
    const b=atob((await f.json()).gzip);
    src=new Uint8Array(b.length);
    for(let i=0;i<b.length;i++)src[i]=b.charCodeAt(i);
  }
  // Some static servers set Content-Encoding for precompressed files.
  const bytes=src[0]===31&&src[1]===139 ?
    new Uint8Array(await new Response(new Blob([src]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()):src;
  const size=N*N*H*2;
  if(bytes.length!==size+D**3)return null;
  const field=bytes.subarray(0,size);
  const top=new Float32Array(N*N);
  for(let j=0;j<N*N;j++){
    for(let y=H-2;y>=0;--y) {
      let i=(N*N*y+j)*2, a=field[i]-146,b=field[i+2*N*N]-146;
      if(a<0)continue;
      top[j]=-188+(y+.5+a/Math.max(1,a-b))*330/H;break;
    }
  }
  return {body:tex3(field,N,H,2,false),detail:tex3(bytes.subarray(size),D,D,1,true),top};
}

export const volumeFragment=`
  precision highp float;
  precision highp sampler3D;
  varying vec2 vUv;
  uniform sampler2D tDepth,tN,tPuffs,tShadow;
  uniform sampler3D vapour,froth;
  uniform mat4 uInvProj,uCamWorld,fieldShadow;
  uniform vec3 uCam;
  uniform float uNear,uFar,uTime,uPix,spacing;
  uniform vec2 uWind;
  uniform vec4 uPuffRect;
  #include <packing>
  ${SKY_GLSL}
  const float ceiling=${CEILING}.;
  float rand(vec2 q){return fract(52.9829189*fract(dot(q,vec2(.06711056,.00583715))));}
  float wake(vec3 p) {
    vec3 q=(fieldShadow*vec4(p,1.)).xyz;
    float rim=max(abs(q.x-.5),abs(q.y-.5));
    if(rim>=.5)return 1.;
    float z=unpackRGBAToDepth(textureLod(tShadow,q.xy,0.));
    float gap=max(0.,q.z-z);
    if(gap<.00002)return 1.;
    // Solar penumbra and scattering widen with blocker distance. Avoid an
    // abrupt end to the bridge's shadow at either edge of the sun atlas.
    vec2 r=vec2(1.,.63)*min(.0085,gap*.047);
    float k=0.;
    for(int j=0;j<4;j++){
      float zi=unpackRGBAToDepth(textureLod(tShadow,q.xy+r,0.));
      k+=smoothstep(.0,.0023,q.z-zi);
      r=vec2(-r.y,r.x);
    }
    float shade=(.16+.21*k)*smoothstep(.0,.002,gap)*exp(-gap*6.2);
    return 1.-shade*(1.-smoothstep(.355,.5,rim));
  }
  vec2 weather(vec3 p,out float y) {
    vec2 w=p.xz+uWind;
    vec2 n=textureLod(tN,w/12000.,0.).ra-.5;
    float uplift=textureLod(tPuffs,(p.xz-uPuffRect.xy)*uPuffRect.zw,0.).r;
    y=p.y-dot(n,vec2(106.,62.))-uplift;
    return (w+410.*n)/3200.;
  }
  void main(){
    vec3 q=(uInvProj*vec4(vUv*2.-1.,1.,1.)).xyz;
    vec3 rd=normalize(mat3(uCamWorld)*q);
    float depth=texture2D(tDepth,vUv).r;
    float farD=depth>.9999999?1e7:uNear*length(q)/(-q.z*(1.-depth+depth*(uNear/uFar)));
    float t=0.;
    if(uCam.y>ceiling) {
      if(rd.y>=-.0001){gl_FragColor=vec4(0.);return;}
      t=(ceiling-uCam.y)/rd.y;
    }
    if(t>=farD){gl_FragColor=vec4(0.);return;}
    vec3 hz=skyBase(normalize(vec3(rd.x,.016,rd.z)));
    float mu=dot(rd,SUN_DIR),fwd=forwardScatter(mu);
    vec3 direct=vec3(1.38,1.061,.72)*(.78+.29*mu*mu+1.92*fwd);
    vec3 sky=vec3(.222,.287,.431);
    float rnd=rand(gl_FragCoord.xy);
    float T=1.;
    vec3 acc=vec3(0.);
    float mean=0.;
    // Ground shadows change more slowly than cloud extinction. Cache a short
    // segment of the solar visibility, independent of density and transmission.
    float sh=1.,nextShadow=0.;
    float down=max(.19,-rd.y);
    t+=rnd*max(3.,t*.0021);
    // A shallow ray takes wider steps. Empty stretches skip most of a cell.
    for(int i=0;i<90;i++){
      if(t>farD||T<.012||t>36000.) break;
      vec3 p=uCam+rd*t;
      if(p.y>ceiling+1.&&rd.y>0.)break;
      float y;
      vec2 uv=weather(p,y);
      float step0=spacing*min(60.,max(4.6,t*.0059));
      if(y>123.){
        t+=max((y-115.)/(.24+down),step0);
        continue;
      }
      vec2 v=textureLod(vapour,vec3(uv,(y+188.)/330.),0.).rg;
      float boundary=v.r*166.-95.;
      if(boundary< -38.){
        t+=max((-boundary-24.)/(.48+down),step0);
        continue;
      }
      vec3 pos=p+vec3(uWind.x,y-p.y,uWind.y);
      float erode=textureLod(froth,pos/308.+vec3(.0,.0,uTime*.003),0.).r-.5;
      float f=1.-smoothstep(3.,15.,t*uPix);
      float e=erode*36.;
      // Both remaining bands are bounded by 15.5 units. Skip their 3-D
      // reads once below a pixel or when they cannot enter the cloud.
      if(f>0. && boundary+e+15.5*f>-15.){
        float det=textureLod(froth,(pos.zxy+pos.yzx*.37)/112.+vec3(.0,.0,uTime*.01),0.).r-.5;
        e+=det*21.*f;
        if(boundary+e+5.*f>-15.){
          float wisps=textureLod(froth,pos/44.+vec3(-uTime*.037,uTime*.026,0.),0.).r-.5;
          e+=wisps*10.*f;
        }
      }
      float den=smoothstep(-15.,26.,boundary+e);
      float ds=step0*(1.13-.25*den);
      if(den>.001) {
        float a=1.-exp(-.059*den*min(ds,farD-t));
        float lit=clamp(v.g*exp(-.027*e),.012,1.);
        float up=smoothstep(-112.,64.,y);
        float contour=(1.-den)*(.4+.6*lit);
        float self=mix(.14*sqrt(lit),lit*lit,.73);
        if(t>=nextShadow) {
          sh=wake(p);
          // A cast edge deserves more samples than uninterrupted daylight.
          nextShadow=t+(sh<.98?9.:19.)*spacing;
        }
        vec3 amb=sky*(.43+.41*up+.27*lit+.13*contour);
        vec3 scatter=direct*(self*(.91+.19*contour)+.092*lit)*sh;
        // Diffuse bounce under the sunlit skin fills the shadow of a wisp.
        scatter+=vec3(.108,.091,.082)*(.48*up+.52*lit)*(.59+.41*sh);
        float weight=T*a;
        acc+=(amb+scatter)*weight;
        mean+=t*weight;
        T*=1.-a;
      }
      t+=ds;
    }
    if(rd.y<0.&&T>.012&&t<farD){
      acc+=T*mix(sky+vec3(.20,.17,.12),hz,smoothstep(4700.,26000.,t));
      mean+=t*T; T=0.;
    }
    float fog=1.-exp(-.000176*mean/max(.01,1.-T));
    gl_FragColor=vec4(mix(acc,hz*(1.-T),fog),1.-T);
  }
`;
