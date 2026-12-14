// Live F-key integration. The same bodies, bind frames and left/right hand
// surfaces stay in the scene during approach, flight, camera V and parting.
import * as T from 'three';
import {PlayerPair,Take} from './lingyun-rig.js';
import {seatFingers} from './lingyun-grasp.js';
import {fingerLight} from './lingyun-handlight.js';
import {lightPalms} from './lingyun-shade.js';
import {Sleeve,wardrobe,tailoredArm} from './lingyun-silk.js';
import {gowns} from './lingyun-mantle.js';
import {kneeSweep} from './lingyun-stance.js';
import {treads,courtTrain} from './lingyun-treads.js';
import {CompanionMotion,S} from './lingyun-flight.js';
import {drivePalm} from './palms.js';

const {Vector3:V,Quaternion:Q,Euler,MathUtils:M}=T;
const {lerp,clamp}=M, Y=new V(0,1,0);
const facing=a=>new Q().setFromAxisAngle(Y,a);
const VEC=(x,y,z)=>new V(x,y,z);
const at=b=>b.getWorldPosition(new V());
const radians=(pitch,yaw,roll)=>new Q().setFromEuler(new Euler(pitch,yaw,roll,'YXZ'));
const fade=(from,to,dt,k)=>lerp(from,to,1-Math.exp(-dt*k));
const rotationList=actor=>{
  const {H,fig}=actor;
  return [...Object.values(H.bones),fig.body,...H.hk.flatMap(h=>h?.detail?[...h.detail.ids,h.detail.fore]:[]),
    ...H.portrait?.eyes||[]];
};

// Store the incoming pose in the moving traveller's frame. Joining while
// boosted must not turn a frame of world-space motion into a snapping arm.
class Bridge {
  constructor(pair,P){
    const inv=facing(-P.yaw);
    this.list=pair.actors.map(actor=>{
      const {fig,H,B}=actor;
      return {fig,H,B,rel:fig.pos.clone().sub(P.pos).applyQuaternion(inv),
        angle:inv.clone().multiply(fig.root.quaternion),torso:fig.body.position.clone(),
        pelvis:B.pelvis.position.clone(),rot:rotationList(actor).map(o=>[o,o.quaternion.clone()]),
        face:(H.portrait?.meshes||[]).map(o=>[o,o.morphTargetInfluences.slice()])};
    });
  }
  blend(P,t,approach){
    if(t>=1)return;
    const yaw=facing(P.yaw),p=new V(),r=new Q();
    for(const [k,a] of this.list.entries()){
      const {fig,B}=a;
      p.copy(a.rel).applyQuaternion(yaw).add(P.pos);
      fig.pos.lerp(p,1-t);
      if(!k&&approach){
        const arc=Math.sin(t*Math.PI);
        fig.pos.y+=arc*Math.min(1.1,.037*a.rel.length());
        fig.pos.addScaledVector(new V(1,0,0).applyQuaternion(yaw),-.366*arc);
      }
      fig.root.quaternion.slerp(r.copy(yaw).multiply(a.angle),1-t);
      fig.body.position.lerp(a.torso,1-t);
      B.pelvis.position.lerp(a.pelvis,1-t);
      for(const [o,q] of a.rot)o.quaternion.slerp(q,1-t);
      for(const [o,v] of a.face)for(let j=0;j<v.length;j++)
        o.morphTargetInfluences[j]=lerp(v[j],o.morphTargetInfluences[j],t);
      fig.root.updateWorldMatrix(true,true);
    }
  }
}

