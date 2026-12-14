// Blend authored, *local* poses, never the reference flight path. The
// moving origin remains the game eye for the entire encounter. Consequently
// wind, strafing, tour, collisions and speed changes affect both actors on
// the very tick on which the player moved.
import {Vector3 as V,Quaternion as Q,Euler,MathUtils as M} from 'three';

export const S=(a,b,x)=>M.smoothstep(x,a,b);
const blend=M.lerp, follow=(x,to,k,dt)=>blend(x,to,1-Math.exp(-k*dt));
const range=(a,b,x)=>M.clamp(x,a,b);
const wave=(a,b,c,d,x)=>S(a,b,x)*(1-S(c,d,x));
const orient=(yaw,pitch,roll)=>new Q().setFromEuler(new Euler(pitch,yaw,roll,'YXZ'));
const names=['hip','chest','neck','head','support','give'];
const pointNames=['A','sh','P','el','E','B'];
// Interpolation is for the envelope of the performance only. A *single*
// sample of the contact solve, including pressure and occlusion, is
// re-applied in that envelope after all mixing.
function mixPose(p,r,w){
  if(w<=0)return;
  for(const key of names)p[key].slerp(r[key],w);
  for(const key of pointNames)p[key].lerp(r[key],w);
  for(const key in p.emotion)p.emotion[key]=blend(p.emotion[key],r.emotion[key],w);
  for(const key of ['clavicle','fly','fl'])p[key]=blend(p[key],r[key],w);
}
function carry(p,g,opening){
  const inv=g.give.clone().invert();
  const offset=g.B.clone().sub(g.A).applyQuaternion(inv).applyQuaternion(p.give);
  p.take.copy(p.give).multiply(inv).multiply(g.take);
  p.fingers=g.fingers;
  const correction=offset.sub(p.B).add(p.A).multiplyScalar(.5);
  p.A.sub(correction);p.B.add(correction);
  // Shift each shoulder with its own half of the adjustment. In the
  // withdrawal it is the fingers that first peel apart, not the shoulders.
  correction.multiplyScalar(1-opening*.68);
  p.sh.sub(correction);p.el.sub(correction);
  p.P.add(correction);p.E.add(correction);
}
function radius(p,s,w,k,t){
  const axis=p[s].sub(p[w]),old=axis.length();
  const d=blend(old,Math.min(old,k),t);
  p[s].setLength(d).add(p[w]);
}
const mouth=['JawOpen','Seal','Fricative','Purse','Spread'];

