// Secondary bones on the rebound Tripo bodies. Vectors here live in world
// space. Skinning remains standard glTF, including in the Blender exports.
import {Vector3 as V, Quaternion as Q, MathUtils} from 'three';
const down=new V(0,-1,0),sideways=new V(0,0,1);
const clamp=MathUtils.clamp, TAU=2*Math.PI, UP=new V(0,1,0);
// keep-angle (rad), air, pendulum, flutter, angular frequency, damping
const FABRICS={
  sleeve: [1.68,.77,.90,.079,13.2,.82],
  hem:    [.65,.52,.22,.043,10.7,.91],
  hair:   [.58,.52,.42,.034,11.0,.86],
  beard:  [.29,.12,.38,.017,12.0,.9],
  stream: [1.17,1.10,.72,.12,16.2,.72],
  ribbon: [.57,.42,.35,.045,14.1,.82],
  cape:   [.83,1.03,.37,.073,10.1,.83],
  plume:  [.73,.58,.51,.055,12.5,.75]
};
const p=new V(),d=new V(),nat=new V(),target=new V(),outside=new V(),facing=new V(),y=new V(),v=new V();
const pq=new Q(),base=new Q(),swing=new Q(),next=new Q(),coord=new Q();
const nz=(a,fallback)=>a.lengthSq()>1e-10?a.normalize():a.copy(fallback);
function integrate(state,goal,dt,omega,zeta){
  // Stable damped spring, substepped at <= 16.7 ms. Rate is independent of DPR.
  let n=Math.max(1,Math.ceil(dt*60)),h=dt/n;
  const den=1/(1+2*zeta*omega*h+h*h*omega*omega);
  for(let i=0;i<n;i++){
    state.velocity.addScaledVector(v.subVectors(goal,state.dir),h*omega*omega).multiplyScalar(den);
    state.dir.addScaledVector(state.velocity,h);
    nz(state.dir,goal);
    state.velocity.addScaledVector(state.dir,-state.dir.dot(state.velocity));
  }
}
export class Drapery {
  constructor(bones) {
    this.chains=[];
    for (const c of bones.root?.userData.flightChains||[]) {
      const links=Array.from({length:c.count},(_,i)=>({
        bone:bones[c.chain+'_0'+(i+1)],dir:new V(),velocity:new V()
      }));
      const line=new V().fromArray(c.end).sub(new V().fromArray(c.start)).normalize();
      this.chains.push({...c,line,links,anchor:bones[c.parent],params:FABRICS[c.role]});
    }
    this.lastAir=new V();this.vel=new V();this.init=true;
  }
  update(hero,fig,dt,t,air,speed,reset) {
    if (!this.chains.length) return;
    const fresh=this.init||reset;this.init=false;
    const influence=speed>0?1-Math.exp(-speed*.068):0;
    if (fresh) this.lastAir.copy(air);
    this.lastAir.lerp(air,1-Math.exp(-dt*8));
    this.vel.copy(this.lastAir).multiplyScalar(1/Math.max(9,this.lastAir.length()));
    hero.mesh.getWorldQuaternion(coord);
    outside.copy(sideways).applyQuaternion(coord);
    facing.set(1,0,0).applyQuaternion(coord);
    for(const chain of this.chains) {
      const {links,line,role,face,side,anchor,params}=chain;
      const [limit,stream,hang,flutter,rate,damping]=params;
      anchor.getWorldQuaternion(pq);
      base.copy(pq).multiply(links[0].bone.userData.restQ);
      nat.copy(line).applyQuaternion(base);
      const phase=hero.wave*.78+.81*side+.32*face+fig.ph*2.1;
      // Silk falls down even as the forearm rises; the near seam follows
      // the arm before the lower panels catch up. Skirts share a flow field.
      const robe=role==='hem', cuff=role==='sleeve';
      for(let i=0;i<links.length;i++){
        const a=links[i],u=(i+1)/links.length,ph=phase-2.3*u;
        const w=flutter*(.27+influence*.76)*(.26+.74*u);
        const g=hang*(.70+u*.30);
        const group=hero.kind==='general' && robe ? .43 : 1;
        target.copy(nat).multiplyScalar(1-g).addScaledVector(down,g)
          .addScaledVector(this.vel,stream*(.54+.46*u)*group)
          .addScaledVector(outside,w*(Math.sin(ph)+.39*Math.sin(ph*1.74+.58)))
          .addScaledVector(facing,w*.68*Math.cos(ph-1.1));
        if(cuff){
          // Make room for the torso when a hand folds inward. Keep fabric
          // behind a raised wrist rather than dropping onto the face.
          target.addScaledVector(outside,-side*(.105+.07*fig.greet))
                .addScaledVector(facing,-.10-.065*(1-fig.hold));
        } else if(robe) {
          // The front panel lifts at the bent knee but does not split across
          // the midline like trousers. No negative scaling or bone stretching.
          const raised=(side===1?0:1)===hero.bent;
          target.addScaledVector(facing,group*(face*.048+fig.fly*(raised?.044:-.015)-.080*fig.fly*u))
                .addScaledVector(outside,-side*.035*group);
        } else if(role==='cape'||role==='hair'||role==='stream'){
          target.addScaledVector(facing,-.080-.04*u);
          target.addScaledVector(outside,-.07*side);
        } else if (role==='beard') {
          target.addScaledVector(facing,.075);
        }
        nz(target,down);
        if(i>0)target.lerp(links[i-1].dir,.19).normalize();
        if(fresh){ a.dir.copy(target);a.velocity.set(0,0,0); }
        else integrate(a,target,Math.min(dt,.05),rate*(1.18-.40*u),damping);
        // Rotation only, with a finite cone about each rest tangent.
        d.copy(a.dir);
        const dot=clamp(nat.dot(d),-1,1);
        const bound=limit*(.78+.22*u), cosine=Math.cos(bound);
        if(dot<cosine){
          d.addScaledVector(nat,-dot);
          if(d.lengthSq()<1e-7)d.crossVectors(nat,Math.abs(nat.y)>.8?facing:UP);
          d.normalize().multiplyScalar(Math.sin(bound)).addScaledVector(nat,cosine);
        }
        swing.setFromUnitVectors(nat,d);
        next.copy(swing).multiply(base);
        // Avoid a sudden flip when an arm swings through the vertical.
        // Rebuild the actual accumulated rotation after the rate limiter.
        swing.copy(pq).invert().multiply(next).normalize();
        if(fresh)a.bone.quaternion.copy(swing);
        else a.bone.quaternion.rotateTowards(swing,dt*(cuff ? 5.3 : 4.3));
        pq.multiply(a.bone.quaternion).normalize();
      }
    }
  }
}

