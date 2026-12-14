import * as T from 'three';
const V=T.Vector3,Q=T.Quaternion;
export const FPS=60;
const lerp=T.MathUtils.lerp,clamp=T.MathUtils.clamp;
const ease=x=>x*x*x*(10-15*x+6*x*x);
const tmp=new Q(),dst=new Q(),vec=new V();
function cross(a,b,s,out,qn){
  if(!s){out.set(a);return out;}
  for(let i=0;i<qn;i+=4){
    tmp.fromArray(a,i).slerp(dst.fromArray(b,i),s).normalize().toArray(out,i);
  }
  for(let i=qn;i<a.length;i++)out[i]=lerp(a[i],b[i],s);
  return out;
}
// Motion review is deterministic. Solve IK, face and hanging fabric once at
// 60 Hz. Stepping backwards and exporting a file use the exact same take.
// The end dissolves into a real, negative-time pre-roll ending at frame zero.
export class Take{
 bind(d){
   if(d.actor!==this.actor||d.clip!==this.id)throw Error('Take/actor mismatch');
   this.d=d;const H=d.hero,f=d.fig;
   this.targets=[f.root,f.body,...Object.values(H.bones),...(H.portrait?.eyes||[]),...(H.portrait?.drops||[])];
   this.rotCount=this.targets.length*4;
   this.trans=[f.root,f.body,H.bones.pelvis];
   this.p=H.portrait;
   this.shapes=this.p?.meshes||[];
   this.morphs=this.shapes[0]?.morphTargetInfluences.length||0;
   this.width=this.rotCount+this.trans.length*3+this.morphs+10;
   return this;
 }
 constructor(d,deferred=false){
   this.id=d.clip;this.actor=d.actor;this.duration=d.duration;
   this.n=Math.round(d.duration*FPS);
   this.bind(d);
   this.rows=Array.from({length:this.n+1},()=>new Float32Array(this.width));
   this.out=new Float32Array(this.width);
   if(!deferred){
     const steps=this.record();
     while(!steps.next().done){} // offline exports and manual scrubbing
   }
 }
 // Yield between short simulation batches during playback on the live page.
 *record(){
   const d=this.d;
   const roll=Math.round((this.id==='behind'?1.21:this.id==='turn'?.78:.67)*FPS);
   const lead=Array.from({length:roll+1},()=>new Float32Array(this.width));
   d.reset(-1.5);
   for(let j=-89;j<=0;j++){
     d.advance(j/FPS);
     if(j>=-roll)this.capture(lead[j+roll]);
     if((j&3)===0)yield;
   }
   for(let j=0;j<=this.n;j++){
     d.advance(j/FPS);const r=this.rows[j];this.capture(r);
     const k=j-(this.n-roll);
     if(k>0)cross(r,lead[k],ease(k/roll),r,this.rotCount);
     if((j&3)===0)yield;
   }
   this.rows[this.n].set(this.rows[0]);
   // Inertial helpers are rendered live in game. The editor only removes
   // sub-50 ms sampling noise and blends through the seamless join.
   const p=this.rows.map(r=>r.slice());
   for(let j=0;j<this.n;j++){
     cross(p[(j+this.n-1)%this.n],p[(j+1)%this.n],.5,this.out,this.rotCount);
     cross(p[j],this.out,.46,this.rows[j],this.rotCount);
     if((j&63)===0)yield;
   }
   this.rows[this.n].set(this.rows[0]);this.show(0);
 }
 capture(r){
   let i=0;for(const bone of this.targets){bone.quaternion.toArray(r,i);i+=4;}
   for(const node of this.trans){node.position.toArray(r,i);i+=3;}
   r[this.rotCount+2]=0; // horizontal path belongs to the game controller
   if(this.morphs){r.set(this.shapes[0].morphTargetInfluences,i);i+=this.morphs;}
   const h=this.d.hero,u=h.mats[0].userData.u;
   r[i++]=this.d.fig.fly;r[i++]=u.uFlut.value;
   u.uFall.value.toArray(r,i);i+=3;
   u.uTrail.value.toArray(r,i);i+=3;
   r[i++]=u.uWave.value;
   r[i++]=this.p?.silk.uTime.value||0;
 }
 show(sec,from=null,turn=1){
   const t=clamp(sec*FPS,0,this.n),lo=Math.floor(t),d=this.d;
   const r=cross(this.rows[lo],this.rows[Math.min(this.n,lo+1)],t-lo,this.out,this.rotCount);
   if(from&&turn<1)cross(from,r,ease(turn),r,this.rotCount);
   let i=0;for(const b of this.targets){b.quaternion.fromArray(r,i).normalize();i+=4;}
   for(const node of this.trans){node.position.fromArray(r,i);i+=3;}
   if(this.morphs){
     for(const mesh of this.shapes){
       for(let j=0;j<this.morphs;j++)mesh.morphTargetInfluences[j]=r[i+j];
     }
     i+=this.morphs;
   }
   d.t=t/FPS;d.fig.pos.copy(d.fig.root.position);d.fig.fly=r[i++];
   for(const m of d.hero.mats){
     const u=m.userData.u;u.uFlut.value=r[i];
     u.uFall.value.fromArray(r,i+1);u.uTrail.value.fromArray(r,i+4);
     // Only the sub-centimetre shader ripple uses a periodic clock.
     u.uWave.value=2*Math.PI*(t/this.n)*(this.id==='glide'?7:3);
   }
   if(this.p)this.p.silk.uTime.value=(t/this.n)*Math.PI*2;
   d.scene.updateMatrixWorld(true);
   return d.t;
 }
 // Fold the controller's tilt, heading and vertical float into a glTF root
 // track. Don't bake the avatar's global display size or its travel in +Z.
 snapshot(){
   const f=this.d.fig,H=f.hero,root=H.bones.root;
   const R=H.model.quaternion,P=f.root.quaternion.clone().multiply(f.body.quaternion);
   const q=R.clone().invert().multiply(P).multiply(R).multiply(root.quaternion).normalize();
   const v=root.position.clone().multiplyScalar(H.sc).applyQuaternion(R).add(H.model.position)
     .applyQuaternion(P).add(vec.copy(f.body.position).applyQuaternion(f.root.quaternion))
     .addScaledVector(f.root.position,1/f.k).sub(H.model.position).applyQuaternion(tmp.copy(R).invert()).divideScalar(H.sc);
   const a=[];
   for(let i=2;i<this.targets.length;i++){
     const b=this.targets[i];(b===root?q:b.quaternion).toArray(a,a.length);
   }
   v.toArray(a,a.length);H.bones.pelvis.position.toArray(a,a.length);
   if(this.morphs)a.push(...this.shapes[0].morphTargetInfluences);
   return a;
 }
 export(fps=30){
   const keys=this.targets.slice(2).map(b=>[b.name,'rotation',4]);
   keys.push(['root','translation',3],['pelvis','translation',3]);
   if(this.morphs)keys.push(['Expression','weights',this.morphs]);
   const frames=[],times=[];
   for(let j=0;j<this.n; j+=FPS/fps){this.show(j/FPS);times.push(this.d.t);frames.push(this.snapshot());}
   this.show(this.duration);times.push(this.duration);frames.push(this.snapshot());
   return {actor:this.d.fig.spec.name,id:this.id,name:this.d.detail[1],fps,times,keys,frames};
 }
}
