import * as THREE from 'three';
import {detailLens} from './qingni-studies.js';
// Local review shot. No duplicate rig or canned video: use the same voice, clip, 
// wrist constraint, eye target and render chain as normal first-person play.
export function preview({G,n,now,go}){
 const {cast,camera,P}=G, face=n.fig.hero?.portrait;
 const opt=new URLSearchParams(location.search);
 const study=!!face?.p2&&!!n.fig.hero.hk[0]?.detail&&!!cast.arm.hk?.detail;
 const detail=study?detailLens(G,n):null;
 let kind=study&&opt.has('hands')?'grasp':study&&opt.has('silk')?'silk':'face',restart=0;
 let isSolo=kind==='silk',active=false;
 if(!face)return null;
 // The portrait follows the actress’s lead in a fixed camera rig.
 // Free flight instead reserves part of this rotation for the viewer.
 cast.forearmSupport=0;
 const $=s=>document.querySelector(s);
 document.title='云阙行 · 青霓回眸';
 $('#start h1').textContent='青霓';
 $('#start .seal').textContent='云阙行';
 $('#start .sub').textContent='牵手回眸 · 角色近景';
 $('#start .keys').innerHTML='<b>01</b><span>牵手同飞，回眸应答</span><b>02</b><span>自动推近，观察眼神和口型</span><b>R</b><span>重播回眸</span><b>C</b><span>切换特写和原视角</span>';
 $('#start .fine').textContent='本地试镜 · Blender 角色模型与实时面部动画';
 go.textContent='观看回眸';
 const style=document.createElement('style');
 style.textContent=`
 #hud>*:not(#say){display:none!important}#start{transition:opacity .4s}
 #say{bottom:5%;font-size:clamp(13px,2vw,19px);background:#13263299;border-radius:3px;max-width:90vw;width:max-content;padding:9px 16px}
 #sayWho,#sayTxt{display:inline} #sayWho{margin-right:1em}
 #review{position:fixed;top:max(15px,3vh);right:2vw;display:flex;gap:10px;z-index:14;white-space:nowrap}
 #review[hidden]{display:none}
 #review button,#review a{font:14px var(--serif);letter-spacing:.15em;padding:9px 15px;background:#10262dc2;color:#fff6df;border:1px solid #f6e1aa8c;border-radius:3px;cursor:pointer;text-decoration:none}
 @media(max-width:800px){#review{top:8px}#review button,#review a{font-size:12px;letter-spacing:0;padding:6px 8px}}
 #review button:hover,#review a:hover{background:#325955}
 body[data-detail] canvas{cursor:grab}
 body[data-detail] canvas:active{cursor:grabbing}
 #review.studies{align-items:center;right:clamp(10px,2.3vw,32px);gap:6px;max-width:calc(100vw - 20px);flex-wrap:wrap;justify-content:flex-end}
 #review .lensRow{display:flex;align-items:stretch;border:1px solid #eee3c163;background:rgba(18,37,43,.81);backdrop-filter:blur(14px);border-radius:7px;overflow:hidden}
 #review .lensRow button,#review .lensRow a{border:0;letter-spacing:.08em;font:500 14px/1.28 var(--serif);padding:10px 13px;background:transparent}
 #review .lensRow button:hover,#review .lensRow a:hover{background:#f7e3be22}
 #review .lensRow button[aria-pressed=true]{background:#f3e6ca;color:#193b3b}
 #review .lensRow button:focus-visible,#review .lensRow a:focus-visible{outline:2px solid #d49b3c;outline-offset:-2px}
 #review .lensRow button:disabled{opacity:.49;cursor:default}
 @media(max-width:620px){
 #review.studies{top:max(10px,env(safe-area-inset-top));left:10px;justify-content:center;gap:4px}
 #review .lensRow button,#review .lensRow a{font:12px/1.4 var(--serif);padding:8px 8px;letter-spacing:0}
 #say{padding:7px 8px;bottom:6.2%;box-sizing:border-box}
 #sayWho{margin-right:.45em}
 #sayTxt{font-size:13px;letter-spacing:.04em}
 }
 @media(max-width:355px){#review .lensRow button,#review .lensRow a{padding:8px 5px}}
 @media(max-height:440px){#review.studies{top:5px}#review .lensRow button,#review .lensRow a{font-size:12px;padding:6px 10px}#say{bottom:2%}}
 `;
 document.head.append(style);
 const bar=document.createElement('div');bar.id='review';bar.hidden=true;
 bar.innerHTML='<button>重播回眸</button><button>原视角</button><a href="./">进入游戏</a>';
 if(face.p2){
   document.title='云阙行 · 青霓 P2 回眸';
   $('#start .sub').textContent='Tripo P2 · 牵手回眸';
   $('#start .fine').textContent='本地试镜 · 自绑人物与 AI 合成对白';
   bar.lastElementChild.href='./?p2';
 }
 if(study){
   const names={grasp:'掌心',face:'回眸',silk:'裙发',wide:'全景'};
   document.title='青霓 · '+names[kind]+' | 云阙行';
   $('#start .keys').innerHTML='<b>X</b><span>牵手特写 · 拖动看指尖</span><b>Z</b><span>回看发束与裙摆</span><b>F</b><span>松开或重新牵手</span><b>R</b><span>从头重播</span>';
   if(kind==='grasp'){
     $('#start .sub').textContent='递手 · 轻握 · 回眸';
     go.textContent='观看牵手';
   }else if(kind==='silk'){
     $('#start .sub').textContent='发束与裙裾 · 同行试镜';
     go.textContent='观看衣袂';
   }
   bar.className='studies';
   bar.innerHTML='<div class="lensRow" role="group" aria-label="镜头"><button data-shot="grasp" title="手部特写 (X)">牵手</button><button data-shot="face" title="回眸特写 (C)">回眸</button><button data-shot="silk" title="发丝与裙摆 (Z)">裙发</button><button data-shot="wide" title="同飞全景 (C)">全景</button></div><div class="lensRow" role="group" aria-label="播放"><button data-part title="松手 / 再牵 (F)">松手</button><button data-repeat title="从头播放 (R)">重播</button><a href="./?p2">入天宫</a></div>';
 }
 document.body.append(bar);
 let started=false,close=true,t0=-1,zoom=0;
 const shot=new THREE.PerspectiveCamera(46,1,.15,60000);
 const replay=()=>{
   if(!started)return;
   G.api.tp(0,420,1900,0,-.05);
   if(study){
     cast.parting=null;n.squeeze=0;n.join=0;
     G.VIEW.b=+(kind==='silk');G.VIEW.rate=0;G.VIEW.tp=kind==='silk';
     cast.tp=G.VIEW.tp;cast.viewMix=G.VIEW.b;
     isSolo=kind==='silk';active=true;
     restart=now();
     detail.set(kind);
     mark();
   }
   n.fig.pos.set(.54,418.75,1895);n.vel.set(0,0,0);
   n.fig.heading=Math.PI;n.fig.hold=0;n.fig.look=null;n.fig.lookW=0;n.fig.headYaw=0;n.fig.headYawV=0;
   n.fig.hero.mc.act=null;n.hi=0;face.focus=0;face.smile=.12;face.headCorrection.identity();face.balanced=null;face.lastGlance=false;
   face.nextBlink=face.age+3.6;face.blinkT=1;
   camera.rotation.set(P.pitch,P.yaw,0);camera.fov=49;camera.updateMatrixWorld();
   t0=now();cast.take(n,P,t0);zoom=0;
   if(face.p2){
     // The same eye-line and lens cues on each replay and in the exported take.
     n.glance.next=t0+.57;
     n.glance.shotDuration=3.94;
   }
 };
 function mark(){
   for(const b of bar.querySelectorAll('[data-shot]'))b.setAttribute('aria-pressed',String(kind===b.dataset.shot));
   bar.querySelector('[data-part]').textContent=active?'松手':'再牵';
 }
 function select(value){
   kind=value;
   restart=now();
   if(!active||isSolo!==(kind==='silk')||kind==='face'&&now()-t0>4.2){replay();return;}
   close=kind==='face';zoom=0;
   detail.set(kind);mark();
 }
 function part(){
   if(!active){replay();return;}
   if(cast.held)cast.release();
   active=false;mark();
 }
 function toggle(){
   if(study){select(kind==='wide'?'face':'wide');return;}
   close=!close;bar.children[1].textContent=close?'原视角':'人物特写';
 }
 if(study){
   bar.querySelector('[data-repeat]').onclick=replay;
   bar.querySelector('[data-part]').onclick=part;
   for(const b of bar.querySelectorAll('[data-shot]'))b.onclick=()=>select(b.dataset.shot);
 }else{bar.children[0].onclick=replay;bar.children[1].onclick=toggle;}
 window.addEventListener('keydown',e=>{
   if(!started||e.repeat)return;
   if(e.code==='KeyR')replay();if(e.code==='KeyC')toggle();
   if(study){
     if(e.code==='KeyX')select('grasp');
     if(e.code==='KeyZ')select('silk');
     if(e.code==='KeyF')part();
   }
   if(e.code!=='KeyN' && e.code!=='KeyM' && e.code!=='KeyQ' && e.code!=='KeyP')e.stopImmediatePropagation();
 },true);
 return {
   start(){
     started=true;bar.hidden=false;replay();
   },
   replay,
   input(dt=1/60){
      if(!study||!active||kind!=='silk')return null;
      const elapsed=now()-restart;
      if(elapsed<1.38||elapsed>=9.8)return null;
      return {fwd:1,fast:elapsed>=4.3&&elapsed<6.6,lx:Math.sin((elapsed-1.38)*.815)*.135*dt};
   },
   camera(dt) {
     if(!started)return camera;
     const t=now()-t0;
     if(study){
       if(kind==='grasp'||kind==='silk')return detail.shot(now()-restart,kind,dt);
       if(kind==='wide'||!active)return camera;
       close=true;
     }
     const factor=THREE.MathUtils.smoothstep(t,.83,1.94)*(1-THREE.MathUtils.smoothstep(t,4.15,5.34));
     zoom+=((close?factor:0)-zoom)*(1-Math.exp(-dt*11));
     if(zoom<.001)return camera;
     const aim=face.center();aim.y+=.040;
     const h=Math.max(.924,.693/camera.aspect);
     const fov=2*Math.atan(.5*h/aim.distanceTo(camera.position))*180/Math.PI;
     shot.userData.portrait=zoom;
     shot.aspect=camera.aspect;shot.position.copy(camera.position);
     shot.lookAt(aim);shot.quaternion.slerp(camera.quaternion,1-zoom);
     shot.fov=THREE.MathUtils.lerp(camera.fov,fov,zoom);
     shot.updateProjectionMatrix();shot.updateMatrixWorld(true);
     return shot;
   }
 };
}

