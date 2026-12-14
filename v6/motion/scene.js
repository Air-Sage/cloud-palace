import * as T from 'three';
import {loadGLB} from '../src/assets.js';
import {loadHero} from '../src/hero.js';
import {Figure} from '../src/people.js';
const V=T.Vector3, smooth=T.MathUtils.smoothstep;
const rad=Math.PI/180;
export const ACTORS=[
  {name:'青霓',kind:'fairy',trim:'#55a387',seed:1},
  {name:'绯罗',kind:'fairy',trim:'#b04c5b',seed:2},
  {name:'凌虚子',kind:'sword',seed:7},
  {name:'松风先生',kind:'scholar',seed:8},
  {name:'鹤龄翁',kind:'elder',seed:9},
  {name:'天将',kind:'general',seed:10,scale:1.12},
  {name:'桃童',kind:'child',seed:11,scale:.62}
];
export const CLIPS=[
  ['sweep','拂袖分云',5.4,'sleeve_sweep',.47],
  ['bow','敛袖见礼',4.8,'greet_bow',.25],
  ['wave','举手相迎',5.1,'wave_hello',.42],
  ['offer','伸手相邀',4.75,'lead_hand',.25],
  ['glide','乘风起势',6.6,null,0],
  ['turn','回身顾盼',6.75,'fp_lookback_her',1.06],
  ['quiet','听风凝神',6.0,null,0],
  ['behind','负手远眺',7.6,'hands_behind',.32],
];
export const clipData=id=>CLIPS.find(c=>c[0]===id);
function createLights(scene){
 const key=(x,y,z,color,power)=>{
    const l=new T.DirectionalLight(color,power);l.position.set(x,y,z);scene.add(l);return l;
 };
 scene.add(new T.HemisphereLight(0xfff5e2,0xb4c9da,1.32));
 const light=key(-3,4,4,0xffeed5,2.25);
 key(3,1.2,2,0xc2e8ff,.78);key(1.6,2,-2,0xffe4b5,3.15);
 return light;
}
function fadedDisk(){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=256;
 const ctx=canvas.getContext('2d'),g=ctx.createRadialGradient(128,128,0,128,128,127);
 g.addColorStop(0,'#fffffffa');g.addColorStop(.36,'#ffffff98');g.addColorStop(.74,'#ffffff21');g.addColorStop(1,'#ffffff00');
 ctx.fillStyle=g;ctx.fillRect(0,0,256,256);
 const m=new T.Mesh(new T.PlaneGeometry(4,2.1),new T.MeshBasicMaterial({map:new T.CanvasTexture(canvas),color:0x102c31,transparent:true,opacity:.54,depthWrite:false,side:T.DoubleSide}));
 m.rotation.x=-Math.PI*.5;return m;
}
// The stage drives the same Figure and HeroRig used during flight. No
// sprites are used to pose the body. A fixed sample clock permits backwards
// seeks by resetting the short physical simulation and replaying its steps.
export class Studio {
 constructor(canvas) {
   const renderer=this.renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true,preserveDrawingBuffer:true,powerPreference:'high-performance'});
   renderer.setClearColor(0x000000,0);
   renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.04;
   this.scene=new T.Scene();this.camera=new T.PerspectiveCamera(28,16/9,.08,100);
   createLights(this.scene);this.shadow=fadedDisk();this.scene.add(this.shadow);
   this.az=8;this.el=4;this.zoom=1;this.mode='full';this.offset=0;this.running=false;
   this.resize(innerWidth,innerHeight,Math.min(2,devicePixelRatio));
 }
 resize(w,h,dpr=1){
   this.renderer.setPixelRatio(dpr);this.renderer.setSize(w,h);
   this.camera.aspect=w/h;
 }
 async init() {
   // The eight clips, actor sheets and Blender exports use the Rain rig.
   // The P2 duet rig has live hands and a different cloth material, which
   // cannot be reconstructed from this studio's fixed-width frame records.
   await loadHero(name => loadGLB(name === 'qingni_p2' ? 'qingni' : name));
   this.actors=ACTORS.map((cfg,i)=>{
     const actor=new Figure({...cfg,lines:{}});
     return actor;
   });
   return this;
 }
 // A separate pose solver, with its own bones and spring history. It shares
 // immutable geometry and textures and never creates another WebGL context.
 recorder(index) {
    const spare=Object.create(Studio.prototype);
    spare.scene=new T.Scene();
    spare.actors=[];spare.actors[index]=new Figure({...ACTORS[index],lines:{}});
    return spare;
 }
 play(index,clip,warm=true) {
   if (this.fig)this.scene.remove(this.fig.root,this.fig.cloth);
   this.actor=index;this.clip=clip;this.detail=clipData(clip);
   this.duration=this.detail[2];this.fig=this.actors[index];this.hero=this.fig.hero;
   this.scene.add(this.fig.root,this.fig.cloth);
   if(warm)this.reset();
 }
 reset(to=0){
   const f=this.fig,H=f.hero,mc=H.mc;
   for(const b of Object.values(H.bones)){
     if(!/^(thumb|pinky|index|middle|ring)/.test(b.name))b.quaternion.copy(b.userData.restQ);
   }
   H.fresh=true;H.tr.set(0,0,0);H.trv.set(0,0,0);H.wave=f.ph*5;H.armQ={};H.fall.set(0,-1,0);
   H.gw=0;
   Object.assign(mc,{wi:0,t:.72,act:null,W:0,wh:0,hn:'',th:0,previousHold:null,blendHold:0});
   if(H.drape)H.drape.init=true;
   H.phrase?.reset();
   if(H.portrait){
     const p=H.portrait;Object.assign(p,{blinkT:2,age:0,nextBlink:2.7,focus:0,lastGlance:false,lastFix:0,smile:.16});
     p.headCorrection.identity();p.gaze.set(0,0,0);p.fix.set(0,0,0);
     for(const q of [...p.eyes,...p.drops])q.quaternion.identity();
   }
   Object.assign(f,{heading:0,fly:0,bow:0,lean:0,roll:0,hold:0,holdClip:null,hgrip:null,look:null,lookW:0,lookSide:0,headYaw:0,headPitch:0,headYawV:0,headPitchV:0});
   f.pos.set(0,0,0);this.t=-1.5;this.started=false;this.tick=-90;this.distance=0;
   this.advance(to);
 }
 advance(t){
   const till=Math.round(t*60);
   while(this.tick<till){
     this.tick++;const dt=1/60;this.t=this.tick*dt;
     this.direct(this.t,dt);this.fig.update(dt,this.t+2.4);
   }
   this.scene.updateMatrixWorld(true);
 }
 seek(t) {
   t=Math.min(this.duration,Math.max(0,t));
   if(Math.round(t*60)<this.tick)this.reset();
   this.advance(t);return this.t;
 }
 direct(t,dt){
   const f=this.fig,H=f.hero,[clip,,dur,gesture,cue]=this.detail;
   if(!this.started&&t>=cue&&gesture){
     this.started=true;H.play(gesture,{force:true,mirror:clip!=='turn',rate:clip==='bow'?1.13:1});
   }
   const pulse=(a,b,c,d)=>smooth(t,a,b)*(1-smooth(t,c,d));
   const fly=clip==='glide'?pulse(.36,2.16,4.6,6.20):0;
   const look=clip==='turn'?pulse(1.07,2.23,4.64,5.86):0;
   const reach=clip==='turn'?pulse(.1,1.19,5.23,6.1):0;
   const bow=clip==='bow'?pulse(.72,1.9,2.33,3.72):0;
   const bank=fly*Math.sin((t-1.04)*1.57);
   this.distance+=dt*(fly*27+reach*3.8);
   f.fly=fly;f.lean=fly*.94+reach*.12;f.bow=0;f.roll=bank*.29;
   f.heading=bank*.55+look*.70;
   f.pos.set(0,.050*Math.sin(1.35*t+f.ph)-.06*bow+.19*fly,this.distance);
   f.hold=reach;f.holdClip=reach>.01?{name:'fp_lead_her'}:null;
   const offset=new V(.495+.014*Math.sin(t*2.08),.104+.022*Math.sin(t*1.3),-.14);
   f.holdPoint.copy(f.pos).addScaledVector(offset,f.k);
   if(clip==='turn'){
     const g=f.hgrip??={p:new V(),f:new V(.75,-.44,-.49).normalize(),n:new V(-.48,-.87,.048).normalize()};
     g.p.copy(f.holdPoint);
   }
   f.lookMax=look?1.8:1.10;f.lookSide=1;
   f.lookW=clip==='turn'?look*.59:clip==='behind'?.70:0;
   f.look=f.lookW>.002?new V(1.55,1.29,clip==='turn'?-1.86:2.1).add(f.pos):null;
   if(clip==='offer'||clip==='wave'||clip==='bow'){
     const w=clip==='bow'?pulse(2.7,3.60,4.1,4.75):pulse(.38,1.04,3.65,4.62);
     if(w>.002){
       f.lookW=.55*w;
       f.look=new V(1.12*f.k,(.555+.025*Math.sin(t))*f.k,2.85*f.k).add(f.pos);
     }
   }
 }
 draw(){
   const f=this.fig,cam=this.camera,k=f.k;
   const close=this.mode==='face', torso=this.mode==='torso';
   const span=(close?.475:torso?1.13:1.94)/this.zoom;
   const target=f.pos.clone();
   if(close){
     const eye=this.hero.bones.head.getWorldPosition(new V());
     target.copy(eye);target.y+=.035*k;
   } else {
     target.y+=k*(torso ? .307-.08*f.fly : -.102+.105*f.fly);
     target.z+=k*f.fly*(torso?.198:-.058);
   }
   const travel=this.clip==='glide',sweep=this.clip==='sweep',wave=this.clip==='wave';
   const fit=close?.76:torso?.83:travel?.925:(wave||sweep)?.756:.64;
   const D=k*span*.5/Math.tan(cam.fov*rad*.5)*Math.max(1,fit/cam.aspect);
   const a=this.az*rad,b=this.el*rad;
   cam.position.set(D*Math.sin(a)*Math.cos(b),D*Math.sin(b),D*Math.cos(a)*Math.cos(b)).add(target);
   const height=1200/cam.aspect;
   // A single frame per clip, based on the envelope of the whole gesture.
   // The stage does not pump in and out when a hand clears the crown.
   const rise=close?-.008:torso?-.014:sweep?-.052:wave?-.046:travel?-.019:-.028;
   const lead=!close&&!torso&&travel?-.047*Math.sin(a)/Math.max(.9,cam.aspect):0;
   cam.lookAt(target);cam.setViewOffset(1200,height,1200*(this.offset+lead),height*(rise-(close||torso?0:this.headroom||0)),1200,height);
   cam.updateMatrixWorld(true);
   this.shadow.position.copy(f.pos);this.shadow.position.y-=k*(.94+.06*Math.sin(this.t*1.35+f.ph));this.shadow.scale.setScalar(k*.59);
   this.shadow.material.opacity=(.37-.25*f.fly);
   this.renderer.render(this.scene,cam);
 }
 get status(){
   const h=this.hero;
   return [this.fig.spec.name,Object.keys(h.bones).length,h.drape?.chains.length,h.mesh.geometry.attributes._silk?.count];
 }
}
