// 青霓 · 挽髻. The bun, the nape and the 3 passes in the plait have
// different flow. Do not use the light painted into the single-view atlas
// as a specular map. Each sweep carries its own tangent through skinning.
import * as T from 'three';
import {SUN} from './gfx.js';
import {hairLight} from './qingni-tail.js';
const {sin,cos,PI,abs,max,min}=Math;
const V=T.Vector3, TWOPI=2*PI, mix=T.MathUtils.lerp, ss=T.MathUtils.smoothstep;

// Sample the actual back contour and weights after the P2 lock profile
// has been fitted. Make one small yz acceleration structure, then retain
// just the sweeps. Position is in thousandths of the source height.
function nape(mesh){
  const {attributes:a,index}=mesh.geometry;
  const {position:P,_island:index0,skinIndex:J,skinWeight:W}=a;
  const lines=Array.from({length:55},()=>[]);
  const head=mesh.skeleton.bones.findIndex(b=>b.name==='head');
  if(!index0||head<0)return;
  const H=[[head,0,0,0],[1,0,0,0]];
  const row=y=>max(0,min(lines.length-1,Math.floor((y-600)/6)));
  const val=(i)=>new V().fromBufferAttribute(P,i).multiplyScalar(1000);
  for(let f=0;f<index.count;f+=3){
    const A=index.getX(f);if(Math.round(index0.getX(A))!==2)continue;
    const B=index.getX(f+1),C=index.getX(f+2);
    const o=val(A),p=val(B),q=val(C);
    const lo=row(min(o.y,p.y,q.y)),hi=row(max(o.y,p.y,q.y));
    const v=p.sub(o),w=q.sub(o);
    const d=v.y*w.z-w.y*v.z;
    if(abs(d)<.0001)continue;
    const tri={o,v,w,id:[A,B,C],det:1/d};
    for(let j=lo;j<=hi;j++)lines[j].push(tri);
  }
  function at(y,z){
    let x=Infinity,best=null;
    for(const q of lines[row(y)]){
      const {v,w,o,det}=q,dy=y-o.y,dz=z-o.z;
      const s=(dy*w.z-dz*w.y)*det,t=(dz*v.y-dy*v.z)*det;
      if(Math.min(s,t,1-s-t)<-.00002)continue;
      const xx=o.x+s*v.x+t*w.x;
      if(xx<x){x=xx;best=[q.id,[1-s-t,s,t]];}
    }
    if(!best)return;
    const wt=new Map();
    for(let j=0;j<3;j++){
      const ix=best[0][j],f=best[1][j];
      for(let k=0;k<=3;k++){
        const b=J.getComponent(ix,k),w=W.getComponent(ix,k)*f;
        if(w>0)wt.set(b,(wt.get(b)||0)+w);
      }
    }
    const xs=Array.from(wt).sort((a,b)=>b[1]-a[1]).slice(0,4);
    const sum=xs.reduce((r,q)=>r+q[1],0);
    while(xs.length<4)xs.push([0,0]);
    return {x,y,z,jw:[xs.map(p=>p[0]),xs.map(p=>p[1]/sum)]};
  }
  return {at,head:H};
}
// Fine flyaways around the actual sections. Add to the existing lash
// and baby-hair draw so no extra alpha pass is needed.
function silkFringe(ribbons){
 if(!ribbons)return;
 const g=ribbons.geometry,index=[],banks={};
 for(const k of Object.keys(g.attributes))banks[k]=[];
 const {position,normal,skinIndex,skinWeight,lock,lidDelta}=banks;
 const first=g.attributes.position.count;
 let seed=64973;
 const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
 function weave(P,D,J,W,offset,n,ns){
    const bun=ns>9;
    const amount=bun?27:ns===8?12:7;
    for(let k=0;k<amount;k++){
       const phase=TWOPI*rand(),length=min(n-1,9+Math.floor(14*rand()));
       const start=Math.floor((n-length)*rand());
       const stripe=rand()*ns,width=.105+rand()*.162,extra=.67+rand()**3*(bun?3.7:2.1);
       const gleam=.12+1.03*rand();
       const tangent=new V(),way=new V(),v=new V();
       const spot=j=>{
          const r=(j-start)/length;
          const d=stripe+.96*sin(phase+1.83*r)+.24*cos(5.4*r+phase);
          const f=d-Math.floor(d);
          const a=offset+j*(ns+1)+(Math.floor(d)+ns*2)%ns;
          const h=(Math.sin(PI*r)*extra-.39)*.001;
          way.fromArray(D,3*a).lerp(v.fromArray(D,3*a+3),f).normalize();
          return new V().fromArray(P,3*a).lerp(v.fromArray(P,3*a+3),f).addScaledVector(way,h);
       };
       let prior=spot(start),pt=prior;
       for(let j=start;j<=start+length;j++){
          const next=j>=start+length?pt:spot(j+1),r=(j-start)/length;
          tangent.subVectors(next,prior).normalize();
          const d=4*(offset+j*(ns+1));
          const w=width*(.07+.93*Math.sin(PI*r));
          const i=first+position.length/3;
          for(const dir of [-1,1]){
              position.push(pt.x,pt.y,pt.z);normal.push(tangent.x,tangent.y,tangent.z);
              skinIndex.push(J[d],J[d+1],J[d+2],J[d+3]);skinWeight.push(W[d],W[d+1],W[d+2],W[d+3]);
              lidDelta.push(0,0);lock.push(w*dir,gleam,.042*Math.sin(PI*r),phase+r*2.43);
          }
          if(j>start)index.push(i-2,i-1,i,i,i-1,i+1);
          prior=pt;pt=next;
       }
    }
 }
 function complete(){
    const layer=new T.BufferGeometry();
    for(const [k,a]of Object.entries(g.attributes)){
       const arr=new a.array.constructor(a.array.length+banks[k].length);
       arr.set(a.array);arr.set(banks[k],a.array.length);
       layer.setAttribute(k,new T.BufferAttribute(arr,a.itemSize,a.normalized));
    }
    layer.setIndex(Array.from(g.index.array).concat(index));ribbons.geometry=layer;g.dispose();
 }
 return {weave,complete};
}

