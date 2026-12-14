// Staged gestures. Trajectories are in the moving shoulder frame, measured
// in fractions of each character's reach. A key specifies t, lateral, height,
// depth, hand extension. Elbows, wrist roll and fingertip follow-through are
// solved after capture retargeting, with the clasp above every other layer.
import {Vector3 as V,Quaternion as Q,Matrix4 as M,MathUtils} from 'three';

const {clamp,smoothstep:sm,lerp}=MathUtils;
const X=new V(1,0,0),Y=new V(0,1,0),Z=new V(0,0,1);
const curves={
  // Inhale, gather sleeves, lower the breastbone, recover, unfold.
  greet_bow:[
    [0,.06,-.91,.18,.16],[.16,.17,-.82,.26,.27],[.32,.34,-.55,.45,.51],
    [.43,-.19,-.31,.59,.73],[.54,-.33,-.19,.57,.62],[.68,-.33,-.22,.61,.50],
    [.80,-.24,-.32,.59,.65],[.91,.04,-.67,.37,.53],[1,.10,-.91,.18,.17]
  ],
  wave_hello:[
    [0,.12,-.88,.20,.21],[.12,.42,-.54,.42,.48],[.24,.62,.16,.47,.76],
    [.34,.56,.46,.39,.95],[.46,.38,.53,.44,.84],[.58,.60,.44,.38,.89],
    [.69,.42,.51,.43,.76],[.77,.55,.40,.40,.80],[.91,.43,-.43,.45,.53],[1,.10,-.88,.14,.28]
  ],
  sleeve_sweep:[
    [0,.10,-.82,.23,.21],[.13,.03,-.63,.36,.28],[.24,-.23,-.22,.52,.47],
    [.34,-.32,.13,.50,.64],[.46,.06,.68,.44,.80],[.57,.58,.65,.36,.93],
    [.71,.93,.20,.15,.95],[.81,.80,-.21,.26,.73],[.93,.31,-.69,.31,.48],[1,.08,-.89,.18,.23]
  ],
  lead_hand:[
    [0,.05,-.88,.18,.19],[.12,-.05,-.55,.46,.32],[.22,-.18,-.37,.50,.44],
    [.37,.06,-.21,.76,.70],[.48,.20,-.12,.91,.93],[.64,.19,-.15,.88,.68],
    [.75,.16,-.14,.82,.87],[.89,-.03,-.47,.53,.55],[1,.08,-.87,.23,.25]
  ],
  talk:[
    [0,.08,-.87,.22,.25],[.22,-.16,-.43,.51,.4],[.30,.19,-.21,.59,.76],
    [.47,.04,-.54,.52,.36],[.58,-.23,-.42,.43,.3],[.76,.21,-.32,.58,.75],
    [.88,.1,-.57,.51,.47],[1,.08,-.89,.19,.24]
  ]
};
const supporting=[
 [0,.04,-.91,.15,.26],[.18,-.035,-.68,.37,.40],[.41,-.22,-.38,.49,.61],
 [.61,-.19,-.34,.46,.55],[.74,-.16,-.42,.48,.59],[1,.06,-.86,.18,.19]
];
const tmp=new V(),knee=new V(),pole=new V(),upper=new V(),forward=new V(),normal=new V(),handDir=new V();
const q=new Q(),q2=new Q(),q3=new Q(),m1=new M(),m2=new M();
// Separate pronation from flexion. Without unwrapping, a continuous
// pronation past 180 degrees changes sign and snaps the two twist links.
const twistQ=new Q(), swingQ=new Q(), axis=new V();
function unwrap(x,prev){
  return x + Math.PI*2*Math.round((prev-x)/(Math.PI*2));
}
function approach(a,b,speed,gain,dt) {
  const da=a.angleTo(b);
  const u=1-Math.exp(-dt*gain);
  if (da<1e-6) return a.copy(b);
  return a.slerp(b, Math.min(u,speed*dt/da));
}
const lead=(a,b,c,d,x)=>sm(x,a,b)*(1-sm(x,c,d));
function slope(a,b,c,k){
  if(a===b || b===c)return 0;
  const dx=(b[k]-a[k])/(b[0]-a[0]),dy=(c[k]-b[k])/(c[0]-b[0]);
  return dx*dy<=0 ? 0 : 2*dx*dy/(dx+dy);
}
function curve(list,x,out){
  let i=0;
  while(i<list.length-2 && x>list[i+1][0])i++;
  const a=list[Math.max(0,i-1)],b=list[i],c=list[i+1],d=list[Math.min(i+2,list.length-1)];
  const h=c[0]-b[0],u=clamp((x-b[0])/h,0,1),v=1-u;
  for(let k=1;k<=4;k++)out[k-1]=lerp(b[k],c[k],u*u*(3-2*u))+h*u*v*(v*slope(a,b,c,k)-u*slope(b,c,d,k));
  return out;
}
// The data captured from two views has small single-frame shifts. Filter in
// both directions without moving sound cues or adding latency to live input.
export function softenKeys(keys,fps,loop){
 const n=keys.length;if(n<5)return keys;
 const r=clamp(Math.round(fps*.104),2,7);
 return keys.map((o,i)=>{
   const a=new Float32Array(o.length);let sum=0;
   for(let j=-r;j<=r;j++){
     const w=Math.exp(-.5*(j/(r*.51))**2);
     const other=keys[loop?(i+j+n)%n:clamp(i+j,0,n-1)];
     for(let k=0;k<o.length;k++)a[k]+=w*other[k];
     sum+=w;
   }
   for(let k=0;k<a.length;k++)a[k]/=sum;
   return a;
 });
}
function frame(F,N,mat){
  return mat.makeBasis(F,N,tmp.crossVectors(F,N));
}

