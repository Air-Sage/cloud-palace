// Output and effects have independent budgets. Raising pixel density should
// not multiply the cost of every cloud sample and reflection by the same factor.
const labels = {auto:'自动',fast:'流畅',hd:'高清',ultra:'极清'};
const modes = Object.keys(labels);
const storage = 'yunque.graphics.v1';
const $ = id => document.getElementById(id);
function savedMode() { try { return localStorage.getItem(storage); } catch { return null; } }

export function budget(mode, level, w, h, dpr, mobile, maxSide) {
  const q = mode === 'auto' ? level : 0;
  const fast = mode==='fast', high = mode==='hd', ultra = mode==='ultra';
  const pixels = w*h;
  // On a 1x screen high modes supersample fine railings. High-DPI devices
  // use native pixels up to a total area limit, including short portrait screens.
  const area = mobile ?
    (fast ? 1.05 : ultra ? 3.7 : high ? 2.85 : 2.15) :
    (fast ? 1.85 : ultra ? 8.30 : high ? 6.1 : 4.20);
  let ratio = fast ? Math.min(dpr, mobile ? 1.5 : 1.0) :
    Math.max(dpr,ultra ? 1.65 : high ? 1.25 : 1);
  ratio = Math.min(ratio,Math.sqrt(area*1e6/pixels),maxSide/w,maxSide/h);
  ratio *= [1,1,.88,.74,.62][q];
  const cloudArea = mobile ? (ultra ? .92 : high ? .63 : fast ? .20 : .40)
                           : (ultra ? 2.15 : high ? 1.48 : fast ? .31 : .80);
  const cloud = Math.min(ultra ? .78 : high ? .70 : fast ? .42 : .56,
    Math.sqrt(cloudArea*1e6/pixels)/ratio) * [1,.8,.78,.73,.7][q];
  const mirror = Math.min(ultra ? .82 : high ? .72 : fast ? .42 : .60,
    Math.sqrt((mobile ? .60 : ultra ? 2.6 : 1.4)*1e6/pixels)/ratio) * (q ? .75 : 1);
  return {
    ratio,cloud,mirror,
    aa: fast || q>=3 ? 0 : (q >= 1 || mobile ? 2 : 4),
    shadow: mobile ? (fast ? 2048 : ultra ? 4096 : 3072) :
      (fast ? 3072 : ultra ? 8192 : high ? 6144 : 5120),
    detail: (ultra ? 1.16 : fast ? .72 : 1) * [1,.93,.88,.8,.7][q],
    rays: !fast && q<2, sharp: fast ? .25 : ultra ? .40 : .46
  };
}

// Update at long intervals, not every frame. Ignore shader compilation, page
// visibility changes and isolated hitches. Step down faster than we step up.
export class AutoBudget {
  constructor(){this.reset();}
  reset(){ this.level=0; this.backoff=0; this.clear(); }
  clear(grace=1.15){ this.grace=grace; this.hitches=0; this.good=this.bad=this.frames=this.elapsed=this.worst=0; }
  feed(dt) {
    if (!(dt>0) || !Number.isFinite(dt)) return false;
    // Ignore an isolated shader compilation. Repeated long foreground frames
    // count: otherwise a machine below 4 fps never starts to shed load.
    if(dt>.25) {
      if(++this.hitches<3)return false;
      if(this.level===4)return false;
      this.level=Math.min(4,this.level+2);this.clear(.45);return true;
    }
    this.hitches=0;
    if (this.grace>0) {this.grace-=dt; return false;}
    this.frames++; this.elapsed+=dt; this.worst=Math.max(this.worst,dt);
    if(this.elapsed<.8)return false;
    // Drop one outlier per sample. A new emote can stall for one frame
    // while a shader is compiled, but that should not soften the world.
    const ms=1000*(this.elapsed-this.worst)/Math.max(1,this.frames-1);
    this.good=ms<17.9 ? this.good+this.elapsed : 0;
    this.bad=ms>21.3 ? this.bad+this.elapsed : 0;
    this.frames=this.elapsed=this.worst=0;
    if((ms>32 || this.bad>=2.3) && this.level<4) {
      this.level=Math.min(4,this.level+(ms>32 && this.level<2?2:1));
      this.clear(.45);return true;
    }
    if(this.good>=9+this.backoff && this.level>0) {
      this.level--; this.backoff=Math.min(45,this.backoff+7); this.clear();return true;
    }
    return false;
  }
}

