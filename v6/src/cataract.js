// Each strip leaves a different place on the lip at a different velocity.
// Geometry is parametrised by flight time. dY/dt increases along the strip,
// so streaks lengthen naturally under gravity without a scrolling rectangle.
import * as THREE from 'three';
import {V,rng,T,M,box} from './kit.js';
import {SUN} from './gfx.js';
const val=value=>({value});

const flowVertex=`
#include <fog_pars_vertex>
attribute vec3 river;
varying vec2 st;
varying vec3 band;
varying vec3 coords;
varying vec3 facing;
uniform float uTime;
void main(){
  st=uv;band=river;
  vec3 q=position;
  float b=q.x*.051+river.x*16.;
  float p=uv.y*39.-uTime*4.;
  q.x+=sin(q.y*.019+uTime*.71+b)*uv.y*1.42;
  q.z+=(sin(p+b)+.42*sin(p*2.11+b*.639))*uv.y*(.5+river.z*1.7);
  q.y+=.056*sin(b*5.+p);
  coords=q;
  vec4 mvPosition=modelViewMatrix*vec4(q,1.);
  facing=mat3(modelMatrix)*normal;
  gl_Position=projectionMatrix*mvPosition;
  #include <fog_vertex>
}`;
const flowFragment=`
#include <fog_pars_fragment>
uniform sampler2D tNoise;
uniform vec3 sunDir;
uniform float uSeed,uTime,uLife;
varying vec2 st;
varying vec3 band,coords,facing;
void main(){
  float t=st.y;
  float warp=smoothstep(.0,.44,t);
  float sec=t*uLife-uTime;
  float x=coords.x+band.x*71.;
  // Erosion is tied to each stream's initial impulse. The global boundary
  // stays on the ledge even while its fine detail travels with the water.
  vec4 shape=texture2D(tNoise,vec2(x*.0062+uSeed,sec*.088));
  float q=x+(shape.r-.5)*(.76+warp*1.96);
  vec4 rib=texture2D(tNoise,vec2(q*.026,sec*.206+uSeed));
  float rip=q+(rib.a-.5)*(.54+.82*t);
  vec4 silk=texture2D(tNoise,vec2(rip*.059,sec*.44));
  vec4 beads=texture2D(tNoise,vec2(rip*.192+sec*.056,sec*.776));
  // Turbulent bursts entrain air. The fine field descends a little more
  // slowly than the water so columns break up before they reach the sea.
  vec4 churn=texture2D(tNoise,vec2(q*.021+shape.a*.11,sec*.84+t*.93));
  float hollow=(churn.r-.41)*.31+(churn.a-.51)*.24;
  float curtain=.26*shape.g+.31*rib.r+.27*silk.a+.16*beads.b+.87*hollow;
  float light=clamp(.183+.65*dot(normalize(facing),sunDir)+band.x*.39,.018,1.);
  float tumbling=warp*.39+smoothstep(.02,.165,t)*.094;
  float foam=smoothstep(.21,.84,curtain+.42*tumbling+.075*band.z-.035);
  float edge=min(st.x,1.-st.x)*band.y;
  float scallop=(.42-rib.a)*(.72+t*3.33)+(.58-silk.r)*(.45+t*2.4);
  float alpha=smoothstep(.035,1.94+2.8*t,edge-scallop);
  float atom=smoothstep(.20,.95,t);
  alpha*=smoothstep(.07+.26*band.z+.231*atom,.378+.26*band.z+.22*atom,curtain+.071*beads.r);
  alpha*=1.-.55*smoothstep(.56,.97,t);
  if(alpha<.18)discard;
  float fine=beads.a*.067+beads.b*.25+silk.g*.27+rib.g*.2+shape.a*.15;
  float splash=smoothstep(.47,.69,fine);
  vec3 trans=mix(vec3(.079,.155,.153),vec3(.19,.322,.306),light);
  vec3 mist=mix(vec3(.289,.358,.43),vec3(.85,.848,.803),light);
  vec3 water=mix(trans,mist,foam);
  water*=.722+(.484*splash+.48*fine+.18*band.z)*(.61+tumbling);
  water+=vec3(1.,.92,.77)*((.16+.37*splash)*light*(1.-warp)+.41*splash*foam);
  water=mix(water,vec3(.62,.706,.81),atom*.45);
  gl_FragColor=vec4(water,alpha);
  #include <fog_fragment>
}`;

function channel(noise,time,H,seed) {
  return new THREE.ShaderMaterial({
    fog:true,side:THREE.DoubleSide,alphaToCoverage:true,
    uniforms:{...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),tNoise:val(noise),sunDir:val(SUN),
      uTime:time,uSeed:val(seed),uLife:val(Math.sqrt(H/5.83))},
    vertexShader:flowVertex,fragmentShader:flowFragment
  });
}

