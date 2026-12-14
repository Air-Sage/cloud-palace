// Rehearsal view of the live, retargeted pair. Never plays a film texture.
import * as THREE from 'three';
export function preview({G,n,go,now}){
 const {cast,camera,VIEW,api,P,player}=G, sceneCam=camera.clone(false);
 const $=s=>document.querySelector(s),opt=new URLSearchParams(location.search);
 let rear=opt.has('tp'),t=0,started=false,hold=false,wait=0,preroll=0;
 const yaw=1.13,forward=new THREE.Vector3(-Math.sin(yaw),0,-Math.cos(yaw)),side=new THREE.Vector3(Math.cos(yaw),0,-Math.sin(yaw));
 const start=new THREE.Vector3(4710,1340,-1340);
 sceneCam.userData.portrait=.26;sceneCam.userData.focus=[7.5,24];
 G.scene.environmentIntensity=1.32;G.post.mOut.uniforms.uExposure.value=1.24;
 const silk=new THREE.DirectionalLight(0xffebe6,1.54);
 silk.position.copy(forward).multiplyScalar(-5).addScaledVector(side,4);silk.position.y=3;
 G.scene.add(silk);
 function glide(s){
   P.pos.copy(start).addScaledVector(forward,31*s)
      .addScaledVector(side,-11*s+1.42*Math.sin(s*1.75));
   P.pos.y+=.44*Math.sin(s*1.51);
 }
 const playerEye=new THREE.Vector3(),target=new THREE.Vector3();
 const bar=document.createElement('div'),style=document.createElement('style');
 document.title='引手 · 青霓 | 云阙行';
 $('#start h1').textContent='引手';$('#start .seal').textContent='云阙行';
 $('#start .sub').textContent='青霓回眸　·　双视角动作试演';
 $('#start .keys').innerHTML='<b>V</b><span>切换行客视角与双人跟拍</span><b>空格</b><span>停在当前姿势或继续</span><b>R</b><span>重播六秒动作</span>';
 $('#start .fine').textContent='本地实时演算　·　双视角视频动作参考';
 go.textContent=rear?'观看双人跟拍':'以行客视角观看';
 style.textContent='#hud{display:none!important} #start{transition:opacity .3s} #yinbar{position:fixed;bottom:max(env(safe-area-inset-bottom),2.5vh);left:50%;transform:translateX(-50%);padding:5px;display:flex;gap:4px;align-items:center;background:#112332ac;border:1px solid #fff3;border-radius:30px;backdrop-filter:blur(10px);z-index:13;white-space:nowrap} #yinbar[hidden]{display:none} #yinbar button,#yinbar a{background:none;padding:8px clamp(5px,1vw,16px);font:clamp(12px,1.25vw,16px) serif;color:#fffbec;text-decoration:none;border:none;cursor:pointer;border-radius:30px}#yinbar [aria-pressed=true],#yinbar button:hover,#yinbar a:hover{background:#fffaea;color:#263444}';
 document.head.append(style);
 bar.id='yinbar';bar.hidden=true;bar.innerHTML='<button>第一人称</button><button>双人跟拍</button><button>暂停</button><button>重播</button><a href="./?p2">自由飞行</a>';document.body.append(bar);
 const [fp,tp,pause,replay]=bar.querySelectorAll('button');
 function labels(){
  fp.setAttribute('aria-pressed',!rear);tp.setAttribute('aria-pressed',rear);
  pause.textContent=hold?'继续':'暂停';
 }
 function stage(reset=true){
  const old=t;t=reset?0:old;wait=0;if(reset)hold=false;
  started=true;
  bar.hidden=opt.has('clean');labels();
  VIEW.tp=rear;VIEW.b=+rear;VIEW.rate=0;
  cast.tp=rear;cast.viewMix=+rear;cast.playback={time:t};
  preroll=-74/60;api.tp(...start.toArray(),yaw,0);glide(t+preroll);camera.position.copy(P.pos);camera.rotation.set(0,yaw,0);
  const f=n.fig;
  f.pos.copy(P.pos).addScaledVector(forward,2.7).addScaledVector(side,.52);f.pos.y-=.94;
  n.vel.setScalar(0);f.heading=Math.PI+yaw+.68;f.lean=.16;f.greet=0;
  player.fig.heading=Math.PI+yaw;
  cast.take(n,P,now());
  // Pre-roll the IK, hair springs and camera before the first draw.
  review.warming=true;
  try{api.step(74)}finally{review.warming=false}
 }
 function swap(mode){
   if(mode===rear)return;rear=mode;stage(false);
   if(hold)api.step(1);
 }
 fp.onclick=()=>swap(false);tp.onclick=()=>swap(true);
 replay.onclick=()=>stage();pause.onclick=()=>{hold=!hold;labels()};
 window.addEventListener('keydown',e=>{
   if(!started||e.repeat||e.ctrlKey||e.metaKey||e.altKey)return;
   if(e.code==='KeyV')swap(!rear);
   else if(e.code==='Space')pause.onclick();
   else if(e.code==='KeyR')stage();
   else return;
   e.preventDefault();e.stopImmediatePropagation();
 },true);
 const review={warming:false,start:()=>stage(),get time(){return t},input(){return null},
  get frozen(){return started&&hold&&!review.warming},
  tick(dt){
    if(!started)return;
    if(!review.warming&&!hold){
      if(t>=6){wait+=dt;if(wait>.9)stage()}
      else t=Math.min(6,t+dt);
    }
    cast.playback.time=t;
    if(review.warming)preroll+=dt;
    glide(t+(review.warming?preroll:0));
    const f=n.fig;
    player.fig.look=target.copy(f.pos).add(new THREE.Vector3(0,1.36,0));
    target.lerp(cast.clasp,.57*(1-(n.fig.performance?.lift||0))*(1-(n.fig.performance?.turn||0)));
    player.fig.lookSide=-1; player.fig.lookW=rear?.80:0;
    player.fig.turnToCompanion=rear?-.35:0;
  },
  camera(){
    if(!started)return camera;
    const a=sceneCam.aspect=camera.aspect;
    sceneCam.position.copy(P.pos);sceneCam.quaternion.copy(camera.quaternion);
    if(!rear){
      sceneCam.fov=44+Math.max(0,1.38-a)*18;
    }else{
      playerEye.copy(player.fig.pos).lerp(n.fig.pos,.51);
      playerEye.y=P.pos.y-.42;
      sceneCam.position.copy(playerEye).addScaledVector(forward,-4.65).addScaledVector(side,1.85);sceneCam.position.y+=.23;
      sceneCam.lookAt(playerEye);
      sceneCam.fov=25.5+Math.max(0,1.72-a)*27;
    }
    sceneCam.updateProjectionMatrix();sceneCam.updateMatrixWorld(true);
    return sceneCam;
  }
 };
 return review;
}