export class Phrase {
 constructor(h){
   this.h=h;
   this.arms=['l','r'].map((s,i)=>{
     const k=h.hk[i],b=h.bones['hand_'+s];
     return {i,s,b,k,side:i===0?1:-1,track:new Float32Array(4),
      last:new Q(),palm:new Q(),basis:frame(k.f,k.n,new M()).transpose(),amount:0,curl:.24};
   });
   this.reset();
 }
 reset(){
   this.release=0;this.prev=0;this.dip=this.focus=this.sway=0;
   this.lift=this.stop=this.breath=0;this.speed=0;this.t=0;this.age=0;
   for (const a of this.arms){a.amount=0;a.curl=.24;a.roll=0;a.pronation=0;a.open=.2;a.ready=false;}
 }
 prepare(fig,time,dt) {
   const h=this.h,mc=h.mc,o=mc.act;this.t=time;this.dt=dt;
   this.name=o?.name||'';this.phase=o?clamp((o.t-o.from)/Math.max(.01,o.to-o.from),0,1):0;
   const x=this.phase;this.mix=o?lead(0,.115,.848,1,x):0;
   this.active=this.name==='lead_hand'?(mc.free[0]?0:1):(o?.mir?0:1);
   const s=this.active?-1:1;
   const k=1-Math.exp(-dt*9.5);
   this.dip=lerp(this.dip,this.name==='greet_bow'?lead(.29,.52,.66,.87,x):0,k);
   this.wave=this.name==='wave_hello'?this.mix:0;
   this.invite=this.name==='lead_hand'?this.mix:0;
   const sweep=this.name==='sleeve_sweep'?lead(.12,.40,.68,.91,x):0;
   this.sway=lerp(this.sway,s*(.15*this.invite+.08*this.wave+.25*sweep*Math.sin((x-.41)*7.4)),k);
   this.focus=lerp(this.focus,s*(.12*this.invite+.20*sweep+.045*this.wave),k);
   const rate=(fig.fly-this.prev)/Math.max(.001,dt);
   this.prev=fig.fly;
   this.speed=lerp(this.speed,clamp(rate,-2,2),k);
   this.lift=lerp(this.lift,clamp(this.speed*.96,0,1),k);
   this.stop=lerp(this.stop,clamp(-this.speed*.88,0,1),k);
   this.breath=Math.sin(time*1.58);
   this.turn=fig.hold*fig.lookW;
 }
 torso(fig,bq){
   const H=this.h,[pel,s1,s2,s3]=H.spine;
   const arch=-.06*this.lift+.068*this.stop;
   H.bend(pel,Y,-this.sway*.19,bq);
   H.bend(s1,X,.070*this.dip+arch*.34,bq);
   H.bend(s2,X,.095*this.dip+arch*.52,bq);
   H.bend(s3,X,.067*this.dip+arch*.27,bq);
   H.bend(s2,Y,this.sway*.52,bq);
   H.bend(s3,Y,this.sway*.54,bq);
   H.bend(s2,Z,.035*Math.sin(this.t*1.44)*fig.fly-.067*this.focus,bq);
   for(const a of this.arms){
     const b=H.bones['clavicle_'+a.s];
     if(!b)continue;b.quaternion.copy(b.userData.restQ);
     const x=this.phase;
     const led=a.i===this.active;
     const lift=led?this.name==='wave_hello'?lead(.01,.20,.71,.97,x)*.34:
       this.name==='sleeve_sweep'?lead(.18,.405,.57,.82,x)*.51:0:0;
     const reach=a.i===(fig.holdSide||0)?fig.hold:0;
     H.bend(b,Z,a.side*(lift+.05*fig.fly+.045*this.lift+.026*this.breath-.06*this.dip),bq);
     H.bend(b,Y,-a.side*(.07*this.dip+(led?.25:0)*this.invite-reach*.22+this.stop*.15),bq);
   }
 }

