// Articulated contact pair. All pose and fit data are in palms.glb, produced
// by models/grasp/. No retargeting of a photographic texture onto fused
// fingers. In this frame +Z points at the middle MCP and +Y at the palm.
import {CROSSING} from './yinshou-pose.js';
import {cuff} from './cuffs.js';
import * as THREE from 'three';
import {clone as cloneRig} from 'three/addons/utils/SkeletonUtils.js';

const V=THREE.Vector3,Q=THREE.Quaternion,M=THREE.Matrix4;
const x0=new V(),f0=new V(),n0=new V(),aux=new V(),basis=new M(),rot=new Q(),temp=new Q();
const PF={};
const smooth=(lo,hi,v)=>{const a=THREE.MathUtils.clamp((v-lo)/(hi-lo),0,1);return a*a*(3-2*a)};
const loadPose=qs=>qs.map(p=>new Q().fromArray(p).normalize());

// Bind the crossing pose on these three instances only. Shared geometry,
 // finger lengths and the earlier upright grip are left unchanged.
const crossing={};
export function selectGrip(K,mode){
  const a=K?.detail;if(!a||a.mirror)return;
  a.plain??=a.src;
  let lib=a.plain;
  if(mode){
    const id=a.side,d=CROSSING[id];
    lib=crossing[id]??={...a.plain,q:new Q().fromArray(d.frame).normalize(),
       anchor:new V().fromArray(d.anchor).multiplyScalar(.00088),
       track:d.track.map(loadPose),soft:loadPose(d.soft),
       gap:CROSSING.gap.map(v=>new V(-v[0],v[1],v[2]).multiplyScalar(.00088))};
  }
  a.src=lib;
  K.pc=lib.anchor.z;K.ht=lib.anchor.y;K.lat=lib.anchor.x;
}

export async function loadPalms(load) {
  try {
    const {scene}=await load('palms');
    const complete={};
    for(const side of ['l','r']){
      const src=scene.getObjectByName(side==='l'?'Willow':'Cedar');
      const {base,open,closed,anchor,frame}=src.userData;
      if(!src.isSkinnedMesh || !src.geometry.getAttribute('_tactile')) throw Error('Missing skin data');
      const lamp=src.userData.lamp;
      complete[side]={src,lamp:lamp?{...lamp,pose:loadPose(lamp.pose)}:null,track:src.userData.track.map(loadPose),
        gap:src.userData.gap.map(p=>new V(-p[0],p[1],p[2]).multiplyScalar(.00088)),soft:loadPose(src.userData.soft||closed),base:loadPose(base),open:loadPose(open),closed:loadPose(closed),
        anchor:new V().fromArray(anchor).multiplyScalar(.00088),q:new Q().fromArray(frame).normalize()};
    }
    Object.assign(PF,complete);
  } catch (err) { console.warn('精细手部未载入，保留原始骨骼',err); }
}

// Cut only the specified surface. The limb, ornaments, UVs, rig, face
// targets, and all other instances of the source mesh remain intact.
export function cut(obj,test) {
  const src=obj.geometry, ix=src.index;
  if(!ix)return false;
  const drop=new Uint8Array(src.attributes.position.count);
  for(let i=0;i<drop.length;i++)drop[i]=test(i)?1:0;
  let keep=[];
  for(let j=0;j<ix.count;j+=3){
    const a=ix.getX(j),b=ix.getX(j+1),c=ix.getX(j+2);
    if(drop[a]+drop[b]+drop[c]<2)keep.push(a,b,c);
  }
  if(keep.length===ix.count)return false;
  if(!keep.length){obj.visible=false;return true;}
  const shell=new THREE.BufferGeometry();
  shell.name=src.name; shell.userData=src.userData;
  for(const [key,val] of Object.entries(src.attributes))shell.setAttribute(key,val);
  shell.morphAttributes=src.morphAttributes;shell.morphTargetsRelative=src.morphTargetsRelative;
  shell.setIndex(keep);
  obj.geometry=shell;
  return true;
}