function sweepData(mesh,fringe){
  const fit=nape(mesh);if(!fit)return;
  const P=[],N=[],J=[],W=[],B=[],I=[],F=[];
  let seed=546758;
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const back=new V(-1,0,0);
  function tube(p,ns,color,axis=back,twist=0){
    const start=P.length/3,phase=TWOPI*rand();
    const last=p.length-1;
    let U=axis.clone(),D=new V(),Z=new V(),normal=new V();
    const q=new V();
    for(let j=0;j<=last;j++){
       const {c,rx,rz,jw=fit.head,shade=1}=p[j],t=j/last;
       D.subVectors(p[min(last,j+1)].c,p[max(0,j-1)].c).normalize();
       U.addScaledVector(D,-U.dot(D));
       if(U.lengthSq()<.001)U.crossVectors(D,abs(D.y)<.83?new V(0,1,0):back);
       U.normalize();Z.crossVectors(D,U).normalize();
       const angle=twist*t+.10*sin(9.6*t+phase);
       for(let i=0;i<=ns;i++){
          const phi=TWOPI*i/ns,a=phi+angle;
          const rib=1+.043*sin(3*phi+4.7*t+phase)+.022*sin(5*phi-6.2*t);
          const y=sin(phi)*rz,x=cos(phi)*rx;
          const h=cos(angle),b=sin(angle);
          q.copy(c).addScaledVector(U,rib*(x*h-y*b)).addScaledVector(Z,rib*(x*b+y*h));
          normal.copy(U).multiplyScalar(cos(phi)/rx*h-sin(phi)/rz*b).addScaledVector(Z,cos(phi)/rx*b+sin(phi)/rz*h).normalize();
          if(color<0){
            q.z-=4.6;
            q.x+=2.2;
          }
          P.push(q.x*.001,q.y*.001,q.z*.001);N.push(normal.x,normal.y,normal.z);
          J.push(...jw[0]);W.push(...jw[1]);B.push(D.x,D.y,D.z);
          F.push(i/ns,t,color*shade,phase);
          if(i&&j){
             const r=start+j*(ns+1)+i,l=r-ns-1;I.push(l-1,l,r-1,l,r,r-1);
          }
       }
    }
    if(color>0)fringe?.weave(P,N,J,W,start,last,ns);
  }
  // The direction of all three strands is defined by one advancing
  // phase. Two crossings per wave, each time on a different side.
  const hairZ=y=>.92+1.74*ss(y,690,790)-2.9*ss(y,840,895);
  for(let strand=0;strand<3;strand++){
    const points=[];
    for(let j=0;j<=180;j++){
       const t=j/180,y=913-291*t,scale=(1-.61*ss(t,.86,1))*(.79+.21*ss(t,.01,.11));
       const a=strand*TWOPI/3+t*TWOPI*5.1+.38*sin(t*6.3);
       const z=hairZ(y)+scale*6.4*sin(a);
       const e=fit.at(y,z);if(!e)continue;
       const alt=sin(a*2);
       const c=new V(e.x+1.6*ss(t,.93,1)-scale*(1.22+alt*2.36),y,z);
       points.push({c,rx:3.12*scale,rz:3.72*scale,jw:e.jw,shade:.86+.23*alt});
    }
    tube(points,8,.713+strand*.061,back,-1.1);
  }
  // Layer long tapered sweeps into the nape. Preserve the original
  // silhouette and the surfaces behind the collar on a turn.
  for(const side of [-1,1]){
    for(let j=0;j<8;j++){
      const points=[],z0=10.9+5.33*j+1.23*rand(),bend=1.5+2.*rand(),phase=rand()*TWOPI;
      const end=624+1.32*j+7*rand();
      const start=932-2.5*j-7.*rand();
      for(let i=0;i<=48;i++){
        const t=i/48,y=mix(start,end,t);
        const k=.24+.76*ss(y,615,730);
        const z=hairZ(y)+side*(z0+bend*sin(phase+5.1*t)+3*sin(11*t)*j/8)*k*(1-.28*(1-ss(t,.02,.25)));
        const e=fit.at(y,z);
        if(!e)continue;
        const open=ss(t,0,.13)*(1-ss(t,.8,.99));
        const layer=3.71-2.83*open+.49*sin(13*t+phase);
        points.push({c:new V(e.x+layer,y,z),rx:2.21*open+.18,rz:4.53*k*open+.115,jw:e.jw,
          shade:.79+.185*open});
      }
      if(points.length>5)tube(points,7,.74+rand()*.32,back,rand()*.54-.27);
    }
  }
  // The base roll sits under two interleaved loops and a raised knot.
  // Vary both the cross section and the lay of the filaments at the bend.
  function coil(knots,r,dy,twist,tone,n=41,ns=14){
     const path=new T.CatmullRomCurve3(knots.map(x=>new V(...x)));
     const points=path.getSpacedPoints(n).map((c,j)=>{
       const t=j/n,q=.13+.87*ss(t,0,.189)*(1-ss(t,.816,1));
       return {c,rx:r*(.06+.94*q),rz:dy*(.09+.91*q),shade:(.76+.24*q)*(.94+.06*cos(8.*t))};
     });
     tube(points,ns,tone,back,twist);
  }
  coil([[0,931,2],[-10,917,-14],[-29,919,-27],[-36,914,-7],[-31,917,19],[-17,921,30],[-5,936,17],[1,949,0]],13.05,15.25,1.2,.83);
  coil([[12,930,-17],[4,948,-29],[-11,966,-34],[-33,957,-27],[-37,945,-21],[-24,932,-15],[-11,930,7],[2,941,16]],16,17.1,1.54,.89);
  coil([[4,936,10],[-8,935,24],[-25,943,30],[-27,959,28],[-16,976,18],[2,978,5],[16,965,-6],[15,953,-17]],16.2,16.6,-1.48,.96);
  coil([[-9,930,0],[6,942,18],[9,963,21],[-9,974,14],[-27,979,1],[-36,968,-5],[-41,951,3],[-37,943,20],[-25,935,31],[-10,937,31],[0,942,15]],13.7,17.95,-1.6,1.,55,16);
  coil([[2,955,9],[16,967,2],[20,976,-14],[8,980,-23],[-14,975,-22],[-21,963,-17],[-15,946,-7],[2,938,7]],11.4,13.,2.,.81);
  coil([[-5,932,26],[-19,933,31],[-42,944,20],[-48,960,8],[-40,976,-2],[-24,983,-15],[-15,970,-29],[0,959,-21]],5.24,6.3,1.08,.80,54,10);
  coil([[12,939,-20],[-13,942,-36],[-31,957,-38],[-30,969,-27],[-17,979,-17],[-6,986,-6],[5,982,14],[12,962,29],[7,948,24]],6.25,8.2,1.66,.93,48,10);
  // One small spray, balanced against her original crescent at the
  // opposite temple. Its pin goes through the twist, never past the face.
  function twig(points,r,id=1){
    const path=new T.CatmullRomCurve3(points.map(p=>new V(...p)));
    tube(path.getSpacedPoints(21).map((c,i)=>({c,rx:r,rz:r})),6,-id);
  }
  function bead(origin,axis,len,rad,flat,id=2,curve=0){
    const c=new V(...origin),Y=new V(...axis).normalize();
    const pts=Array.from({length:10},(_,i)=>{
       const a=i/9*PI,p=c.clone().addScaledVector(Y,-len*cos(a));
       p.x-=curve*sin(a);
       return {c:p,rx:.006+flat*sin(a),rz:.006+rad*sin(a)};
    });
    tube(pts,10,-id,abs(Y.x)<.82?back:new V(0,1,0));
  }
  twig([[6,941,0],[-24,937,19],[-40,934,33],[-43.2,930,39],[-44.2,920,43],[-38.9,913,46]],.79);
  twig([[-41,934,37],[-41.8,939,44],[-31.6,950,48],[-25.3,955,47]],.48);
  twig([[-42,925,42],[-40,923,47],[-30,923,52],[-25,919,54]],.50);
  twig([[-42,930,39],[-47,928,34],[-47,924,25],[-47,921,19]],.43);
  bead([-36,946,46.7],[.63,.78,.31],7.1,2.53,1.69,3,1.45);
  bead([-32,922.6,51.2],[.90,.03,.49],6.6,2.24,1.54,3,.9);
  bead([-42.5,918,43.7],[.43,-.88,.24],5.8,2.24,1.63,3,1.3);
  bead([-47,925,30],[-.28,-.29,-.84],4.7,1.72,1.05,1,1.3);
  for(const p of [[-25,955,47],[-25,919,54],[-39,913,46],[-47,921,19]])
    bead(p,[0,1,0],1.38,1.45,1.45,2);
  for(let j=0;j<5;j++){
     const a=j*2*PI/5,r=4.85;
     const axis=[sin(a)*.53,cos(a),sin(a)*.86];
     bead([-45+axis[0]*r,932+axis[1]*r,39.8+axis[2]*r],axis,4.93,2.57,1.15,2,1.34);
     const b=a+.63;
     bead([-45+sin(b)*2.6,932+cos(b)*5,40+sin(b)*4.3],[.45*sin(b),cos(b),sin(b)],4.9,1.16,.8,1,.5);
  }
  bead([-46.5,932,40.7],[0,1,0],3.95,3.9,1.84,1);
  bead([-47.64,932,41.28],[0,1,0],3.17,3.15,2.36,3);
  // A rolled lock across the join at the nape. It gathers the sides
  // under the ribbon of the main knot.
  coil([[4,895,-23],[-14,898,-39],[-29,903,-31],[-35,904,-14],[-33,905,2],[-32,909,23],[-19,917,37],[1,922,25]],7.3,6.1,-.57,.83,36,11);
  const g=new T.BufferGeometry();
  for(const [attr,size,buffer]of[['position',3,P],['normal',3,N],['flow',3,B],['filament',4,F],['skinWeight',4,W]])
      g.setAttribute(attr,new T.Float32BufferAttribute(buffer,size));
  g.setAttribute('skinIndex',new T.Uint16BufferAttribute(J,4));
  g.setIndex(I);g.computeBoundingSphere();return g;
}