export async function readyDuet({scene,world,cast,player,camera,collide}){
  const friends=cast.npcs.filter(n=>n.fairy&&n.fig.hero?.hk[1]?.detail?.mirror);
  if(!friends.length||!player.fig.hero?.hk[0]?.detail?.mirror)return null;
  const reply=await fetch('./mocap/lingyun.json');
  if(!reply.ok)throw Error('牵手动作载入失败 '+reply.status);
  const take=new Take(seatFingers(await reply.json()));
  const pairs=new Map(friends.map(n=>[n,new PlayerPair(n,player,true)]));
  const first=friends.find(n=>n.fig.hero.portrait?.p2);
  const main=pairs.get(first||friends[0]);
  const [lead,rider]=main.actors;
  const pads=await lightPalms(main.actors);
  const clothes=new T.Group();
  clothes.name='云阙行 · 双人同游';scene.add(clothes);
  for(const obj of scene.children)if(obj.isLight)obj.layers.enable(3);
  const effects={};
  if(first){
    wardrobe(lead.H,rider.H,true);
    kneeSweep(lead.H);
    effects.right=new Sleeve(clothes,world.patch,lead,false,true);
    effects.left=new Sleeve(clothes,world.patch,lead,true,true);
  }
  rider.H.boots=treads(rider.H);
  effects.arm=new Sleeve(clothes,world.patch,rider,false,true);
  effects.arm.shell.visible=false;
  effects.tailor=tailoredArm(rider);
  effects.mask=courtTrain(clothes,rider,true);
  effects.mantle=gowns(clothes,main.actors,true);
  effects.mask({i:0},new Q(),false);
  effects.mantle({i:0},new Q(),false,false);
  // A single pressure field is shared by the active guide only. Her
  // neighbours keep their own bind meshes and independent idle gestures.
  return new Duet({scene,world,cast,player,camera,collide,first,pairs,lead,rider,
    effects,pads,drawHandDepth:fingerLight(pairs),move:new CompanionMotion(take)});
}

function clearGestures(a){
  const {fig,H,B}=a;
  fig.performance=fig.hgrip=fig.holdClip=null;fig.hold=0;fig.holdSide=0;
  fig.bow=fig.greet=fig.turnToCompanion=0;
  H.mc.act=null;H.mc.hn='';H.mc.W=H.mc.WL=0;
  H.phrase.reset();H.armQ={};H.fresh=true;
  B.pelvis.position.copy(B.pelvis.userData.restPos);
  for(const name of ['clavicle_r','clavicle_l','neck_02','spine_04','spine_05'])
    if(B[name])B[name].quaternion.copy(B[name].userData.restQ);
  if(H.portrait){
    H.portrait.balanced=null;H.portrait.headCorrection.identity();
    H.portrait.lastGlance=false;
  }
}