function sheets(w,h,seed,lip,reach,lod=0) {
  const R=rng(Math.round(seed*128219)),big=w>100;
  const p=[],uv=[],i=[],river=[];
  function cascade(x,wid,impulse,layer,f){
    // The generators consume the same seeded values at all distances.
    // Never reroll the shape of a stream when the camera crosses a boundary.
    const count=lod===0?Math.ceil(wid/2.4)+3:lod===1?Math.ceil(wid/5.4)+2:Math.ceil(wid/11.5)+1;
    const rows=lod===0?30:lod===1?17:9;
    let idx=p.length/3;
    for(let v=0;v<=rows;v++){
      const t=v/rows;
      for(let u=0;u<=count;u++){
        const a=u/count;
        const X=x+(a-.5)*wid;
        const spread=1.+(.055+.13*layer)*t;
        let skew=(t*t*.32+t*.68)*(Math.sin(seed*131+f*74)*(.147+.55*layer));
        // Shallow channels meet at their roots and break into distinct fans.
        const dist=t*reach*(impulse+.053*Math.sin(X*.21+f)+.026*Math.sin(X*.48));
        const Z=lip+dist+(.3+6.3*t)*Math.sin(X*.051+seed)+layer*t*4.;
        p.push(x+(a-.5)*wid*spread+skew*wid,h*(.5-t*t),Z);
        uv.push(a,t);river.push(f,wid,layer);
        if(v&&u){const j=idx+v*(count+1)+u,k=j-count-1;
          i.push(k-1,j-1,j,j,k,k-1);
        }
      }
    }
  }
  let x=-w*.5;
  const n=big?Math.round(w/18):4;
  for(let j=0;j<n;j++){
    const edge=j===n-1?w*.5:w*((j+.762+R()*.435)/n-.5);
    const f=R();
    const size=edge-x;
    const dry=(big&&j>1&&j<n-2&&R()<.24);
    const width=size*(dry?.19:.67+.407*R());
    const cx=.5*(x+edge);
    cascade(cx,width,1.01+R()*.304,.073,f);
    if(!dry) {
      cascade(cx+(R()-.5)*width*.61,width*(.42+.45*R()),1.16+R()*.55,.644,R());
      cascade(cx+(R()-.5)*width*.91,width*(.16+.29*R()),1.23+R()*.49,.922,R());
    }
    x=edge;
  }
  let g=new THREE.BufferGeometry();
  for(const [attr,arr,dim] of [['position',p,3],['uv',uv,2],['river',river,3]])
    g.setAttribute(attr,new THREE.Float32BufferAttribute(arr,dim));
  g.setIndex(i);g.computeVertexNormals();g.computeBoundingSphere();
  g.boundingSphere.radius+=4;
  return g;
}

export function makeFalls(b,group,falls,puffs,spray,noise,time){
  return (x,y0,y1,z,w,ry,seed)=>{
    const h=y1-y0, big=w>100, lip=big?7.1:4, reach=big?64:18+h*.045;
    const obj=new THREE.Mesh(sheets(w,h,seed,lip,reach),channel(noise,time,h,seed));
    obj.name='cascade/'+seed;obj.position.set(x,(y1+y0)*.5,z);obj.rotation.y=ry;
    group.add(obj);falls.push(obj);
    if(b.scenery){
      // A common AABB includes vertex-shader travel and all three surfaces.
      // Only solid palace walls and terraces may occlude a whole cascade.
      obj.updateMatrix();
      const levels=[obj.geometry,sheets(w,h,seed,lip,reach,1),sheets(w,h,seed,lip,reach,2)];
      const box=new THREE.Box3();
      for(const g of levels){g.computeBoundingBox();box.union(g.boundingBox)}
      box.expandByVector(V(1.5,.10,2.5)).applyMatrix4(obj.matrix);
      b.scenery.water.push({obj,levels,box,h,lod:-1});
    }
    const sn=Math.sin(ry),cs=Math.cos(ry);
    const orient=(u,v)=>[x+cs*u+sn*v,z-sn*u+cs*v];
    const [px,pz]=orient(0,reach*1.16);
    puffs.push(new THREE.Vector4(px,pz,w*.55+60,34));
    const R=rng(Math.round(seed*284191));
    // Stone spillet prevents a flat, square edge behind the water.
    if(big){
      const [bx,bz]=orient(0,2.7);
      b.add(M.marble,box(w+9,4.6,11,21),T(bx,y1-2.16,bz,ry));
      for(const s of [-1,1]){
        const [x1,z1]=orient(s*(w*.5+.45),5.1);
        b.add(M.marble,box(7.,3.,23,24),T(x1,y1-1.1,z1,ry));
        b.add(M.relief,box(5.,6.3,19,22),T(x1,y1-5.55,z1,ry));
      }
    }
    for(let i=0;i<Math.max(6,Math.round(w/24));i++){
      let [x1,z1]=orient((R()-.5)*w,lip+reach*(1.11+.78*R()));
      spray.add(x1,21+36*R(),z1,(big?87:61)+R()*77,79+R()*90,.52+R()*.24,1);
    }
    for(let i=0;i<Math.max(4,Math.round(w/24));i++){
      const t=.19+R()*.68;
      const [x1,z1]=orient((R()-.5)*w,lip+reach*t*(1.28+R()*.31));
      spray.add(x1,y1-h*t*t,z1,(big?31:18)+68*t,41+107*t,.23+R()*.28,0);
    }
  };
}
