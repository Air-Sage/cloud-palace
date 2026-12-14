// 凌云 · 行履. The source robe and the soles share triangles. A pinned
// toe and moving hem would pull those shared faces into long spikes.
// Fit a separate boot to each ankle in bind space. Use exactly the same
// longitudinal tangent as the landing solver up through heel release.
import * as T from 'three';
const V=T.Vector3,ss=T.MathUtils.smoothstep,lerp=T.MathUtils.lerp;
const {sin,cos,PI,abs}=Math;
export function treads(H){
 const mesh=H.mesh,sk=mesh.skeleton,bones=sk.bones.map(b=>b.name);
 const xyz=[],uv=[],rgb=[],J=[],W=[],tri=[],c=new T.Color(),N=48;
 const soles=[];
 const rest=n=>new V().setFromMatrixPosition(sk.boneInverses[n].clone().invert()).applyMatrix4(mesh.bindMatrix.clone().invert());
 const dark=0x413e3f,felt=0x57545a,welt=0x857364,tan=0xb49a7e,
   ivory=0xc3b2a0,silk=0xb9a99c,braid=0xa88958,moon=0xe8d8b1,
   slate=0x414957,slipper=0x66626a,sock=0xa79d92;
 for(const side of [-1,1]){
   const key=side<0?'l':'r',id=b=>bones.indexOf(b+'_'+key);
   const ank=id('foot'),calf=id('calf'),femur=id('thigh');
   const A=rest(ank),K=rest(calf),H=rest(femur);
   // Heel and forefoot are rigidly bound to this ankle. A local point
   // on the outsole remains valid when bones or a rider's scale change.
   const bind=sk.boneInverses[ank].clone().multiply(mesh.bindMatrix);
   soles.push({bone:sk.bones[ank],
     at:new V(A.x+.021,.00014,A.z+.0018*side).applyMatrix4(bind),
     normal:new V(0,1,0).transformDirection(bind),point:new V(),up:new V()});
   // Millimetres per normalised height. Heel and vamp are rigid; the
   // boot shaft transfers progressively to calf, knee and trouser.
   const rows=[
    [.11,-14,27,8,welt],[.12,-38,79,24,dark],[.4,-39,91,28,welt],
    [1.4,-40,98,30,dark],[3.7,-40,98,30,felt],
    [4.1,-40.3,98.4,30.3,tan],[5,-40.2,98.2,30.2,welt],[6.5,-40,98,30,tan],
    [7,-39.7,97.8,30.1,ivory],[7.8,-40,97.9,30,dark],[8.6,-39.8,98,29,slate],
    [10.3,-39.2,98,28.8,slipper],[12.1,-39.,97.3,28.9,slipper],
    [14.1,-38.5,96.4,28.7,braid],[14.8,-38,96,28.6,ivory],
    [16,-37,93,28.5,felt],[21,-36,90,28.4,felt],[26,-35,83,27.7,slipper],
    [29,-35,76,27.1,slipper],[33,-34,62,26.4,slipper],
    [38,-34,49,26.3,slate],[44,-33,41,26,slate],[49,-32,37,26.,slate],
    [50,-32.4,37.3,26.3,braid],[51,-32,37,26,braid],
    [52,-31,36,26.1,slate],[62,-29,34,25,slate],[68,-30,34,26,slipper],
    [70,-31,35,27,slate],[76,-31,34,26.4,slate],[84,-31,35,26,slate],
    [91,-31.6,36,26.7,slate],[93,-32,36,26.8,braid],[94,-32,36,26.8,moon],
    [96,-32,35.5,26.5,slate],[101,-32,37,27,slate],[103,-32,37,27.2,tan],
    [104,-31,36,27.2,welt],[105,-30,34,24,sock],[108,-36,39,32,silk],
    [120,-38,42,34,ivory],[128,-39,44,34,ivory],[135,-37,44,30,sock],
    [141,-41,45,36,silk],[161,-45,47,39,silk],[195,-47,46,42,silk],
    [218,-46,43,39,silk],[250,-41,41,35,sock],[284,-38,36,34,sock],
    [310,-39,40,36,sock],[360,-43,45,39,sock],[411,-48,44,41,sock],
    [458,-6,6,6,sock]];
   const start=xyz.length/3;
   for(const [j,[h,x0,x1,r,color]] of rows.entries()){
     const y=h*.001,leg=ss(y,.043,.087),thigh=ss(y,K.y-.055,K.y+.057);
     const onleg=new V().lerpVectors(A,K,ss(y,A.y,K.y)).lerp(H,ss(y,K.y,H.y));
     const cloth=ss(h,103,128);
     for(let k=0;k<=N;k++){
       const a=2*PI*k/N,ca=cos(a),sa=sin(a);
       const blade=(.5+.5*Math.sign(ca)*abs(ca)**.83);
       let x=lerp(x0,x1,blade);
       const vamp=1.-ss(h,39,63),toe=ss(x,87,101)*vamp;
       const crease=sin(11*a+.041*h)*.63+sin(15*a+.072*h)*.37;
       const width=1.+vamp*(-.08+.12*ss(x,8,52)-.128*Math.exp(-(((x-12)/24)**2)));
       const z=r*width*sa*(1+cloth*.067*crease)+.087*side*x*vamp;
       const rise=toe*(6.79+ss(h,5,16)*2.34)+cloth*2.32*crease;
       xyz.push(onleg.x+x*.001,y+rise*.001,onleg.z+z*.001);
       c.set(color).multiplyScalar((1.-.44*ss(h,80,185))*(.95+.051*cos(a)+.064*cloth*crease));
       rgb.push(c.r,c.g,c.b);uv.push(k/N,h);
       J.push(ank,calf,femur,0);W.push(1.-leg,leg*(1.-thigh),leg*thigh,0);
       if(j&&k){
         const m=start+j*(N+1)+k;
         tri.push(m-N-2,m-1,m,m-N-2,m,m-N-1)
       }
     }
   }
 }
 const g=new T.BufferGeometry();
 const data=(n,v,d)=>g.setAttribute(n,new T.Float32BufferAttribute(v,d));
 data('position',xyz,3);data('uv',uv,2);data('color',rgb,3);
 g.setAttribute('skinIndex',new T.Uint16BufferAttribute(J,4));data('skinWeight',W,4);
 g.setIndex(tri);g.computeVertexNormals();
 const boot=new T.SkinnedMesh(g,new T.MeshStandardMaterial({
    vertexColors:true,side:T.DoubleSide,roughness:.72,envMapIntensity:.66}));
 boot.name='行履 · 沉墨织金';boot.frustumCulled=false;
 boot.userData.soles=soles;
 boot.bindMode=mesh.bindMode;boot.bind(sk,mesh.bindMatrix);
 boot.position.copy(mesh.position);boot.scale.copy(mesh.scale);boot.quaternion.copy(mesh.quaternion);
 mesh.parent.add(boot);
 const m=mesh.material,old=m.onBeforeCompile,code=m.customProgramCacheKey();
 m.onBeforeCompile=(s,r)=>{
    old.call(m,s,r);
    s.vertexShader='varying vec3 vCut;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vCut=position;');
    s.fragmentShader='varying vec3 vCut;\n'+s.fragmentShader.replace('#include <roughnessmap_fragment>',`
       #include <roughnessmap_fragment>
       float h=vCut.y-.102-.003*sin(29.*vCut.z)-.012*smoothstep(.0,.10,vCut.x);
       if(h<.0)discard;
       if(h<.012) {
          float w=smoothstep(.0,.0014,h)*(1.-smoothstep(.005,.007,h));
          float fine=1.-smoothstep(.0004,.0015,abs(h-.009));
          diffuseColor.rgb*=.71+.29*smoothstep(.001,.013,h);
          diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.04,.83,.57),w+.78*fine);
       }
    `);
 };
 m.customProgramCacheKey=()=>code+'tread1';m.needsUpdate=true;
 return boot;
}