function adapt(rig,s,mode) {
  const wrist=rig.bones['hand_'+s],K=rig.hk?.f?rig.hk:rig.hk[+(s==='r')];
  if(mode==='p2'){
    const m=rig.mesh,island=m.geometry.getAttribute('_island');
    return island&&cut(m,i=>{
      const id=Math.round(island.getX(i));
      return s==='l'?(id===6||id===23):(id===7||id===24);
    });
  }
  if(mode==='arm'){
    let skin;
    rig.model.traverse(o=>{if(o.material?.name==='FPSkin')skin=o;if(o.material?.name==='FPTrim')o.visible=false;});
    if(skin)skin.visible=false;
    return !!skin;
  }
  if(mode==='rain'){
    let gone=false;
    rig.model.traverse(o=>{
      if(o.material?.name!=='Palm')return;
      const {skinIndex,skinWeight}=o.geometry.attributes;
      if(!skinIndex)return;
      const arm=o.skeleton.bones.map(b=>b.name.endsWith('_'+s));
      gone=cut(o,i=>arm[skinIndex.getX(i)])||gone;
    });
    return gone;
  }
  // The other Tripo bodies share a single surface with their sleeve.
  // Use the rest-pose wrist plane, not texture hue or vertex numbers.
  if(!rig.mesh||!wrist||!K)return false;
  const m=rig.mesh;
  const wr=wrist.getWorldPosition(new V()), q=wrist.getWorldQuaternion(new Q()).invert();
  const scale=1000/(.88*rig.model.parent.getWorldScale(new V()).x);
  const p=m.geometry.getAttribute('position'),v=new V(),u=K.n.clone().cross(K.f);
  const {skinIndex}=m.geometry.attributes;
  const eligible=m.skeleton.bones.map(b=>b.name.endsWith('_'+s)&&/^(hand|thumb|index|middle|ring|pinky|lowerarm|sleeve)/.test(b.name));
  const sword=mode==='sword';
  const norm=wr.clone().sub(wrist.parent.getWorldPosition(new V())).normalize().applyQuaternion(q);
  const gone=cut(m,i=>{
    if(!eligible[skinIndex.getX(i)])return false;
    v.fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld).sub(wr).applyQuaternion(q).multiplyScalar(scale);
    const z=v.dot(K.f),y=v.dot(K.n),x=v.dot(u);
    return sword? z>-9&&z<234&&Math.hypot(x,y)<88 :
          z>-9&&z<234&&Math.hypot(x,y)<Math.min(77,43+z*.64);
  });
  if(!gone)return false;
  // The old bell cuff was modelled in a flexed hand rest pose. Draw only
  // the cut boundary under the new lining along the real forearm axis,
  // leaving the long silk panels and their spring weights undisturbed.
  const g=m.geometry,P=new THREE.Float32BufferAttribute(new Float32Array(p.count*3),3);
  const back=q.clone().invert(),inv=m.matrixWorld.clone().invert();
  const e=new V();
  for(let i=0;i<p.count;i++){
    v.fromBufferAttribute(p,i);
    P.setXYZ(i,v.x,v.y,v.z);
    if(!eligible[skinIndex.getX(i)])continue;
    v.applyMatrix4(m.matrixWorld).sub(wr).applyQuaternion(q).multiplyScalar(scale);
    const z=v.dot(norm);
    if(z< -98 || z>93)continue;
    e.copy(v).addScaledVector(norm,-z);
    const r=e.length();
    const a=(1.-smooth(sword?53:35,sword?105:66,r))*smooth(sword?-69:-95,sword?-29:-62,z);
    if(a<1.e-4)continue;
    const nz=Math.min(sword?-16:-46,z);
    const f=THREE.MathUtils.lerp(1,Math.min(1,(sword?32:24)/Math.max(.001,r)),a);
    v.addScaledVector(e,f-1).addScaledVector(norm,(nz-z)*a)
       .multiplyScalar(1/scale).applyQuaternion(back).add(wr).applyMatrix4(inv);
    P.setXYZ(i,v.x,v.y,v.z);
  }
  g.setAttribute('position',P);
  return true;
}

