// Close-camera garments. A continuous circular opening follows the wrist,
// the elbow has its own curved seam, and bias folds trail the arm.
import * as T from 'three';
import {cut} from './palms.js';
import {sprig} from './lingyun-crown.js';
const V=T.Vector3, M=T.MathUtils, TAU=2*Math.PI, {sin,cos,abs,pow,sqrt}=Math;
const S=(x,a,b)=>M.smoothstep(x,a,b);
const UP=new V(0,1,0), point=b=>b.getWorldPosition(new V());
function embroidery(){
 const cv=document.createElement('canvas');cv.width=1024;cv.height=512;
 const d=cv.getContext('2d');d.fillStyle='#000';d.fillRect(0,0,1024,512);
 d.lineCap='round';d.lineJoin='round';
 const curve=(p,c,w)=>{d.strokeStyle=c;d.lineWidth=w;d.stroke(new Path2D(p))};
 const leaf=new Path2D('M0 0 Q-5 -29 -29 -34 Q-26 -9 0 0');
 const petal=new Path2D('M0 0 Q-31 -24 -22 -41 Q-16 -50 -8 -46 Q-3 -44 2 -54 Q28 -42 0 0');
 function bloom(x,y,r,k){
   d.save();d.translate(x,y);d.scale(r,r);d.rotate(k);
   for(let j=0;j<10;j++){
    d.fillStyle=j<5?'#125d00':'#259800';d.fill(petal);
    d.strokeStyle='#de6200';d.lineWidth=1.8;d.stroke(petal);
    for(let z=-3;z<=3;z++)curve('M0 -2 Q'+(z*3-8)+' -20 '+(z*4-4)+' -39','#50a800',1.);
    if(j===4)d.scale(.66,.66);
    d.rotate(TAU/5+.031);
   }
   d.beginPath();d.arc(0,0,10,0,TAU);d.fillStyle='#ffd830';d.fill();d.restore();
 }
 for(let j=-1;j<=5;j++){
   d.save();d.translate(j*256,0);
   for(const [Y,k] of [[84,1],[262,-1]]){
     d.save();d.translate(0,Y);d.scale(1,k);
     curve('M0 0 C45 -52 85 53 131 1 C153 -28 134 -49 115 -37 C92 -20 135 -9 121 -27 M128 0 C197 -42 196 64 256 0','#cc1b00',2.7);
     for(let h=0;h<5;h++){
       d.save();d.translate(22+52*h,9*sin(4*h));d.rotate(.68+h*.74);
       d.fillStyle='#0a0383';d.fill(leaf);d.strokeStyle='#995000';d.lineWidth=2;d.stroke(leaf);
       curve('M-2 -2 L-26 -31','#cc8200',1.65);d.restore()
     }
     d.restore()
   }
   bloom(0,166,1.22,.3);bloom(133,156,.83,1.5);bloom(68,334,.49,-.77);bloom(191,445,.64,.68);
   for(const [y,w]of [[10,4],[21,1.7],[34,3.2],[300,2],[305,5]]){d.fillStyle='#d64a00';d.fillRect(0,y,256,w)}
   d.restore();
 }
 const t=new T.CanvasTexture(cv);t.anisotropy=8;t.wrapS=T.RepeatWrapping;t.flipY=false;
 return t
}
let ornament;
function material(her){
 const m=new T.MeshStandardMaterial({color:her?0xecd8bb:0xe3dace,roughness:.565,side:T.DoubleSide,vertexColors:true,envMapIntensity:.68});
 m.name=her?'绯云纱':'月华绫';
 m.defines={USE_UV:''};
 m.onBeforeCompile=s=>{
  s.uniforms.uSilk={value:ornament??=embroidery()};
  s.fragmentShader='uniform sampler2D uSilk;\n'+s.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    vec2 vtx=vUv;
    float u=vtx.x,t=vtx.y;
    vec3 brocade=texture2D(uSilk,vec2(u*(${her?'1.':'1.5'}),clamp(t*2.9,0.,1.))).rgb;
    float localPattern=smoothstep(.035,.085,t)*(1.-smoothstep(.31,.36,t));
    vec3 sprays=texture2D(uSilk,vec2(u-.26+sin(t*12.)*.09,clamp(2.36*(t-.47),.0,1.))).rgb;
    brocade=brocade*localPattern+sprays*smoothstep(.47,.528,t)*(1.-smoothstep(.839,.89,t));
    float wire=1.-smoothstep(.0002,.0012,abs(t-.024));
    float decor=${her?'1.':'.29'};
    float hem=1.-smoothstep(.00035,.0016,abs(t-.016));
    float goldThread=min(1.,wire*.51+hem*.32+brocade.r*decor);
    vec2 threadPhase=vec2(u*5710.+sin(t*60.)*4.,t*7190.+sin(u*65.)*3.);
    vec2 w=1.-smoothstep(vec2(1.35),vec2(4.5),fwidth(threadPhase));
    float nap=dot(w*sin(threadPhase),vec2(.054,.041));
    float twist=sin(413.*u+24.*t+sin(31.*u+17.*t)*2.)*.018;
    vec3 yarn=diffuseColor.rgb*(1.+nap+twist);
    yarn=mix(yarn,yarn*${her?'vec3(.89,.33,.29)':'vec3(.74,.79,.81)'},brocade.g*decor*.90);
    yarn=mix(yarn,yarn*vec3(.56,.73,.61),brocade.b*decor);
    diffuseColor.rgb=mix(yarn,vec3(.82,.473,.19)*(1.+nap),goldThread*.94);
  `).replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\nmetalnessFactor=.48*goldThread;')
     .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=.52-.21*goldThread+nap;')
     .replace('#include <opaque_fragment>',`
      float fuzz=pow(saturate(1.-abs(dot(normal,normalize(vViewPosition)))),2.);
      outgoingLight+=diffuseColor.rgb*(fuzz*.24+.045);
      #include <opaque_fragment>`);
 };
 m.customProgramCacheKey=()=> 'clasp-brocade'+her;
 return m;
}

