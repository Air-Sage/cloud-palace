// One measured performance. The two reference clips have different
// shutter times and gestures. See mocap/qingni/measure.py for registration.
import {YINSHOU as clip} from './yinshou-samples.js';
const {keys,samples:s}=clip;
const limit=v=>Math.max(0,Math.min(1,v));
// The crossing pair first touches at track 19 of 24. Keep the
// photographed nail descent and slow thumb close on either side of it.
function fit(u){
 // Hermite tangents are shared across touch and the pad settling.
 const x=u<.255?0:u<.63?.255:.63,y=x===0?.255:x===.255?.63:1;
 const v=(u-x)/(y-x),a=x===0?0:x===.255?.774:.81,b=x===0?.774:x===.255?.81:1;
 const m=x===0?3.65:x===.255?.17:.165,n=x===0?.17:x===.255?.165:.43;
 return a+(b-a)*v*v*(3-2*v)+(y-x)*v*(1-v)*(m*(1-v)-n*v);
}
const ramp=x=>{x=limit(x);return x*x*(3-2*x)};
export function sample(t,out={}){
 let i=0,k=s.length-1;
 while(k-i>1){const m=(i+k)>>1;if(t<s[m][0])k=m;else i=m}
 const a=s[i],b=s[k],f=limit((t-a[0])/(b[0]-a[0]));
 for(let j=0;j<keys.length;j++)out[keys[j]]=a[j]+(b[j]-a[j])*f;
 return out;
}
// Separate transport from performance. In play, F is the release cue.
// The film passes explicit take time, including the original open ending.
export function perform(n,dt,leaving,playback,ready){
 const a=n.yin;
 if(playback){
   sample(playback.time,a.out);
   a.join=.59+.41*fit(a.out.phase);
 } else if(leaving){
   const b=a.release??={from:a.join,elapsed:0,pose:{...a.out}};
   b.elapsed+=dt;
   const u=limit(b.elapsed/.43);
   const q=sample(4+1.55*limit(u/.59),a.out);
   const phase=fit(q.phase);
   for(const k of keys)q[k]=b.pose[k];
   a.join=Math.min(b.from,.59+.41*phase)*(1-ramp((u-.58)/.42));
   q.press*=1-ramp(u/.36);
   q.dx+=.03*u;q.dy-=.054*u;
   q.turn+=u*(1-q.turn);
 } else {
   if(a.join<.59)a.join=Math.max(0,Math.min(.59,a.join+dt*(ready?1.14:-1.55)));
   else a.time+=dt;
   sample(a.time,a.out);
   if(a.time>4){
     // Stay gently linked until the player actually releases the hand.
     const open=sample(4);
     for(const key of ['dx','dy','sx','sy','fore','other','roll','up'])a.out[key]=open[key];
     a.out.press=.18+.43*(1-ramp((a.time-4)/1.1))+.07*Math.sin((a.time-4)*3.5);
   }
   if(a.join>=.59)a.join=.59+.41*(a.time>=4?1:fit(a.out.phase));
 }
 const q=a.out;
 q.weight=playback?1:ramp((a.join-.09)/.49);
 q.face=playback?1:q.weight*(1-ramp((a.time-4.12)/.66));
 q.gaze=q.weight*(1-q.turn);
 return a;
}
export function begin(n,retake){
 if(retake&&n.yin){
   const a=n.yin,phase=limit((a.join-.59)/.41);
   a.time=(s.find(row=>fit(row[1])>=phase)||s[0])[0];
   a.release=null;return;
 }
 n.yin={join:0,time:0,out:sample(0)};
}
