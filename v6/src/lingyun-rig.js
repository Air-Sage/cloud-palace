// 30 Hz single-take performance in camera space. Both arm chains have
// measured, fixed segment lengths. Switching cameras changes no bones.
import * as T from 'three';
import { OVERLAY, OVERLAY_GLSL, overlayUniforms } from './gfx.js';
import { lowerLip } from './lingyun-liproll.js';
import { halfCascade } from './lingyun-cascade.js';
import { volume as strands } from './qingni-tail.js';
import {drivePalm,wristContact} from './palms.js';
const V=T.Vector3,Q=T.Quaternion,E=T.Euler,PI=Math.PI;
const X=new V(1,0,0), Y=new V(0,1,0), Z=new V(0,0,1), D=new Q().setFromAxisAngle(X,PI);
const at=o=>o.getWorldPosition(new V()), rotation=o=>o.getWorldQuaternion(new Q());
const direction=(yaw,tilt,roll=0)=>new Q().setFromEuler(new E(tilt,yaw,roll,'YXZ'));
const sat=T.MathUtils.clamp, S=(a,b,x)=>T.MathUtils.smoothstep(x,a,b);
const band=(i,a,b,c,d)=>S(a,b,i)*(1-S(c,d,i));
const orient=(b,q)=>b.quaternion.copy(rotation(b.parent).invert().multiply(q));
const v=(f,j)=>new V().fromArray(f,j);
const asQ=(f,j)=>new Q().fromArray(f,j).normalize();
const angl=(f,j)=>direction(f[j],f[j+1],f[j+2]);