class Duet {
  constructor(options){
    Object.assign(this,options);
    this.n=null;this.last=null;this.ready=true;
    this.windAxis=new Q();
    this.probes=Array.from({length:8},()=>({offset:new V(),r:0}));
    this.hit=new V();this.norm=new V();this.base=new V();this.stepVector=new V();
    this.full=0;this.cameraFraction=1;
    this.soloWind={clock:0,cross:0,lift:0,swerve:0,tail:0};
    this.leadKit=this.lead.kit;
    for(const pair of this.pairs.values())for(const a of pair.actors){
       a.passive=a.kit.performance??null;
    }
  }
  supports(n){return this.pairs.has(n)}
  get active(){return !!this.n}
  get going(){return this.n&&!this.split}
  get flight(){return this.move.i}
  start(n,P){
    const same=this.n===n;
    if(same){
       // Rewind the same withdrawal in the moving local frame. Never
       // replace a separating pair with a fresh approach behind the eye.
       if(this.split)this.rejoining=true;
       this.leaving=this.splitSoon=false;
       n.state='hold';
       return;
    }
    const {player,cast,move}=this;
    const pair=this.pair=this.pairs.get(n);
    this.split=0;this.resumePose=this.rejoining=this.leaving=this.splitSoon=this.joined=false;this.n=n;

    this.last=null;
    const d=n.fig.pos.distanceTo(P.pos);
    if(!player.fig.body.visible&&!same)player.fig.update(1/60,0);
    this.source=new Bridge(pair,P);
    this.effects.tailor(true);
    this.was=pair.actors.map(a=>a.fig.fly);
    this.mat=pair.actors[0].kit.o;
    if(this.mat!==this.leadKit.o){
       this.normalGeo=this.mat.geometry;
       this.mat.geometry=this.leadKit.o.geometry;
    }
    for(const a of pair.actors){
      clearGestures(a);
      a.fig.root.visible=a.fig.body.visible=true;
      a.fig.cloth.visible=false;
    }
    const hero=n.fig.hero;
    cast.arm.group.visible=false;cast.arm.k=0;
    n.fig.look=null;n.fig.holdSide=1;
    this.prop=hero.light?[hero.light.handle,hero.light.lamp]:[n.fig.arm[1].h1];
    this.prop.forEach(obj=>obj.userData.soloScale??=obj.scale.clone());
    n.vel.setScalar(0);
    move.begin(P,same?0:d,!player.ride.fly);
    move.limbs=pair.actors.map(a=>a.lengths);
    move.narrow=+(player.ride.id==='sword');
    this.full=0;
    this.cameraFraction=1;
    this.crane=+(player.ride.id==='crane');this.craneV=0;
    this.running=S(12,57,P.speed);

  }
  release(){
    this.leaving=true;
    if(this.split){this.rejoining=false;return}
    const m=this.move;
    if(m.grip>31.1){if(m.opening<=0)m.free()}
    else this.splitSoon=true;
  }
  lantern(amount){
    for(const o of this.prop){
       o.visible=amount>.012;
       o.scale.copy(o.userData.soloScale).multiplyScalar(Math.max(.001,amount));
    }
  }
  step(dt,time,P){
    if(this.split)return this.unwind(dt,time,P);
    const {n,pair,cast,player,move:m}=this;
    if(this.resumePose){
       // The last withdrawal frame must still draw its original clavicles.
       // Clear the idle driver only when the contact solver takes over.
       for(const a of pair.actors)clearGestures(a);
       this.resumePose=false;
    }
    m.advance(dt,P,!player.ride.fly,this.leaving,!!cast.tour);
    m.narrow=fade(m.narrow,+(player.ride.id==='sword'),dt,7);
    const p=this.last=m.sample(n,dt,P);
    this.full=m.join;
    const joining=this.full;
    const lift=1-S(.02,.61,joining);
    const person=pair.actors[0];
    for(const a of pair.actors)a.fig.body.visible=true;
    pair.drive(p,P.pos,m.axis,Math.max(.0001,dt),m.init);
    m.init=false;
    if(joining<1){
      this.source.blend(P,joining,true);
      for(const a of pair.actors)a.fig.fly=lerp(this.was[a.k],a.fig.fly,joining);
    }
    this.lantern(lift);
    // The paired geometry and baked pressure must read the exact same
    // sub-frame as the finger quaternions, including on premature release.
    this.pads(m.grip);
    if(person.kit!==this.leadKit)person.kit.o.weights.value.copy(this.leadKit.o.weights.value);
    for(const a of pair.actors){
       a.fig.hold=m.held;
       a.kit.o.fade.value=m.held;
    }
    n.join=m.held;n.dist=n.fig.pos.distanceTo(P.pos);
    cast.clasp.copy(pair.world(p.A.clone().lerp(p.B,.5)));
    cast.hq.copy(m.axis);
    n.fig.holdPoint.copy(cast.clasp);
    player.fig.holdPoint.copy(cast.clasp);
    const grab=m.grip>=51;
    if(grab&&!this.joined&&!this.leaving){
      this.joined=true;
      this.cast.petals.emit(n.fig.pos,10,n.spec.ribbon,1.46,1.19,2.4);
    }
    if(this.leaving&&(m.separation||this.splitSoon))this.splitSoon=true;
  }

