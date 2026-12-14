// Wind-shaped pines, apricot blossom and thickets, with separate branch LODs.
// Shoots are fixed to branches. They do not rotate to face the camera.
import * as THREE from 'three';
import {T,V,rng} from './kit.js';
const UP=V(0,1,0),RIGHT=V(1,0,0),TAU=2*Math.PI;
const axis=(a,h=0)=>V(Math.cos(a),h,Math.sin(a)).normalize();
const blend=(u,v,k)=>u.clone().lerp(v,k);
function pack(p,c,i,uv,n){
  const g=new THREE.BufferGeometry();
  for(let [name,arr,k] of [['position',p,3],['color',c,3],['uv',uv,2],['normal',n,3]])
    g.setAttribute(name,new THREE.Float32BufferAttribute(arr,k));
  g.setIndex(i);
  return g;
}
class Sprays{
  p=[];c=[];i=[];uv=[];n=[];
  geo(){return pack(this.p,this.c,this.i,this.uv,this.n)}
  twig(pts,r0,r1,m,a,b){
    let base=this.p.length/3,length=0,last=RIGHT;
    for(let j=0;j<pts.length;j++){
      const w=pts[Math.min(j+1,pts.length-1)].clone().sub(pts[Math.max(0,j-1)]).normalize();
      const z=w.clone().cross(last).normalize(),u=z.clone().cross(w).normalize();
      last=u;
      const f=j/(pts.length-1),r=r0+(r1-r0)*f;
      const k=a+(b-a)*f;
      if(j)length+=pts[j].distanceTo(pts[j-1]);
      for(let l=0;l<=m;l++){
        const phi=TAU*l/m;
        const dir=u.clone().multiplyScalar(Math.cos(phi)).addScaledVector(z,Math.sin(phi));
        const q=pts[j].clone().addScaledVector(dir,r);
        this.p.push(q.x,q.y,q.z);
        this.n.push(dir.x,dir.y,dir.z);this.uv.push(l/m,length/(r0*9.5));
        this.c.push(k*1.09,k,k*.94);
        if(j&&l) {
          const id=base+j*(m+1)+l,below=id-m-1;
          this.i.push(below-1,below,id,id,id-1,below-1);
        }
      }
    }
  }
  bough(p,dir,L,R,twist,rise,atlas,k,q){
    const base=this.p.length/3;
    const right=dir.clone().cross(UP).normalize().applyAxisAngle(dir,twist);
    const up=right.clone().cross(dir).normalize();
    const cols=q>1?2:1;
    for(let j=0;j<=cols;j++)for(let l=0;l<=cols;l++){
      const t=j/cols,w=l/cols-.5;
      const loc=p.clone().addScaledVector(dir,(t-.032)*L).addScaledVector(right,w*R);
      loc.y+=L*rise*t*t;
      if(cols===2)loc.addScaledVector(up,(1.-w*w*4)*Math.sin(t*Math.PI)*L*.092);
      const norm=V(0,.76,0).addScaledVector(right,w*.79).addScaledVector(dir,.17+t*.19).normalize();
      this.p.push(loc.x,loc.y,loc.z);this.n.push(norm.x,norm.y,norm.z);
      const tone=k*(.50+.61*t);
      this.c.push(tone,tone,tone);
      this.uv.push(((atlas&1)+.012+.976*(w+.5))*.5,1-((atlas>>1)+.988-t*.976)*.5);
      if(j&&l){
        const id=base+j*(cols+1)+l,b=id-cols-1;
        this.i.push(b-1,b,id,id,id-1,b-1);
      }
    }
  }
}
function tree(seed,type,lod,wood,leaves){
  const r=rng(583*seed+281*type+12);
  const pine=type===0,shrub=type===2;
  const stems=new Sprays(),sprays=new Sprays();
  const bias=.35*r()+.02,bend=pine?(seed===0?.34:bias):.14;
  let all=[];
  const cols=20, sway=r()*TAU;
  const D=[V(0,-.12,0)];
  for(let i=1;i<=cols;i++){
    const f=i/cols;
    D.push(V(bend*(f+.24*Math.sin(5.*f))+.029*Math.sin(f*14)*f,
      f*.926, .08*f*Math.sin(f*6.74+sway)+.029*Math.sin(16.*f)));
  }
  const main=D.filter((_,i)=>i%(lod>1?1:lod?2:5)===0);
  const k=shrub?.032:.027;
  stems.twig(main,k,.003,lod>1?11:lod?6:3,.46,.98);
  if(lod===2){
    const rand=rng(6+seed*79);
    for(let i=0;i<11;i++){
      let u=axis(TAU*i/11+rand()*.23);
      const p=D[1].clone();
      stems.twig([p,p.clone().addScaledVector(u,.036).addScaledVector(UP,-.06),p.clone().addScaledVector(u,.089).addScaledVector(UP,-.088),
        p.clone().addScaledVector(u,.135).addScaledVector(UP,-.14)],.016,.001,6,.69,.58);
    }
  }
  // The branch skeleton is the same for all LODs, including its asymmetry.
  const count=shrub?16:pine?19:24;
  for(let i=0;i<count;i++){
    const h=(shrub?.12:pine?.39:.185)+(i+r()*.62)/count*(shrub?.84:pine?.63:.79);
    const p=D[Math.round(h*cols)];
    const a=2.39996*i+sway+r()*.27;
    const len=(pine?.45:.35)*(.73+r()*.56)*Math.pow(Math.max(.014,1.045-h),pine?.48:.36);
    const rise=pine ? -.03+.24*r():.14+r()*.62;
    const right=axis(a+1.571);
    const tip=p.clone().addScaledVector(axis(a),len).addScaledVector(UP,len*rise+.05);
    const handle=blend(p,tip,.56).addScaledVector(right,(r()-.5)*.105).addScaledVector(UP,pine?-.051:.038);
    const points=[p,blend(p,handle,.69).addScaledVector(UP,.011),handle,blend(handle,tip,.62).addScaledVector(UP,-.013),tip];
    all.push({p,points,tip,a,h,len,handle,right});
  }
  for(let i=0;i<count;i++){
    const {p,points,tip,a,h,len,handle,right}=all[i];
    const rand=rng(seed*128+371*i+849);
    const age=Math.max(.15,1.-h);
    const rr=shrub?.011:.005+.013*age;
    if(lod>0) stems.twig(lod===2?points:[p,handle,tip],rr,.0025,lod===2?6:3,.54,.80);
    if(!lod && i%2===1)continue;
    const M=lod===2?(pine?6:5):lod?3:1;
    const tint=(.82+rand()*.64)*(pine?.86:1.1);
    for(let j=0;j<M;j++){
      const t=M===1?.6:(j+.28)/M;
      const origin=blend(handle,tip,t);
      const u=a+(j%2?-1:1)*(.47+rand()*1.03);
      const q=origin.clone().addScaledVector(axis(u),(.042+.066*rand())*(age+.48)).addScaledVector(UP,.026+rand()*.053);
      const h2=blend(origin,q,.55).addScaledVector(UP,-.02);
      if(lod===2)stems.twig([origin,h2,q],.0048,.001,4,.54,1.10);
      const m=lod===2?5:lod?3:2;
      for(let l=0;l<m;l++){
        const an=u+(l-(m-1)*.5)*1.1+rand()*.53;
        const ext=pine?rand()*.47-.16:rand()*.93-.19;
        const d=axis(an,ext);
        const length=(.108+rand()*.044)*(lod===2?1.:lod?1.52:2.5)*(shrub?1.4:1.)*(.64+age*.76);
        const root=lod===2?blend(h2,q,l/m-.16):blend(p,q,lod?.82:.48);
        let atlas=pine?+(rand()<.4):type===1?2:3;
        const v=.69+rand()*.45;
        sprays.bough(root,d,length,length*(lod>1?1.28:1.63),
          rand()*1.9-.95,(pine?.045:.12)+.33*rand(),atlas,tint*v*(.63+.43*h)*(lod?1:1.12),lod);
      }
    }
  }
  // Small upright leaders cap the silhouette.
  for(let j=0;j<(lod>1?14:lod?7:4);j++){
    const dir=axis(TAU*j/6,.23+r()*.59);
    sprays.bough(D[19],dir,(lod?.14:.22)*(.81+r()*.4),.167,(r()-.5)*1.6,.21,type===1?2:pine?1:3,1.24,lod);
  }
  return [{name:'wood',geo:stems.geo(),mat:wood},{name:'crown',geo:sprays.geo(),mat:leaves}];
}
export async function loadGrove(){
  const tl=new THREE.TextureLoader();
  const [bark,crown]=await Promise.all(['cortex','boughs'].map(k=>tl.loadAsync('./tex/'+k+'.webp')));
  for(const t of [bark,crown]){
    t.anisotropy=4;t.colorSpace=THREE.SRGBColorSpace;t.wrapT=t.wrapS=THREE.RepeatWrapping;
  }
  const wood=new THREE.MeshStandardMaterial({map:bark,vertexColors:true,roughness:.93,color:0xd9cdbf});
  const leaves=new THREE.MeshStandardMaterial({map:crown,alphaTest:.235,side:THREE.DoubleSide,vertexColors:true,roughness:.83});
  const time={value:0};
  leaves.onBeforeCompile=shader=>{
    shader.uniforms.leafTime=opts.time;
    shader.vertexShader='uniform float leafTime;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>',`#include <begin_vertex>
      vec3 shift=instanceMatrix[3].xyz;
      float phase=shift.x*.024+shift.z*.014+transformed.y*4.;
      float flex=fract(uv.y*2.);
      float pulse=sin(leafTime*1.61+phase)+.33*sin(leafTime*3.7+19.*position.z);
      transformed.xz+=vec2(.0027,.0016)*pulse*flex*flex;`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',
      `#include <normal_fragment_begin>
      normal*=faceDirection;
      totalEmissiveRadiance+=diffuseColor.rgb*vec3(.082,.095,.053);`);
  };
  const opts={wood,leaves,time};return opts;
}
export class Grove{
  library=new Map();
  constructor(scenery,mats,time){
    this.scenery=scenery;this.mats=mats;
    mats.time=time;
  }
  plant(x,y,z,h,yaw,variant=0,type=0){
    const seed=type===0?variant%3:type===1?0:variant%2;
    const name='pine_branch_'+type+'_'+seed;
    let asset=this.library.get(name);
    if(!asset){
      const {wood,leaves}=this.mats;
      const geo=q=>tree(seed,type,q,wood,leaves);
      asset={basis:new THREE.Matrix4(),parts:geo(2),lods:[geo(1),geo(0)],thresholds:[215,58],shadowLevel:1,cull:2.6};
      this.library.set(name,asset);
    }
    this.scenery.add(name,asset,T(x,y,z,yaw,h,h,h),'@m',null);
  }
}
