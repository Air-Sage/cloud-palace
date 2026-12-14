// Qingni's close-up performance. The face and pivots are built in models/qingni-rain/build.py.
import * as THREE from 'three';
import { detailFunctions, detailSurface, detailLight, oralDetail } from './qingni-finish.js';
import { comb, fineLocks, filamentSurface, filamentLight } from './qingni-locks.js';
const sat = x => Math.max(0, Math.min(1, x));
const smooth = (x, a, b) => { const u = sat((x-a)/(b-a)); return u*u*(3-2*u); };
const approach = (a,b,dt,k) => a + (b-a)*(1-Math.exp(-dt*k));
const phonetics = {
 '初来天阙？随风而行便是。':'chu lai tian que / sui feng er xing bian shi',
 '我名青霓，在此候迎往来的云客。':'wo ming qing ni / zai ci hou ying wang lai de yun ke',
 '握紧了，我带你去看凌霄殿的飞瀑。':'wo jin le / wo dai ni qu kan ling xiao dian de fei pu',
 '风从袖底过，不必怕高。':'feng cong xiu di guo / bu bi pa gao',
 '后会有期。':'hou hui you qi',
 '云上再见。':'yun shang zai jian',
 '下回路过，记得唤我。':'xia hui lu guo / ji de huan wo',
 '去罢，风会送你。':'qu ba / feng hui song ni',
 '随我来——从这里走，八景都看得到。':'sui wo lai / cong zhe li zou / ba jing dou kan de dao',
 '好，就停在这里。':'hao / jiu ting zai zhe li',
 '八景看遍了。还想去哪里，你来引路。':'ba jing kan bian le / hai xiang qu na li / ni lai yin lu',
 '天阶。千级白玉阶，自云海直上。':'tian jie / qian ji bai yu jie / zi yun hai zhi shang',
 '天门。五孔朱门，门后便是凌霄。':'tian men / wu kong zhu men / men hou bian shi ling xiao',
 '凌霄殿。重檐黛瓦，三层玉陛，飞瀑自台缘泻入云海。':'ling xiao dian / chong yan dai wa / san ceng yu bi / fei pu zi tai yuan xie ru yun hai',
 '瑶池环廊。百柱环一镜，天光云影共徘徊。':'yao chi huan lang / bai zhu huan yi jing / tian guang yun ying gong pai huai',
 '璧月门。青玉为璧，穿孔可见月。':'bi yue men / qing yu wei bi / chuan kong ke jian yue',
 '浮岚群岛。悬岛无根，塔影松风。':'fu lan qun dao / xuan dao wu gen / ta ying song feng',
 '广寒长桥。一线白虹，直抵月下。':'guang han chang qiao / yi xian bai hong / zhi di yue xia',
 '广寒宫。月轮之下，清辉满殿。':'guang han gong / yue lun zhi xia / qing hui man dian'
};
// Each word is a syllable. Fit duration priors to valleys in this take, allowing extra time
// for a cadence. Playback uses the buffer clock, so motion doesn't drift at a low frame rate.
export function analyse(buf, text) {
 const signal = buf.getChannelData(0), step = Math.round(buf.sampleRate*.01);
 const energy = [];
 for (let i=0; i<signal.length; i+=step) {
   let e=0; for(let j=i;j<Math.min(i+step,signal.length);j++) e+=signal[j]*signal[j];
   energy.push(Math.sqrt(e/step));
 }
 const ref = energy.slice().sort((a,b)=>b-a)[Math.floor(energy.length*.08)] || 1;
 const env = energy.map((x,i)=>sat(((energy[i-1]||0)+2*x+(energy[i+1]||0))/(4*ref)));
 const words = [], pause = new Set();
 for (const w of (phonetics[text]||'a').split(' ')) {
   if(w==='/') pause.add(words.length-1); else words.push(w);
 }
 const start=Math.max(0,env.findIndex(x=>x>.07)-3);
 const end=Math.min(env.length,env.findLastIndex(x=>x>.09)+4);
 const N=words.length, dur=(end-start)/(N+.48*pause.size);
 let cost=new Map([[start,0]]); const pred=[];
 for (let i=0;i<N;i++) {
   const from=[], next=new Map(), phrase=pause.has(i);
   for(const [a,v] of cost) {
    const lim=Math.min(end,a+Math.ceil(dur*(phrase?4:2.35)));
    for(let b=a+Math.floor(.37*dur);b<=lim;b++){
     if(i===N-1 && b!==end)continue;
     let c=v+((b-a)/dur-(phrase?1.48:1))**2*.86+(env[b]||0)*(phrase?3.9:1.3)
       - .44*(env[Math.floor((a+b)*.5)]||0);
     if(!next.has(b)||next.get(b)>c){next.set(b,c);from[b]=a;}
    }
   }
   cost=next;pred.push(from);
 }
 const cuts=[end];
 for(let i=N-1;i>=0;i--) cuts.unshift(pred[i][cuts[0]]??Math.round(start+i*(end-start)/N));
 return {cuts,words,env};
}
export function visemes({cuts,words,env},t) {
 const x=t*100+2.6, out={JawOpen:0,Spread:0,Purse:0,Seal:0,Fricative:0};
 if(x<0||x>env.length+1)return out;
 let power=0;
 for(let q=-4;q<=4;q++)power+=(env[Math.round(x)+q]||0)*(5-Math.abs(q))/25;
 let j=0,p=0,s=0;
 for(let i=0;i<words.length;i++){
   let a=cuts[i],b=cuts[i+1],u=words[i];
   if(x<a-7||x>b+7)continue;
   const f=smooth(x,a-5,a+5)*(1-smooth(x,b-5,b+5));
   let jaw=.46,round=.07,wide=.06;
   if(/(u|o|ong|un|ue)$/.test(u)){jaw=u.endsWith('o')?.55:.32;round=.86;}
   else if(/(i|in|ing)$/.test(u)){jaw=.24;wide=.68;round=0;}
   else if(/(a|ang|an|ai|ao)$/.test(u)){jaw=.79;wide=.22;round=0;}
   else if(/ou$/.test(u)){jaw=.41;round=.76;}
   else if(/(e|en|eng)$/.test(u)){jaw=.42;wide=.27;}
   if(/(ai|ei|ui)$/.test(u)){const r=smooth(x,a,b);wide=.25+.47*r;jaw=.55-.29*r;}
   if(/ao$/.test(u)){const r=smooth(x,a+2,b);round=.65*r;jaw=.72-.3*r;}
   if(/^[bmp]/.test(u))out.Seal=Math.max(out.Seal,smooth(x,a-6,a-.8)*(1-smooth(x,a+1,a+5)));
   if(/^f/.test(u))out.Fricative=Math.max(out.Fricative,smooth(x,a-5,a+1)*(1-smooth(x,a+1,a+7)));
   j+=f*jaw;p+=f*round;s+=f*wide;
 }
 const activity = smooth(power,.012,.15);
 out.JawOpen=sat(j*(.26+.79*Math.sqrt(power))*activity*(1-out.Seal)*(1-.64*out.Fricative));
 out.Purse=p*activity*(1-.8*out.Seal);
 out.Spread=s*activity*(1-out.Seal);
 return out;
}