function filaments(){
 const w=512,h=96,d=new Uint8Array(w*h*4);
 let v0=70651;
 const R=()=>((v0=Math.imul(1664525,v0)+1013904223>>>0)/4294967296);
 const n=Array.from({length:w},()=>R()+R()-1);
 function sample(a){
    const s=Math.floor(a),t=ss(a-s,0,1);
    return mix(n[s&511],n[(s+1)&511],t);
 }
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const v=j/h*TWOPI,u=i/w*TWOPI;
    let k=i+.85*sin(v+5*u)+.74*cos(9*u-2*v)+.77*cos(2*u+3*v);
    const l=.74*sample(104+k/8)+.4*sample(34+k/32);
    const fine=.62*sample(k)+.26*sample(71+k*.5)+.13*sample(k*2);
    const glint=sample(230+k*.25+.94*sin(2*v+u));
    const idx=4*(j*w+i);
    d[idx]=T.MathUtils.clamp(128+l*123,0,255);
    d[idx+1]=T.MathUtils.clamp(128+fine*168,0,255);
    d[idx+2]=T.MathUtils.clamp(128+glint*125,0,255);
    d[idx+3]=255;
 }
 const t=new T.DataTexture(d,w,h,T.RGBAFormat);
 t.wrapS=t.wrapT=T.RepeatWrapping;t.generateMipmaps=t.needsUpdate=true;
 t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.anisotropy=4;
 return t;
}
function hairSurface(){
 const m=new T.ShaderMaterial({
   uniforms:{uSun:{value:new V()},uComb:{value:filaments()}},
   vertexShader:`
     #include <common>
     #include <skinning_pars_vertex>
     attribute vec3 flow;
     attribute vec4 filament;
     varying vec4 ribbon;
     varying vec3 dir,norm,sight;
     void main(){
        #include <skinbase_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        mat3 pose=mat3(modelViewMatrix*bindMatrixInverse*
          (boneMatX*skinWeight.x+boneMatY*skinWeight.y+boneMatZ*skinWeight.z+boneMatW*skinWeight.w)*bindMatrix);
        vec4 point=modelViewMatrix*vec4(transformed,1.);
        dir=normalize(pose*flow);norm=normalize(pose*normal);sight=-point.xyz;ribbon=filament;
        gl_Position=projectionMatrix*point;
     }`,
   fragmentShader:hairLight+`
     uniform sampler2D uComb;
     varying vec4 ribbon;
     varying vec3 dir,norm,sight;
     void main(){
        float x=ribbon.x*6.283185,y=ribbon.y,k=ribbon.w;
        float tx=ribbon.x+.0078*sin(x*3.+y*5.4+k)+.0074*sin(x+7.4*y)+.0143*sin(y*4.5+x*4.0+k);
        vec3 fuzz=texture2D(uComb,vec2(tx+k*.23,y*1.4+k)).rgb*2.-1.;
        float coarse=sin(x*4.+y*6.+k)*.09;
        float line=fuzz.x*.51+fuzz.y*.73+coarse;
        vec3 V=normalize(sight),N=normalize(norm),T=normalize(dir);
        float edge=clamp(dot(V,N),0.,1.);
        float shade=.62+.38*edge;
        float hue=ribbon.z*(1.+.47*line);
        float strand=clamp(.148*fuzz.z+.105*fuzz.y+.06*sin(x*3.+k),-.24,.24);
        vec3 light=shine(T,V,N,max(0.,ribbon.z*(.65+.70*line)),hue,strand);
        vec3 spec=normalize(vec3(-.16,.81,.52)+V);
        float sheen=lobe(dot(T,spec),.04+strand,14.);
        float wide=lobe(dot(T,V),.12+strand,9.);
        float sheen2=lobe(dot(T,normalize(V+uSun)),-.154+strand,47.);
        float glint=pow(max(.0,fuzz.y+.57*fuzz.x),2.)+.075;
        float sky=.31+.69*clamp(.58+.51*N.y,.0,1.);
        light=light*vec3(.71,.72,.76)+sky*(.45+.55*hue)*(
            vec3(.062,.058,.052)*sheen*(.32+glint)+
            vec3(.022,.022,.024)*wide*(.7+glint)+vec3(.101,.082,.06)*sheen2*(.12+glint));
        float shadow=shade*(.92+.14*sin(3.*x+k+1.7*y));
        vec3 finalColor=light*shadow;
        if(ribbon.z<0.){
           bool pearl=ribbon.z< -1.5&&ribbon.z> -2.5,jade=ribbon.z< -2.5;
           float face=clamp(.57+.53*dot(N,uSun),0.,1.);
           vec3 tint=pearl?vec3(.915,.873,.709):jade?vec3(.054,.251,.223):vec3(.836,.451,.132);
           float feather=pow(1.-edge,2.2);
           vec3 sky=normalize(vec3(-.34,.66,.73)+V);
           float reflection=pow(max(0.,dot(sky,N)),pearl?14.:43.);
           float sun=pow(max(0.,dot(normalize(V+uSun),N)),36.);
           finalColor=tint*(.24+.84*face+.36*feather)+vec3(.63,.66,.69)*reflection*.78+
             vec3(1.8,1.61,1.24)*sun+feather*(jade?.14:.062);
        }
        gl_FragColor=vec4(finalColor,1.);
     }`
 });
 return m;
}
export function coiled(mesh,ribbons){
 const fringe=silkFringe(ribbons);
 const g=sweepData(mesh,fringe);if(!g)return;
 fringe?.complete();
 const m=hairSurface(),o=new T.SkinnedMesh(g,m);
 o.name='青霓 · 叠髻与三股编发';o.frustumCulled=false;
 o.bindMode=mesh.bindMode;o.bind(mesh.skeleton,mesh.bindMatrix);
 o.position.copy(mesh.position);o.scale.copy(mesh.scale);o.quaternion.copy(mesh.quaternion);
 o.onBeforeRender=(r,s,c)=>{m.uniforms.uSun.value.copy(SUN).transformDirection(c.matrixWorldInverse)};
 mesh.parent.add(o);
 return o;
}

