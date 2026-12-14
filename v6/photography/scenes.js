'use strict';
const views=[
 ['trial4','初见天门','把分界线移到崖边，比较松针、山石裂隙和天阶入云的层次。'],
 ['gateRise','南天门','观察近处御道的浮雕和每个门洞里逐渐变暗的券石。'],
 ['hallDusk','凌霄宝殿','檐下的彩画、格扇、铺首和屋脊分别受光，地面的石缝还保留着阴影。'],
 ['overview','天宫俯瞰','远山随距离隐入天光，四道瀑布落入云中。'],
 ['bridgeBeam','广寒长桥','日光擦过桥腹，沿拱券石缝一直向远处延伸。'],
 ['plateau','广寒宫','望向山门两侧的花树和山松，再看台阶旁的灯座。'],
 ['water','瑶池','看荷叶背光的一面，也看亭台的倒影怎样被水波切碎。'],
 ['silkWest','西廊','天光从左侧照进柱间，走廊深处由石面和朱漆反光照亮。'],
 ['pendant','一盏纱灯','比较灯骨、烛色、垂穗和透过绢面的花纹。'],
 ['lakeInside','回廊深处','看沿柱列延伸的阴影、柱础与顶棚的层次。'],
 ['disk','璧月门','青玉璧面刻有谷纹，上方的金饰与圆璧分开受光。'],
 ['pine','崖上松','贴近崖顶，比较树皮、坡面植被和远处雾里的山门。']
];
const $=id=>document.getElementById(id),panel=$('pair'),slider=$('compare');
const pad=i=>String(i+1).padStart(2,'0');
let ix=0,token=0;
function split(val){
  slider.value=val;
  const n=Number(slider.value);
  panel.style.setProperty('--split',n+'%');
  panel.classList.toggle('solo',n===0||n===100);
  $('old').style.opacity=n<12?0:1;
  $('current').style.opacity=n>88?0:1;
  slider.setAttribute('aria-valuetext','左侧原版 '+n+'%，右侧新版 '+(100-n)+'%');
  for(const el of $('modes').children) {
    const active=+el.dataset.value===50?(n>0&&n<100):+el.dataset.value===n;
    el.classList.toggle('show',active);
    el.setAttribute('aria-pressed',String(active));
  }
}
slider.addEventListener('input',()=>split(slider.value));
for(const el of $('modes').children)el.onclick=()=>split(el.dataset.value);
function updateHash(id){
  try{history.replaceState(null,'','#'+id)}catch{}
}
async function choose(i){
  ix=(i+views.length)%views.length;
  const [key,name,note]=views[ix], now=++token;
  panel.classList.add('loading');
  panel.setAttribute('aria-busy','true');
  const pair=['a','b'].map(x=>{const img=new Image();img.src='./shots/'+key+'-'+x+'.jpg';return img});
  try{
    await Promise.all(pair.map(p=>p.decode()));
    if(now!==token)return;
    const [a,b]=pair;
    $('past').src=a.src;$('fresh').src=b.src;
    $('original').href=a.src;$('latest').href=b.src;
    $('title').textContent=name;$('note').textContent=note;
    $('count').textContent=pad(ix)+' / '+views.length;
    $('past').alt=name+' 原版';$('fresh').alt=name+' 新版';
    Array.from($('list').children).forEach((btn,k)=>btn.setAttribute('aria-current',String(ix===k)));
    updateHash(key);
  }catch(e){$('note').textContent='无法读取这组画面，请完整解压后重新打开。'}
  finally{if(now===token){panel.classList.remove('loading');panel.setAttribute('aria-busy','false');}}
}
views.forEach(([key,name],i)=>{
  const button=document.createElement('button'),image=new Image();
  image.src='./shots/'+key+'-thumb.jpg'; image.alt='';
  button.append(image,name);
  button.onclick=()=>choose(i); $('list').appendChild(button);
});
$('prev').onclick=()=>choose(ix-1);$('next').onclick=()=>choose(ix+1);
document.addEventListener('keydown',e=>{
  if(e.altKey||e.ctrlKey||e.metaKey||e.target===slider)return;
  if(e.code==='ArrowLeft')choose(ix-1);
  if(e.code==='ArrowRight')choose(ix+1);
});
if(!document.fullscreenEnabled) $('full').hidden=true;
$('full').onclick=()=>panel.requestFullscreen().then(()=>slider.focus()).catch(()=>{});
panel.ondblclick=()=>{if(document.fullscreenElement)document.exitFullscreen();else split(50)};
function fromHash(){choose(Math.max(0,views.findIndex(v=>v[0]===location.hash.slice(1))))}
split(32);fromHash();window.addEventListener('hashchange',fromHash);