 place(fig,inv,reach) {
   const h=this.h,mc=h.mc,L=h.ua+h.fa;
   const t=this.t,dt=this.dt,x=this.phase,action=this.name;
   const f=fig.fly, drive=curves[action];
   for(const a of this.arms){
     const {s,i,side}=a,led=i===this.active;
     const hold=i===(fig.holdSide||0)?fig.hold:0;
     a.hold=hold;
     const free=mc.free[i], locked=hold>.999 || !free;
     let str=0,open=.23,amount=0;
     const target=tmp.set(0,0,0),stage=!!drive&&(led||action==='greet_bow');
     const bank=fig.roll*side;
     if(f>.001&&free){
       // Passing over a crest, the leading wrist arrives first. One arm
       // skims the air, the other balances a bank instead of pumping.
       const main=(i===1||!mc.free[1]);
       const w=Math.sin(t*1.25+i*1.35);
       const coast=main?.79:-.30;
       const ahead=main? .26 : .08;
       target.set((main?.38:.82)+.09*bank+.10*this.stop-.095*this.lift,
         coast+.075*w+.15*bank-.17*this.stop-.055*this.lift,
         ahead+.14*Math.cos(t*.97+i*1.68)+.21*this.stop-.10*this.lift);
       str=sm(f,.08,.95)*(.95-.18*fig.hold);
       open=.27+.52*str;
       amount=.45*str;
     }
     if(drive&&free&&this.mix>.001){
       const T=curve(stage?drive:supporting,x,a.track);
       const strength=stage?(action==='talk'?.59:.95):.62;
       const w=this.mix*strength*(1-.22*f);
       const offset=action==='greet_bow'?(i?-.05:.056):0;
       const intent=upper.set(T[0],T[1]+offset,T[2]+offset*.33);
       if(action==='greet_bow')intent.y-=.06*this.dip;
       const total=w+str*(1-w);
       target.lerp(intent,w/Math.max(total,1e-6));
       str=total;open=lerp(open,T[3],this.mix);
       amount=lerp(amount,stage?.96:.56,this.mix);
     }
     if(free && f<.15 && h.kind==='fairy'){
       // Asymmetrical relaxed arms: one hand near the silk knot, one open.
       const weight=.35*(1-sm(f,0,.15))*(1-this.mix)*(1-fig.hold);
       if(weight>.0001){
       target.lerp(upper.set(i?-.17:.25,i?-.57:-.84,.32+.06*Math.sin(t)),weight/(str+weight));
       str+=weight;}
     }
     a.open=lerp(a.open??.22,open,1-Math.exp(-dt*12));
     a.amount=lerp(a.amount,amount*(1-hold),1-Math.exp(-dt*16));
     if(locked||str<.001)continue;
     const sh=h.bones['upperarm_'+s].getWorldPosition(new V()).applyMatrix4(inv);
     target.x*=side;
     target.clampLength(.23,.983).multiplyScalar(L).add(sh);
     const weight=clamp(str*(1-hold),0,.995);
     const elbow=fig.el[i],wrist=fig.wr[i];
     // Blend the wrist targets first; project them onto the two-link
     // annulus before solving the elbow. Neither arm link changes length.
     wrist.lerp(target,weight);
     tmp.copy(wrist).sub(sh).clampLength(Math.abs(h.ua-h.fa)+.005,L*.993);
     wrist.copy(sh).add(tmp);
     pole.set(side*(stage&&action==='greet_bow'?1.12:.80),-.64-.21*this.invite,-.56+.26*f);
     reach(sh,wrist,h.ua,h.fa,pole,knee);
     elbow.lerp(knee,weight);
   }
 }
 wrists(fig,bq){
   const H=this.h,t=this.t;
   for(const a of this.arms){
     const {i,s,k,b,side,hold}=a;
     const h=H.bones['hand_'+s], parent=h.parent;
     parent.getWorldQuaternion(q2);
     // Align the palm with the gesture, never the held hand. The latter
     // gets its own world-space target from the partner's grip constraint.
     if (hold<=.001) {
       if(!H.mc.free[i])continue;
       const palm=a.palm.copy(b.userData.restQ);
       if(a.amount>.005){
         const lead=i===this.active;
         const w=this.wave*(lead?1:0),invite=this.invite*(lead?1:0),bow=this.name==='greet_bow'?this.mix:0;
         const phase=this.phase;
         const wave=w*leadBend(phase);
         const sweep=this.name==='sleeve_sweep'&&lead?this.mix:0;
         handDir.subVectors(fig.wr[i],fig.el[i]).normalize();
         forward.copy(handDir);
         normal.set(-side*.66,-.58,.30);
         if(fig.fly>0)normal.lerp(tmp.set(-side*.14,-.27,.96),fig.fly);
         if(sweep){
           const reach=sm(phase,.41,.72);
           forward.lerp(tmp.set((reach+.08)*side,1-reach*1.32,.17).normalize(),.53*sweep);
           normal.lerp(tmp.set(side*.23,-.44,.88),sweep);
         }
         if(bow){
           forward.lerp(tmp.set(-side*.95,i?.04:-.16,.17),bow*.95);
           normal.lerp(tmp.set(-side*.16,i?.48:-.64,i?.78:-.69),bow);
         }
         if(invite){
           forward.lerp(tmp.set(side*.10,.045+.085*Math.sin(phase*13),.985),invite*.82);
           normal.lerp(tmp.set(-side*.10,.986,.05),invite);
         }
         if(wave>0){
           forward.lerp(tmp.set(side*(.07+.32*Math.sin(phase*23-1)),1,.14),wave);
           normal.lerp(tmp.set(-side*.14,.0,.98),wave);
         }
         forward.normalize(); normal.addScaledVector(forward,-normal.dot(forward));
         if(normal.lengthSq()>.012){
           forward.applyQuaternion(bq);normal.normalize().applyQuaternion(bq);
           q.setFromRotationMatrix(frame(forward,normal,m1).multiply(a.basis));
           q.premultiply(q3.copy(q2).invert()).normalize();
           axis.copy(parent.userData.dir).normalize();
           q.multiply(q3.copy(b.userData.restQ).invert()).normalize();
           const v=q.x*axis.x+q.y*axis.y+q.z*axis.z;
           const raw=2*Math.atan2(v,q.w);
           const tau=unwrap(raw,a.pronation);
           if(q.w*q.w+v*v>.008)a.pronation=clamp(tau,-3.58,3.58);
           twistQ.setFromAxisAngle(axis,-raw);
           swingQ.copy(q).multiply(twistQ).normalize();
           const theta=2*Math.acos(clamp(Math.abs(swingQ.w),0,1));
           // Pronate the forearm but limit the wrist's own flexion.
           const flex=invite>.25?1.14:1.08;
           q3.identity().slerp(swingQ,a.amount*Math.min(1,flex/Math.max(theta,.001)));
           twistQ.setFromAxisAngle(axis,clamp(a.pronation,-2.62,2.62)*a.amount);
           palm.premultiply(twistQ).premultiply(q3);

         }
       }
       if(H.portrait?.p2){
         // The source palms face the camera. Return towards thumb-forward
         // at rest while keeping the original gesture and clasp targets.
         const axis=parent.userData.dir;
         palm.multiply(twistQ.setFromAxisAngle(axis,(i?-1:1)*1.35*(1-a.amount)));
       }
       if(a.amount<.03)a.pronation=0;
       if(!a.ready)a.last.copy(palm);
       approach(a.last,palm,5.2,15,this.dt);
       h.quaternion.copy(a.last);
       a.ready=true;
       // A ripple goes index -> pinky on opening and closing. Extra curl
       // is subtle on the fused parts of the original surface.
       const fingers=H.fingers[i];
       for(let j=0;j<fingers.length;j++){
         const F=fingers[j],digit=Math.floor(j/3),phal=j%3;
         const release=a.open*(1-.10*digit);
         const factor=j>=12?-.13:[-.244,-.36,-.24][phal];
         const curl=factor*release+.018*Math.sin(2*t-.53*digit-.13*phal);
         F.b.quaternion.copy(F.q0).multiply(q.setFromAxisAngle(F.ax,curl));
       }
     } else {
       if(!a.ready)a.last.copy(h.quaternion);
       if(fig.hgrip){
         // A single palm constraint takes priority only near contact.
         // Fade from the actual previous orientation, not the bind hand.
         const w=sm(hold,.87,1.);
         approach(a.last,h.quaternion,4.6+w*1.2,18+10*w,this.dt);
         const ready=1-sm(a.last.angleTo(h.quaternion),.004,.086);
         h.quaternion.copy(a.last.slerp(h.quaternion,w*ready));
       }else a.last.copy(h.quaternion);
       a.ready=true;
     }
     // Extract *twist only* from the relative rotation, projecting the vector
     // part of the quaternion onto the local forearm axis.
     axis.copy(parent.userData.dir).normalize();
     const diff=q.copy(h.quaternion).multiply(q3.copy(h.userData.restQ).invert());
     const v=diff.x*axis.x+diff.y*axis.y+diff.z*axis.z;
     const angle=unwrap(2*Math.atan2(v,diff.w),a.roll);
     const p2=H.portrait?.p2;
     // Do not chase a wrapped full turn when the camera crosses sides.
     // Allow 2/3 of pronation to be carried under the cuff by the twist bones.
     const limit=p2?2.72:hold>.001?1.37:1.14;
     a.roll+=clamp((clamp(angle,-limit,limit)-a.roll)*(1-Math.exp(-this.dt*13)),-5.6*this.dt,5.6*this.dt);
     for(const [id,factor] of (p2?[['02',.352],['01',.725]]:[['02',.25],['01',.61]])){
       const b=H.bones['lowerarm_twist_'+id+'_'+s];if(!b)continue;
       b.quaternion.copy(b.userData.restQ).premultiply(q.setFromAxisAngle(axis,a.roll*factor));
     }
   }
 }
}
function leadBend(t){return lead(.08,.28,.76,.94,t)}

