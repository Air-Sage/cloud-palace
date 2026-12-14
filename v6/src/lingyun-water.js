/* 云门. A falling sheet fed by the first bridge's central spillway.
   Each filament is parameterised by travel time, not height, so the fall
   accelerates without a UV seam. All coordinates are in route space. */
import * as T from 'three';
import {OVERLAY,OVERLAY_GLSL,overlayUniforms} from './gfx.js';
const noise=`
float hashRain(vec2 p){
 vec3 q=fract(vec3(p.xyx)*vec3(.1071,.1099,.1017));
 q+=dot(q,q.yzx+34.35);return fract((q.x+q.y)*q.z);
}
float rainN(vec2 x){
 vec2 q=floor(x),r=fract(x);
 r=r*r*(3.-2.*r);
 return mix(mix(hashRain(q),hashRain(q+vec2(1.,0.)),r.x),
    mix(hashRain(q+vec2(0.,1.)),hashRain(q+1.),r.x),r.y);
}
`;
function sheet(root,time){
 const vtx=`
 uniform float tide;
 uniform float lane;
 varying vec3 point;
 varying vec3 path;
 ${noise}
 void main(){
   float s=uv.x*2.-1.;
   float life=uv.y*2.95;
   float launch=tide-life;
   float E=life*life;
   float dz=rainN(vec2(s*12.-lane,launch*2.));
   float wave=rainN(vec2(s*8.+lane*9.,launch*2.+2.));
   float offset=sin(s*6.3+lane*4.4)+.6*sin(s*14.+lane);
   float z=-105.85+s*(6.96+1.3*life)+(.28*offset+1.04*dz-.53)*life;
   float x=308.98-life*(2.55+.67*wave)+1.32*lane*(.25+1.46*life)+.22*offset;
   float y=36.58-10.22*E+.12*dz+.46*lane-.12*s*s;
   point=vec3(x,y,z);path=vec3(s,life,launch);
   gl_Position=projectionMatrix*modelViewMatrix*vec4(point,1.);
 }`;
 const frag=`${OVERLAY_GLSL}

 varying vec3 point,path;
 uniform float lane;
 ${noise}
 void main(){
   float fd=ovFade(.35);if(fd<=0.)discard;
   float u=path.x;
   float t=path.z;
   vec2 q=vec2(u*14.,t*2.)+vec2(36.12,19.31)*lane;
   float n=rainN(q*vec2(.84,1.51));
   float lift=rainN(vec2(q.x*3.1+n*.74,q.y*2.6));
   float coarse=rainN(vec2(q.x*.56,q.y*.49));
   float erosion=q.x+.149*n+.092*lift;
   float v0=rainN(vec2(erosion*12.4,q.y*5.2));
   float v1=rainN(vec2(erosion*30.1,q.y*19.4));
   float streak=rainN(vec2(erosion*5.2,q.y*2.3));
   float fine=1.-smoothstep(.56,2.61,fwidth(erosion*20.));
   float spool=lift*.19+v0*.17+streak*.26+coarse*.18+n*.2+fine*(v1-.5)*.27;
   float density=smoothstep(.23,.82,spool);
   float hot=mix(1.,.0,smoothstep(.0,3.,36.61-point.y));
   float side=1.-smoothstep(.68,.97,abs(u)+.20*(.5-lift)+.12*(.5-v0));
   float surf=smoothstep(-44.,7.,point.y);
   float mist=smoothstep(.75,2.7,path.y);
   float flick=max(0.,v0+lift*.46+fine*(v1-.5)*.54-.84);
   vec3 c=mix(vec3(.112,.132,.144),vec3(.86,.86,.90),.07+spool*spool*1.18);
   c=mix(c,vec3(1.12,.96,.74)*(.6+spool),hot*.75);
   c+=vec3(.8,.88,1.)*(flick*flick*1.52+.057*mist);
   float alpha=(.021+.292*density+.11*hot+.031*mist)*surf*side*fd;
   gl_FragColor=vec4(c,alpha);
 }`;
 const geo=new T.PlaneGeometry(1,1,92,84);
 for(let layer=2;layer>=-2;layer--){
    const lane=layer*.42;
    const mat=new T.ShaderMaterial({
       side:T.DoubleSide,transparent:true,depthWrite:false,depthTest:false,
       vertexShader:vtx,fragmentShader:frag,uniforms:{...overlayUniforms(),tide:time,lane:{value:lane}}});
    mat.forceSinglePass=true;
    const m=new T.Mesh(geo,mat);
    m.layers.set(OVERLAY.layer);m.frustumCulled=false;m.renderOrder=143-layer;
    root.add(m);
 }
}
// Ballistic spray emitted in the wake of the lead figure. The particles
// are finite ribbons in eye space, with speed streaks from both gravity
// and camera motion. They also remain visible in the profile camera.
function spray(root,time){
 let seed=811;
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const g=new T.InstancedBufferGeometry();
 const q=new T.PlaneGeometry(1,1);
 g.index=q.index;g.attributes.position=q.attributes.position;g.attributes.uv=q.attributes.uv;
 const seeds=[],swirls=[];
 const N=19400;
 for(let i=0;i<N;i++){
    const ang=6.283*rand(),u=rand(),j=rand();
    seeds.push(Math.cos(ang),Math.sin(ang),u,rand());
    swirls.push(j,rand(),rand(),rand());
 }
 g.setAttribute('spin',new T.InstancedBufferAttribute(new Float32Array(seeds),4));
 g.setAttribute('birth',new T.InstancedBufferAttribute(new Float32Array(swirls),4));
 g.instanceCount=N;
 const vtx=`
   uniform float tide;
   attribute vec4 spin,birth;
   varying vec2 tx;
   varying float w,b;
   void main(){
      float rf=tide*30.;
      float at=616.4+19.7*birth.x+5.12*spin.w;
      float elapsed=(rf-at)/30.;
      float life=elapsed/(.307+.365*birth.y);
      float phase=clamp(life,0.,1.);
      float opacity=smoothstep(.006,.129,phase)*(1.-smoothstep(.272,1.,phase));
      float v=(1.02+15.18*spin.z*spin.z);
      vec3 p=vec3(299.82+(at-620.)*.981,14.98+.047*(at-622.),-104.72);
      vec3 dir=vec3(-.23+birth.z*22.04,spin.y*v+2.49,spin.x*v);
      // The bulk of the water leaves in a cone around the two shoulders.
      p.yz+=vec2(.139+spin.y*.204,spin.x*.18);
      p.yz+=spin.yx*(.066+.681*birth.w);
      vec3 v0=p+dir*elapsed-vec3(0.,10.36*elapsed*elapsed,0.);
      vec3 shift=dir+vec3(-29.72,-20.72*elapsed,0.);
      vec3 e=(modelViewMatrix*vec4(v0,1.)).xyz;
      vec3 delta=mat3(modelViewMatrix)*shift*mix(.0011,.0051,birth.w);
      vec2 major=delta.xy-e.xy*delta.z/min(e.z,-.068);
      float l=length(major);vec2 t=major/max(.00001,l);
      vec2 n=vec2(t.y,-t.x);
      float soft=mix(.009,.041,birth.y*birth.y);
      e.xy+=t*position.x*(min(l,1.634)+soft)+n*position.y*soft;
      w=opacity*(.18+birth.y*.284)*smoothstep(.54,1.69,-e.z)*(1.-smoothstep(9.,17.,-e.z));
      b=birth.w;tx=uv;
      gl_Position=projectionMatrix*vec4(e,1.);
   }`;
 const frag=`${OVERLAY_GLSL}

    varying vec2 tx;
    varying float w,b;
    void main(){
       float fd=ovFade(.168);if(fd<=0.)discard;
       float range=ovLin(texture2D(tSceneDepth,gl_FragCoord.xy/uRes).r);
       fd*=.146+.851*smoothstep(1.42,2.84,range);
       vec2 a=2.*tx-1.;
       float span=max(0.,1.-dot(a,a));
       gl_FragColor=vec4(vec3(.978,.96,1.)*(.435+2.232*b),min(.74,1.52*w)*span*span*fd);
    }`;
 const m=new T.Mesh(g,new T.ShaderMaterial({side:T.DoubleSide,transparent:true,depthWrite:false,depthTest:false,
    vertexShader:vtx,fragmentShader:frag,uniforms:{...overlayUniforms(),tide:time}}));
 m.layers.set(OVERLAY.layer);m.frustumCulled=false;m.renderOrder=156;m.material.forceSinglePass=true;root.add(m);
 return m;
}