  before(P){
    // Keep the final linked pose intact until it has been drawn.
    if(this.active&&this.splitSoon&&!this.split)this.beginSplit(P);
  }
  beginSplit(P){
    const {n,pair,move:m,player}=this;
    this.splitSoon=false;this.split=.00001;this.joined=false;
    this.outgoing=new Bridge(pair,P);
    this.atRelease=this.full;

    if(this.mat!==this.leadKit.o)this.mat.geometry=this.normalGeo;
    this.pads(0);
    for(const a of pair.actors){
      clearGestures(a);
      const {fig,kit,H}=a;
      kit.performance=a.passive;
      kit.roll=0;
      // The regular actor driver writes yaw only; discard the complete
      // reference pitch and bank before it owns any rotations again.
      fig.root.rotation.set(0,P.yaw+(a.k?Math.PI:0),0);
      fig.heading=fig.root.rotation.y;
      fig.headPitch=fig.headYaw=fig.headPitchV=fig.headYawV=0;
      fig.fly=m.speed;
      fig.lean=a.k?(player.ride.fly?.12+.9*m.speed:.08):.14;
      fig.roll=0;
      H.gw=0;
    }
    n.fig.hold=n.join=0;
    n.fig.look=P.pos;
    this.heldPose=this.last;
    const delta=this.outgoing.list[0].rel;
    this.away=delta.clone();
    this.away.z=Math.min(-5.4,delta.z-2.3);
    this.away.x=Math.min(-2.4,delta.x-1.42);
    this.away.y=-.72;
    this.retreat=.61+.21*m.speed;
    n.vel.copy(P.vel);
  }
  unwind(dt,time,P){
    const {n,move:m,player}=this;
    const fig=n.fig;
    this.split=clamp(this.split+(this.rejoining?-1:1)*dt/this.retreat,0,1);
    const w=S(0,1,this.split);
    this.full=this.atRelease*(1-w);
    m.clock+=dt;
    m.axis.copy(radians(P.pitch,P.yaw,P.roll*.78));
    m.speed=fade(m.speed,S(1.5,25,P.speed),dt,4);
    // Give the raised arm its own follow-through and a little clearance
    // on the player's left before normal path following resumes.
    // Part into the same field of view the player was flying in. A
    // horizontal release on a climb would drop the guide below the lens.
    const side=Math.min(.45,.264*this.camera.aspect);
    const passing=S(6,48,P.speed);
    const margin=this.away.z*(side+.28*passing);
    const x=lerp(this.away.x,lerp(Math.max(this.away.x,margin),Math.min(margin,-3.85),passing),this.atRelease);
    const viewQ=radians(P.pitch*this.atRelease,P.yaw,P.roll*.26);
    fig.pos.set(x,0,this.away.z).applyQuaternion(viewQ).add(P.pos);
    fig.pos.y+=this.away.y;
    this.collide(fig.pos,1.45);
    fig.heading=Math.atan2(P.pos.x-fig.pos.x,P.pos.z-fig.pos.z)-.109;
    fig.lean=.085+.11*m.speed;fig.fly=.085+.233*m.speed;fig.hold=0;
    fig.root.rotation.set(0,fig.heading,0);
    fig.update(dt,time);
    const p=this.heldPose;
    const me=player.fig;
    me.hold=0;me.body.visible=true;
    this.outgoing.blend(P,w,false);
    this.lantern(S(.48,.97,w));
    n.dist=fig.pos.distanceTo(P.pos);
    this.last=p;
    if(this.rejoining&&!this.split){
      this.rejoining=false;
      n.fig.look=null;n.fig.holdSide=1;
      if(this.mat!==this.leadKit.o)this.mat.geometry=this.leadKit.o.geometry;
      this.resumePose=true;
      n.vel.setScalar(0);
      m.init=true;m.yaw=P.yaw;
      m.air.copy(P.vel);m.lastAir.copy(P.vel);
      this.outgoing=this.heldPose=null;
    }
  }
  done(P,time){
    const {n,cast,player}=this;
    this.n=null;
    this.split=0;this.full=0;
    // Hover within reach during the farewell if the player is at rest.
    const nearby=P.speed<12;
    n.state=nearby?'arrive':'path';n.depart=nearby?null:time;
    if(nearby){
      n.station=n.fig.pos.clone().addScaledVector(P.vel,.94);
      n.waitUntil=time+5.8;
    }
    n.timer=0;n.yin=null;n.join=0;
    // The flyer retains her speed for the first beat after release.
    // Let her peel to the left, clear of a faster following camera.
    n.vel.copy(P.vel);
    if(!nearby)n.vel.addScaledVector(VEC(-1,0,0).applyQuaternion(facing(P.yaw)),5.2+.043*P.speed);
    n.fig.cloth.visible=true;
    n.fig.holdSide=0;n.fig.hold=0;
    n.fig.hero?.play('wave_hello',{force:true});
    cast.parting=null;
    cast.farewell?.();cast.farewell=null;
    player.fig.hold=0;player.fig.turnToCompanion=0;
    player.fig.body.visible=cast.viewMix>.35;
    this.effects.arm.shell.visible=false;
    this.effects.tailor(false);
    this.lantern(1);
    this.last=null;
    this.source=this.outgoing=null;
    this.heldPose=null;
    this.leaving=false;
    this.restoreRide();
  }
  // A glance, a turn or a fast descent changes the couple's outline.
  // Sweep a single set of linked probes, not separate corrections to
  // either character or hand. Both remain in the same moving frame.
  protect(P,previous,low) {
    const delta=this.stepVector.subVectors(P.pos,previous);
    const steps=Math.max(1,Math.ceil(delta.length()/1.36));
    delta.multiplyScalar(1/steps);
    const turn=radians(P.pitch,P.yaw,P.roll*.78)
      .multiply(this.move.axis.clone().invert());
    const probes=this.probes;
    let count=0;
    const add=(x,r)=>{
      const p=probes[count++];
      p.offset.copy(x);p.r=r;
    };
    const off=this.base;
    add(off.setScalar(0),3);
    add(off.set(0,-low,0),1.6);
    const w=S(.52,.96,this.full);
    if(w>.001)for(const {B,k} of this.pair.actors){
      const from=(bone,r)=>add(off.setFromMatrixPosition(bone.matrixWorld).sub(previous)
               .clampLength(0,4.4).applyQuaternion(turn).multiplyScalar(w),r);
      from(B.head,.68);
      from(B.pelvis,.95);
      off.setFromMatrixPosition(B.foot_l.matrixWorld)
         .lerp(this.hit.setFromMatrixPosition(B.foot_r.matrixWorld),.5)
         .sub(previous).clampLength(0,4.35).applyQuaternion(turn).multiplyScalar(w);
      add(off,k&&!this.player.ride.fly?1.23:.99);
    }
    const {hit,norm}=this;
    P.pos.copy(previous);
    for(let j=0;j<steps;j++){
      P.pos.add(delta);
      for(let pass=0;pass<2;pass++){
        let touched=false;
        for(let a=0;a<count;a++){
          const {offset,r}=probes[a];
          hit.addVectors(P.pos,offset);
          if(!this.collide(hit,r))continue;
          norm.subVectors(hit,offset).sub(P.pos);
          if(norm.lengthSq()<1e-10)continue;
          touched=true;P.pos.add(norm);norm.normalize();
          const inward=P.vel.dot(norm);
          if(inward<0)P.vel.addScaledVector(norm,-inward);
          const rest=delta.dot(norm);
          if(rest<0)delta.addScaledVector(norm,-rest);
        }
        if(!touched)break;
      }
    }
  }
  // The blade, cloud, crane and wheels attach to the soles. The torso
  // ground frame is no longer horizontal, so compensate at the pivot.
  restoreRide(){
    const pivot=this.player.pivot;
    pivot.position.set(0,-1,0);
    pivot.rotation.set(0,0,0);pivot.visible=true;
  }
  mount(P,time){
    const {player,move:m}=this;
    const pivot=player.pivot;
    if(player.ride.fly)return;
    const root=player.fig.root;
    const soles=player.fig.hero.boots.userData.soles;
    for(const s of soles){
       s.point.copy(s.at).applyMatrix4(s.bone.matrixWorld);
       s.up.copy(s.normal).transformDirection(s.bone.matrixWorld);
    }
    const [l,r]=soles;
    const span=l.point.clone().sub(r.point).normalize();
    const surface=l.up.clone().add(r.up).normalize();
    // Fit a plane through the two contacts. Keep the travel direction
    // independent of which foot is leading, even while leaning in a turn.
    const level=facing(P.yaw+Math.PI).multiply(radians(-P.pitch*.46,0,P.roll*.59));
    const normal=Y.clone().applyQuaternion(level);
    const bearing=VEC(0,0,1).applyQuaternion(level);
    const planted=S(.5,.97,m.seat)*S(.58,1,this.full);
    const up=normal.lerp(surface.projectOnPlane(span).normalize(),planted).normalize();
    const side=up.clone().cross(bearing).normalize();
    const target=new Q().setFromRotationMatrix(new T.Matrix4().makeBasis(side,up,bearing.crossVectors(side,up).normalize()));
    const deck=l.point.clone().lerp(r.point,.5);
    const rise={crane:.141,sword:.14,cloud:.111,wheels:.151}[player.ride.id]??.14;
    deck.addScaledVector(up,-rise*player.fig.k);
    const orig=new V(0,-1+.012*Math.sin(time*1.1),0);
    pivot.position.lerpVectors(orig,root.worldToLocal(deck),this.full);
    pivot.quaternion.identity().slerp(root.getWorldQuaternion(new Q()).invert().multiply(target),this.full);
    pivot.updateWorldMatrix(true,true);
  }
  // The relative geometry is invariant under V. Camera movement is the
  // only view-dependent transform; the sleeve and joined hand stay visible
  // throughout the passage above and behind the passenger's shoulder.
  lens(P,view,dt){
    const {player,camera:c,move:m}=this;
    const b=this.full,i=this.last?.i||0;
    const aspect=c.aspect;
    const rear=S(0,1,view);
    const horizontal=1-S(.46,1.44,aspect);
    const cameraAt=c.position.clone(),rotation=c.quaternion.clone();
    const old=c.fov;
    const opening=S(8,29,i)*(1-S(72,116,this.last.gait));
    let fov=2*Math.atan(360/this.last.fl)*180/Math.PI;
    fov=lerp(fov,58+8*m.speed+3*P.boost,S(68,128,this.last.gait));
    fov+=horizontal*(12+6*opening);
    // A rigid boom relative to travel direction. Widen at speed, keep
    // clear of roofs and turn gradually from the side toward the horizon.
    // Damp travel as well as position when changing mounts. A crane
    // has an extra ten units of boom. Instant velocity is very visible.
    const V1=VEC,large=+(player.ride.id==='crane');
    const omega=4.96,off=this.crane-large,vel=this.craneV+omega*off,decay=Math.exp(-omega*dt);
    const crane=this.crane=large+(off+dt*vel)*decay;
    this.craneV=(this.craneV-omega*dt*vel)*decay;
    // Preserve the horizon for a moving invitation, particularly while
    // boosting into an arch. The close side camera is for hovering.
    this.running=fade(this.running,S(12,57,P.speed),dt,3.4);
    const spread=(1-m.cameraFlight)*(1-.77*this.running*(1-S(51,88,i)));
    const close=spread*opening;
    const mounted=m.seat*(1-crane)*(.55+.45*m.cameraFlight);
    // Keep the long mount boom out of the shoulder pass. In particular
    // a crane used to introduce the rider's entire head on a single tick.
    const trailing=S(.103,.64,rear);
    const distance=6.51+1.04*m.cameraFlight+1.8*horizontal-1.08*close
        +(9.55*crane+mounted*1.35)*trailing;
    const angle=-(.247+.868*spread+.129*close-.14*crane-.077*horizontal);
    const pitch=-.19-.082*m.cameraFlight-.105*crane;
    const target=V1(-.48,-.68-.32*spread+.479*close-.27*crane-.57*mounted,-.96-.18*spread);
    const ray=V1(Math.sin(angle)*Math.cos(pitch),-Math.sin(pitch),Math.cos(angle)*Math.cos(pitch));
    const end=ray.multiplyScalar(distance).add(target);
    const roll=P.roll*(.78-.56*rear);
    const aim=radians(P.pitch,P.yaw,roll);
    const q=radians(0,0,0);
    const position=P.pos.clone();
    const boom=end.multiplyScalar(rear);
    const arc=Math.sin(Math.PI*rear);
    // A vertical phone has less than half the horizontal field of
    // view. Place its eye above the left forearm and look slightly
    // down, keeping the vanishing point within thumb reach.
    const portrait=1-S(.40,.96,aspect);
    let shoulder=-(.411+.125*m.cameraFlight)*portrait;
    const [lead,rider]=this.pair.actors;
    const inv=aim.clone().invert();
    const local=o=>at(o).sub(P.pos).applyQuaternion(inv);
    const bridge=local(rider.kit.ids[3]).lerp(local(lead.kit.ids[3]),.5);
    // During a bank, the handhold can leave a narrow portrait viewport.
    // Keep both palms inside the right safe area by sliding the eye.
    // Clamp only the excess. No changes to the flight or character pose.
    if(portrait>0){
      const width=Math.tan(fov*Math.PI/360)*aspect;
      const offset=(bridge.x-shoulder)/Math.max(.55,-bridge.z)+.073*portrait/1.68;
      const soft=v=>.5*(v+Math.sqrt(v*v+.0012));
      const excess=soft(offset-.423*width)-soft(-offset-.51*width);
      shoulder+=clamp(excess*(-bridge.z),-.23,.47)*S(.08,.72,portrait)
          *S(7,28,m.grip)*(1-S(.04,.52,this.split||0));
    }
    boom.x+=shoulder*(1-rear);
    // Slide past the outside of the shoulder first. Do not reveal a
    // life-size head at the centre of the subjective camera.
    boom.y+=arc*(.42+.41*m.cameraFlight);
    // The nearest part of the arc stays in front of the traveller,
    // so that his silhouette enters through the right-hand edge.
    const pass=m.cameraFlight*(1-S(.15,.58,rear))*Math.sin(Math.PI*S(0,.60,rear));
    boom.x-=arc*(.992-.25*m.cameraFlight)+1.145*pass;
    boom.z-=arc*(.845-.34*m.cameraFlight)+1.302*pass;
    const slip=S(.005,.088,rear)*(1-S(.16,.384,rear))*(1-.48*portrait);
    boom.z-=slip*(.362+.268*m.cameraFlight);
    const interest=V1(shoulder-.073*portrait,-.158*portrait,-1.68).lerp(target,rear);
    interest.x-=.178*arc+.48*pass+.248*slip;
    interest.y+=.123*arc+(.048-.116*m.cameraFlight)*slip;
    // In either direction, cross the avatar visibility gate with his
    // temple outside the right edge. The shoulder travels in turns,
    // so this brief waypoint must use the posed bones, not a static boom.
    const handIn=S(0,.183,view),handOut=1-S(.19,.523,view);
    const byTemple=handIn*handOut;
    let frameHand;
    if(byTemple>0){
      const temple=local(rider.B.head);
      const side=S(-.104,.318,-temple.x);
      const passAt=V1(Math.min(-.545,temple.x-.72),.136,
        Math.min(-.438,temple.z-.205-.092*side));
      frameHand={bridge,side};
      // No change to the first/third person endpoints or to gameplay IK.
      // Keep the arc wide enough not to cut behind a banked headdress.
      // The starting eye is already on the far side of a vertical
      // screen. Use a single ease rather than two multiplied overshoots.
      const approach=V1(shoulder,0,0).lerp(passAt,handIn);
      boom.lerp(approach,handOut);
    }
    const path=boom.clone().applyQuaternion(aim);
    let room=1;
    if(rear>.00001){
      const steps=Math.ceil(path.length()/.51);
      for(let j=1;j<=steps;j++){
        const hit=P.pos.clone().addScaledVector(path,j/steps);
        if(this.collide(hit,.38)){room=(j-1)/steps;break;}
      }
    }
    this.cameraFraction=Math.min(room,fade(this.cameraFraction,room,dt,4.25));
    position.addScaledVector(path,this.cameraFraction);
    interest.lerp(V1(0,0,-1.68),1-this.cameraFraction);
    interest.applyQuaternion(aim).add(P.pos);
    const up=V1(0,1,0).applyQuaternion(aim);
    q.setFromRotationMatrix(new T.Matrix4().lookAt(position,interest,up));
    const aft=lerp(46.7,53.8,m.cameraFlight)+13.5*horizontal;
    const shown=rear*this.cameraFraction;
    c.fov=lerp(old,lerp(fov,aft,shown)+slip*(7.2-3*horizontal),b);
    // Frame the actual knuckles on screen, not just the point between
    // the two torsos. An aim derived from a fixed-distance look-at can
    // cross the entire hand in one frame when close to the passenger.
    if(frameHand && b>.001){
      const {bridge,side}=frameHand;
      const tan=Math.tan(fov*Math.PI/360);
      const near=bridge.clone().sub(V1(shoulder,0,0));
      const startX=near.x/Math.max(.1,-near.z)/tan/aspect+.073*portrait/(1.68*tan*aspect);
      const startY=near.y/Math.max(.1,-near.z)/tan+.158*portrait/(1.68*tan);
      const k=S(0,.216,view);
      const f=Math.tan(c.fov*Math.PI/360);
      const sx=lerp(startX,.166+.182*side-.089*portrait,k)*f*aspect;
      const sy=lerp(startY,-.311-.11*side-.15*(1-S(68,88,i)),k)*f;
      const t=bridge.addScaledVector(boom,-this.cameraFraction).normalize();
      const pitch=Math.asin(clamp(t.y*Math.sqrt(1+sx*sx/(1+sy*sy)),-.99,.99))-Math.atan2(sy,1);
      const yaw=Math.atan2(-t.x,-t.z)+Math.atan2(sx,Math.cos(pitch)-sy*Math.sin(pitch));
      const pan=aim.clone().multiply(radians(pitch,yaw,0));
      q.slerp(pan,S(.001,.074,view)*handOut*S(.52,1,this.cameraFraction)*(1-S(.12,.72,this.split||0)));
    }
    c.near=lerp(.3,.047,b);
    c.position.lerpVectors(cameraAt,position,b);
    c.quaternion.copy(rotation).slerp(q,b);
    c.updateProjectionMatrix();
    c.updateMatrixWorld(true);
    const full=(view>.183 && this.cameraFraction>.31 && c.position.distanceTo(P.pos)>.64);
    const user=player.fig.hero;
    player.fig.body.visible=true;
    user.mesh.visible=user.boots.visible=user.hk[1].detail.o.visible=full;
    this.passengerVisible=full;
    c.userData.portrait=b*(1-shown)*(.053+.082*opening);
    c.userData.focus=[3.1,10.0];
  }