// Replace only the left oversleeve while the live skinned cuff is on.
// The old scanned panel dangles all the way to the knees. Some of its
// vertices are weighted to the torso. A wrist mask by skin weight leaves
// ragged polygons behind, especially on the underside. Flood from the
// wrist through welded rest-pose edges below a seam on the upper arm.
// We retain the old sleeve on the ordinary avatar and on other instances.
export function tailoredArm(actor){
  const {H:{mesh},B}=actor, shell=mesh.geometry, pos=shell.attributes.position;
  const ix=shell.index, n=pos.count, N=ix.count;
  const sk=mesh.skeleton, rest=b=>new V().setFromMatrixPosition(
    sk.boneInverses[sk.bones.indexOf(b)].clone().invert()
  ).applyMatrix4(mesh.bindMatrix.clone().invert());
  const S=rest(B.upperarm_l), E=rest(B.lowerarm_l), W=rest(B.hand_l);
  const ac=E.clone().sub(S), unit=ac.length(), a=ac.divideScalar(unit);
  const root=new Int32Array(n).fill(-1), weld=new Map(),p=new V();
  const find=i=>{let j=i;while(root[j]!==j)j=root[j];while(i!==j){const tmp=root[i];root[i]=j;i=tmp}return j};
  let seed=-1, dist=Infinity;
  for(let j=0;j<n;j++){
    p.fromBufferAttribute(pos,j);
    if(p.y<S.y-unit*4.16||p.z>S.z+.106*unit||p.dot(a)-S.dot(a)<unit*.60)continue;
    // glTF attribute seams may split an edge into duplicate vertices.
    const id=[p.x,p.y,p.z].map(v=>Math.round(v*1e4)).join('/');
    if(!weld.has(id))weld.set(id,j);
    root[j]=weld.get(id);
  }
  for(let j=0;j<N;j+=3){
    const i0=ix.getX(j),i1=ix.getX(j+1),i2=ix.getX(j+2);
    if(root[i0]<0||root[i1]<0||root[i2]<0)continue;
    const r=find(i0);
    root[find(i1)]=r;root[find(i2)]=r;
    const dw=p.fromBufferAttribute(pos,i0).distanceToSquared(W);
    if(dw<dist){dist=dw;seed=i0}
  }
  if(seed<0||dist>unit*unit*.25)return ()=>{};
  const chart=find(seed),holder={geometry:shell};
  if(!cut(holder,i=>root[i]>=0&&find(i)===chart))return ()=>{};
  const folded=holder.geometry;
  const fraction=folded.index.count/N;
  if(!(fraction>.70&&fraction<.985))return ()=>{};
  folded.name='行客 · 接袖';
  return paired=>{mesh.geometry=paired?folded:shell};
}