export class Take {
 constructor(json){
   this.raw=json;
   this.names=json.emotion.split(' ');
   this.fingers=json.phalanges.map(e=>e.map(q=>new Q().fromArray(q).normalize()));
   this.r=new Float64Array(54);
   if(json.count!==804||json.fps!==30||json.frames.some(f=>f.length!==54))throw Error('Invalid performance data');
 }
 pose(i){
    i=sat(i,0,803);
    const k=Math.floor(i),u=i-k,f=this.r,p=this.raw.frames[k],r=this.raw.frames[Math.min(803,k+1)];
    for(let j=0;j<54;j++)f[j]=p[j]+u*(r[j]-p[j]);
    const qa=asQ(p,20).slerp(asQ(r,20),u);
    const qb=asQ(p,24).slerp(asQ(r,24),u);
    const end=this.fingers.length-1,g=this.fingers[Math.min(k,end)],h=this.fingers[Math.min(k+1,end)];
    const fingers=g.map((q,j)=>q.clone().slerp(h[j],u));
    // Linear interpolation of contact points is independent from Euler
    // rotations. Reproject a wrist onto its partner between source frames.
    const A=v(f,8),B=v(f,17);
    if(i>=35 && u>0){
       const offset=t=>v(t,17).sub(v(t,8)).applyQuaternion(asQ(t,20).invert());
       B.copy(A).add(offset(p).lerp(offset(r),u).applyQuaternion(qa));
    }
    if(i>35 && i<54 && this.raw.micro){
       const j=(i-35)*(this.raw.microHz||4),h=j|0,y=this.raw.micro;
       const delta=v(y[h],0).lerp(v(y[h+1],0),j-h);
       B.addScaledVector(delta.applyQuaternion(qb),.002112);
    }
    // The power stroke turns the clasp as a unit about its centre.
    // Reorient BOTH carpi and BOTH origins by the same rigid transform.
    // No motion is added to an individual finger or grip contact.
    if(i>54){
       const press=band(i,54,69,77,98);
       const yieldAt=band(i,67,85,95,123);
       const rush=band(i,583,612,641,674);
       const fall=band(i,719,768,778,799);
       const rock=band(i,394,434,452,501);
       const twist=.089*press-.063*yieldAt+.039*rush-.046*rock+.071*fall;
       const dq=direction(.029*yieldAt-.027*press,.028*press-.023*yieldAt,twist);
       const d=B.clone().sub(A).multiplyScalar(.5),v=d.clone().applyQuaternion(dq).sub(d);
       B.add(v);A.sub(v);qa.premultiply(dq);qb.premultiply(dq);
    }
    const emotion=Object.fromEntries(this.names.map((x,j)=>[x,f[j+44]]));
    // Three small corrections for what is hidden by the occluding sleeve.
    // Advance the ribcage into the turn while keeping the planted shoulder
    // fixed and the gaze on the other actor through the open vowel.
    const lift=band(i,43,52,55,67),catchUp=band(i,56,64,68,82);
    const turnBack=band(i,425,442,472,489);
    f[28]+=.125*lift;f[31]+=.316*band(i,40,51,54,67);
    f[35]+=.049*lift;f[32]-=.278*catchUp;f[36]-=.090*catchUp;
    f[38]-=.212*turnBack;f[39]-=.072*turnBack;f[40]+=.129*turnBack;
    f[35]-=.058*turnBack;f[36]-=.052*turnBack;
    f[42]+=.093*band(i,43,62,72,91)+.097*band(i,51,64,69,82);
    f[41]-=.053*band(i,57,63,67,79);
    f[29]-=.135*band(i,75,98,135,195);
    f[32]+=.063*band(i,76,94,119,160);
    f[32]-=.135*band(i,72,96,150,205);
    f[36]-=.044*band(i,75,98,150,190);
    // Re-seat the shoulder so torso lead and eye-line corrections do
    // not drag the joined wrists or the projected gaze target.
    const L=band(i,40,52,55,67),lead=band(i,56,64,66,78);
    const sh=v(f,2).add(new V(.0715*L+.032*lead+.063*turnBack,
         .015*L-.008*turnBack+.047*band(i,60,64,68,75),-.011*L-.035*turnBack));
    const launch=band(i,68,79,96,134);
    const reach=v(f,2).distanceTo(v(f,5))+v(f,5).distanceTo(v(f,8));
    const cd=sh.clone().sub(A);
    sh.copy(A).add(cd.setLength(Math.min(reach*.9986,cd.length()*(1-launch)+reach*.9986*launch)));
    const air=band(i,36,38.51,40,41.45),clasp=band(i,58,63.4,66,73);
    emotion.JawOpen*=1-.55*air-.514*clasp+.101*band(i,4,6.8,7.45,11)+.057*band(i,16,19,19.15,21)+.086*band(i,49,51,52.1,53.89)+.089*band(i,54.24,56,60,62);
    emotion.Purse*=1+.239*air;emotion.BrowSoft+=.42*air;
    emotion.Fricative*=1-air;
    emotion.Smile=emotion.Smile*(1.-.287*clasp)+.204*air+.049*turnBack;
    emotion.Seal+=.15*air;
    emotion.JawOpen+=.042*turnBack;
    emotion.Spread+=.079*air;
    emotion.Squint=emotion.Squint*(1.-.18*turnBack)+.089*emotion.Smile*band(i,5,16,58,64)+.061*band(i,49,52,56,60);
    emotion.Blink_L=Math.max(emotion.Blink_L,.57*clasp);
    emotion.Blink_R=Math.max(emotion.Blink_R,.55*clasp);
    // Delay the passenger's rise. Constrain it to the *measured* reach
    // sphere so the tow never opens the grip during maximal extension.
    const P=v(f,11),reach2=P.distanceTo(v(f,14))+v(f,14).distanceTo(v(f,17));
    // The lens tracks the dive of the wrist, not the man's mass.
    // Do not copy its half-metre reach directly onto his pelvis.
    const brace=.243*(1-S(0,16,i))+.448*band(i,17,27.5,30,48)
               +.129*band(i,37,47,54,63)+.047*band(i,29,38,39,44)
               +.051*band(i,52,58,65,72);
    P.y+=brace;
    B.y+=brace*(1-S(19,25,i));
    P.sub(B);P.setLength(Math.min(reach2*.99994,P.length())).add(B);
    const delay=band(i,76,92,97,127);
    if(delay>0){
       P.sub(B).add(new V(0,-.133*delay,.026*delay));
       P.setLength(Math.min(reach2*.99994,P.length())).add(B);
    }
    if(i>63){
       const pull=S(63,91,i);
       const tension=.943+.024*band(i,67,81,90,118)-.034*band(i,398,425,476,514)
              +.012*Math.sin((i-59)*.092)+.021*band(i,578,624,636,670);
       P.sub(B);P.setLength(T.MathUtils.lerp(P.length(),reach2*tension,pull)).add(B);
    }
    let pole=v(f,14);
    if(i<35){
       // The approaching hand is still below frame. Blending *distance*
       // at the reach limit makes the elbow snap near full extension.
       // Blend flexion instead. Derive the exact radius with the cosine
       // rule before the fingers appear, then hand off to the tracked ray.
       const u=v(f,11).distanceTo(v(f,14)),b=v(f,14).distanceTo(v(f,17));
       const prep=band(i,14,18,30,34.45);
       const theta=(164.35-83.25*S(17,34.2,i))*PI/180;
       const r=Math.sqrt(u*u+b*b-2*u*b*Math.cos(theta));
       const delta=B.clone().sub(P);
       const len=T.MathUtils.lerp(delta.length(),r,prep);
       const wave=S(18,31,i);
       // The shoulder leads. Keep the rising hand under the leading
       // fingertips and behind the bottom edge during the wind-up.
       const lift=band(i,26.4,30.9,32,34.8);
       const guide=new V(-.039+.351*wave-.07*lift+.051*band(i,30,32.7,33.2,35),
              -.942+.389*wave+.174*lift,-.36-.445*wave-.111*lift);
       delta.normalize().lerp(guide.normalize(),.83*prep).normalize();
       B.copy(P).addScaledVector(delta,len);
       // Preserve the lens-relative rise until the palm settles under the grip.
       const push=.045*band(i,30.4,33.3,33.3,35);
       B.y+=push;P.y+=push;
       const steer=band(i,12,18,27,33);
       pole.lerp(P.clone().add(new V(-.52,-.61,.33-.48*wave)),steer);
       const arm=fixElbow(P,pole,B,v(f,11).distanceTo(v(f,14)),v(f,14).distanceTo(v(f,17)));
       const fore=B.clone().sub(arm).normalize();
       const z=Z.clone().applyQuaternion(qb);
       const turn=z.angleTo(fore);
       if(turn>.474)qb.premultiply(new Q().identity().slerp(new Q().setFromUnitVectors(z,fore),
               (1-.474/turn)*(1-S(29,35,i))));
    }
    // The grip rolls across both thumbs as load transfers to the leader.
    // Co-translate each shoulder and elbow by its own wrist correction.
    // The pivot is halfway between cuffs. Limb lengths remain invariant.
    const relieving=band(i,51,75,81,133);
    const front=v(f,5);
    if(relieving>0){
       const turn=direction(-.026*relieving,-.172*relieving,.074*relieving);
       const d=B.clone().sub(A).multiplyScalar(.5),v=d.clone().applyQuaternion(turn).sub(d);
       B.add(v);P.add(v);pole.add(v);
       A.sub(v);sh.sub(v);front.sub(v);
       qa.premultiply(turn);qb.premultiply(turn);
    }
    return {i,fl:f[0],fly:f[1],sh,el:front,A,P,E:pole,B,
       give:qa.multiply(D),take:qb,hip:angl(f,28),chest:angl(f,31),clavicle:f[34],
       neck:angl(f,35),head:angl(f,38),support:angl(f,41),fingers,emotion};
 }
}
const LSP=['pelvis','spine_01','spine_02','spine_03','spine_04','spine_05'];
const LWT=[0,.136,.296,.46,.72,1];
const leads=['l','r'];
function fixElbow(A,K,B,a,b){
  const d=B.clone().sub(A),s=d.length();d.normalize();
  const r=(a*a-b*b+s*s)/(2*s),t=Math.sqrt(Math.max(0,a*a-r*r));
  const p=K.clone().sub(A).projectOnPlane(d).normalize();
  return A.clone().addScaledVector(d,r).addScaledVector(p,t)
}
// A narrow spoken vowel is a broad contraction of the orbicularis oris.
// Move the transition into the cheek instead of gathering the split seam
// into a point. Apply the same map to skin and the interior lip roll.
function articulation(u){
 if(!u||u.performed)return;
 u.performed=true;
 for(const o of u.meshes){
    let g=o.geometry.clone();o.geometry=g;
    if(o.material.name==='Oral lining'){
       const mat=o.material,inject=mat.onBeforeCompile;
       mat.onBeforeCompile=function(sh,r){
          inject.call(mat,sh,r);
          sh.fragmentShader=sh.fragmentShader
            .replace('vec3(.023,.004,.004),vec3(.088,.016,.019)','vec3(.075,.012,.015),vec3(.173,.039,.043)')
            .replace('float end=.39-','float end=.363-')
            .replace('vec3(.448,.298,.214)','vec3(.322,.224,.195)')
            .replace('#include <opaque_fragment>', 'outgoingLight+=diffuseColor.rgb*vec3(.075,.059,.053);\n#include <opaque_fragment>');
       };
       mat.customProgramCacheKey=()=>'lingyun-oral';
       mat.needsUpdate=true;
    }
    if(!g.morphTargetsRelative)continue;
    const m=g.morphAttributes.position,dict=o.morphTargetDictionary;
    const lip=m[dict.Purse],jaw=m[dict.JawOpen],soft=m[dict.Smile];
    const p=g.getAttribute('position'),tag=g.getAttribute('_island');
    const skin=g.getAttribute('skinIndex'),mass=g.getAttribute('skinWeight');
    const head=o.skeleton?.bones.findIndex(b=>b.name==='head')??-1;
    for(let j=0;j<p.count;j++){
       const x=p.getX(j)*1000,y=p.getY(j)*1000,h=p.getZ(j)*1000+1.36,w=Math.abs(h);
       if((tag&&Math.abs(tag.getX(j)-4)>.45&&o.material.name!=='Oral lining')||x<48||y<789||y>900||w>49)continue;
       const d=y-(840.12+.86*Math.min(1,((h+.04)/13.8)**2));
       const flesh=S(48,79,x);
       const inside=flesh*Math.exp(-((d*d)/109))*(1-S(12,29,w));
       const center=Math.exp(-((d*d)/66+(w*w)/198))*flesh;
       const lifted=lip.getY(j);
       lip.setXYZ(j,(.00261*center+.0004*inside),lifted*.58-.00041*inside*S(4,14,w),-.000275*h*inside);
       const lower=flesh*(1.-S(11,27,w))*(1.-S(-14,-1,d))*S(790,815,y);
       const j0=jaw.getY(j);
       // The jaw opens with the chin. A slightly widening lower face
       // absorbs stretch under the lower lip without displacing the upper.
       const v=Math.min(1.,Math.max(0.,-j0/.0057));
       const chin=flesh*(1-S(814,837,y))*S(789,806,y)*(1-S(17,41,w));
       p.setY(j,p.getY(j)+.00315*chin);
       p.setZ(j,p.getZ(j)+.000097*h*chin);
       jaw.setZ(j,jaw.getZ(j)+.000067*h*chin);
       const full=Math.exp(-((w*w)/66+(d*d)/28))*flesh;
       jaw.setY(j,j0*(j0<0?1.297:1.23)-.00112*lower*(1.-v)+.00113*chin+(j0>.00001?.00121:-.0005)*full);
       jaw.setX(j,jaw.getX(j)*.86-.00052*lower);
       const lift=flesh*Math.exp(-(((w-21)**2)/111+((y-860+.19*w)**2)/116));
       soft.setY(j,soft.getY(j)*.774+.00289*lift);
       soft.setX(j,soft.getX(j)+.00153*lift);
       const cheekLift=flesh*Math.exp(-(((w-18)**2)/137+((y-862+.36*w)**2)/113));
       // Keep the lower lip, chin and submental skin on one arc.
       // Without the shared hinge, a sustained vowel inverts one strip
       // of triangles between mentalis and the vermilion border.
       const hinge=(1.-S(826.8,837.7,y))*S(787,819,y)*S(48,77,x)*(1-S(12,40,w));
       const angle=-.0688;
       const dy=(x-9)*Math.sin(angle)+(y-868)*(Math.cos(angle)-1);
       const dx=(x-9)*(Math.cos(angle)-1)-(y-868)*Math.sin(angle);
       const z=jaw.getZ(j);
       jaw.setXYZ(j,jaw.getX(j)*(1.-hinge)+.00076*dx*hinge,jaw.getY(j)*(1.-hinge)+.001*dy*hinge,z*(1.-.89*hinge));
       const corner=flesh*Math.exp(-(((w-13.5)**2)/34+d*d/26));
       soft.setY(j,soft.getY(j)+.00089*corner+.00085*cheekLift);
       soft.setZ(j,soft.getZ(j)*.87-.000019*h*corner);
       const arch=flesh*S(878,888,y)*(1-S(888,900,y))*Math.exp(-(((w-20)/13)**2));
       m[dict.BrowSoft].setY(j,m[dict.BrowSoft].getY(j)+.00163*arch);
       if(head>=0&&tag&&y<850){
          const wHead=S(53.,82.,x)*S(802.,820.,y)*(1.-S(16.,40.,w));
          let hi=-1;
          for(let c=0;c<4;++c)if(skin.getComponent(j,c)===head){hi=c;break}
          if(hi>=0)for(let c=0;c<4;++c)
            mass.setComponent(j,c,mass.getComponent(j,c)*(1.-wHead)+(c===hi?wHead:0));
       }
    }
    lowerLip(g,jaw);
 }
}
import {plant} from './lingyun-stance.js';
export class PlayerPair{
 constructor(n,player,live=false){
    this.actors=[n.fig,player.fig].map((fig,k)=>{
      const H=fig.hero,B=H.bones,side=k?'l':'r',kit=H.hk[+!k]?.detail;
      if(!kit || !kit.mirror)throw Error('Expected a mirrored pair of detail palms');
      // In the game the same two rigs must still be free to mount, greet
      // and leave. Capture the bind frames at boot, without detaching
      // their normal children or destroying the lantern.
      if(!live){
      fig.root.visible=true;fig.cloth.visible=false;fig.body.visible=true;
      for(let child of fig.root.children)child.visible=false;
      fig.root.add(fig.body);
      fig.body.visible=true;fig.body.position.set(0,0,0);fig.body.quaternion.identity();
      fig.root.position.setScalar(0);fig.root.quaternion.identity();
      for(const z of Object.values(B))z.quaternion.copy(z.userData.restQ);
      B.pelvis.position.copy(B.pelvis.userData.restPos);
      }
      fig.root.updateWorldMatrix(true,true);
      const rest={};
      for(const name of [...LSP,'neck_01','neck_02','head','clavicle_r','clavicle_l','foot_r','foot_l'])
         rest[name]=rotation(B[name]);
      if(!k && H.portrait?.p2){
         articulation(H.portrait);
         if(H.tresses && !new URLSearchParams(location.search).has('plait'))H.cascade=halfCascade(H,fig);
         const filmHair=H.cascade?[]:strands(true);
         for(const [ix,o] of (H.cascade?[]:(H.tresses?.objects||[])).entries()){
            const m=o.material;
            o.geometry.dispose();
            o.geometry=filmHair[ix];
            // Let fine hairs overhang the solid clumps. Keep volume at
            // the tie but fan the tips at different phase delays.
            m.vertexShader=m.vertexShader.replace('offset=S*offset;',ix===0?
              'offset=S*offset*(1.-(.547+.449*uSwish.w)*smoothstep(.084,.915,h));':
              `float turn=smoothstep(.1,.73,h);
               offset=S*offset*(1.-(.186+.12*uSwish.w)*turn);
               float travel=fiber.z*3.128+fiber.y*2.8;
               offset+=turn*(.0028+.0257*uSwish.w)*(1.-fiber.y)*
                   vec2(sin(travel+uSwish.x*.54-6.*h),sin(travel*1.21+uSwish.x*.49-7.*h));`);
            if(ix===1){
               // Non-writing hair fragments drawn before cloud compositing
               // are lost against the sky. Depth-test after the cloud pass.
               o.layers.set(OVERLAY.layer);m.depthTest=false;
               Object.assign(m.uniforms,overlayUniforms());
               m.fragmentShader=OVERLAY_GLSL+'\n'+m.fragmentShader.replace('weight*.74','weight*.72*max(0.,ovFade(.0015))');
               m.vertexShader=m.vertexShader.replace('float width=abs(fiber.x)*px;', 'float width=abs(fiber.x)*px*1.04;');
            }else{
               m.vertexShader=m.vertexShader.replace('float distance=-position.y/.0253;',
               'float distance=-position.y/.0253*(.93-.212*uSwish.w);');
            }
            m.needsUpdate=true;
         }
      }
      if(!live){
        if(H.light){H.light.handle.visible=false;H.light.lamp.visible=false;H.light=null}
        fig.arm.forEach(a=>a.h1.visible=false);
      }
      const lengths=['lowerarm_','hand_'].map(b=>{
        const j=B[b+side];return at(j).distanceTo(at(j.parent))
      });
      return {fig,H,B,kit,side,rest,k,lengths};
    });
    this.center=new V();this.angle=new Q();
 }
 world(pt){return pt.clone().applyQuaternion(this.angle).add(this.center)}
 drive(p,center,angle,dt,reset=false){
    this.center.copy(center);this.angle.copy(angle);
    const F=p.fly,t=p.live?.clock??p.i/30;
    for(const a of this.actors){
      const {fig,H,B,kit,side,rest,k}=a;
      const chain=k?'l':'r';
      const chest=k?p.support:p.chest;
      const arch=band(p.i,64,96,106,145)+.65*band(p.i,211,269,287,339);
      const hip=k?(p.live?.riderHip??p.support.clone().multiply(direction(.12,F*.218+.042*arch,.03))):p.hip;
      const neck=k?p.support.clone().slerp(direction(PI,.095+.04*Math.cos(t*.79),0),.53):p.neck;
      const head=k?direction(PI+.12,.035+.12*F,-.01):p.head;
      const abs=q=>angle.clone().multiply(q);
      const aim=(name,q)=>orient(B[name],abs(q).multiply(rest[name]));
      fig.fly=F;fig.lean=F*.83;fig.roll=0;fig.heading=0;fig.hold=S(35,54,p.i);
      fig.root.position.copy(center);fig.root.quaternion.copy(abs(hip));
      fig.body.quaternion.identity();
      if(p.live){
         fig.body.position.setScalar(0);
         B.pelvis.position.copy(B.pelvis.userData.restPos);
         B['clavicle_'+(k?'r':'l')].quaternion.copy(B['clavicle_'+(k?'r':'l')].userData.restQ);
      }
      for(const [j,name] of LSP.entries())aim(name,hip.clone().slerp(chest,LWT[j])
        .multiply(direction(0,(k?.09:.114)*arch*Math.sin(Math.PI*LWT[j]),0)));
      aim('neck_01',neck);aim('neck_02',neck);aim('head',head);
      aim('clavicle_'+chain,k?chest:chest.clone().multiply(direction(p.clavicle,0,-.494*band(p.i,409,440,474,495))));
      // The anchor is the shoulder socket, not a displaced wrist helper.
      const U=B['upperarm_'+side],L=B['lowerarm_'+side],W=B['hand_'+side];
      const from=this.world(k?p.P:p.sh),to=this.world(k?p.B:p.A);
      // The captured pair has millimetre registration. Other fairies have
      // different upper-arm lengths. Move the torso onto the reachable
      // sphere, never rescale an arm or displace a solved finger.
      const [upper,lower]=p.live?a.lengths:[H.ua*fig.k,H.fa*fig.k];
      if(p.live)from.sub(to).clampLength(Math.abs(upper-lower)+.001,(upper+lower)*.99999).add(to);
      const elbow=fixElbow(from,this.world(k?p.E:p.el),to,upper,lower);
      if((p.gait??p.i)>=54){
        // The wrist is governed by the grip; find a point on the elbow
        // circle that relieves deviation without extending either arm.
        const fore=Z.clone().applyQuaternion(abs(k?p.take:p.give));
        const axis=to.clone().sub(from).normalize();
        const dir=elbow.clone().sub(from),height=dir.dot(axis);
        const swing=dir.addScaledVector(axis,-height);
        const away=fore.negate().projectOnPlane(axis).normalize();
        const phase=Math.atan2(axis.dot(swing.clone().cross(away)),swing.dot(away));
        const takeUp=S(54,72,p.gait??p.i);
        const turn=.55*takeUp*T.MathUtils.clamp(Math.sin(phase),-.62,.62);
        elbow.copy(from).addScaledVector(axis,height).add(swing.applyAxisAngle(axis,turn));
      }
      if(p.live){
        // Solve back from the interlocked palms. Yawing a fixed hand
        // toward its elbow would move every fingertip. Let the elbow
        // follow the hand axis, then seat the shoulder on the upper-arm
        // sphere. This preserves both bone lengths and the recorded hand.
        const forward=Z.clone().applyQuaternion(abs(k?p.take:p.give));
        const fore=to.clone().sub(elbow).normalize();
        const a=fore.angleTo(forward);
        // Give the wrists a longer lead through the pull. The palm
        // pair itself must keep its measured contact transform.
        const carry=S(32,53,p.live.grip);
        // Let the forearm share a hard turn or the recovery from a dive.
        // The new roll is solved from the hand back to the shoulder,
        // leaving finger contact and both forearm lengths unchanged.
        const banking=S(.045,.38,Math.abs(p.live.swerve));
        const dive=S(.06,.55,Math.abs(p.live.lift));
        const steer=carry*(.4*p.live.strain+.6*Math.max(banking,dive));
        const threshold=k?.353-.053*carry:.327-.103*carry-.080*steer;
        const limited=a/Math.pow(1+(a/threshold)**4,.25);
        if(a>.001){
          const swivel=new Q().setFromUnitVectors(fore,forward);
          fore.applyQuaternion(new Q().slerp(swivel,1-limited/a));
          const upperDir=elbow.clone().sub(from).normalize();
          elbow.copy(to).addScaledVector(fore,-lower);
          upperDir.lerp(elbow.clone().sub(from).normalize(),.725).normalize();
          from.copy(elbow).addScaledVector(upperDir,-upper);
        }
      }
      fig.root.position.add(from.clone().sub(at(U)));fig.pos.copy(fig.root.position);
      H.aim(U,elbow);H.aim(L,to);
      const q=abs(k?p.take:p.give).multiply(kit.o.quaternion.clone().invert());
      orient(W,q);
      kit.performance=p.fingers.slice(k*15,k*15+15);
      if(reset)kit.roll=0;
      wristContact(H,H.hk[+!k],{solved:true},1,dt);
      drivePalm(kit,fig.hold,1,t,dt);
      this.free(a,p,abs,chest,dt);
      if(!k&&H.portrait?.p2)this.face(H,p,t,dt);
      this.wind(a,p,t,dt,reset);
      fig.root.updateWorldMatrix(true,true);
    }
 }
 free({H,B,k,fig,rest},p,abs,chest,dt){
    const f=k?(p.live?.riderFly??p.fly):p.fly,s=k?'r':'l',b=B['upperarm_'+s],lo=B['lowerarm_'+s];
    const beat=p.gait??p.i;
    const j=+k,t=p.live?.clock??p.i/30,sw=Math.cos(2.25*t+.37),lead=band(beat,69,85,108,139);
    const a=new V(k?-.19:.24+.36*lead,-1+.37*f,-.05-.62*f+.048*sw);
    const h=new V(k?-.15:.24+.14*lead,-.91+.51*f,.245-.97*f+.049*Math.sin(t*1.6));
    a.applyQuaternion(chest);h.applyQuaternion(chest);
    const extension=band(beat,68,83,91,137);
    if(!k){
       const join=S(49,76,beat);
       a.lerp(new V(- .55-.192*extension+.081*sw,-.62+.413*S(714,792,p.i)+.09*sw,.676+.324*f).normalize(),join);
       h.lerp(new V(-.451-.149*extension+.091*Math.sin(1.56*t),-.392+.383*S(718,796,p.i)-.064*sw,1.).normalize(),join);
    }else{
       const lever=band(beat,46,59,68,81);
       a.lerp(new V(.438,-.66,.801).normalize(),lever*.72);
       h.lerp(new V(.276,-.864,.56).normalize(),lever*.73);
       a.lerp(new V(.43,-.74,1.),f*.77);
       h.lerp(new V(.31,-.54,1.),f*.81);
    }
    const shoulder=at(b),E=shoulder.clone().addScaledVector(a.normalize().applyQuaternion(this.angle),fig.k*H.ua);
    H.aim(b,E);H.aim(lo,E.add(h.applyQuaternion(this.angle)));
    const w=B['hand_'+s];w.quaternion.copy(w.userData.restQ);
    drivePalm(H.hk[j]?.detail,0,0,t,dt);
    // Flexion follows a wave from the hips to the ankle, delayed on the
    // passenger. Work in the actual hip frame; the two femur rest axes in
    // the imported skeleton are not mirrored in local coordinates.
    const seat=k?(p.live?.seat||0):0;
    const flight=S(k?72:59,k?99:92,beat)*(1-seat);
    const pushing=p.live ? 1-p.live.glide : 1;
    const push=band(beat,57+6*k,75+6*k,84+5*k,128+4*k)*(1-seat)*pushing;
    const dive=band(p.i,728,757,777,812);
    const legBasis=rotation(fig.body);
    const heel=(b,d)=>H.aim(b,at(b).add(d.normalize().applyQuaternion(legBasis)));
    for(const [m,l] of H.leg.entries()){
       const leg=B['thigh_'+l.s],calf=B['calf_'+l.s],foot=B['foot_'+l.s];
       const sign=m?-1:1,leading=m===k;
       const wave=Math.sin(1.42*t+.81*k+.59*sign)+.4*Math.cos(2.23*t);
       const delay=Math.sin(1.42*t+.81*k+.59*sign-.39);
       // Compression crosses the feet, hips and ribcage, rather than
       // rotating the whole torso around the wrist as a rigid unit.
       const brace=band(beat,36+j*9,53+j*9,58+j*9,75+j*9);
       const stride=band(beat,43+j*7,60+j*7,67+j*7,87+j*8);
       const recoil=band(beat,58+6*k,74+5*k,80+5*k,98+8*k)*pushing;
       const impulse=(m===1?.114:.0)*recoil+push*(leading?.285:.127)+brace*(leading?.633:.27);
       const bend=flight*(leading?.519+.073*wave:.142+.048*wave)+impulse;
       const upper=T.MathUtils.lerp((.39*bend-.037*flight-impulse*.22)-.04*dive+(leading?.386:-.209)*stride,.076+.066*sign,seat);
       const lower=T.MathUtils.lerp(upper-bend-.043*flight*delay,-.092+.063*sign,seat);
       // Set a staggered heel-to-toe stance on a narrow mount. Preserve
       // the original free-flight leg wave on every unmounted frame.
       const narrow=seat*(p.live?.narrow||0),strideBias=narrow*.086*sign;
       const spread=T.MathUtils.lerp(.025+.024*flight+.013*wave,-.022,narrow);
       heel(leg,new V(sign*spread,-Math.cos(upper+strideBias),Math.sin(upper+strideBias)));
       heel(calf,new V(sign*(-.016-.067*narrow),-Math.cos(lower+strideBias),Math.sin(lower+strideBias)));
       const toe=lower-.74*flight-.053*wave*flight;
       const target=new V(sign*.074,Math.sin(toe),Math.cos(toe));
       heel(foot,l.foot.clone().normalize().lerp(target.normalize(),flight));
       if(p.i<85 && this.stage)plant(p.i,k,m,this.stage,rest,fig,H,B,l);
    }
 }
 face(H,p,t,dt){
    const u=H.portrait;
    const em=p.emotion;
    u.apply(em);u.silk.uTime.value=t;
    const gain={Smile:1.105,Squint:1.153,BrowSoft:1.136,Purse:1.13,JawOpen:1.561,Spread:.98};
    for (const o of u.meshes){
       for(const [name,scale] of Object.entries(gain)){
          const k=o.morphTargetDictionary[name];
          if(k!==undefined){
             let v=em[name]*scale;
             if(name==='Spread')v-=.015*em.Purse;
             if(name==='JawOpen')v+=.142*em.Purse*em.JawOpen+.164*em.Fricative+.226*em.JawOpen**2*(1-em.Purse);
             o.morphTargetInfluences[k]=v;
          }
       }
    }
    const contact=p.live?.focus??(band(p.i,-2,5,58,67)+band(p.i,427,437,479,488));
    const glance=band(p.i,427,440,473,486);
    const down=band(p.i,24,29,32,37)*.039+band(p.i,580,599,617,625)*.12-.056*glance-.013*band(p.i,5,14,51,59);
    const look=u.rig.worldToLocal(this.center.clone());
    for(const [i,o] of u.eyes.entries()){
       const origin=o.position.clone().lerp(u.eyes[1-i].position,.25);
       const d=look.clone().sub(origin).normalize();
       const axis=new V(1,sat(d.y*1.06,-.24,.27)*contact+.018-down,sat(d.z*1.03,-.384,.384)*contact+.007*Math.sin(2.5*t)-.118*glance+.112*band(p.i,6,13,55,61)).normalize();
       o.quaternion.setFromUnitVectors(X,axis);
    }
    u.silk.uAir.value.set(-.012-.044*p.fly,.014+.036*p.fly,.016*Math.sin(t*1.7));
    for(const [j,b]of u.drops.entries())b.quaternion.copy(b.userData.restQ||new Q()).multiply(direction(0,.025*Math.cos(t*3.34+j),.058*Math.sin(t*4+j)));
 }
 // The dive reverses the apparent direction of gravity. Steer the
 // hair with a delayed velocity field, preserving length at every link.
 // The same solution can be sampled at an arbitrary frame without preroll.
 windward(H,p,t){
   const c=H.drape?.chains.find(x=>x.chain==='hair_main');
   if(!c)return;
   const tr=H.tresses;
   const base=rotation(c.anchor).multiply(c.links[0].bone.userData.restQ);
   const tangent=c.line.clone().applyQuaternion(base),from=this.angle;
   const direction=(r)=>{
      // Broad response at the nape. The moving pressure front reaches
      // the last fine fibres 5 frames behind the upper braid.
      const frame=p.i-r*4.8+1.66;
      const take=S(62,93,frame),dive=S(754,780,frame);
      const spin=band(frame,741,758,769,786);
      const glance=band(frame,409,434,477,516);
      const f=take*(1-.39*glance);
      const drift=Math.sin(3.5*t-r*3.11)*.042+Math.cos(t*2.89-r)*.029;
      const windup=-.265*band(frame,741,755,763,779)+.186*S(776,788,frame)+.104*S(781,792,frame);
      const side=-.14*f-.09*glance+windup+drift+(.045*Math.sin(t*5.22-r*4.8)+.015)*dive;
      // Keep the tied length sweeping across the scapula. Only the
      // loose end catches the upward flow in the first part of the dive.
      const arc=dive*(1.-S(776,793,frame));
      const wish=new V(side-arc*(.052-.037*r)-.081*dive*(1.-r),-.99+.41*f+(.697+.406*r)*dive-.139*arc*(1.-r),.21+.59*f-.071*dive);
      const mix=(.29+.58*S(.0,.72,r))*(.21+.79*f)+.52*dive;
      return tangent.clone().lerp(wish.normalize().applyQuaternion(from),sat(mix,0,1)).normalize()
   };
   for(const [j,{bone}] of c.links.entries()){
      const aim=direction((j+.5)*.13);
      orient(bone,new Q().setFromUnitVectors(tangent,aim).multiply(base));
   }
   const inv=rotation(tr.root).invert();
   for(let j=1;j<tr.centers.length;j++){
      const v=direction(.583+(j-.5)*.055).applyQuaternion(inv);
      tr.centers[j].copy(tr.centers[j-1]).addScaledVector(v,.0294*(1.-.338*S(753,768,p.i)+.054*S(774,780,p.i)-.184*S(780,794,p.i)));
   }
   for(const o of tr.objects){
      const sw=o.material.uniforms.uSwish.value;
      sw.x=2.52*t+5.19*Math.max(0,t-2.2);
      sw.w=S(747,768,p.i);
      sw.y=.10+.59*S(60,100,p.i)-.43*sw.w;
      sw.z=Math.sin(.69*t)*.21-.3*sw.w;
   }
 }
 wind({H,fig,k},p,t,dt,reset){
   if(reset)H.fresh=true;
   const vel=p.live?.air||new V(2.04+2.81*p.fly+.45*Math.sin(2*t),.4-31*S(711,786,p.i),-18*p.fly).applyQuaternion(this.angle);
   H.last.copy(fig.root.position).addScaledVector(vel,-dt);
   H.wind(fig,dt,t);H.fresh=false;
   if(!k && H.cascade){
      if(!p.live)H.cascade.update(p.i,this.angle)
   }
   else if(!k && H.tresses)this.windward(H,p,t);
   if(H.drape){
       // The heel opens the leading fold. Each subsequent hem joint
       // follows the acceleration with a longer delay.
       const torso=rotation(fig.body);
       for(let c of H.drape.chains){
          if(c.role!=='hem')continue;
          const base=rotation(c.anchor).multiply(c.links[0].bone.userData.restQ);
          const tangent=c.line.clone().applyQuaternion(base);
          for(const [j,L]of c.links.entries()){
             const v=(j+.67)/c.links.length;
             const f=p.i-9*v-(k?6:0),take=S(58,89,f);
             const curve=band(f,417,444,470,508);
             const fall=band(f,721,778,787,815);
             const ripple=(.044+.029*take)*Math.cos(3.4*t-4.74*v+(c.side||0)*1.13);
             const x=new V((c.side||0)*.075+.083*Math.sin(2.7*t-3.2*v+.49*(c.face||0)),
                -1.+.61*take-.095*curve+fall*(.41+.36*v)+ripple,
                .087+1.02*take+v*ripple).applyQuaternion(this.angle).normalize();
             const d=tangent.clone().lerp(x,.046+(.133+.375*v)*take+.23*fall).normalize();
             orient(L.bone,new Q().setFromUnitVectors(tangent,d).multiply(base));
          }
       }
   }
   if(H.robe){
       H.robe.S.set(t*2.6+5.45*Math.max(t-2.3,0),.15+.84*S(56,96,p.i),.2*Math.sin(1.73*t),.37*band(p.i,58,74,90,108));
   }
 }
}