  // Both the independent guide and the couple wear the same sleeves.
  // The hair/cloth clock keeps advancing while the grip rests at F053.
  finish(P,time,dt,view){
    const {player,camera,move:m,first,effects:fx}=this;
    const live=this.active,show=live&&this.n===first;
    const post=live&&this.split;
    if(live){
      this.lens(P,view,dt);
      this.mount(P,time);
      const q=m.axis;
      const t=m.clock;
      const shape=this.last;
      fx.arm.shell.visible=this.full>.001;
      fx.arm.update(t,m.riderFly,q,shape.gait??shape.i);
      fx.mask(shape,q,this.passengerVisible);
      if(!show)fx.mantle(shape,q,this.passengerVisible,false);
      this.n.dist=this.n.fig.pos.distanceTo(P.pos);
      if(post>=1)this.done(P,time);
    }
    if(!this.active){
      const body=player.fig.hero;
      body.mesh.visible=body.boots.visible=body.hk[1].detail.o.visible=true;
      fx.arm.shell.visible=false;
      camera.near=.3;
      camera.userData.portrait=0;
    }
    const near=!!first&&first.level==='near'&&first.fig.root.visible&&
       (show||first.fig.pos.distanceToSquared(camera.position)<84*84);
    if(first){
      const a=this.lead,H=a.H,F=a.fig;
      // Keep the sleeve surface when the guide recedes. The detached
      // skirts and hair are hidden with her LOD, never left in mid-air.
      const cloth=first.level==='near'&&F.root.visible;
      fx.left.shell.visible=fx.right.shell.visible=cloth;
      if(H.cascade)H.cascade.mount.visible=cloth;
      if(cloth){
        const i=show&&this.last?this.last.gait:25+F.fly*93;
        const q=show?m.axis:this.windAxis.copy(facing(F.heading-Math.PI));
        const air=show?m:this.soloWind;
        this.soloWind.clock=time;
        const flight=F.fly;
        H.cascade?.update(i,q,air);
        fx.left.update(air.clock,flight,q,i);
        fx.right.update(air.clock,flight,q,i);
        H.robe?.stand?.(125);
      }
    }
    if(show&&this.last){
       fx.mantle(this.last,m.axis,this.passengerVisible,true);
    }else if(!this.active){
       fx.mantle({i:0},m.axis,false,false);
       fx.mask({i:0},m.axis,false);
    }
    return live||near;
  }
}