export class Graphics {
  constructor(renderer, camera, mobile) {
    Object.assign(this,{renderer,camera,mobile});
    const gl=renderer.getContext();
    this.limit = Math.min(renderer.capabilities.maxTextureSize,gl.getParameter(gl.MAX_RENDERBUFFER_SIZE));
    const q=new URLSearchParams(location.search);
    const mode=q.get('quality') || savedMode();
    this.mode = modes.includes(mode) ? mode : 'auto';
    this.auto = new AutoBudget();
    this.monitor = q.has('stats'); this.frames = this.elapsed = this.fps = 0;
    this.buttons = modes.map(key=>{
      const b=document.createElement('button'); b.type='button';b.textContent=labels[key];
      b.addEventListener('click',()=>this.set(key));
      $('qualityOptions').append(b);return b;
    });
    $('qualityCycle').addEventListener('click',()=>this.cycle());
    $('meter').addEventListener('click',()=>this.toggleMonitor());
    this.apply();
  }
  attach(world,post,sun) {
    Object.assign(this,{world,post,sun});
    this.apply();
  }
  set(mode) {
    if (!modes.includes(mode))return;
    this.mode=mode; this.auto.reset();
    try { localStorage.setItem(storage,mode); } catch {}
    this.apply();
  }
  cycle(){ this.set(modes[(modes.indexOf(this.mode)+1)%modes.length]); }
  toggleMonitor(){ this.monitor=!this.monitor; this.readout(); }
  apply() {
    const {renderer:r,camera,world,post,sun}=this;
    const w=Math.max(1,window.innerWidth), h=Math.max(1,window.innerHeight);
    this.plan=budget(this.mode,this.auto.level,w,h,window.devicePixelRatio||1,this.mobile,this.limit);
    const b=this.plan;
    document.documentElement.classList.toggle('lightHud',this.mobile || b.aa===0);
    this.buttons.forEach((button,i)=>button.setAttribute('aria-pressed',String(this.mode===modes[i])));
    $('qualityName').textContent=labels[this.mode];
    if (!post) {
      $('resolution').textContent=Math.floor(w*b.ratio)+' × '+Math.floor(h*b.ratio);
      return;
    }
    if(r.getPixelRatio()!==b.ratio || r.domElement.width!==Math.floor(w*b.ratio) || r.domElement.height!==Math.floor(h*b.ratio))
      r.setDrawingBufferSize(w,h,b.ratio);
    camera.aspect=w/h;camera.updateProjectionMatrix();
    const side=Math.min(this.limit,b.shadow);
    if(sun.shadow.mapSize.x!==side) {
      sun.shadow.map?.dispose();sun.shadow.map=null;
      sun.shadow.mapSize.set(side,side);
      sun.shadow.needsUpdate=r.shadowMap.needsUpdate=true;
    }
    world.scenery.detail=b.detail;
    if(world.mist)world.mist.on=this.mode!=='fast'&&(this.mode!=='auto'||this.auto.level<3);
    world.mirror.scale=b.mirror;
    world.patch.set(this.mode==='fast'||this.mode==='auto'&&(this.auto.level>1||this.mobile)?0:
      Math.min(this.limit,this.mode==='ultra'?2560:this.mode==='hd'?2048:1536));
    post.occlusion=this.mode==='fast'||this.mode==='auto'&&this.auto.level>=2 ? 0 :
      (this.mobile?.57:1)*(this.mode==='ultra'?2150000:this.mode==='hd'?1470000:664000);
    post.cloudScale=b.cloud;post.samples=Math.min(r.capabilities.maxSamples,b.aa);
    post.rays=b.rays ? .044 : 0;
    post.mOut.uniforms.uSharp.value=b.sharp;
    post.mOut.uniforms.uEdgeBlend.value=post.samples===0 ? 1 : 0;
    post.resize();
    $('resolution').textContent=r.domElement.width+' × '+r.domElement.height;
    this.readout();
  }
  readout() {
    const c=this.renderer.domElement;
    $('meterText').textContent=this.monitor ? (this.fps||'—')+' FPS · '+c.width+' × '+c.height : '帧率';
    $('meter').setAttribute('aria-pressed',String(this.monitor));
  }
  tick(dt) {
    if(!(dt>0) || !Number.isFinite(dt))return;
    this.frames++;this.elapsed+=Math.min(dt,1);
    if (this.elapsed>.6) {
      this.fps=Math.round(this.frames/this.elapsed);
      this.frames=this.elapsed=0;
      if (this.monitor) this.readout();
    }
    if (this.mode==='auto' && this.auto.feed(dt)) this.apply();
  }
}
