// Local performance player. It can be used without recording a movie
// and addresses the same floating frame, regardless of the camera.
const views=['eye','side','grip','back','face','under'];
const labels=['第一人称','双人侧面','手背','掌心','回眸','指腹'];
const marks=[[0,'回身'],[29,'抬手'],[35,'相触'],[51,'握紧'],[74,'起飞'],[451,'回眸'],[630,'穿瀑'],[780,'入云']];
const pad=n=>String(n).padStart(3,'0');
export function deck(api,params){
 const d=document;
 const el=s=>d.querySelector(s);
 d.title='云阙行 · 凌云 | 双人实时演出';
 el('#start h1').textContent='凌云';
 el('#start .seal').textContent='云阙行';
 el('#start .sub').textContent='青霓 · 与君入云';
 el('#start .keys').style.display='none';
 el('#start .ainote').textContent='804 帧　·　六个实时机位　·　26.8 秒';
 el('#start .fine').textContent='空格播放或暂停，左右键逐帧查看，数字键 1–6 切换机位';
 el('#start .entrance a').textContent='自由飞行 ↗';
 el('#start .entrance a').setAttribute('href','./');
 const bar=d.createElement('div');
 bar.className='ly-controls';
 bar.hidden=true;
 bar.innerHTML=`
  <style>
   body.ly-play {color-scheme:dark;touch-action:manipulation}
   .ly-controls,.ly-controls * {box-sizing:border-box}
   .ly-controls{position:fixed;left:max(10px,50% - 435px);bottom:max(14px,env(safe-area-inset-bottom));z-index:100;pointer-events:auto;width:min(calc(100% - 20px),870px);background:linear-gradient(140deg,#101517eb,#101519d9);border-radius:17px;border:1px solid #f6e0bf40;box-shadow:0 10px 34px #0004;padding:12px 16px;color:#fff6e6;transition:opacity .19s;font:13px -apple-system,system-ui,sans-serif;letter-spacing:0;backdrop-filter:blur(14px)}
   .ly-controls.off{opacity:0;pointer-events:none}
   .ly-controls [hidden]{display:none!important}
   .ly-controls .ly-row{display:flex;align-items:center;gap:5px;flex-wrap:wrap}
   .ly-controls .ly-views{display:flex;gap:2px}
   .ly-controls button,.ly-controls select{font:inherit;background:none;border:0;color:#eae4d6;min-height:32px;line-height:1;padding:5px 9px;letter-spacing:.03em;border-radius:9px;cursor:pointer;touch-action:manipulation;outline-offset:2px}
   .ly-controls option{background:#14201e}
   .ly-controls button:hover{background:#ffffff16}
   .ly-controls [aria-pressed=true]{background:#d3dfdd24;color:#c2f1e4}
   .ly-controls .ly-roll{background:#dfc498;color:#202329;font-weight:600;min-width:51px}
   .ly-controls .ly-roll:hover{background:#f9dfb2}
   .ly-controls output{font:12px ui-monospace,Menlo,monospace;min-width:71px;color:#f8e0b6;letter-spacing:.01em}
   .ly-controls input{width:100%;margin:0;cursor:ew-resize;accent-color:#e7c491;height:23px}
   .ly-controls .ly-markers{display:flex;align-items:center;gap:3px;color:#9fa7a5}
   .ly-controls .ly-markers button{font-size:12px;min-height:26px;padding:4px 7px;color:#c3cccc}
   .ly-controls .ly-markers button.sel{color:#f3d198;background:#e1be8915}
   .ly-controls .ly-markers b {font:10px ui-monospace,Menlo,monospace;opacity:.71}
   .ly-controls .ly-grow{flex:1}
   .ly-controls .ly-key{text-align:right;font-size:11px;padding-right:6px}
   @media(max-width:840px){.ly-controls .ly-key,.ly-controls .ly-grow{display:none}.ly-controls .ly-row,.ly-controls .ly-views,.ly-controls .ly-markers{justify-content:space-between}.ly-controls{font-size:12px;padding:8px}.ly-controls button,.ly-controls select{padding:5px 7px}}
   @media(max-width:649px){.ly-controls .ly-views{width:100%;order:-1}.ly-controls .ly-views button{flex:auto}.ly-controls .ly-markers b{display:none}.ly-controls .ly-markers button{font-size:11px;padding:5px 2px}.ly-controls output{min-width:55px}}
   @media(max-height:530px){.ly-controls .ly-markers{display:none}.ly-controls input{margin-bottom:-6px}}
  </style>
  <div class="ly-row">
    <button class="ly-roll" title="空格">暂停</button>
    <button data-by="-1" aria-label="上一帧">◀</button><button data-by="1" aria-label="下一帧">▶</button>
    <output></output>
    <select aria-label="播放速度">${[.1,.25,.5,.75,1].map(n=>'<option value="'+n+'" '+(n===1?'selected':'')+'>'+n+'×</option>').join('')}</select>
    <span class="ly-grow"></span>
    <div class="ly-views">${labels.map((n,i)=>'<button data-angle="'+views[i]+'" title="'+(i+1)+'">'+n+'</button>').join('')}</div>
    <span class="ly-grow"></span><button class="ly-hide" title="隐藏控件，轻触画面恢复">收起</button>
  </div>
  <input type="range" min="0" max="803" step="1" aria-label="原片帧号">
  <div class="ly-markers">${marks.map(([i,n])=>'<button data-to="'+i+'">'+n+' <b>'+pad(i)+'</b></button>').join('')}<span class="ly-grow"></span><span class="ly-key">左右键逐帧　·　H 隐藏</span></div>`;
 d.body.append(bar);
 const b=s=>bar.querySelector(s),buttons=[...bar.querySelectorAll('[data-angle]')],ticks=[...bar.querySelectorAll('[data-to]')];
 const play=b('.ly-roll'),out=b('output'),scrub=b('input');
 let timer=null,prev=-1,lastV='',status=null,active=false;
 function hide(){clearTimeout(timer);bar.classList.add('off')}
 function wake(){
    clearTimeout(timer);bar.classList.remove('off');
    if(api.playing)timer=setTimeout(hide,2020);
 }
 function paint(){
    if(!active)return;
    const f=Math.floor(api.frame+1e-5);
    if(f!==prev){
      prev=f;out.value='F'+pad(f)+' / 803';scrub.value=f;
      ticks.forEach((o,j)=>o.classList.toggle('sel',f>=+o.dataset.to&&(!ticks[j+1]||f<+ticks[j+1].dataset.to)));
    }
    if(status!==api.playing){
      status=api.playing;play.textContent=status?'暂停':api.frame>=803?'重播':'播放';wake();
    }else if(!status)play.textContent=api.frame>=803?'重播':'播放';
    if(lastV!==api.view){
      lastV=api.view;buttons.forEach(x=>x.setAttribute('aria-pressed',x.dataset.angle===api.view?'true':'false'));
    }
 }
 function jump(f){api.playing=false;api.seek(Math.round(f));wake()}
 function by(delta){jump(Math.floor(api.frame+1e-5)+delta)}
 function toggle(){if(!api.playing&&api.frame>=803)api.seek(0);api.playing=!api.playing;paint()}
 function angle(v){api.seek(api.frame,v);wake()}
 play.onclick=toggle;
 buttons.forEach(x=>x.onclick=()=>angle(x.dataset.angle));
 ticks.forEach(x=>x.onclick=()=>jump(+x.dataset.to));
 bar.querySelectorAll('[data-by]').forEach(x=>x.onclick=()=>by(+x.dataset.by));
 scrub.oninput=()=>jump(+scrub.value);
 b('select').onchange=e=>{api.rate=+e.target.value;e.target.blur();wake()};
 b('.ly-hide').onclick=e=>{e.currentTarget.blur();hide()};
 window.addEventListener('keydown',e=>{
   if(!active||e.altKey||e.ctrlKey||e.metaKey||e.target.tagName==='SELECT')return;
   const k=e.code;
   if(k==='Space'||k==='KeyK'){if(!e.repeat)toggle()}
   else if(k==='ArrowRight'||k==='ArrowLeft')by((k==='ArrowRight'?1:-1)*(e.shiftKey?10:1));
   else if(k==='Home'||k==='End')jump(k==='Home'?0:803);
   else if(/^Digit[1-6]$/.test(k))angle(views[+k.slice(-1)-1]);
   else if(k==='KeyH')bar.classList.contains('off')?wake():hide();
   else return;
   e.preventDefault();e.stopImmediatePropagation()
 },true);
 window.addEventListener('pointermove',e=>{if(active&&e.pointerType==='mouse')wake()},{passive:true});
 window.addEventListener('pointerdown',e=>{if(active&&e.target!==b('.ly-hide'))wake()},{passive:true});
 bar.addEventListener('focusin',wake);
 window.addEventListener('resize',()=>{if(active&&!api.playing)requestAnimationFrame(()=>api.seek(api.frame))});
 const initial=Number(params.get('f')),v=params.get('cam');
 return {paint,begin(){
     active=true;d.body.classList.add('ly-play');bar.hidden=false;
     if(params.has('f'))api.playing=false;
     api.seek(Number.isFinite(initial)?initial:0,views.includes(v)?v:undefined);
     paint()
 }};
}