const X = new THREE.Vector3(1,0,0), V = THREE.Vector3, Q = THREE.Quaternion;
const trace = new WeakMap();
// The P2 eyes are separate moving islands inside the same atlas as the
// brocade. Locate only these vertices by joint, so turning or closing an
// eyelid never slides a screen-space catchlight across the skin.
function cornealLight(o,m,silk){
   const bones=o.skeleton.bones;
   const L=bones.findIndex(b=>b.name==='Gaze_L'),R=bones.findIndex(b=>b.name==='Gaze_R');
   if(L<0||R<0)return;
   const joints=o.geometry.attributes.skinIndex,mask=new Int8Array(joints.count);
   for(let i=0;i<joints.count;i++){
     const j=joints.getX(i);mask[i]=j===L?-1:j===R?1:0;
   }
   o.geometry.setAttribute('eyeSide',new THREE.BufferAttribute(mask,1));
   comb(o);m.customProgramCacheKey=()=> 'P2-filaments-3';
   if(!o.geometry.getAttribute('_island')){
      const none=new Float32Array(o.geometry.attributes.position.count);none.fill(-1);
      o.geometry.setAttribute('_island',new THREE.BufferAttribute(none,1));
   }
   m.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,silk);
      shader.vertexShader='uniform float uTime; uniform vec3 uAir; attribute float _island; attribute vec4 lockCoord;varying vec4 vSkin; varying vec4 vComb; varying vec3 vCombTan; attribute float eyeSide; varying vec4 cornea; varying vec2 pupilMm;\n'+shader.vertexShader
        .replace('#include <skinning_vertex>',`
          vSkin=vec4(position*1000.,_island);
          if(_island>27.5&&_island<29.5){
            float t=1.-smoothstep(.854,.912,position.y);
            float sway=sin(2.94*uTime+position.y*53.+sign(position.z)*1.36);
            transformed+=t*t*vec3(.0009*sway+.0007,.00047*sway,.0018*sway+uAir.z*.19);
          }
          #include <skinning_vertex>
          cornea=vec4(0.);pupilMm=vec2(0.);
          vComb=lockCoord;vCombTan=mat3(modelViewMatrix)*mat3(skinMatrix)*vec3(lockCoord.w,1.,0.);
          if(abs(eyeSide)>.5){
            vec3 ray=position-vec3(.08184,.87716,eyeSide*.0181-.00095);
            pupilMm=1000.*ray.zy-vec2(0.,.24);
            // skinnormal_vertex already includes both bind transforms.
            mat3 toView=mat3(modelViewMatrix)*mat3(skinMatrix);
            cornea=vec4(toView*ray,1.);
          }`);
      shader.fragmentShader=detailFunctions+'\nvarying vec4 vSkin; varying vec4 vComb;varying vec3 vCombTan; varying vec4 cornea; varying vec2 pupilMm;\n'+shader.fragmentShader
        .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n'+filamentSurface+'\n'+detailSurface)
        .replace('#include <opaque_fragment>',`
          ${filamentLight}
          ${detailLight}
          // Broad luminous sky, plus a small second reflection from above the lens.
          if(cornea.w>.5){
            vec3 N=normalize(cornea.xyz), V=normalize(vViewPosition);
            vec3 env=reflect(-V,N);
            float hi=max(0.,dot(N,normalize(V+normalize(vec3(-.359,.143,.95)))));
            float key=pow(min(1.,hi),896.);
            float sky=smoothstep(.02,.60,env.y)*smoothstep(-.25,.41,env.z);
            vec3 skyFilm=vec3(.014,.021,.032)*sky;
            float moist=1.-smoothstep(.0,.223,abs(env.y+.25));
            // The source atlas covers an entire person. Resolve the pupil,
            // amber iris fibres and limbal edge in the moving globe's frame.
            float r=length(pupilMm);
            float h=1.-smoothstep(-.9,2.3,pupilMm.y);
            float edge=1.-smoothstep(3.55,4.01,r);
            float a=atan(pupilMm.y,pupilMm.x+.00001);
            float fil=.5+.28*sin(42.*a+2.*r)+.22*sin(23.*a-.4*r);
            float amber=(.38+.62*h)*(.46+.38*fil+.24*sin(5.*r+sin(5.*a)));
            vec3 iris=vec3(.016,.011,.009)+vec3(.092,.043,.017)*amber;
            iris=mix(iris,vec3(.012,.009,.007),smoothstep(2.97,3.64,r));
            iris=mix(iris,vec3(.0028,.0025,.0034),1.-smoothstep(1.55,1.93,r));
            vec3 wetWhite=outgoingLight*vec3(1.07,1.04,1.025)+vec3(.052,.045,.039)*h;
            outgoingLight=mix(wetWhite,iris,.945*edge)+skyFilm*.54
              + vec3(1.,.97,.90)*key*1.05+vec3(.018,.010,.007)*moist;
          }
          #include <opaque_fragment>`);
   };
}