const lens=`
uniform vec4 uWake;
uniform float wakeFrame;
uniform sampler2D sceneZ;
${noise}
// Change in skylight as the camera passes under the eaves and then
// comes out above the cloud deck. Respect foreground silhouettes.
float gate(float a,float b,float c,float d){
  return smoothstep(a,b,wakeFrame)*(1.-smoothstep(c,d,wakeFrame));
}
vec3 dawn(vec2 uv,vec3 rgb){
  float z=texture2D(sceneZ,uv).r;
  float depth=.047/max(.000001,1.-z);
  float farAway=smoothstep(16.,137.,depth);
  float nearChar=1.-smoothstep(3.5,8.,depth);
  float dark=gate(361.,394.,419.,446.);
  float pass=gate(533.,562.,675.,712.);
  float hall=gate(348.,389.,499.,538.);
  float deck=smoothstep(694.,751.,wakeFrame);
  float penumbra=1.-.28*gate(668.,685.,698.,714.);
  float soar=smoothstep(711.,731.,wakeFrame);
  float farCloud=gate(-10.,-3.,241.,299.)+smoothstep(664.,716.,wakeFrame);
  float side=mix(uv.x,1.-uv.x,smoothstep(239.,390.,wakeFrame));
  float dusk=side*side*(1.-.85*pass);
  float l=dot(rgb,vec3(.24,.69,.07));
  vec3 warm=mix(vec3(.975,.978,1.035),vec3(1.23,1.015,.84),min(1.,.23+1.4*dusk+.38*deck));
  rgb*=mix(vec3(1.0),warm,farAway)*mix(penumbra,1.,farAway);
  rgb*=mix(vec3(1.),vec3(.75,1.04,1.105),.87*soar*farAway*smoothstep(.595,1.,uv.y));
  rgb+=vec3(.206,.083,.021)*dusk*farAway*smoothstep(.05,.79,l);
  rgb*=1.-(1.-nearChar*.58)*dark*(.62-.35*dusk*farAway);
  rgb*=1.-(1.-nearChar*.74)*(.24*pass+.136*hall)*(1.-farAway);
  rgb*=1.-(1.-nearChar)*.145*(1.-smoothstep(.22,1.12,l))*farCloud;
  rgb=mix(rgb,vec3(l),(.06+.165*hall)*(1.-nearChar)*(1.-farAway));
  rgb*=mix(vec3(1.),vec3(.952,.921,.949),nearChar);
  return rgb;
}
vec3 sprayLight(vec2 uv,vec3 lit){
  vec2 df=uv-vec2(.526,.475);
  float r=length(df);
  float ff=wakeFrame/30.;
  vec2 cells=uv*vec2(37.,21.);
  float grain=rainN(cells*2.65+vec2(0.,ff*21.));
  vec2 dd=vec2(rainN(cells*1.2+ff*6.47),grain)-.5;
  float splash=uWake.x;
  float splashEdge=uWake.y;
  float shimmer=uWake.z;
  float k=.00084*shimmer+.0096*splash;
  vec2 off=dd*k;
  vec3 blur=vec3(0.);
  float fog=0.;
  if(splashEdge>.001){
    float wide=(.009+splashEdge*.218)*smoothstep(.016,.33,r)*(1.18-.3*grain);
    for(int i=0;i<10;i++){
       float atPhi=(float(i)+grain)/10.;
       vec2 sampleUv=uv+off-atPhi*df*wide;
       blur+=texture2D(t,clamp(sampleUv,vec2(.001),vec2(.999))).rgb;
       fog+=rainN(sampleUv*vec2(57.,33.)+vec2(0.,33.*ff));
    }
    blur*=.1;
    fog*=.10;
    vec3 b0=texture2D(t,uv+off).rgb;
    vec3 b1=blur*(.69+.63*(fog-.5))+.31*b0;
    // The trailing wrist stays near the eye, inside the clear pocket
    // of the spray. Its depth gives a natural occluder for radial blur.
    float d=.047/max(.000001,1.-texture2D(sceneZ,uv).r);
    float peak=gate(630.7,633.85,635.1,636.78);
    float nearFade=.018+.20*smoothstep(1.47,2.12,d)+.78*smoothstep(2.43,3.18,d);
    nearFade=mix(nearFade,.91+.09*nearFade,peak);
    lit=mix(lit,b1,.88*splashEdge*nearFade);
    float streak=rainN(vec2(34.*atan(df.y+.032*dd.y,df.x+.023*dd.x),r*8.-ff*14.));
    float depthFog=.76+.218*streak+.85*(fog-.42);
    vec3 wet=vec3(.381,.430,.488)*depthFog;
    float cone=smoothstep(.11,.61,r)*.24;
    lit=mix(lit*(1.-(.051+.279*nearFade)*splashEdge),wet,((.324*splash+.218*splashEdge+.55*cone*splashEdge))*nearFade)*(.97+.09*streak);
    // Preserve darker surrounding water when the sheet is overhead.
    lit*=1.-.181*splash*nearFade;
    // Individual beads retain a small bright outer caustic after the
    // bulk radiation has gone through the fog. Advect thin streaks away
    // from the impact rather than using screen-space noise.
    float rush=gate(630.85,634.48,634.9,637.3);
    lit=mix(lit,wet,clamp(rush*(.575+.379*(.72-fog))*(1.-smoothstep(1.35,2.54,d)),0.,.91));
    float phase=atan(df.y,df.x);
    vec2 drops=vec2(phase*72.,16.*log(max(.027,r))-ff*53.);
    float bead=rainN(drops);
    float strand=smoothstep(.804,.97,bead)*smoothstep(.03,.178,r)*(1.-smoothstep(.479,.81,r));
    lit+=strand*splashEdge*nearFade*vec3(.619,.645,.674);
    lit=mix(lit,vec3(.238,.259,.282),.65*splash*smoothstep(1.27,1.89,d)*.16);
  }
  return lit;
}
vec3 inTheVeil(vec2 uv,vec3 scene){
  float edge=smoothstep(.24,.635,length((uv-vec2(.52,.38))*vec2(1.25,.98)));
  float y=smoothstep(783.68-2.14*edge,804.02-.71*edge,wakeFrame);
  if(y<.0001)return scene;
  vec2 q=uv*vec2(3.72,2.36);
  float n=.66*rainN(q+vec2(0.,-.026*wakeFrame))+.34*rainN(2.24*q+vec2(9.14,-.051*wakeFrame));
  vec3 fog=mix(vec3(.398,.415,.489),vec3(1.12,.998,.874),smoothstep(.17,1.,.26+.58*n+.61*(1.-uv.x)*uv.y));
  float extinction=smoothstep(.0,.992,y+sin(y*3.14159)*(.129*n-.119+.054*edge));
  return mix(scene,fog*(.94+.15*n),extinction*(.974+.026*edge));
}`;
export function waterfall(group,post){
 const root=new T.Group();group.add(root);
 const time={value:0};
 sheet(root,time);
 const wake=spray(root,time);
 const out=post.mOut;
 out.uniforms.sceneZ=post.mCloud.uniforms.tDepth;
 const cue=out.uniforms.uWake={value:new T.Vector4()},frame=out.uniforms.wakeFrame={value:0};
 out.fragmentShader=out.fragmentShader.replace('void main(){',lens+'\nvoid main(){').replace('c *= uExposure;',`
    c=dawn(vUv,c);
    if (uWake.w>0.) c=sprayLight(vUv,c);
    c=inTheVeil(vUv,c);
    c *= uExposure;`);
 out.needsUpdate=true;
 const env=(i,a,b,c,d)=>T.MathUtils.smoothstep(i,a,b)*(1.-T.MathUtils.smoothstep(i,c,d));
 return (i,t,fp)=>{
   root.visible=i>379 && i<673;
   wake.visible=i>=616 && i<=659;
   time.value=t;frame.value=i;
   cue.value.set(env(i,622,633,635,645),env(i,621,629,637,649),env(i,616,631,643,659),fp?env(i,611,616,650,655):0)
 };
}


