// The arched jade comb from the daylight game silhouette competes with
// the eyes in this much tighter shot. A low spray follows the existing bun.
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {cut} from './palms.js';
const V=T.Vector3,Q=T.Quaternion,up=new V(0,1,0),front=new V(1,0,0);
const {sin,cos,PI}=Math;
export function sprig(H) {
 const obj=H.mesh,att=obj.geometry.attributes;
 if(!att._island)return;
 cut(obj,i=>[12,19].includes(Math.round(att._island.getX(i))));
 for(let o of H.portrait.drops)if(o.name.startsWith('Pin_'))o.visible=false;
 const root=new T.Group();root.name='青霓 · 绒花与点翠';
 const idx=obj.skeleton.bones.findIndex(b=>b.name==='head');
 root.matrix.copy(obj.skeleton.boneInverses[idx]).multiply(obj.bindMatrix).scale(new V(.001,.001,.001));
 root.matrixAutoUpdate=false;
 obj.skeleton.bones[idx].add(root);
 let seed=756;
 const rand=()=> (seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296;
 const patina=[[],[],[]];
 const add=(g,n,c)=>{
   const a=new Float32Array(g.attributes.position.count*3),t=new T.Color(c);
   for(let j=0;j<a.length;j+=3)t.toArray(a,j);
   g.setAttribute('color',new T.BufferAttribute(a,3));patina[n].push(g);
 };
 function bud(v,r,mat,color,s=.86){
    add(new T.SphereGeometry(r,10,7).scale(1,s,1).translate(...v),mat,color)
 }
 function gilt(p,q,w,mid){
    const m=p.clone().lerp(q,.51).add(new V(1,1,0));
    add(new T.TubeGeometry(new T.QuadraticBezierCurve3(p,mid||m,q),9,w,5),1,0xe5b575);
 }
 function petal(base,axis,tip,size,width,mat,color,lip=0){
    const g=new T.PlaneGeometry(1,1,6,8),a=g.attributes.position;
    const x=axis.clone().normalize(),y=tip.clone().projectOnPlane(x).normalize();
    const z=x.clone().cross(y).normalize();
    for(let j=0;j<a.count;j++){
       const t=a.getY(j)+.5,u=a.getX(j)*2;
       const s=width*Math.pow(Math.max(0,sin(t*PI)),.59)*(.66+.6*t)*u;
       const r=size*t*(1.+.024*cos(5.6*u)*t);
       const h=size*(.39*sin(PI*.8*t)+.143*u*u*sin(t*PI)+.235*t*t+lip*t*t*t);
       const v=base.clone().addScaledVector(y,r).addScaledVector(z,s).addScaledVector(x,h);
       a.setXYZ(j,...v);
    }
    g.computeVertexNormals();
    add(g,mat,color)
 }
 function blossom(p,x,r,rose){
   const y=up.clone().projectOnPlane(x).normalize();
   const z=x.clone().cross(y).normalize();
   for(let l=0;l<2;l++){
     for(let i=0;i<5;i++){
       const a=PI*.4*(i+rand()*.22+l*.55);
       const q=y.clone().multiplyScalar(cos(a)).addScaledVector(z,sin(a));
       const c=rose?[0xcf846f,0xefbaa5]:[0xe5d9bd,0xffeed5];
       petal(p,x,q,r*(l?.665:.96)*(1.+.097*rand()),r*(l?.34:.51),0,c[l],l?.43:.044)
     }
   }
   const origin=p.clone().addScaledVector(x,r*.467);
   bud(origin,.226*r,1,0xdca65b);
   bud(origin.clone().addScaledVector(x,r*.114),.157*r,2,0xffefc8);
   for(let i=0;i<5;i++){
      const a=PI*.4*i;
      bud(origin.clone().addScaledVector(y,cos(a)*r*.346).addScaledVector(z,sin(a)*r*.346),r*.066,2,0xffe0bf)
   }
 }
 function pos(a){
   return new V(44*cos(a)+22,947+11*cos(a*1.64)+7.*sin(a+1.19),44*sin(a)-1);
 }
 for(const s of [-1,1]){
   const a=pos(.08*s);a.y-=2;
   for(let i=1;i<=6;i++){
      const b=pos(s*.313*i),x=new V(cos(.322*i),.42,s*sin(.322*i)).normalize();
      gilt(a,b,1.16);
      if(i<6){
         const p=b.clone().addScaledVector(x,1.4);
         blossom(p,x,(i===3?13.8:i===5?6.1:5.7+rand()*4.3)*(s>0?1.22:.79),i===4||i===1);
         for(let j=0;j<3;j++){
            const y=new V(-sin(.322*i)*(j?1:-1),.86+rand(),s*cos(.322*i)*(j?1:-1)).normalize();
            const q=p.clone().addScaledVector(y,(3+rand()*11)).addScaledVector(x,rand()*5);
            if(j===0)petal(p,x,y,14,3.55,1,0xedc480);
            else if(j===1)petal(p,x,y,12,4.21,2,0x79a99e);
            gilt(p,q,.535);bud(q,1.35+1.08*rand(),2,0xffeed7);
         }
      }
      if(i===3&&s>0){
          const p=b.clone().addScaledVector(x,5.3).add(new V(-9,8,8));
          gilt(b,p,1);blossom(p,x,9.1,false);
          blossom(p.clone().add(new V(2,-19,-2)),x,6.64,true);
          for(let j=0;j<6;j++){
             const v=p.clone().add(new V(rand()*27-13,9+rand()*13,rand()*13));
             gilt(p,v,.47);bud(v,2.39,2,0xf1f5df);
          }
      }
      a.copy(b);
   }
 }
 const mats=[{roughness:.57,metalness:.02,emissive:0x261918},{roughness:.28,metalness:.69},{roughness:.30,metalness:.10,emissive:0x1d1714}];
 patina.forEach((p,i)=>{
   const g=mergeGeometries(p);
   const m=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,...mats[i]}));
   m.receiveShadow=true;root.add(m);
   for(const s of p)s.dispose()
 })
 return root;
}
