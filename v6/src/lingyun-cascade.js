// 凌云 · 散绶. A loose half-up style for the moving camera. Guide frames
// are expressed relative to the nape. Ribbons, locks and the fine halo
// share a rotation-minimising frame even when coming out of a dive.
import * as T from 'three';
import {cut} from './palms.js';
import {SUN,OVERLAY,overlayUniforms,OVERLAY_GLSL} from './gfx.js';
import {hairLight} from './qingni-tail.js';
const {sin,cos,PI,sqrt,max,min}=Math,TAU=2*PI;
const V=T.Vector3, Q=T.Quaternion, S=(a,b,x)=>T.MathUtils.smoothstep(x,a,b);
const gate=(i,a,b,c,d)=>S(a,b,i)*(1.-S(c,d,i));
const segments=24;
function groom(fine){
 let seed=fine?93913:99003;
 const rand=(a=0,b=1)=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return a+(b-a)*seed/4294967296};
 const xyz=[],meta=[],offset=[],tri=[],wisp=[];
 const VARY=32;
 const geo=new T.BufferGeometry();
 // Two soft layers, with some independent longer flyaways. Branching
 // happens along a lock, preserving clumps of similar curvature.
 const N=52;
 for(let j=0;j<N;j++){
    const a=(j+.38)*2.39996,r=sqrt((j+.76)/N);
    const x=r*sin(a),y=r*cos(a);
    const phase=rand(0,TAU),gleam=rand(.62,1.19);
    const turn=rand(-.36,.35),kh=rand(-1,1);
    const len=rand(.659,.937)-.085*r;
    const strands=fine?24:1;
    for(let h=0;h<strands;h++){
       const flyaway=fine&&h<3,full=fine&&h>=9;
       const width=fine?(full?rand(.000495,.00149):rand(.000115,.000437)):rand(.0065,.0103);
       const th=fine?rand(0,TAU):0;
       const lockSpan=(fine?rand(.43,.97):.0)+.28*flyaway;
       const X=cos(th)*.0104*lockSpan,Y=sin(th)*.0084*lockSpan;
       const drift=rand(-1,1);
       const L=Math.min(.988,len*(fine?(full?rand(.831,1.079):rand(.942,1.146)):rand(.355,.59))+(flyaway?.067:0.));
       const tint=gleam*rand(.85,1.17);
       const knots=fine?24:30,J=fine?2:8;
       const off=xyz.length/3;
       for(let k=0;k<=knots;k++){
          const v=k/knots,arc=v*L;
          const phi=TAU*arc+phase;
          const taper=.97+.03*cos(6.7*arc+phase)-.988*S(.136+.064*sin(phase),.99,v);
          let rad=max(.0005,taper);
          // Elliptical bundles, flat over the dorsal surface, become
          // lighter and fan out at the free ends.
          const b=S(.04,.88,v),t=v*v;
          const twist=turn*arc*1.9+.059*sin(2.*phi);
          const mix1=cos(twist)*x-sin(twist)*y;
          const mix2=sin(twist)*x+cos(twist)*y;
          const xx=X+mix1*(.034-.009*arc+.006*t)+.0042*sin(phi*1.32)+.0027*cos(11.*arc+phase)+.009*drift*t*flyaway;
          const yy=Y+mix2*(.019+.006*b)+.0031*cos(phi*1.28)+.0051*sin(12.1*arc+phase)*b;
          for(let w=0;w<J;w++){
            const an=TAU*w/J;
            const ax=cos(an),ay=sin(an);
            xyz.push(xx+ax*width*rad*(fine?0:1), yy+ay*width*.791*rad*(fine?0:1),arc);
            meta.push(phase,kh,x,flyaway?drift:0.);
            offset.push(ax,ay,tint,rad);
            wisp.push((w*2-1)*width,v);
            if(k===0||(fine&&w!==0))continue;
            const i=off+k*J+w,l=off+k*J+(w+1)%J;
            tri.push(i-J,i,l,l,l-J,i-J);
          }
       }
    }
 }
 geo.setIndex(tri);
 for(const [a,v,w]of [['position',xyz,3],['fibre',meta,4],['section',offset,4],['end',wisp,2]])
    geo.setAttribute(a,new T.Float32BufferAttribute(v,w));
 return geo;
}
const turnFrame=`
uniform vec3 comb[25],axis[25];
uniform vec4 motion;
uniform vec4 wind;
uniform vec2 viewport;
attribute vec4 fibre,section;
attribute vec2 end;
varying vec3 vDir,vNormal,vPosition;
varying vec4 vTint;
varying vec3 vInk;
vec3 station(float i){
 float p=clamp(i*24.,0.,23.99999);
 int k=int(p);
 float t=p-float(k);
 return mix(comb[k],comb[k+1],t);
}
void main(){
 float v=position.z,t=end.y;
 float phi=motion.x+fibre.x-5.1*v;
 float lag=smoothstep(.052,.94,v);
 float drift=lag*(.0021+.0055*motion.y+.0026*motion.w);
 float f=clamp(v*24.,.0,23.99999);
 int n=int(f);
 vec3 T=normalize(station(v+.0196)-station(v-.0196));
 vec3 R=normalize(mix(axis[n],axis[n+1],fract(f)));
 vec3 U=normalize(cross(T,R));R=cross(U,T);
 float a=sin(v*3.5-1.4*motion.x)*lag*.118+v*wind.z;
 vec2 c0=mat2(cos(a),sin(a),-sin(a),cos(a))*position.xy;
 c0.x*=1.+motion.w*(-.09+.08*lag)+.26*motion.z*lag;
 c0.y*=1.+motion.w*.34*lag;
 c0+=drift*(vec2(cos(phi*1.02),sin(phi*.81-.23))+
      .52*vec2(sin(2.3*phi+fibre.y),cos(phi*1.4+fibre.y))*fibre.w);
 // Inertia arrives at each lock at a slightly different time. Bends
 // propagate along the fibres so the very ends overshoot and recoil.
 float looseTip=smoothstep(.12,.963,v);
 float follow=wind.w-7.4*v+fibre.z*.97;
 float free=motion.w*looseTip;
 c0.x+=free*(.0137*sin(follow+floor(fibre.x*3./6.283)*2.094)+.006*fibre.z);
 c0.y+=free*.0161*cos(follow*.84+fibre.x*.87);
 c0.y+=motion.y*(.2*drift*sin(phi*2.1+1.)+.004*lag*wind.x);
 vec3 pos=station(v)+R*c0.x+U*c0.y;
 vec3 tanDir=T+11.6*drift*(R*sin(phi*1.02)-U*.79*cos(phi*.81-.23));
 vec3 N=R*section.x+U*section.y;
 vec4 eye=modelViewMatrix*vec4(pos,1.);
 vec4 clip=projectionMatrix*eye;
 vPosition=-eye.xyz;
 vDir=normalize(mat3(modelViewMatrix)*tanDir);
 vTint=vec4(section.z,fibre.y,t,fibre.x);
 #ifdef STRAND
   vec2 tangent=vDir.xy+eye.xy*vDir.z/max(.02,-eye.z);
   vec2 perp=vec2(-tangent.y,tangent.x)*inversesqrt(max(.0001,dot(tangent,tangent)));
   float px=.5*viewport.y*projectionMatrix[1][1]*length(modelViewMatrix[0].xyz)/max(clip.w,.01);
   float width=px*abs(end.x)*(.36+.87*sqrt(section.w));
   float edge=width*.5+1.03;
   clip.xy+=perp*sign(end.x)*edge*2./viewport*clip.w;
   vInk=vec3(edge*sign(end.x),width,v);
   N=R*position.x+U*position.y+.001*N;
 #else
   vInk=vec3(position.xy,v);
 #endif
 vNormal=normalize(normalMatrix*N);
 gl_Position=clip;
}`;
function surface(fine,u){
 const mat=new T.ShaderMaterial({
    uniforms:u,side:T.DoubleSide,transparent:fine,depthWrite:!fine,depthTest:!fine,
    defines:fine?{STRAND:''}:{},vertexShader:turnFrame,
    fragmentShader:hairLight+(fine?OVERLAY_GLSL:'')+`
    varying vec3 vDir,vNormal,vPosition;
    varying vec4 vTint;
    varying vec3 vInk;
    void main(){
        vec3 V=normalize(vPosition),T=normalize(vDir),N=normalize(vNormal);
        if(dot(N,V)<0.)N=-N;
        float f=.85+.125*vTint.y;
        float hair=mix(.72,1.,smoothstep(.0,.35,vTint.z));
        float intensity=1.;
        float alpha=1.;
        #ifdef STRAND
          float fd=ovFade(.0025);
          float w=vInk.y;
          float profile=clamp(min(.5*w,.812-abs(vInk.x)+.5*w),0.,1.);
          alpha=fd*min(.873,2.13*profile)*(1.-smoothstep(.532,1.,vTint.z))*.851;
          intensity=1.07;
          if(alpha<.002)discard;
        #else
          float thread=vInk.x*1152.+vInk.y*694.+vTint.y*8.;
          float mask=1.-smoothstep(.11,2.72,fwidth(thread));
          intensity=mix(1.,.99+.169*sin(thread*6.24+.44*sin(7.1*thread)),mask);
        #endif
        vec3 c=shine(T,V,N,.32+.12*vTint.x,.71*vTint.x*intensity,.108*vTint.y);
        float edge=pow(max(0.,1.-abs(dot(V,N))),3.);
        vec3 halo=vec3(.044,.026,.019)*edge*max(0.,dot(uSun,N));
        gl_FragColor=vec4((c+halo)*hair,alpha);
    }`});
 mat.forceSinglePass=true;
 return mat;
}
export function halfCascade(H,fig){
 const sk=H.mesh.skeleton,head=sk.bones.find(b=>b.name==='head');
 const transform=sk.boneInverses[sk.bones.indexOf(head)].clone().multiply(H.mesh.bindMatrix);
 // Cut the lower plait, preserve the upper hairline and coiled knot.
 for(let o of [H.mesh,H.knot,H.portrait.locks]){
    if(!o)continue;
    const {position:p,_island:id}=o.geometry.attributes;
    cut(o,i=>p.getY(i)<.827&&p.getX(i)<-.014&&(o!==H.mesh||Math.round(id.getX(i))===2));
 }
 H.tresses.root.visible=false;
 const mount=new T.Group();mount.name='青霓 · 云鬓';
 fig.root.parent.add(mount);
 const C=Array.from({length:segments+1},()=>new V()),R=C.map(()=>new V());
 const u={...overlayUniforms(),viewport:{value:new T.Vector2(1,1)},uSun:{value:new V()},
  motion:{value:new T.Vector4()},wind:{value:new T.Vector4()},axis:{value:R},comb:{value:C}};
 const frame=new V(),aim=new Q(),size=new V(),side=new V(),up=new V(),A=new V(),B=new V(),v=new V(),w=new V(),tr=new Q();
 for(const fine of [false,true]){
    const obj=new T.Mesh(groom(fine),surface(fine,u));obj.frustumCulled=false;
    if(fine){obj.layers.set(OVERLAY.layer);obj.renderOrder=75;}
    obj.onBeforeRender=(renderer,scene,camera)=>{
       const uniform=renderer.getRenderTarget();
       if(uniform)u.viewport.value.set(uniform.width,uniform.height);
       else renderer.getDrawingBufferSize(u.viewport.value);
       u.uSun.value.copy(SUN).transformDirection(camera.matrixWorldInverse);
    };
    mount.add(obj)
 }
 const origin=new V(-.039,.881,.0013).applyMatrix4(transform);
 // Reconstruct the moving back plane from the two shoulders. The neck
 // can look sideways while the braid still falls behind the bodice.
 const nape=new V(),sky=new V(),wide=new V(),rear=new V(),local=new V(),dir=new V();
 const rootBasis=new Q().setFromRotationMatrix(new T.Matrix4().extractRotation(transform));
 const scalp=new V(-.326,-.945,0).normalize();
 const Z=new V(0,0,1),X=new V(1,0,0),down=new V(0,-1,0);
 return {mount,update(i,cam,weather=null){
   const t=weather?.clock??i/30;
   const flight=S(57,96,i),bounce=gate(i,57,81,109,163);
   const dive=S(751,784,i),hall=gate(i,404,443,475,516);
   const whirl=Math.sin(t*2.28+.13)*.057;
   u.motion.value.set(2.18*t+4.03*max(0.,t-2.),flight,bounce,dive);
   u.wind.value.set(whirl,.5,.12*sin(t*1.71)+.19*flight,(i-772.)*.344);
   head.updateWorldMatrix(true,false);
   mount.position.copy(origin).applyMatrix4(head.matrixWorld);
   const L=H.mesh.getWorldScale(size).x;
   mount.scale.setScalar(Math.abs(L));
   head.getWorldQuaternion(aim).multiply(rootBasis);
   frame.copy(scalp).applyQuaternion(aim);
   side.copy(Z).applyQuaternion(aim);
   R[0].copy(side);
   if(weather){
      const bones=H.bones;
      nape.setFromMatrixPosition(bones.neck_01.matrixWorld);
      sky.copy(nape).sub(local.setFromMatrixPosition(bones.spine_01.matrixWorld)).normalize();
      wide.setFromMatrixPosition(bones.upperarm_l.matrixWorld)
          .sub(local.setFromMatrixPosition(bones.upperarm_r.matrixWorld)).projectOnPlane(sky).normalize();
      rear.crossVectors(sky,wide).normalize();
      nape.sub(mount.position).divideScalar(Math.max(.001,Math.abs(L)));
   }
   const drift=-.49*gate(i,0,8,21,67)+.66*gate(i,55,65,71,89);
   for(let j=0;j<=segments;j++){
      const s=j/segments,lag=6.57*s-.183;
      const f=i-lag+1.87*gate(i,751,764,773,785);
      const haste=S(58,89,f),fall=S(755,779,f);
      const cross=gate(f,742,756,767,784);
      const slope=gate(f,734,752,758,773);
      const swirl=.034*cos(4.61*t-6*s)+.043*sin(2.07*t-4.7*s)+whirl;
      const shift=(.174*drift+.054*swirl)*(.46+s);
      const duck=.63*hall;
      const hook=gate(f,772,779,788,798);
      const flick=S(781,791,f);
      let lateral=-.202*haste-.107*hall-.161*cross+.289*S(768,783,f)+.163*flick+(.91-.37*fall)*swirl+shift
        +hook*(.149*sin(8.41*s-.34*t+1.2)-.034)+flick*.085*cos(5.*s-1.2);
      const beat=.185*cross*sin(6.53*s-(i-771)*.203);
      let rise=-1.+.477*haste+(.621+.556*s)*fall-.091*slope-.18*duck-.245*flick+beat+.167*hook*sin(6.43*s+.37);
      let back= .067+.792*haste+.211*slope+.081*fall-.197*duck+.21*flick;
      // At the crest the distal third catches the flow before the
      // main mass rolls over. Leave every segment at rest length.
      const turn=gate(i+1.82+3.*s,762,770,774,781);
      const returnWave=S(776.0,784.9,i-1.4*s);
      const settle=S(782.,791.,i+1.5*s);
      const veil=S(.05,.6,s);
      const flip=sin(6.39*s+(i-770)*.258-.96);
      lateral+=turn*(.117*flip-.091*s)+returnWave*(.513*S(.45,.845,s)-.11+.007*settle);
      rise+=turn*(.076*s-.145*flip)+returnWave*(.105+.03*s)-.087*settle;
      back-=.053*turn+.085*returnWave*veil-.081*settle;
      // In play the incident wind follows the actual velocity. Lag increases
      // along the braid. The first links stay tucked against the nape.
      if(weather){
         const flow=S(.04,.96,s);
         lateral+=flow*(weather.cross+.17*weather.swerve);
         rise+=flow*weather.lift;
         back+=flow*weather.tail;
      }
      v.set(lateral,rise,back).normalize().applyQuaternion(cam);
      // Let gravity win at rest. Air at the scalp is pinned to the nape.
      const pinned=S(0.,.192,s);
      const trail=S(.03,.46,s);
      const faceDown=A.copy(down).lerp(v,.43+.57*trail).normalize();
      faceDown.lerp(v,haste);
      B.copy(frame).lerp(faceDown,.035+.59*pinned+.375*trail);
      B.normalize();
      if(j){
         if(weather){
           // Anticipate the rounded collar a few links in advance, then
           // slide the rest of the strand down the shoulder blades.
           // Constrain the tangent, never stretch a section of hair.
           const step=.473/segments;
           local.subVectors(C[j-1],nape);
           const span=Math.abs(local.dot(wide));
           const axial=-local.dot(sky);
           const clearance=.070+.011*S(-.06,.05,axial)+.019*S(.138,.285,axial)
              -.008*S(.071,.109,span);
           const depth=local.dot(rear);
           const ahead=step*(1.38+2.2*(1-S(-.082,.024,axial)));
           const slope=(clearance-depth)/ahead;
           const original=B.dot(rear);
           const curved=.5*(original+slope+sqrt((original-slope)**2+.013));
           const keep=1-S(.113,.174,span);
           const next=T.MathUtils.lerp(original,min(.776,curved),keep);
           if(original<next-.0001){
              dir.copy(B).addScaledVector(rear,-original);
              if(dir.lengthSq()<1e-6)dir.copy(sky).negate();
              B.copy(dir).setLength(sqrt(max(0,1-next*next))).addScaledVector(rear,next);
           }
         }
         tr.setFromUnitVectors(w,B);
         side.applyQuaternion(tr).projectOnPlane(B).normalize();
         R[j].copy(side);
         C[j].copy(C[j-1]).addScaledVector(B,.473/segments)
      }
      w.copy(B);
   }
 }};
}