export class Performance {
 constructor(model,bones){
   this.p2=bones.root?.userData.edition==='P2';
   this.rig=this.p2?bones.head:model.getObjectByName('Portrait'); this.head=bones.head;
   this.rain=this.p2||bones.root?.userData.edition==='雨霁'||!!model.getObjectByName('HairCascade');
   this.neck=[bones.neck_01,bones.neck_02,bones.head];this.balanced=null;
   this.eyes=['L','R'].map(s=>model.getObjectByName('Gaze_'+s));
   this.drops=['Pin_L','Pin_R','Jade_L','Jade_R'].map(n=>model.getObjectByName(n)).filter(Boolean);
   this.meshes=[];
   this.silk={uTime:{value:0},uAir:{value:new V()},uLid:{value:new V()}};
   const seen=new Set();
   model.traverse(o=>{
     if(!o.isMesh) return;
     if(o.morphTargetDictionary?.Smile!==undefined)this.meshes.push(o);
     const m=o.material;
     if(!m || seen.has(m))return;
     seen.add(m);
     if(this.p2 && m.name==='Oral lining')this.enamel=oralDetail(o);
     if(this.p2 && m.name==='P2Silk'){
       m.map.anisotropy=8; m.normalScale.multiplyScalar(.81);
       m.envMapIntensity=.57;
       m.emissiveMap=m.map;m.emissive.setRGB(.109,.088,.081);
       m.color.setRGB(.88,.89,.90);
       if(o.isSkinnedMesh){cornealLight(o,m,this.silk);this.groomBase=o}
     }
     if(m.name==='Porcelain') {
       m.map.anisotropy=8; m.roughness=.66;
       // Retain a soft warm diffuse term around the turn away from the key light.
       m.emissiveMap=m.map; m.emissive.setRGB(.19,.151,.145);
     }
     if(m.name==='Glimmer')m.emissive.setRGB(.58,.57,.54);
     if (this.rain) {
       if(['Napes','Auricle','Palm'].includes(m.name))m.color.multiplyScalar(.745);
       if(m.name==='Napes')m.roughness=.83;
       if(m.name==='HairThreads')m.envMapIntensity=.43;
       if(m.name==='Filigree')m.envMapIntensity=1.24;
       if(m.name==='Nephrite'){m.color.setRGB(.18,.424,.34);m.envMapIntensity=1.14;}
     }
     if(m.name==='Enamel')m.color.setRGB(.38,.325,.28);
     if(m.name==='Sclera'){m.color.setRGB(.31,.24,.215);m.roughness=.52;}
     if(m.name==='Porcelain')m.color.setRGB(.84,.82,.83);
     if(['Sclera','Onyx','Amber','Iris','Limbal'].includes(m.name))m.envMapIntensity=.27;
     if(m.name==='Seafoam'||m.name==='Gilt'){
       m.defines={...m.defines,USE_UV:''};
       m.onBeforeCompile=sh=>{
         Object.assign(sh.uniforms,this.silk);
         sh.vertexShader='uniform float uTime; uniform vec3 uAir;\n'+sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
          float l=1.-vUv.y;
          float s=sign(position.z+.0058);
         #ifdef USE_SKINNING
          transformed+=l*l*vec3(.0024*sin(4.5*uTime-5.*l+s),.001*sin(3.*uTime-8.*l),.0028*cos(4.*uTime-6.*l+s));
         #else
          transformed+=l*l*(uAir+vec3(.013*sin(3.7*uTime-5.*l+s),.005*sin(3.*uTime-8.*l),.021*s+.014*cos(4.*uTime-6.*l+s)));
         #endif
         `);
       };
     }
     if(this.rain&&m.name==='Porcelain'){
       // The portrait is a frontal projection. At extreme incidence fade
       // to the same warm skin as the ear instead of stretching pixels.
       m.customProgramCacheKey=()=> 'porcelain-temple-r3';
       m.onBeforeCompile=sh=>{
         sh.vertexShader='varying vec2 vTemple;\n'+sh.vertexShader.replace('#include <begin_vertex>',
           '#include <begin_vertex>\n vTemple=vec2(position.x,abs(position.z));');
         sh.fragmentShader='varying vec2 vTemple;\n'+sh.fragmentShader
          .replace('#include <color_fragment>',`#include <color_fragment>
           float earRim=1.-smoothstep(.008,.030,vTemple.x);
           earRim*=smoothstep(.027,.037,vTemple.y);
           diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.392,.215,.151),earRim);
          `).replace('#include <emissivemap_fragment>',
           '#include <emissivemap_fragment>\n totalEmissiveRadiance*=1.-.9*earRim;');
       };
     }
     if(this.rain&&m.name==='HairThreads'){
       // UV.y follows the lay of the comb. Resolve the strand field in
       // screen space and filter it at distance to avoid moving moiré.
       m.roughness=.594;m.envMapIntensity=.36;m.map.anisotropy=8;
       m.defines={...m.defines,USE_UV:''};
       m.customProgramCacheKey=()=>'combed-hair-2';
       m.onBeforeCompile=sh=>{
         sh.fragmentShader=sh.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
           vec2 dx0=dFdx(vUv),dy0=dFdy(vUv);
           vec3 along=dFdx(vViewPosition)*dy0.x-dFdy(vViewPosition)*dx0.x;
           along*=inversesqrt(max(dot(along,along),1.e-19));
           float lockCoord=vUv.x*2430.+sin(vUv.y*25.)*.73+sin(vUv.y*54.+420.*vUv.x)*.39;
           float filterU=fwidth(lockCoord);
           float fil=(1.-smoothstep(.8,3.6,filterU))*(sin(lockCoord)*.53+sin(lockCoord*1.729)*.36);
           fil+=(1.-smoothstep(1.5,6.,filterU))*(.26*sin(lockCoord*.39)+.19*cos(lockCoord*.629));
           diffuseColor.rgb*=max(.3,.73+.44*fil);
         `).replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
           normal=normalize(normal+.18*fil*cross(normal,along));
           roughnessFactor=clamp(roughnessFactor+.084*fil,.51,.73);
         `).replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
          #if NUM_DIR_LIGHTS > 0
           // A wide bronze secondary lobe, with a short offset from the
           // white reflection. Modulate by actual irradiance in shadow.
           vec3 pairH=directionalLights[0].direction+geometryViewDir;
           pairH*=inversesqrt(max(dot(pairH,pairH),.0001));
           float hProj=dot(along,pairH);
           float cBand=exp2(-31.*hProj*hProj);
           float dBand=exp2(-105.*hProj*hProj);
           vec3 specCurve=cBand*vec3(.31,.257,.21)+dBand*vec3(.22,.21,.19);
           reflectedLight.directSpecular*=.58;
           reflectedLight.directSpecular+=specCurve*(.87+.32*fil)*min(reflectedLight.directDiffuse,vec3(.057));
           reflectedLight.indirectSpecular*=.73+.28*fil;
          #endif
         `);
       };
     }
     if(['Silken','Ebony','Strand'].includes(m.name)) {
       m.envMapIntensity=.54;
       m.defines={...m.defines,USE_UV:''};
       m.onBeforeCompile=sh=>{
         sh.fragmentShader=sh.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
           float strand=vUv.x*117. + sin(8.*vUv.y)*1.3;
           float fade=1.0-smoothstep(.45,2.,fwidth(strand));
           diffuseColor.rgb *= 1.06+.44*fade*(sin(strand*2.9)+.56*sin(4.41*strand));
         `);
       };
     }
   });
   if(this.groomBase)this.locks=fineLocks(this.groomBase,this.silk);
   this.mix={};this.nextBlink=1.7;this.blinkT=2;this.age=0;this.focus=0;this.smile=.13;
   this.gaze=new V();this.fix=new V();this.headCorrection=new Q();this.lastGlance=false;this.lastFix=0;
 }
 blink(t) { return smooth(t,0,.076)*(1-smooth(t,.093,.221)); }
 apply(values){
   if(this.enamel)this.enamel.value=smooth((values.JawOpen||0)+.26*(values.Fricative||0),.05,.43)*(1.-sat(values.Seal||0));
   if(this.p2)this.silk.uLid.value.set(sat(values.Blink_L||0),sat(values.Blink_R||0),sat(values.Squint||0));
   for(const obj of this.meshes){
     const d=obj.morphTargetDictionary,a=obj.morphTargetInfluences;
     for(const k in values)if(k in d)a[d[k]]=sat(values[k]);
   }
   this.mix=values;
 }
 // The character sheet faces +X in the Y-up glTF frame. Calculate
 // the final head target relative to the collar, solve a soft limit in
 // that frame, then distribute the *same* rotation through three bones.
 balance(dt,down=0){
   const [a,b,c]=this.neck;
   const q=a.quaternion.clone().multiply(b.quaternion).multiply(c.quaternion).normalize();
   const e=new THREE.Euler().setFromQuaternion(q,'YZX');
   function limit(x,k,extra){
      return Math.sign(x)*(Math.abs(x)<=k ? Math.abs(x) : k+extra*Math.tanh((Math.abs(x)-k)/extra));
   }
   e.y=limit(e.y,1.05,.20);
   e.z=limit(e.z,e.z<0?.145+.23*down:.41,e.z<0?.086+.11*down:.29);
   // Nod while the receiving hand descends. Remove the roll induced by
   // the tilted shoulder line, then follow the chin up after the pupils.
   e.z-=.084*down;
   e.x*=1-.44*down;
   e.x=limit(e.x,.15,.10);
   q.setFromEuler(e);
   if(!this.balanced)this.balanced=q.clone();
   this.balanced.slerp(q,1-Math.exp(-dt*27));
   a.quaternion.identity().slerp(this.balanced,.303);
   b.quaternion.identity().slerp(this.balanced,.326);
   c.quaternion.identity().slerp(this.balanced,.371);
 }
 // Use the playing audio buffer's clock in both ordinary conversations
 // and the free-flight pose. A held/repeated frame cannot freeze the lips.
 diction(){
   const s=this.voice?.speech;
   if(s?.who!=='青霓')return null;
   if(!trace.has(s.buffer))trace.set(s.buffer,analyse(s.buffer,s.txt));
   return visemes(trace.get(s.buffer),this.voice.ctx.currentTime-s.at);
 }
 update(fig,dt,time){
   const m=fig.performance,a=m?.face||0;
   const held=fig.hold>.45;
   const glance=held&&fig.lookW>.04&&!!fig.look;
   const target=fig.look||null;
   const focus=target?(held?smooth(fig.lookW,0,.40):smooth(fig.lookW,0,.52)):0;
   this.age+=dt;this.blinkT+=dt;
   if(glance&&!this.lastGlance) {
     this.blinkT=0;this.nextBlink=this.age+1.65;
   } else if(this.age>=this.nextBlink){
     this.blinkT=0;this.nextBlink=this.age+3.44+.82*Math.sin(time*.83);
   }
   this.focus=approach(this.focus,focus,dt,13);
   this.lastGlance=glance;
   
   if(target)this.gaze.copy(target);
   this.rig.updateWorldMatrix(true,false);
   // Correct a residual off-axis head pose only when looking at the player. The eyes lead.
   const center=this.center();
   const forward=X.clone().transformDirection(this.rig.matrixWorld);
   const direction=this.gaze.clone().sub(center).normalize();
   const delta=new Q().setFromUnitVectors(forward,direction);
   const angle=delta.angleTo(new Q());
   const amount=target?this.focus*smooth(forward.dot(direction),-.48,.35)*Math.min(.94,.97/Math.max(angle,.001)):0;
   const parent=this.head.parent.getWorldQuaternion(new Q());
   const desired=new Q().slerp(delta,amount);
   const axis=forward.clone().applyQuaternion(desired);
   const up=new V(0,1,0).transformDirection(this.rig.matrixWorld).applyQuaternion(desired);
   const vertical=new V(0,1,0).projectOnPlane(axis).normalize();
   const roll=Math.atan2(up.clone().cross(vertical).dot(axis),up.dot(vertical));
   desired.premultiply(new Q().setFromAxisAngle(axis,THREE.MathUtils.clamp(roll,-.46,.46)*.62*this.focus));
   const turn=parent.clone().invert().multiply(desired).multiply(parent);
   this.headCorrection.slerp(turn,1-Math.exp(-dt*12));
   this.head.quaternion.premultiply(this.headCorrection);
   if(this.rain)this.balance(dt,m?(1-m.lift)*m.gaze*(1-.5*m.turn):0);
   this.rig.updateWorldMatrix(true,false);
   if(this.age>this.lastFix) {
     this.lastFix=this.age+.48+.34*(.5+.5*Math.sin(time*3));
     this.fix.set(0,.012*Math.cos(7.31*time),.022*Math.sin(3.42*time));
   }
   const local=this.rig.worldToLocal(this.gaze.clone());
   for(const [i,eye] of this.eyes.entries()){
     const eyeLine=this.rain?eye.position.clone().lerp(this.eyes[1-i].position,.24):eye.position;
     const d=local.clone().sub(eyeLine).normalize();
     const weight=this.focus*smooth(d.x,-.48,.27);
     const aim=new V(1,THREE.MathUtils.clamp(d.y+(this.rain?-.013:.029),-.20,.24)*weight-.018*(1-weight),THREE.MathUtils.clamp(d.z*(this.rain?.65:1),-.30,.30)*weight).add(this.fix).normalize();
     if(this.p2){aim.y=aim.y*.80-.072+(m?a*(m.eyes*.262-.205):0);aim.z*=.845;aim.normalize()}
     eye.quaternion.slerp(new Q().setFromUnitVectors(X,aim),1-Math.exp(-dt*31));
   }
   const fall=new V(0,-1,0).applyQuaternion(this.rig.getWorldQuaternion(new Q()).invert());
   this.silk.uTime.value=time;
   const wind=new V(-.014-.043*fig.fly,.012+.035*fig.fly,fall.z*.034);
   this.silk.uAir.value.lerp(wind,1-Math.exp(-dt*5));
   for(let i=0;i<this.drops.length;i++){
     const p=this.drops[i];
     const dir=new V(-.03-.17*fig.fly+.28*fall.x,-1,fall.z*.42+.061*Math.sin(time*3.4+i)).normalize();
     p.quaternion.slerp(new Q().setFromUnitVectors(new V(0,-1,0),dir),1-Math.exp(-dt*(6+i)));
   }
   const lips={JawOpen:0,Spread:0,Purse:0,Seal:0,Fricative:0};
   Object.assign(lips,this.diction());
   for(const k in lips)lips[k]=approach(this.mix[k]||0,lips[k],dt,54);
   const blinkL=this.blink(this.blinkT)*(1-a)+a*(m?.blink??0);
   const blinkR=this.blink(this.blinkT-.009)*(1-a)+a*(m?.blink??0);
   const smile=.10+.69*this.focus+(held?.161:0)+.043*Math.sin(time*2.5);
   this.smile=approach(this.smile,smile*(1-a)+a*(.18+.806*(m?.smile||0)),dt,4.8+13*a);
   this.apply({...lips,Blink_L:blinkL,Blink_R:blinkR,Squint:(1-Math.max(blinkL,blinkR))*this.smile*(this.rain?.61:.72),
     Smile:this.smile*(1-.54*lips.Purse-.28*lips.Spread-.54*lips.Seal-.24*lips.JawOpen),
     BrowSoft:.1+.28*this.focus+.21*lips.JawOpen+.09*Math.sin(time*3.41)});
 }
 center() {return this.rig.localToWorld(this.eyes[0].position.clone().lerp(this.eyes[1].position,.5));}
}

