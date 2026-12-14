import {Studio,ACTORS,CLIPS} from './scene.js?rig=rain-1';
import {Take,FPS} from './take.js';
import {BoneView} from './bones.js';
import {scenery} from './ink.js';

const descriptions=[
  '肩先转，腕后扬。衣袖划过眉梢，顺势向外展开。',
  '两袖合于胸前，俯身稍停。起身时先抬眼，再松开双手。',
  '先循声转身，再抬手招呼。手腕轻摆两次，指尖随势收回。',
  '目光先至，掌心向上。轻收手指，等候对方回应。',
  '重心前移，展臂迎风。侧身掠过云海，再缓缓悬停。',
  '牵手向前，侧身回望。肩膀跟随视线转动，衣袂稍后落下。',
  '呼吸带动肩颈起伏，重心在两脚间缓缓移动。',
  '收臂负手，转头望向远处。衣袖在身后轻轻相叠。'
];
const $=id=>document.getElementById(id);
const query=new URLSearchParams(location.search);
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const lab=await new Studio($('picture')).init().catch(e=>{
   console.error(e);
   $('notice').textContent='载入未完成，请检查 WebGL 与本地资源。';
   $('retry').hidden=false;return null;
});
if(lab&&query.has('test')){
  lab.play(0,'sweep');lab.seek(2);lab.draw();window.lab=lab;
}else if(lab)run(lab);
function run(d){
 const guide=new BoneView(d),canvas=$('picture'),bar=$('seek');
 const camera={az:0,el:5,zoom:1,mode:'full'};
 const cache=new Map();
 const flow=$('flow');
 let series=query.has('once')?'once':query.has('series')||!query.has('clip')?'series':'repeat';
 flow.value=series;
 let actor=0,action=0,running=!reduced&&!query.has('paused'),speed=1;
 let spare,spareActor=-1,pending=null,scheduled=false;
 const save=(key,value)=>{
    if(cache.has(key))cache.delete(key);
    while(cache.size>=10)cache.delete(cache.keys().next().value);
    cache.set(key,value);
 };
 function queue(){
   if(scheduled||series!=='series'||document.hidden)return;
   scheduled=true;
   if(window.requestIdleCallback)window.requestIdleCallback(prepareNext,{timeout:130});
   else requestAnimationFrame(()=>setTimeout(prepareNext,0));
 }
 function prepareNext(){
   scheduled=false;
   if(series!=='series'||document.hidden)return;
   if(pending&&(pending.value.actor!==actor||cache.has(pending.key)))pending=null;
   const start=performance.now();
   if(!pending){
     for(let ahead=1;ahead<CLIPS.length;ahead++){
       const index=(action+ahead)%CLIPS.length,key=actor+'-'+index;
       if(cache.has(key))continue;
       if(spareActor!==actor){spare=d.recorder(actor);spareActor=actor;}
       spare.play(actor,CLIPS[index][0],false);
       const value=new Take(spare,true);
       pending={key,value,work:value.record()};break;
     }
   }
   if(!pending)return;
   do{
     if(pending.work.next().done){
        save(pending.key,pending.value);pending=null;break;
     }
   }while(performance.now()-start<2.5);
   queue();
 }
 function urlState(){
   const link=new URL(location.href);
   link.searchParams.set('actor',actor);
   link.searchParams.set('clip',CLIPS[action][0]);
   for(const key of ['series','once'])link.searchParams.delete(key);
   if(series!=='repeat')link.searchParams.set(series,'');
   history.replaceState(null,'',link);
 }
 flow.onchange=()=>{series=flow.value;urlState();queue();flow.blur()};
 document.addEventListener('visibilitychange',()=>{last=performance.now();queue()});
 let last=0,pos=0,take,dirty=true,from=null,transition=1;
 let menuTimer=0;
 const modal=$('output');
 let fileURL=null,job=null,resumeAfter=false;
 const release=()=>{
   if(fileURL) URL.revokeObjectURL(fileURL);
   fileURL=null;$('file').hidden=true;$('file').removeAttribute('href');
 };
 const mm=(v,p=2)=>Number(v).toFixed(p);
 function layout(){
    if(job)return;
    const box=$('stage').getBoundingClientRect(),px=Math.min(devicePixelRatio||1,2.25);
    d.resize(Math.max(1,Math.round(box.width)),Math.max(1,Math.round(box.height)),px);
    const l=$('land'),w=l.width=Math.round(l.offsetWidth*px),h=l.height=Math.round(l.offsetHeight*px);
    scenery(l.getContext('2d'),w,h,{cx:(box.x+box.width*.5)*px/w,cy:(box.y+box.height*.358)*px/h,r:box.height*.326*px/h});
    dirty=true;
 }
 // Keep the reach of the fingers in frame through the entire action.
 const fullZoom=()=>[.957,1,.971,1,.88,1,1,1][action];
 function defaultView(immediate=false){
   camera.az=[16,12,23,31,62,127,17,129][action];
   camera.el=action===4?8:3;
   camera.zoom=d.mode==='full'?fullZoom():1;
   if(immediate||reduced)Object.assign(d,camera);
   dirty=true;
 }
 function seek(time,stop=true){
   if(stop)play(false);
   transition=1;from=null;pos=clamp(time,0,take.duration);dirty=true;
 }
 function draw(){
   take.show(pos,from,transition);guide.update();
   d.headroom=action===0?.031:action===2?.013:0;d.draw();
   const f=Math.round(pos*FPS);
   bar.value=f;bar.style.setProperty('--fill',(100*f/take.n)+'%');
   bar.setAttribute('aria-valuetext',mm(pos)+' 秒，第 '+f+' 帧');
   $('t').textContent=mm(pos)+' s';$('end').textContent=mm(take.duration)+' s';
   dirty=false;
 }
 function play(on){
   running=on;if(on&&pos>=take.duration)seek(0,false);
   $('play').setAttribute('aria-label',on?'暂停':'播放');dirty=true;
 }
 function mode(m){
   camera.mode=d.mode=m;camera.zoom=1;$('stage').dataset.mode=m;
   if(m==='full')camera.zoom=fullZoom();
   if(action===5)camera.az=m==='face'?133:127;
   $('views').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===m)));
   dirty=true;
 }
 function select(i,j,initial=false){
   i=(i+ACTORS.length)%ACTORS.length;j=(j+CLIPS.length)%CLIPS.length;
   const [id,title]=CLIPS[j],name=ACTORS[i].name;
   const prev=take;
   from=prev&&i===actor&&running&&!reduced?prev.out.slice():null;
   transition=from?0:1;
   actor=i;action=j;
   const key=i+'-'+j;
   d.play(i,id,false);
   take=cache.has(key)?cache.get(key).bind(d):new Take(d);
   save(key,take);
   guide.bind();
   $('inspect').textContent=d.status[1]+' 根骨骼　'+d.status[2]+' 组随动';
   document.querySelectorAll('#roster button').forEach((b,k)=>b.setAttribute('aria-pressed',String(i===k)));
   document.querySelectorAll('#actions button').forEach((b,k)=>b.setAttribute('aria-pressed',String(j===k)));
   $('caption').textContent=descriptions[j];
   $('title').textContent=title;
   $('number').textContent='0'+(j+1)+' / 08';
   $('actor').textContent=name;
   $('choice').value=j;
   bar.max=take.n;
   pos=initial&&query.has('t')?clamp(Number(query.get('t'))||0,0,take.duration):running?0:[3,2.4,2.3,2.2,2.5,3.2,1.9,3.6][j];
   if(!prev||prev.actor!==actor||prev.id!==id)defaultView(!prev||prev.actor!==actor||!running);
   urlState();
   last=performance.now();draw();window.take=take;queue();
 }
 function jump(delta){
   select(actor,action+delta);
 }
 for(const [i,a] of ACTORS.entries()){
   const b=document.createElement('button');
   b.setAttribute('aria-label',a.name);b.title=a.name;
   const face=document.createElement('b');face.style.setProperty('--i',i/6*100+'%');
   b.append(face,a.name);b.onclick=()=>select(i,action);
   $('roster').append(b);
 }
 for(const [i,[id,name,sec]] of CLIPS.entries()){
   const b=document.createElement('button');
   b.innerHTML='<small>0'+(i+1)+'</small>'+name+'<time>'+mm(sec,sec*10%1?2:1)+'s</time>';
   b.onclick=()=>select(actor,i);$('actions').append(b);
   $('choice').add(new Option(name,String(i)));
 }
 $('choice').onchange=e=>select(actor,+e.target.value);
 $('views').onclick=e=>{if(e.target.dataset.mode)mode(e.target.dataset.mode);};
 $('rig').onclick=()=>{
   const on=guide.g.visible=!guide.g.visible;
   $('rig').setAttribute('aria-pressed',String(on));$('inspect').hidden=!on;dirty=true;
 };
 $('reset').onclick=()=>{mode('full');defaultView();};
 $('play').onclick=()=>play(!running);
 $('before').onclick=()=>jump(-1);
 $('after').onclick=()=>jump(1);
 $('speed').onchange=e=>{speed=+e.target.value;e.target.blur()};

 bar.oninput=e=>seek(+e.target.value/FPS);
 $('save').onclick=()=>{
   if(job)return;
   resumeAfter=running;
   $('selection').textContent=ACTORS[actor].name+'  ·  '+d.detail[1];
   $('message').textContent='';$('formats').hidden=false;release();modal.showModal();
 };
 const close=()=>{if(job)job.abort();else modal.close()};
 modal.oncancel=e=>{e.preventDefault();close()};
 $('dismiss').onclick=close;
 modal.onclose=()=>{release();last=performance.now();play(resumeAfter)};
 const buildFile=async sheet=>{
   const ctrl=job=new AbortController();
   const g=guide.g.visible,shadow=d.shadow.visible;
   const saved={mode:d.mode,zoom:d.zoom,az:d.az,el:d.el,headroom:d.headroom,offset:d.offset};
   const freeze=document.createElement('canvas');freeze.width=canvas.width;freeze.height=canvas.height;
   freeze.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
   freeze.getContext('2d').drawImage(canvas,0,0);$('stage').append(freeze);
   const msg=$('message');
   $('formats').hidden=true;msg.textContent='正在绘制…';
   try{
     const lib=await import('./sprite.js');
     if(sheet)guide.g.visible=false;
     const report=(i,n)=>{msg.textContent='正在绘制第 '+i+' / '+n+' 帧'};
     const out=sheet?await lib.downloadSheet(d,take,{report,signal:ctrl.signal}):await lib.still(d,take,pos);
     if(ctrl.signal.aborted)return;
     fileURL=URL.createObjectURL(out.blob);const link=$('file');
     link.href=fileURL;link.download=out.filename;link.hidden=false;
     msg.textContent=out.label+'　'+(out.blob.size/1048576).toFixed(1)+' MB';
     link.focus();
   }catch(e){
     if(!ctrl.signal.aborted){console.error(e);msg.textContent='导出未完成。可以重试或改存当前帧。';$('formats').hidden=false}
   }finally{
     Object.assign(d,saved);guide.g.visible=g;d.shadow.visible=shadow;
     job=null;freeze.remove();layout();draw();
     if(ctrl.signal.aborted)modal.close();
   }
 };
 $('still').onclick=()=>buildFile(false);$('sheet').onclick=()=>buildFile(true);
 const pointers=new Map();
 const zoom=z=>{camera.zoom=clamp(z,.55,2.9);dirty=true;};
 canvas.onpointerdown=e=>{pointers.set(e.pointerId,[e.clientX,e.clientY]);canvas.setPointerCapture(e.pointerId)};
 canvas.onpointermove=e=>{
   const prev=pointers.get(e.pointerId);if(!prev)return;
   const x=e.clientX,y=e.clientY;
   if(pointers.size>1){
      const q=[...pointers].find(([id])=>id!==e.pointerId)[1];
      zoom(camera.zoom*Math.hypot(x-q[0],y-q[1])/Math.max(1,Math.hypot(prev[0]-q[0],prev[1]-q[1])));
   }else{
      camera.az-=(x-prev[0])*.386;camera.el=clamp(camera.el+(y-prev[1])*.25,-53,65);dirty=true;
   }
   pointers.set(e.pointerId,[x,y]);
 };
 canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>pointers.delete(e.pointerId);
 canvas.addEventListener('wheel',e=>{e.preventDefault();zoom(camera.zoom*Math.exp(-e.deltaY*.00145));},{passive:false});
 addEventListener('keydown',e=>{
   if(modal.open||e.altKey||e.metaKey||e.ctrlKey||e.target.tagName==='SELECT')return;
   const key=e.code;
   if(key==='Space'&&e.target.tagName==='BUTTON'&&e.target.matches(':focus-visible'))return;
   const actions={Space:()=>play(!running),ArrowLeft:()=>seek((Math.round(pos*FPS)-1)/FPS),ArrowRight:()=>seek((Math.round(pos*FPS)+1)/FPS),
     ArrowUp:()=>jump(-1),ArrowDown:()=>jump(1),KeyB:()=>$('rig').click(),KeyR:()=>$('reset').click(),Home:()=>seek(0),End:()=>seek(take.duration)};
   if(Object.hasOwn(actions,key)){e.preventDefault();actions[key]();}
 });
 function frame(now){
   const dt=clamp((now-last)*.001,0,.08);last=now;
   if(!document.hidden&&!modal.open){
     if(running){
       pos+=dt*speed;
       if(pos>=take.duration){
         if(series==='series'){
           const remainder=pos-take.duration;
           jump(1);
           pos=remainder;
         }else if(series==='repeat')pos%=take.duration;
         else{pos=take.duration;play(false);}
       }
       if(transition<1)transition=clamp(transition+dt/.48,0,1);
       if(transition===1)from=null;
       dirty=true;
     }else if(from){transition=1;from=null;dirty=true;}
     for (const k of ['az','el','zoom']){
       let delta=camera[k]-d[k];
       if(k==='az')delta-=Math.round(delta/360)*360;
       if(Math.abs(delta)>.0001){
          const ease=delta*(1-Math.exp(-dt*(pointers.size?24:10)));
          const max=k==='az'&&!pointers.size?dt*138:Infinity;
          d[k]+=reduced?delta:clamp(ease,-max,max);dirty=true;
       }
     }
     if(dirty)draw();
   }
   requestAnimationFrame(frame);
 }
 $('chrome').hidden=false;layout();
 mode(['face','torso'].includes(query.get('mode'))?query.get('mode'):'full');
 select(clamp(Math.floor(+query.get('actor'))||0,0,ACTORS.length-1),Math.max(0,CLIPS.findIndex(c=>c[0]===query.get('clip'))),true);
 if(query.has('rig'))$('rig').click();
 play(running);$('splash').hidden=true;
 new ResizeObserver(()=>{clearTimeout(menuTimer);menuTimer=setTimeout(layout,66);}).observe(document.body);
 window.lab=d;requestAnimationFrame(frame);
}
