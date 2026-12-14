// The launch edge is seen from a few metres away before the pair leaves
// the rock. Break up the single flat cap with different bedding planes.
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {loadMountain} from './highlands.js';
const {sin,cos,pow,abs,floor}=Math,sm=T.MathUtils.smoothstep;
function hash(x,z){
 let i=(Math.imul(x,73061)^Math.imul(z,104729))|0;
 i=Math.imul(i^(i>>>16),0x45d9f3b);i=Math.imul(i^(i>>>16),0x45d9f3b);return ((i^(i>>>16))>>>0)/4294967296-.5
}
function wave(x,z){
 const ix=floor(x),iz=floor(z),u=sm(x-ix,0,1),v=sm(z-iz,0,1);
 return ((1-u)*hash(ix,iz)+u*hash(ix+1,iz))*(1-v)
       +((1-u)*hash(ix,iz+1)+u*hash(ix+1,iz+1))*v
}
function ledgeSurface(base){
  // Derive a small-scale mineral stratum from the in-world mountain
  // shaders but keep the texel density proportional to our shorter shot.
  const apply=base.onBeforeCompile;
  base.onBeforeCompile=(s,r)=>{
     apply.call(base,s,r);
     s.vertexShader=s.vertexShader.replace(/pRock=([^;]+);/,'pRock=($1)*16.;');
     s.fragmentShader=s.fragmentShader.replace('albedo*vec3(1.02,1.08,1.06)','albedo*vec3(1.22,1.12,.95)');
  };
  base.customProgramCacheKey=()=> 'ly-basalt';
  return base;
}
function chunks(x,y,z,X,Y,Z,yaw,pitch=0,tilt=.0,key=0,n=28){
 const g=new T.BoxGeometry(2,2,2,n,Math.round(n*.45),n);
 const p=g.attributes.position,col=new Float32Array(p.count*3);
 const q=new T.Quaternion().setFromEuler(new T.Euler(pitch,yaw,tilt,'YXZ'));
 const normal=new T.Vector3();
 const k=12.3*key;
 for(let i=0;i<p.count;i++){
   const a=p.getX(i),b=p.getY(i),c=p.getZ(i);
   const d=pow(pow(abs(a),3.3)+pow(abs(b),3.3)+pow(abs(c),3.3),-.30303);
   const phase=a*X-.28*c*Z+.57*b*Y;
   const u=a*X*d+1.44*k+.35*b*Y,v=c*Z*d+k+.22*b*Y;
   const stratum=phase*1.31+.61*wave(u*.44,v*.8)+k;
   const joints=abs(sin(stratum*1.2));
   const rift=1-sm(joints,.009,.14);
   const chip=.17*wave(1.5*u,2.7*v)+.095*wave(6.5*u+2.,6.1*v)+.035*wave(19*u,23*v);
   const height=.56*wave(u*.69,v*.81)+chip-.105*rift+.049*sin(stratum*2.4);
   const h=d*(1.+.078*wave(u,v));
   normal.set((a*h+.06*b)*X+.54*chip,b*h*Y+height*(.52+.48*b),c*h*Z+chip*.26);
   normal.applyQuaternion(q);
   p.setXYZ(i,x+normal.x,y+normal.y,z+normal.z);
   const vcol=.37+sm(b*d,-.24,.84)*.57-.21*rift+.14*wave(u,v)+.83*chip;
   col.set([vcol*1.01,vcol,vcol*.942],3*i)
 }
 g.deleteAttribute('uv');
 g.setAttribute('color',new T.BufferAttribute(col,3));
 g.computeVertexNormals();
 return g;
}
function meadow(root,a){
 // Root sparse wind-combed tufts in the real ledge mesh. Never grow
 // tufts on undersides or in open air.
 const p=[],c=[],ix=[],v=new T.Vector3(),b=new T.Vector3(),d=new T.Vector3();
 let k=91792;const r=()=> (k=Math.imul(k,1664525)+1013904223>>>0)/4294967296;
 const pos=a.attributes.position,N=a.attributes.normal;
 function pt(x,y,z,shade,ochre){
    p.push(x,y,z);c.push(.21*shade*(.73+ochre*.68),.207*shade*(.73+ochre*.23),.072*shade);
 }
 for(let j=0;j<pos.count;j++){
   if(N.getY(j)<.65||r()>.135)continue;
   v.fromBufferAttribute(pos,j);
   if(v.y<-3.75||wave(v.x*2.4,v.z*2.25)<.065)continue;
   const size=.041+.114*r(),u=r();
   for(let k=0;k<7;k++){
      b.set(.21*r()-.105,-.028,.21*r()-.105).add(v);
      d.set(.045+r()*.065,(r()*.73+.59)*size,.072*(r()-.3));
      const q=r()*.014+.006,m=p.length/3;
      pt(b.x-q,b.y,b.z-q*.3,.26,u);pt(b.x+q,b.y,b.z+q*.3,.27,u);
      pt(b.x+d.x*.31-q*.66,b.y+d.y*.68,b.z+d.z*.37,.91,u);pt(b.x+d.x*.31+q*.66,b.y+d.y*.68,b.z+d.z*.37,.96,u);
      pt(b.x+d.x,b.y+d.y,b.z+d.z,1.84,u);
      ix.push(m,m+1,m+2,m+1,m+3,m+2,m+2,m+3,m+4)
   }
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));
 g.setAttribute('color',new T.Float32BufferAttribute(c,3));g.setIndex(ix);g.computeVertexNormals();
 const tufts=new T.Mesh(g,new T.MeshStandardMaterial({roughness:.89,side:T.DoubleSide,vertexColors:true}));
 tufts.name='凌云 · 崖草';tufts.receiveShadow=true;root.add(tufts);
}
import {level} from './lingyun-stance.js';
function ledge(k){
 const x=k?-6.90:-7.35,y=level[k],z=k?159.49:157.18;
 const g=chunks(x,y-1.13,z,k?2.44:2.37,1.13,k?1.97:1.41,k?.052:-.04,-.017,.019,k+84,52);
 const p=g.attributes.position;
 for(let j=0;j<p.count;j++){
    const h=p.getY(j),a=p.getX(j)-x,b=p.getZ(j)-z;
    const w=sm(h,y-.91,y-.5)*(1-sm(abs(a),1.20,2.10))*(1-sm(abs(b),k?1.20:.74,k?1.76:1.13));
    p.setY(j,h+w*(y-h+.0021*wave(a*13.1,b*16.6)))
 }
 g.computeVertexNormals();return g;
}
export async function bluff(root){
 const rock=ledgeSurface(await loadMountain());
 const shapes=[
    [-7.75,-4.13,157.4,4.38,.69,4.41,-.15,.059,.015],
    [-7.96,-3.84,152.26,2.61,.92,2.49,.21,.083,-.014],
    [-4.92,-4.1,149.32,2.71,1.16,2.54,-.41,.17,-.12],
    [-2.12,-4.13,151.25,2.55,1.25,2.14,.15,.03,-.056],
    [-1.52,-4.18,153.44,1.5,.997,1.52,.24,.033,-.1],
    [-5.58,-4.18,153.6,1.86,1.12,1.947,.34,-.008,.01],
    [-11.05,-4.01,153.9,2.22,1.06,1.35,.58,.02,-.071],
    [-4.26,-3.93,155.8,1.05,.58,2.42,.42,.13,.05],
    [-6.61,-3.56,151.9,1.47,.74,2.06,-.15,.072,-.15],
    [-2.36,-3.54,151.7,2.5,.967,1.42,.31,.052,-.033],
 ];
 const g=mergeGeometries([...shapes.map((s,i)=>chunks(s[0],s[1]-.387,s[2]+.426,...s.slice(3),i,32)),ledge(0),ledge(1)]);
 const stones=new T.Mesh(g,rock);stones.name='凌云 · 起飞石';stones.castShadow=stones.receiveShadow=true;
 root.add(stones);meadow(root,g)
}