function surface(fade,weights) {
  const m=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.58,metalness:0,envMapIntensity:.74});
  m.name='Hand · nacre';
  m.onBeforeCompile=p=>{
    p.uniforms.uTouch=fade;p.uniforms.uGesture=weights;
    p.vertexShader='uniform vec4 uGesture; attribute vec4 _occlusion; varying float vEnclosed; attribute vec4 _tactile; attribute vec4 _dermis; varying vec4 vHues;varying vec4 vSkinGrip;varying vec3 vAnatomy;\n'+p.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvAnatomy=position*1000.;vSkinGrip=_tactile;vHues=_dermis;vEnclosed=dot(_occlusion,uGesture);');
    p.fragmentShader='varying float vEnclosed;uniform float uTouch; varying vec4 vHues;varying vec4 vSkinGrip;varying vec3 vAnatomy;\n'+p.fragmentShader
      .replace('#include <color_fragment>',`#include <color_fragment>
        float bed=smoothstep(.17,.79,vSkinGrip.x);
        float press=vSkinGrip.y*uTouch;
        float joint=vSkinGrip.z*3.;
        float crease=abs(fract(joint+.012*sin(vAnatomy.x*.42)+.01*cos(vAnatomy.y*.46))-.5);
        float nailFade=1.-smoothstep(.1,.72,bed);
        float mask=vSkinGrip.w*nailFade*(1.-smoothstep(.07,.3,fwidth(joint)));
        float fold=exp2(-crease*crease*1220.)+.45*exp2(-pow(abs(crease-.046),2.)*1740.);
        float small=1.-smoothstep(.48,1.19,length(fwidth(vAnatomy)));
        vec2 paper=vec2(vAnatomy.x+.47*vAnatomy.y,vAnatomy.z-.37*vAnatomy.y);
        vec2 pores=paper*vec2(12.5,17.04);
        float grain=sin(pores.x+1.43*sin(pores.y*.484))*sin(pores.y+1.02*sin(pores.x*1.22));
        float detail=.51*sin(paper.x*1.31+.36*sin(paper.x*4.85)+paper.y*.94)
                    +.49*sin(paper.y*4.31+paper.x*3.18);
        float li=.47*sin(.36*paper.y+.165*paper.x)+.61*sin(paper.x*.257-paper.y*.082);
        float nearDetail=1.-smoothstep(.18,.85,length(fwidth(vAnatomy)));
        float touch=press*press;
        vec2 nailXY=(vHues.yz-.5)/vec2(.37,.34);
        float tip=smoothstep(.53,.79,nailXY.y+.11-abs(nailXY.x)*.30);
        float halfMoon=1.-smoothstep(.45,.66,length((nailXY-vec2(.0,-1.07))*vec2(.87,1.35)));
        float rim=4.*bed*(1.-bed);
        vec3 nail=mix(diffuseColor.rgb,vec3(.724,.186,.195),.18);
        nail=mix(nail,vec3(.894,.685,.565),.71*tip+.28*halfMoon);
        float line=sin(pores.x*.31+paper.y*.15)*.07;
        diffuseColor.rgb=mix(diffuseColor.rgb,nail*(1.+.16*line),bed);
        diffuseColor.rgb*=1.-(.15+.067*vHues.x)*mask*fold-.084*rim;
        diffuseColor.rgb*=vec3(1.)-vec3(.091,.137,.169)*press-vec3(.042,.05,.053)*touch;
        diffuseColor.rgb*=1.+(.016*grain*nearDetail+.017*detail*small+.010*li)*nailFade;
      `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        roughnessFactor=mix(.551+.051*li+.025*grain*nearDetail+.045*mask,.245+.023*li,bed);
      `).replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        float hSkin= -(.047+.042*vHues.x)*mask*fold + .21*vHues.w
          +nailFade*(.008*grain*nearDetail+.012*detail*small)
          +bed*(.066*(1.-nailXY.x*nailXY.x)+.03) - rim*.041;
        // Differentiate the local height, compensating for screen scale.
        vec3 du=dFdx(-vViewPosition),dv=dFdy(-vViewPosition);
        vec3 r0=cross(dv,normal),r1=cross(normal,du);
        float det=dot(du,r0);
        vec3 dg=dFdx(hSkin)*r0+dFdy(hSkin)*r1;
        vec3 correction=.0018*sign(det)*dg/max(1e-10,abs(det));
        normal=normalize(normal-correction/max(1.,length(correction)*4.));
      `).replace('#include <opaque_fragment>',`
        float edge=1.-max(0.,dot(normal,normalize(vViewPosition)));
        // Visible solid angle under the other fingers. Scale the bounced
        // skylight more than the already occluded directional component.
        float hollow=clamp(vEnclosed*1.12,0.,1.);
        vec3 indirect=reflectedLight.indirectDiffuse+reflectedLight.indirectSpecular;
        vec3 free=max(vec3(0.),outgoingLight-indirect);
        outgoingLight=indirect*(1.-vec3(.77,.86,.90)*hollow);
        outgoingLight+=free*(1.-vec3(.36,.45,.48)*hollow);
        outgoingLight+=vec3(.074,.034,.027)*edge*edge*(1.-press)*nailFade*(1.-hollow);
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey=()=> 'palmar-visibility-v3';
  return m;
}
function putBasis(q,f,n){
  f0.copy(f).normalize();
  n0.copy(n).addScaledVector(f0,-n.dot(f0)).normalize();
  return q.setFromRotationMatrix(basis.makeBasis(x0.crossVectors(n0,f0),n0,f0));
}
const fingers=['thumb','index','middle','ring','pinky'];
export function installPalm(rig,s,mode,reverse=false){
  const mirror=reverse||(s==='r'&&mode==='p2');
  const template=mirror?(s==='l'?'r':'l'):s;
  const src=PF[template]; if(!src||(mirror&&!reverse&&!src.lamp))return;
  const i=+(s==='r'),K=rig.hk.f?rig.hk:rig.hk[i],w=rig.bones['hand_'+s];
  if(!K||!w||!adapt(rig,s,mode))return;
  const o=cloneRig(src.src), unit=.88*rig.model.parent.getWorldScale(aux).x;
  const gain=unit/w.getWorldScale(aux).x;
  o.scale.set(mirror?-gain:gain,gain,gain);putBasis(o.quaternion,K.f,K.n);
  o.material=surface(o.fade={value:0},o.weights={value:new THREE.Vector4(1,0,0,0)}); o.frustumCulled=false;
  o.castShadow=false;o.receiveShadow=false;
  if(mode==='sword')o.material.color.setRGB(1.07,1.06,1.04);
  w.add(o);
  const ids=fingers.flatMap(f=>[1,2,3].map(j=>o.getObjectByName(template.toUpperCase()+'_'+f+'_0'+j)));
  const fore=o.getObjectByName(template.toUpperCase()+'_lowerarm');
  const kit=K.detail={o,src,w,ids,fore,side:s,mode,mirror,t:0,hasContact:false};
  if(reverse)kit.performance=src.base.map(q=>q.clone());
  kit.cuff=cuff(mode); if(kit.cuff)o.add(kit.cuff);
  const a=src.anchor;
  K.pc=a.z;K.ht=a.y;K.lat=a.x;
  drivePalm(kit,0,0,0,0);
  return kit;
}
const unitZ=new V(0,0,1),unitX=new V(1,0,0);
export function drivePalm(kit,hold,open,time,dt){
  if(!kit)return;
  const {o,src,w,ids,fore}=kit;
  const handQ=w.getWorldQuaternion(temp).multiply(o.quaternion);
  const axis=x0.copy(w.parent.userData.dir).normalize().applyQuaternion(w.parent.getWorldQuaternion(rot))
                .applyQuaternion(handQ.invert()).normalize();
  if(kit.mirror)axis.x*=-1;
  fore.quaternion.setFromUnitVectors(unitZ,axis);
  if(kit.cuff){
     kit.cuff.quaternion.copy(fore.quaternion);
     kit.cuff.rotateZ(-.09*(kit.roll||0));
  }
  // The reference pairs a right hand with a left hand. In this performance
  // the two wrist frames and all 30 finger rotations come from the same solve.
  if(kit.performance){
    o.weights.value.set(1,0,0,0);
    o.fade.value=hold;
    for(let i=0;i<ids.length;i++)ids[i].quaternion.copy(kit.performance[i]);
    return;
  }
  if(kit.mirror){
    o.weights.value.set(0,0,0,1);
    for(let i=0;i<ids.length;i++)ids[i].quaternion.copy(src.lamp.pose[i]);
    return;
  }
  const lift=Math.max(open||0,smooth(.05,.63,hold));
  const u=kit.phase??smooth(.38,.98,hold);
  const loc=u*(src.track.length-1),at=Math.min(src.track.length-2,loc|0);
  const heat=smooth(.51,.94,u);
  o.fade.value=heat;
  const v=smooth(.18,.963,u),soft=v*(kit.pulse||0),pre=kit.side==='r'?lift*(1-v):0;
  o.weights.value.set(1.-v-pre,v-soft,soft,pre);
  for(let j=0;j<ids.length;j++){
    const d=j/3|0, p=j%3;
    const k=smooth(.45,.85,hold);
    const rest=src.base[j],q=ids[j].quaternion;
    if(k>0){
      temp.copy(src.track[at][j]).slerp(src.track[at+1][j],loc-at);
      q.copy(rest).slerp(src.open[j],lift).slerp(temp,k);
    }else q.copy(rest).slerp(src.open[j],lift);
    if(kit.pulse>.0001&&u>.7)q.slerp(src.soft[j],kit.pulse*smooth(.7,1,u));
    if(d&&hold<.6)q.multiply(rot.setFromAxisAngle(unitX,.029*Math.sin(time*1.94-.38*d+.17*p)*(1-lift)));
  }
}
export function frameFor(G,K){
  if(!K?.detail)return;
  const q=putBasis(rot,G.f,G.n).multiply(K.detail.src.q);
  G.f.set(0,0,1).applyQuaternion(q);
  G.n.set(0,1,0).applyQuaternion(q);
}
export function witnessed(left,right,G,alpha){
  // Observe the actual driving hand after motion capture and IK. Only its
  // rigid frame is transferred. The follower keeps its own bone lengths.
  if(!left?.detail||!right?.detail||alpha<=0)return;
  const a=left.detail,b=right.detail;
  const q=a.w.getWorldQuaternion(rot).multiply(a.o.quaternion)
               .multiply(temp.copy(a.src.q).invert()).multiply(b.src.q);
  if(alpha<1)q.copy(putBasis(temp,G.f,G.n).slerp(q,alpha));
  G.f.set(0,0,1).applyQuaternion(q);
  G.n.set(0,1,0).applyQuaternion(q);
}

// A grip has two constraints. The driving wrist can swing slightly to
// stay on its anatomical cone. On the other wrist, move the elbow end
// of the forearm instead, counter-rotating the wrist to preserve the
// common frame. This produces a two-link chain in both cases.
const swingQ=new Q(), rollQ=new Q(), dirQ=new Q(), saved=new Q(), pQ=new Q();
const pi2=2*Math.PI;
export function wristContact(rig,K,G,weight,dt){
  if(!K?.detail)return;
  const a=K.detail,{w,side:s}=a;
  const lo=w.parent,hi=lo.parent;
  const t=smooth(.01,.94,weight);
  const ownership=G?.follower||0;
  const passive=ownership*t;
  if(passive){
    // phr.wrists smooths before contact. Track the driver's already
    // filtered orientation only when the paired pose is fully seated.
    const target=putBasis(pQ,G.f,G.n).multiply(temp.copy(a.o.quaternion).invert());
    const iw=lo.getWorldQuaternion(dirQ).invert().multiply(target);
    w.quaternion.slerp(iw,ownership*smooth(.082,.947,weight));
  }
  const ray=lo.userData.dir;
  const F=f0.copy(K.f).applyQuaternion(w.quaternion);
  const N=n0.copy(K.n).applyQuaternion(w.quaternion);
  const X=x0.crossVectors(N,F).normalize();
  const bend=ray.angleTo(F);
  const normal=ray.dot(N), side=X.dot(ray);
  const off=Math.hypot(normal,side);
  const cone=off/Math.max(1e-5,Math.hypot(normal/.344,side/.208));
  const maxBend=THREE.MathUtils.lerp(.46,Math.max(.19,cone),t);
  if(!G?.solved && bend>maxBend*.79){
    const k=THREE.MathUtils.clamp((bend/maxBend-.79)/.42,0,1);
    const amount=k>=1?bend-maxBend:.21*maxBend*k*k;
    const axis=aux.crossVectors(ray,F).normalize();
    swingQ.setFromAxisAngle(axis,amount);
    // Turn toward the forearm except when a partner's hand dictates the
    // frame. Counter-rotation leaves every finger on the contact patch.
    lo.quaternion.multiply(rollQ.setFromAxisAngle(axis,amount*passive));
    w.quaternion.premultiply(swingQ.invert());
  }
  // Distribute the remaining axial rotation under the cuff. The forearm
  // axis is projected in its own frame. An unwrapped angle prevents a
  // change of sign at pi from spinning the entire sleeve in a single tick.
  const q=rot.copy(w.quaternion).multiply(temp.copy(w.userData.restQ).invert());
  const scalar=q.x*ray.x+q.y*ray.y+q.z*ray.z;
  let roll=2*Math.atan2(scalar,q.w);
  if(!Number.isFinite(a.roll))a.roll=0;
  roll-=Math.round((roll-a.roll)/pi2)*pi2;
  const target=THREE.MathUtils.clamp(roll,-3.25,3.25);
  a.roll+=THREE.MathUtils.clamp((target-a.roll)*(1-Math.exp(-dt*22)),-dt*7.9,dt*7.9);
  if(G?.solved)a.roll=G.twist??target;
  const follow=a.mode==='sword'?t:.38+.62*t;
  const angle=a.roll*follow;
  const B=rig.bones;
  if(Math.abs(angle)<.0001){
    for (const stem of ['upperarm_twist_01','upperarm_twist_02','lowerarm_twist_01','lowerarm_twist_02']){
      const b=B[stem+'_'+s];
      if(b)b.quaternion.copy(b.userData.restQ);
    }
    return;
  }
  const upper=.39*angle;
  if(hi.userData.dir){
    // The compensating rotation is in the child's parent space.
    hi.quaternion.multiply(rollQ.setFromAxisAngle(hi.userData.dir,upper));
    lo.quaternion.premultiply(rollQ.invert());
    for(const [name,k]of [['01',.13],['02',.46]]){
      const b=B['upperarm_twist_'+name+'_'+s];if(!b)continue;
      b.quaternion.copy(b.userData.restQ).premultiply(rollQ.setFromAxisAngle(hi.userData.dir,-k*upper));
    }
  }
  const total=.80*angle;
  lo.quaternion.multiply(rollQ.setFromAxisAngle(ray,total));
  w.quaternion.premultiply(rollQ.invert());
  for(const [name,k]of [['01',.79],['02',.47]]){
    const b=B['lowerarm_twist_'+name+'_'+s];if(!b)continue;
    const twist=k*angle-total;
    b.quaternion.slerp(saved.copy(b.userData.restQ).premultiply(rollQ.setFromAxisAngle(ray,twist)),follow);
  }
}

// Displacement from the supporting palm to the receiving palm. Both
// arm chains use the very same sampled path, including the thumb pass.
export function margin(out,G,kit,phase,units){
  const gap=kit.detail.src.gap;
  const t=phase*(gap.length-1),i=Math.min(gap.length-2,t|0);
  return out.lerpVectors(gap[i],gap[i+1],t-i)
    .applyQuaternion(putBasis(rot,G.f,G.n)).multiplyScalar(units);
}
export function marginTP(out,kit,phase,units){
  const {gap}=kit.detail.src;
  const t=phase*(gap.length-1),i=Math.min(gap.length-2,t|0);
  return out.lerpVectors(gap[i],gap[i+1],t-i)
    .applyQuaternion(kit.detail.o.getWorldQuaternion(rot)).multiplyScalar(units);
}