// Woven apron panel spanning the two stepping knees. Solve the silhouette
// in leg space, where the shin travels relative to the belt, not by
// offsetting the projected image. The folds stay in fabric coordinates.
export function courtTrain(scene,actor,live=false){
 const N=live?48:84,M=live?24:34, count=(N+1)*(M+1);
 const g=new T.BufferGeometry(),tri=[];
 const a=new T.Float32BufferAttribute(new Float32Array(count*3),3);
 a.setUsage(T.DynamicDrawUsage);
 const rgb=[],col=new T.Color();
 const fringe=new T.Color(0xceb58f);
 for(let j=0;j<=M;j++){
    for(let i=0;i<=N;i++){
       const k=j*(N+1)+i,u=i/N,v=j/M;
       col.set(0xe0d5c4).lerp(fringe,j===M-1||i===32?.69:j===M-2||i===34?.37:.04);
       const blue=cos((u-.5)*37.7+v*v*.1);
       col.multiplyScalar((.826+.071*cos((u-.5)*75.3982)+.033*blue)*(.75+.25*ss(v,.0,.19)));
       rgb.push(...col.toArray());
       if(i&&j)tri.push(k-N-2,k-N-1,k,k-N-2,k,k-1);
    }
 }
 g.setAttribute('position',a);g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));g.setIndex(tri);
 const m=new T.MeshStandardMaterial({side:T.DoubleSide,roughness:.69,envMapIntensity:.48,vertexColors:true});
 const mesh=new T.Mesh(g,m);mesh.name='行客 · 压襟';mesh.receiveShadow=true;mesh.frustumCulled=false;scene.add(mesh);
 const edge=new V(),gap=new V(),tmp=new V();
 const {B,fig}=actor,b=n=>B[n].getWorldPosition(new V());
 const q=new T.Quaternion(),legaxis=new V(),u=new V(),n=new V(),p=new V(),h=new V(),c=new V();
 const ctr=(x,y)=>x.clone().lerp(y,.5);
 const anchors=['l','r'];
 return (pose,z,visible)=>{
   mesh.visible=visible;
   if(!visible)return;
   fig.root.getWorldQuaternion(q);
   const top=b('spine_01').lerp(b('spine_02'),.25);
   mesh.position.copy(top);
   const legs=anchors.map(s=>['thigh_','calf_','foot_'].map(r=>b(r+s).sub(top)));
   const ends=ctr(legs[0][2],legs[1][2]);
   const i=pose.gait??pose.i,f=ss(i,66,99)*(1-(pose.live?.seat||0)),t=pose.live?.clock??i/30;
   legaxis.set(0,-1,0).applyQuaternion(q).lerp(ends.clone().normalize(),.63-.16*f).normalize();
   u.set(1,0,0).applyQuaternion(q).projectOnPlane(legaxis).normalize();
   n.crossVectors(legaxis,u).normalize();
   const knots=legs.map(L=>L.map(p=>[legaxis.dot(p),u.dot(p),n.dot(p)]));
   const arc=knots.map(([v,k,a])=>{
     const sh=Math.max(.01,k[0]),end=Math.max(sh+.1,a[0]);
     return [sh,k[1],k[2],end,a[1],a[2],v[1],v[2]];
   });
   const len=lerp(ends.length()-.183,1.884,.22+.78*f);
   for(let j=0;j<=M;j++){
      const v=j/M,d=len*v,grow=ss(v,0,.21),sw=ss(v,.13,1),release=ss(v,.46,.97);
      const wind=sin(3.45*t-5.6*v+.33),flow=f*sw;
      let lead=-1,lateral=.145;
      for(let [k,x,y,e,ankX,ankY,hipX,hipY] of arc){
         const frac=d/k,bend=ss(frac,.015,.97),hang=ss(d,k,e);
         const knee=x*bend+hipX*(1.-bend);
         lateral=Math.max(lateral,abs(lerp(knee,ankX,hang*.63))+.145);
         const gap=e-k;
         const adv=(y+.165)*ss(frac,.0,.94);
         lead=Math.max(lead,lerp(adv,ankY+.217,.69*ss(d,k-.023,e+.04)));
      }
      const width=lerp(.192,lateral+.018+.026*v,grow);
      const depth=lerp(.106,Math.max(.287+.027*sw,lead+.062),ss(v,.0,.168));
      const off=.045*wind*sw+.112*flow;
      for(let k=0;k<=N;k++){
         const r=k/N,A=(r-.5)*4.88+off+.156*v*v*sin(6.28*r+2.9)+.11*v*wind;
         const wave=(r-.5)*75.398+sw*(1.056*wind+.49*sin(4.*A-v*3.4))+1.46*cos(4.32*A+v);
         const fold=cos(wave)*(.74+.25*sin(9.4*A+1.6*v))+.41*cos(wave*1.85-.42*sin(2.36*t));
         const ripple=sin(2.6*t-v*6.4+r*7);
         const slack=(.026*fold+.021*sin(37.7*r-.33*wind+.4))*grow;
         const widthR=(width+slack+.052*release);
         const x=sin(A)*widthR+sw*wind*.021;
         const rise=cos(A);
         const y=rise*Math.min(depth,.369)+Math.max(depth-.369,0)*ss(rise,-.562,.66)-.115*flow+.038*release*ripple+slack;
         const drop=d-.197*sw*release*(.53+.47*cos(A*1.9))-.088*ss(v,.77,1)*(1.-f)+sw*.035*sin(4.6*A+1.4*wind);
         p.copy(legaxis).multiplyScalar(drop).addScaledVector(u,x).addScaledVector(n,y);
         // Limit the spacing from both shin and thigh capsules, even
         // at the flexed knee. Use a C1 fillet to avoid a hard ridge.
         for(const L of legs)for(let s=0;s<2;s++){
            edge.subVectors(L[s+1],L[s]);
            const q=gap.subVectors(p,L[s]).dot(edge)/edge.lengthSq();
            gap.addScaledVector(edge,-T.MathUtils.clamp(q,0,1));
            const dist=gap.length(),inflate=.193+.031*(1.-ss(v,.34,.63));
            const d=inflate-dist;
            if(d>-.048){
                const amount=d<.048?(d+.048)*(d+.048)/.192:d;
                const feather=ss(v,.023,.21);
                p.addScaledVector(gap,amount*feather/Math.max(.015,dist));
            }
         }
         a.setXYZ(j*(N+1)+k,p.x,p.y,p.z)
      }
   }
   a.needsUpdate=true;g.computeVertexNormals();
 };
}

