import {treads,courtTrain} from './lingyun-treads.js';
import * as T from 'three';
import {kneeSweep} from './lingyun-stance.js';
import {gowns} from './lingyun-mantle.js';
import {Sleeve,wardrobe} from './lingyun-silk.js';
import {pathSet} from './lingyun-route.js';
import {bluff} from './lingyun-bluff.js';
import {lightPalms} from './lingyun-shade.js';
import {Take,PlayerPair} from './lingyun-rig.js';
export async function makeTake({G,n,sky,sun,hemi,cranes,go}){
 const {world,scene,cast,player,renderer,post,camera,P}=G;
 const params=new URLSearchParams(location.search);
 const raw=await (await fetch('./mocap/lingyun.json',{cache:'no-store'})).json();
 const take=new Take(raw);const a=new PlayerPair(n,player);
 const V=T.Vector3,Q=T.Quaternion;
 const stage=pathSet(G,sky,sun,hemi,cranes);
 a.stage=stage.root;
 await bluff(stage.root);
 const hero=n.fig.hero,user=player.fig.hero;
 for(const o of cast.npcs){
   o.fig.root.visible=o===n;
   o.fig.cloth.visible=false;
   if(o.crane)o.crane.visible=false;
 }
 if(cast.arm?.model)cast.arm.model.visible=false;
 if(cast.arm?.group)cast.arm.group.visible=false;
 if(player.pivot)player.pivot.visible=false;
 wardrobe(hero,user);kneeSweep(hero);
 user.boots=treads(user);
 const mask=courtTrain(scene,a.actors[1]);
 const drape=gowns(scene,a.actors);
 const applyAO=await lightPalms(a.actors);
 const sleeves=[new Sleeve(scene,world.patch,a.actors[0]),new Sleeve(scene,world.patch,a.actors[1]),new Sleeve(scene,world.patch,a.actors[0],true)];
 const hide=()=>{for(const id of ['hud','quality','hint','touch'])if(document.getElementById(id))document.getElementById(id).style.display='none'};
 go.textContent='随青霓入云';
 let i=0,last=-1,started=false,running=false,view=params.has('tp')?'side':'eye';
 let controls=null;
 const api={
   rate:1,get playing(){return running},set playing(v){running=!!v},
   take,actors:a,stage,start(){hide();started=running=true;i=0;last=-1;controls?.begin()}, 
   get frame(){return i},get view(){return view},
   seek(j,v,draw=true){
     i=T.MathUtils.clamp(j,0,803);view=v??view;
     const reset=last<0||Math.abs(i-last)>4||i<last;
     const dt=reset?1/30:Math.max(.0001,(i-last)/30);last=i;
     const t=i/30;
     const p=take.pose(i);api.pose=p;
     const {center,angle:z}=stage.move(i,t,view==="eye",view==="side");
     user.mesh.visible=user.boots.visible=view==='side';
     user.hk[1].detail.o.visible=view==='side';
     a.drive(p,center,z,dt,reset);applyAO(i);
     if(reset)for(let k=0;k<9;k++)for(let r of a.actors)a.wind(r,p,t,1/30,false);
     camera.near=.047;
     camera.fov=T.MathUtils.radToDeg(2*Math.atan(360/p.fl*Math.max(1,1.777/camera.aspect)));
     camera.position.copy(center);camera.quaternion.copy(z);
     const tt=p.A.clone().lerp(p.B,.5*T.MathUtils.smoothstep(i,22,34));
     if(view==='face'){
        const target=hero.portrait.center();
        target.add(new V(0,-.03,0).applyQuaternion(z));
        camera.lookAt(target);camera.fov=T.MathUtils.radToDeg(2*Math.atan(.361/camera.position.distanceTo(target)));
     }else if(view==='side'){
        const tight=T.MathUtils.smoothstep(i,315,374)*(1-T.MathUtils.smoothstep(i,518,572));
        const lead=T.MathUtils.smoothstep(i,18,54)*(1-T.MathUtils.smoothstep(i,100,160));
        const planted=1.-T.MathUtils.smoothstep(i,57,108);
        const cross=1.-T.MathUtils.smoothstep(i,12,39);
        // Hold a steadier horizon around the midpoint between the two
        // torsos while showing the unweighted foot before the push.
        // Bank out to the front quarter as the lift accelerates. Just
        // outside the gallery, slip back onto a two-shot at eye level.
        const climb=T.MathUtils.smoothstep(i,60,103);
        const level=T.MathUtils.smoothstep(i,112,213);
        const open=T.MathUtils.smoothstep(i,201,237)*(1-T.MathUtils.smoothstep(i,302,348));
        const drop=T.MathUtils.smoothstep(i,721,768);
        const ease=(plain,tunnel)=>T.MathUtils.lerp(plain,tunnel,tight);
        const pan=ease(4.91-.04*lead+.52*planted-.28*climb+.19*open,2.025);
        const height=ease(.59-1.061*climb+.344*level+.488*open+.63*drop,-.105);
        const distance=ease(-1.31-.33*lead-1.249*climb+.302*level+.819*open+.35*drop,-.865);
        camera.position.copy(a.world(new V(pan,height,distance)));
        const target=tt.clone().add(new V(-.11,-.194,-.04));
        target.y=T.MathUtils.lerp(target.y+.056*climb,-.982+.117*cross,planted);
        target.z=T.MathUtils.lerp(target.z,-1.32,planted);
        camera.lookAt(a.world(target));camera.fov=45+32*tight;
     }else if(['under','knuckles','pinky'].includes(view)){
        const offset=view==='under'?new V(.19,-.56,.32):view==='pinky'?new V(-.45,-.39,.11):new V(.42,.13,.37);
        const target=tt.clone().add(new V(0,-.083,.018));
        camera.position.copy(a.world(target.clone().add(offset)));
        camera.lookAt(a.world(target));camera.fov=43+14*(1-T.MathUtils.smoothstep(i,32,45));
     }else if(view==='grip'||view==='back'){
        camera.position.copy(a.world(view==='grip'?tt.clone().add(new V(-.19,.34,.54)):tt.clone().add(new V(.65,-.05,-.29))));
        const early=1.-T.MathUtils.smoothstep(i,30,40);
        const entry=early*T.MathUtils.smoothstep(i,14,29);
        camera.lookAt(a.world(tt.clone().add(new V(0,-.08+.028*early+.137*entry,.015))));
        camera.fov=42+5*early+14*entry;
     }
     const fdepth=T.MathUtils.smoothstep(i,354,407)*(1.-T.MathUtils.smoothstep(i,484,538));
     camera.userData.portrait=view==='eye'?.057+.187*fdepth:view==='face'?.445:view==='side'?0:.17;
     camera.userData.focus=view==='eye'?[3.1,10.]:view==='face'?[3.22,6.8]:[1.,2.65];
     for(const s of sleeves)s.update(t,p.fly,z);
     drape(p,z,view==='side');mask(p,z,view==='side');hero.robe?.stand?.(i,stage.root);
     if(!draw)return;
     camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
     P.pos.copy(camera.position);sky.position.copy(camera.position);sky.material.uniforms.uTime.value=t;
     world.time.value=t;cranes.update(t);
     scene.updateMatrixWorld(true);
     scene.matrixWorldAutoUpdate=false;
     try{world.patch.update(renderer,scene,camera);world.patch.params.value.z=0;world.mirror.update(renderer,scene,camera,t);post.overlay=true;post.render(scene,camera,1/30)}
     finally{scene.matrixWorldAutoUpdate=true}
     controls?.paint()
   },
   direct(dt){
     if(!running&&started)return;
     const target=i+(running?dt*30*api.rate:0);
     if(target>=803)running=false;api.seek(target)
   },
 };
 if(!params.has('clean'))controls=(await import('./lingyun-controls.js')).deck(api,params);
 return api
}