// Unit ring in the frame normal to the arm. Longitudinal coordinates
// are preserved through elbow flexion so the embroidery cannot swim.
export class Sleeve{
 constructor(scene,patch,actor,free=false,live=false){
    this.actor=actor;this.free=free;this.live=live;
    const her=this.her=actor.k===0;
    const g=new T.BufferGeometry(),N=live?44:72,D=live?36:62;
    this.N=N;this.D=D;
    const indices=[],uv=[],colors=[];
    for(let j=0;j<=D;j++)for(let k=0;k<=N;k++){
      const t=j/D,u=k/N;
      uv.push(u,t);
      let c= .56+.44*S(t,0,.046);
      if(j===1)c*=.77;
      colors.push(c,c,c);
      if(j*k){
         const l=j*(N+1)+k;
         indices.push(l-N-2,l-N-1,l,l-N-2,l,l-1)
      }
    }
    g.setIndex(indices);
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    this.p=new T.BufferAttribute(new Float32Array((N+1)*(D+1)*3),3).setUsage(T.DynamicDrawUsage);
    g.setAttribute('position',this.p);
    const mesh=this.shell=new T.Mesh(g,material(her));
    mesh.frustumCulled=false;mesh.receiveShadow=true;mesh.layers.enable(5);
    mesh.name=her?'青霓 · 银杏大袖':'行客 · 迎风长袖';
    patch.receiver(mesh.material,true);
    scene.add(mesh);
    const kit=free?actor.H.hk[0].detail:actor.kit;
    if(kit?.cuff)kit.cuff.visible=false;
 }
 update(t,flight,axis,i=t*30){
    const {actor:{B,side},her,N,D,shell,p,free}=this,r=free?'l':side;
    const W=point(B['hand_'+r]),E=point(B['lowerarm_'+r]),S0=point(B['upperarm_'+r]);
    // Recenter the generated vertices near zero for stable derivatives.
    shell.position.copy(W);S0.sub(W);E.sub(W);
    const ease=1-S(i,35,54),cushion=S(i,54,67)*(1-S(i,77,93));
    // +sleeveInset always means toward the elbow. The short skin tube
    // runs from the wrist down to -50 mm, allowing a 14–25 mm reveal.
    const push=S(i,51,71);
    const tailored=this.live&&!free;
    const seated=tailored&&!her;
    const inset=seated?.017+.011*push-.007*ease:free?-.056:(her?.015+.018*push-.011*ease:-.042-.033*ease+.018*cushion);
    const start=E.clone().setLength(inset);
    const kit=free?this.actor.H.hk[0].detail:this.actor.kit;
    if(kit?.o){
       const dir=new V(0,0,1).applyQuaternion(kit.o.getWorldQuaternion(new T.Quaternion()));
       if(dir.dot(E)<0)start.lerp(dir.multiplyScalar(-inset),tailored?.32:.76)
    }
    const end=S0.clone().lerp(E,.108);
    
    const mid=E.clone().lerp(end,.075);
    const path=new T.CatmullRomCurve3([start,E.clone().multiplyScalar(.58),mid,end.clone().lerp(E,.46),end],false,'catmullrom',.46);
    const A=new V(),F=new V(),H=new V(),Y=new V(),P=new V(),G=new V(),last=new V();
    const fx=new V(1,0,0).applyQuaternion(axis),breeze=new V(0,0,1).applyQuaternion(axis);
    const take=S(i,55,91),lift=S(i,734,780),snap=S(i,50,61)*(1-S(i,67,85));
    const right=new V(1,0,.066).applyQuaternion(B.root.getWorldQuaternion(new T.Quaternion()));
    for(let j=0;j<=D;j++){
      const s=j/D,inner=j<=2,v=Math.max(0,(j-3)/(D-3));
      const line=.55*v+.45*(1-cos(v*Math.PI))*.5;
      const dp=(line*4),part=Math.min(3,dp|0),k=dp-part;
      path.getPoint(line,A);
      path.getTangent(line,F);
      // A parallel-transport seam, with the under-fold pulled by gravity.
      if(!j){
         H.crossVectors(UP,F);H.addScaledVector(right,.06);
         if(H.lengthSq()<.0001)H.set(1,0,0)
      }
      H.projectOnPlane(F).normalize();Y.crossVectors(F,H).normalize();
      const gain=.64+.36*S(v,.0,.22);
      const offset=inner?[.042,.023,.006][j]:0;
      const swell=S(v,.0,.16);
      const reach=S(v,.05,.49)*(1-S(v,.56,1.));
      let rad=(her?.084:.101)+swell*(her?.034:.032)+reach*(her?.042:.042);
      rad+= (her?.017:.009)*S(v,.50,.76);
      if(her)rad-=.027*reach+.003*swell;
      if(free)rad+=.037*reach+.016*swell;
      if(!her)rad+=.023*reach*(1.-.59*S(v,.11,.39))+.012*swell+.011*(1.-S(v,.06,.51));
      rad+=(.005*sin(54*v+1.42)+.003*sin(66*v))*(1-S(v,.23,.58));
      if(!her)rad*=.831+.066*S(v,.14,.64);
      if(her&&!free)rad*=.934-.091*push-.086*push*(1.-S(v,.17,.38));
      if(seated){
         // Follow the biceps for two rings beyond the cut. The inner
         // fold leaves room for the base of the thumb on extension.
         rad+=.032*S(v,.45,.67)*(1-S(v,.77,.94));
         rad-=.007*(1.-S(v,.01,.20));
      }
      if(inner){
         if(tailored){
           const lining=her?[.051,.055,.066]:[.061,.067,.081];
           rad=Math.max(lining[j],rad*[.49,.686,.868][j])
         }else rad*=[.45,.596,.79][j];
      }
      if(j===3)rad*=.967;
      if(j===4)rad+=.002;
      const bias=S(v,.004,.181)*(1-S(v,.493,.898));
      const deep=her?(free?1.37:.57-.416*push)*bias+.094*reach:(seated?.255:.105)*reach+.01*S(v,.014,.23);
      // Weight and relative airflow meet along a hanging under-arm seam.
      // The lower edge catches a little later than the top of each pleat.
      const fall=.84-.39*take-.35*lift;
      const stream=(free?1.19:.662)*take;
      const wave=2.7*t+3.1*Math.max(t-2.41,0)-v*7.3;
      const spring=sin(wave+.518*cos(v*6+1.69*t));
      const wake=(her?(free?-.363:-.293)*(1+.38*take):0.)+.143*spring-.155*snap;
      // At the shoulder the seam goes back under the doublet.
      const box=1-S(v,.872,1)*.73;
      const roll=.24*sin(4*v+.6*t)+.19*cos(8*v-t*1.41)*flight;
      for(let i=0;i<=N;i++){
        const a=TAU*i/N;
        const c=cos(a),y=sin(a),low=Math.max(0,-y);
        const vol=1.+(.062*cos(5*a-4*v+.66*sin(t*2-3*v))+
             .038*sin(9*a+v*4+roll*1.374)+.016*cos(13*a-12*v)-.031*cos(22*v+3*a+roll))*gain;
        const b=box*vol*rad;
        const load=pow(low,her?1.55:1.92);
        const loose=load*deep;
        const pleat=sin(17.43*v+8.2*low-1.9*t+2.2*c)+.56*cos(39*v-5*low+.95*spring);
        const ripple=(.052+.045*flight)*pleat;
        P.copy(A).addScaledVector(F,offset+.009*sin(4*a+.31)*gain+.004*sin(a*6+v*12));
        P.addScaledVector(H,b*c*(1.+low*.202)).addScaledVector(Y,b*y-loose*(her?.23:.78));
        if(her){
           P.addScaledVector(H,ripple*loose*(.56+.44*c));
           P.addScaledVector(fx,loose*(wake+.035*pleat));
           P.addScaledVector(breeze,loose*(stream+.05*spring+.043*pleat));
           P.y-=loose*(fall-.049*pleat-.047*spring*take);
        }else{
           P.y-=loose*.26;
           if(seated){
             // Inertia follows the local air direction during a bank.
             P.addScaledVector(breeze,loose*(.27*flight+.046*spring));
             P.addScaledVector(fx,loose*(.103*flight+.06*pleat));
             P.y+=loose*(-.219+flight*.311+.058*spring);
           }else P.z+=loose*(flight*.08+.059*sin(t*3.2+2*a+7*v));
        }
        if(her&&!free&&v<.58){
           // A silk cuff may billow but cannot be blown through the
           // wrist. Project back into the half space above its seam.
           const tilt=G.copy(E).normalize();
           const reach=P.dot(tilt),plane=inset-.022+.194*v;
           if(reach<plane)P.addScaledVector(tilt,(plane-reach)*(1.-S(v,.39,.58)));
        }
        p.setXYZ(j*(N+1)+i,P.x,P.y,P.z)
      }
    }
    p.needsUpdate=true;
    shell.geometry.computeVertexNormals();
    const normal=shell.geometry.attributes.normal;
    for(let j=0;j<=D;j++){
      const a=j*(N+1);G.fromBufferAttribute(normal,a).add(last.fromBufferAttribute(normal,a+N)).normalize();
      for(let q of [a,a+N])normal.setXYZ(q,G.x,G.y,G.z);
    }
 }
}