export class CompanionMotion {
  constructor(take){
    this.take=take;
    this.still=take.pose(53);
    this.axis=new Q();
    this.air=new V();this.lastAir=new V();
    this.clock=0;
    this.cross=this.tail=this.lift=this.swerve=0;
    this.face=Object.fromEntries(mouth.map(s=>[s,0]));
  }
  begin(P,d,rider){
    this.age=0;
    this.pre=.207+.014*Math.min(d,65);
    this.arrival=this.pre+.291;
    this.i=this.seam=this.grip=this.since=this.airTime=this.opening=0;
    this.departed=false;
    this.releaseTime=.28;
    this.startGrip=0;
    this.crane=0;
    this.speed=S(1,31,P.speed);
    this.seat=+rider;
    this.windup=0;
    this.air.copy(P.vel);this.lastAir.copy(P.vel);
    this.cross=this.tail=this.lift=this.swerve=0;
    this.yaw=P.yaw;this.strain=0;
    this.clock=0;
    this.init=true;this.cameraFlight=0;this.glide=0;
  }
  free(){
    // A discrete input edge opens a fresh time interval. A second F
    // during this window runs that same solved interval in reverse.
    this.startGrip=this.grip;
    this.releaseTime=range(.19,.59,(this.grip-30)/72);
  }
  get separation(){return this.opening>=1-1e-6}
  advance(dt,P,rider,leaving,guide){
    if(!leaving&&!this.opening)this.age+=dt;
    this.clock+=dt;
    this.seat=follow(this.seat,+rider,8,dt);
    // Give starts, reversals and braking the same easing independent of
    // frame rate. Large speed changes must not play a take-off twice.
    const desired=S(.8,32,P.speed);
    const next=follow(this.speed,desired,4.9,dt);
    this.speed+=range(-1.04*dt,1.12*dt,next-this.speed);
    const turn=Math.atan2(Math.sin(P.yaw-this.yaw),Math.cos(P.yaw-this.yaw));
    this.yaw=P.yaw;
    this.swerve=follow(this.swerve,range(-1,1,turn/Math.max(.002,dt)*.46),5.1,dt);
    this.axis.copy(orient(P.yaw,P.pitch,P.roll*.78));
    this.air.lerp(P.vel,1-Math.exp(-8*dt));
    const u=this.air.clone().applyQuaternion(this.axis.clone().invert());
    this.cross=follow(this.cross,-.36*Math.tanh(u.x/33),4,dt);
    this.tail=follow(this.tail,-.15*Math.tanh(u.z/46),4.1,dt);
    this.lift=follow(this.lift,-.29*Math.tanh(u.y/36)-.17*Math.tanh(this.air.y/58),3.25,dt);
    const dv=this.air.clone().sub(this.lastAir).length()/Math.max(.001,dt);
    this.lastAir.copy(this.air);
    this.strain=follow(this.strain,range(0,1,dv/102),4,dt);
    if(leaving&&!this.opening&&this.grip<=31.1)return;
    if(leaving||this.opening>0){
       this.opening=range(0,1,this.opening+(leaving?1:-1)*dt/this.releaseTime);
       const w=this.opening;
       this.grip=blend(this.startGrip,30.5,S(0,1,w));
       return;
    }
    // She waits at a secure palm seat if the player has not chosen to
    // move. An existing velocity or an explicit G may carry the launch on.
    if(this.i<53)this.i=Math.min(53,Math.max(0,(this.age-this.pre)*30));
    if(this.i>=53){
       this.since+=dt;
       if(!this.departed&&(P.speed>1.55||guide))this.departed=true;
       if(this.departed){
          this.airTime+=dt;
          this.i+=30*dt;
          // Overlap moving frames on either side of the cycle. Neither
          // an artificial dive into cloud nor a return to the handshake.
          if(this.i>=702)this.i-=530;
       }
    }
    // During the first impulse, use every frame of the original closure.
    // Then change the pressure by a small amount in the firm portion only.
    this.grip = this.i<=71 ? this.i :
       71-S(71,112,this.i)*(6.8+3.1*Math.sin(2.05*this.clock)-4.6*this.strain-1.6*this.speed);
  }
  get join(){return S(0,this.arrival,this.age)}
  get held(){return S(35,51,this.grip)}
  sample(n,dt,P){
    const i=this.i;
    const p=this.take.pose(i),run=S(90,132,i),f=this.speed;
    const opening=S(.16,1,this.opening);
    const w=run*(1-f);
    if(i>=639)mixPose(p,this.take.pose(i-530),S(639,702,i));
    // Let the shoulder, sternum and legs settle when hovering, while
    // maintaining the same opposing fingers. Release never rewinds the
    // characters' heads, backs, or feet.
    if(w>0)mixPose(p,this.still,w);
    if(i>53){
       const g=this.take.pose(this.grip);
       carry(p,g,opening);
    }else if(this.opening>0){
       const g=this.take.pose(this.grip);
       carry(p,g,opening);
    }
    // Gait and wind use only the take-off envelope. Leave the authored
    // timing of the eye-line alone: braking must not scrub through a
    // dozen seconds of head animation or a second launch.
    const frame=blend(Math.min(i,132),53,w);
    this.settled=run*(1-f);
    p.gait=frame;p.live=this;
    this.glide=run;this.ridePressure=f;
    this.cameraFlight=follow(this.cameraFlight??0,S(53,112,frame),5.6,dt);
    this.focus=range(0,1,wave(-2,5,58,67,i)+wave(427,440,472,488,i)+w);
    this.riderFly=p.fly*(1-this.seat);
    this.riderHip=null;
    if(this.seat>.0005){
       // The passenger keeps weight over the platform while steering.
       // The upper body can still turn to accept the hand naturally.
       const platform=orient(P.yaw+Math.PI,-.46*P.pitch+.05,.59*P.roll);
       this.riderHip=p.support.clone().multiply(orient(.12,p.fly*.218+.042*wave(64,96,106,145,i),.03))
         .slerp(this.axis.clone().invert().multiply(platform),this.seat);
       p.support.slerp(orient(2.786,.135,-.044),this.seat*(.28+.67*p.fly));
    }
    const t=this.clock;
    const breath=S(42,56,i);
    const hang=wave(38,57,60,90,frame);
    const bias=run*f, sway=.04*Math.sin(2.36*t)+.015*Math.sin(4.98*t);
    // Shift off the sightline at cruise. When she turns towards the
    // player this shift relaxes. The same displacement applies to the
    // entire rig, not to the camera or a single wrist.
    const glance=wave(396,434,472,515,i);
    const offset=new V(
       -bias*(.455-.30*glance)+breath*.015*Math.sin(1.81*t)+.083*this.swerve,
       bias*(-.111+.047*glance)+.018*breath*Math.sin(t*1.95)+.032*this.lift,
       -.18*bias+.024*breath*Math.cos(t*1.72));
    if(opening>0)offset.y-=opening*.052;
    for(const key of pointNames)p[key].add(offset);
    if(i>=53){
       // A quiet return of breath, slight compression and a relaxed
       // glance: do not freeze the entire body at a contact key.
       const still=hang*(1-f);
       p.chest.multiply(orient(.031*Math.sin(.9*t)*still,.019*Math.sin(t*2.05),sway*still*.43));
       p.head.multiply(orient(.034*Math.sin(1.47*t)*still,.018*Math.sin(t*1.9),.037*Math.sin(2.21*t)*still));
       const shoulder=new V((.042*this.swerve+.022*Math.sin(1.62*t))*bias,.032*Math.sin(2.14*t)*breath,-.049*this.strain);
       p.sh.add(shoulder);p.el.add(shoulder);
       p.hip.multiply(orient(.085*this.swerve*f,.035*this.lift,-.123*this.swerve*f));
       p.support.multiply(orient(-.034*this.swerve,0,.058*this.swerve));
    }
    // Open into a staggered formation. The old take assumed that
    // the passenger was invisible behind a subjective lens; two full
    // characters need space for their shoulders and trailing garments.
    // Rigidly yaw BOTH forearms and hands about the palm midpoint.
    const open=S(54,104,i)*(.18+.82*f);
    const yaw=open*(.719-.124*glance);
    const centre=p.A.clone().lerp(p.B,.5);
    const yawQ=orient(yaw,0,0);
    for(const k of pointNames)p[k].sub(centre).applyQuaternion(yawQ).add(centre);
    p.give.premultiply(yawQ);p.take.premultiply(yawQ);
    // A slight weight shift before the push gives the travel camera
    // the same left-hand grip as in first person. The head and shoulders
    // stay on the player's side of the clasp.
    const shift=.296*(1-.77*open);
    p.P.x+=shift;p.E.x+=shift*.54;
    p.P.z+=.122*(1-open);p.E.z+=.062*(1-open);
    p.chest.premultiply(orient(.144*open,0,0));
    p.hip.premultiply(orient(.04*open,0,0));
    p.support.premultiply(orient(.18*open,0,0));
    // Never interpolate directly through an overextended elbow.
    const [a,b]=this.limbs[0], [c,d]=this.limbs[1];
    radius(p,'sh','A',(a+b)*.9989,1);
    radius(p,'P','B',(c+d)*.9989,1);
    this.expression(p,n,dt);
    return p;
  }
  expression(p,n,dt){
    const u=n.fig.hero.portrait;if(!u?.p2)return;
    const em=p.emotion,vis=u.diction();
    const ct=this.clock,waiting=this.i>=53&&!this.departed;
    const idle=waiting?S(0,.34,this.since):1-this.speed;
    const blick=(ct+.8)%3.59;
    const blink=wave(.005,.082,.101,.222,blick);
    const lid=1-(idle* S(51,54,p.i));
    em.Blink_L=Math.max(lid*em.Blink_L,blink);
    em.Blink_R=Math.max(lid*em.Blink_R,wave(.011,.086,.108,.23,blick));
    const smile=.451+.139*Math.sin(2.24*ct)+.043*Math.sin(5.4*ct);
    em.Smile=blend(em.Smile,smile,idle*S(48,53,this.i));
    em.Squint=blend(em.Squint,em.Smile*.62,idle*S(48,53,this.i));
    // Only cue visemes for her own recorded voice, not the player's
    // invitation or the original video's soundtrack. Keep a smile at rest.
    for(const k of mouth){
       const target=vis ? (vis[k]||0)*(k==='JawOpen'?.51: .78) :
          (k==='JawOpen'?.063+.026*Math.sin(3*ct):0);
       const gain=vis?34:12;
       this.face[k]=follow(this.face[k],target,gain,dt);
       em[k]=this.face[k];
    }
    em.Smile*=1-.44*em.Purse-.4*em.Seal-.11*em.JawOpen;
  }
}