// Wardrobe for the dawn performance. Work in linear light and retain
// threads, painted occlusion and the atlas' original micro normals.
function patchShader(m,key,fn){
 const apply=m.onBeforeCompile,prev=m.customProgramCacheKey();
 m.onBeforeCompile=(sh,r)=>{apply.call(m,sh,r);fn(sh)};
 m.customProgramCacheKey=()=>prev+'·dawn'+key;
 m.needsUpdate=true;
}
export function wardrobe(her,player,live=false){
  sprig(her);
  // The shoulders and the collar belong to the same atlas island as
  // the old sleeves. Trim the submerged sleeve only after the seam.
  const att=her.mesh.geometry.attributes;
  if(att._island)cut(her.mesh,j=>{
     const tag=Math.round(att._island.getX(j)),v=att.position.getY(j),z=Math.abs(att.position.getZ(j));
     return tag===3 && (z>.165||z>.132&&v<.722||z>.101&&v<.646)
  });
  patchShader(her.mesh.material,'body11',s=>{
     // Temple hinges share the hairline but follow the wind; a longer
     // path delay at the tips avoids changing the position at the roots.
     s.vertexShader=s.vertexShader.replace('transformed+=t*t*vec3(.0009*sway+.0007,.00047*sway,.0018*sway+uAir.z*.19);',`
         float a=sign(position.z);
         float launch=smoothstep(1.56,2.27,uTime);
         float flick=smoothstep(1.56,2.10,uTime-t*.056)*(1.-smoothstep(2.14,2.68,uTime-t*.143));
         float inHall=smoothstep(13.75,14.57,uTime)*(1.-smoothstep(15.79,16.57,uTime));
         float wind=launch*(.61+.39*inHall)+.26*flick;
         float slip=.71*wind+.074*sin(uTime*6.-3.*t+2.*a);
         float along=(.883+.117*a)*(.91+.08*sway);
         // Roll along the cheek with approximate arc-length conservation.
         transformed+=t*t*vec3(.0012*sway+.0006-.035*sin(slip)*along,
                         .0008*sway+.036*(1.-cos(slip))*along,
                         .0019*sway+uAir.z*.216+a*.008*sin(slip)+.006*flick);
       `);
     s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
       {
         vec3 pigment=diffuseColor.rgb;
         float v=max(.002,max(pigment.g,max(pigment.b,pigment.r)));
         float bodyMask=(1.-smoothstep(782.,803.,vSkin.y))*smoothstep(8.,95.,vSkin.y);
         float dye=bodyMask*smoothstep(.04,.19,(pigment.g-pigment.r)/v);
         float g=sqrt(v)*1.074;
         float ribbon=1.-smoothstep(.19,.318,g);
         vec3 rose=vec3(.89,.49,.36);
         vec3 cream=mix(rose,vec3(1.,.89,.737),smoothstep(.17,.4,g));
         vec3 silk=cream*(1.19*g+.083);
         silk*=1.+.042*sin(vSkin.z*1.63+vSkin.y*.35)*sin(vSkin.x*.598+vSkin.y*.14);
         diffuseColor.rgb=mix(pigment,silk,dye);
         if(vSkin.x>50.&&vSkin.y>819.&&vSkin.y<913.&&abs(vSkin.w-4.)<.45){
           vec2 p=vec2(vSkin.z+1.36,vSkin.y);
           float cheek=length((abs(p-vec2(0.,862.))-vec2(21.,0.))/vec2(14.4,9.));
           float rose=exp(-cheek*cheek)*smoothstep(63.,77.,vSkin.x);
           float lip=length((p-vec2(0.,840.))/vec2(14.,3.8));
           float vermilion=1.-smoothstep(.62,1.2,lip);
           diffuseColor.rgb*=1.+rose*vec3(.125,-.079,-.037)+vermilion*vec3(.12,-.24,-.105);
           vec2 m=p-vec2(0.,889.4);
           float r=length(m),a=atan(m.x,m.y+.0001),f=cos(a*5.);
           float dist=r-1.63-.68*f;
           float aa=max(.23,fwidth(dist)*.75);
           float blossom=1.-smoothstep(-aa,aa,dist);
           diffuseColor.rgb=mix(diffuseColor.rgb, mix(vec3(.408,.012,.016),vec3(1.,.54,.12),1.-smoothstep(.1,.76,r)),blossom*.87);
         }
       }`);
  });
  if(her.robe)patchShader(her.robe.outer.material,'skirt1',s=>{
    s.fragmentShader=s.fragmentShader
       .replace('vec3(.067,.192,.148),vec3(.012,.067,.065)','vec3(.782,.66,.482),vec3(.536,.562,.471)')
       .replace('vec3(.774,.683,.52)','vec3(.743,.617,.451)')
       .replace('vec3(.78,.474,.168)','vec3(.966,.632,.31)')
       .replace('mix(.48,.031,','mix(.685,.268,');
  });
  patchShader(player.mesh.material,live?'player-live':'player1',s=>{
    if(live){
      // A cool specular glint on the topknot belongs to the hair, not
      // the blue robe. Work in bind coordinates throughout the turn.
      s.vertexShader='centroid varying float vTopknot;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
        vTopknot=max(smoothstep(.818,.855,position.y),
          smoothstep(.657,.696,position.y)*(1.-smoothstep(-.069,-.044,position.x))
            *(1.-smoothstep(.046,.079,abs(position.z))));`);
      s.fragmentShader='centroid varying float vTopknot;\n'+s.fragmentShader;
    }
    s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
        {
           vec3 b=diffuseColor.rgb;
           float mask=smoothstep(.012,.12,(b.b-b.r)/max(b.b,.015));
           ${live?`// A long silhouette triangle may cover a single MSAA sub-sample.
              // Keep colour interpolation inside the material even at the rim.
              float topknot=clamp(vTopknot,0.,1.);
              float ink=topknot*(1.-smoothstep(.17,.29,b.b))*(1.-smoothstep(.018,.058,b.r-b.b));
              mask*=1.-topknot;
              b=mix(b,b*vec3(.398,.385,.401),ink);`:''}
           vec3 thread=vec3(1.,.917,.789)*(.04+.92*sqrt(max(0.,b.b)));
           diffuseColor.rgb=mix(b,thread,mask);
        }`);
  });
}

