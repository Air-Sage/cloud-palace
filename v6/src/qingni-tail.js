// Secondary groom for Qingni. Bind axes match qingni_p2: X to the
// front, Z to her right. Only the short, solid end of the braid is retired.
// All pieces are authored in the same space as the original fifth lock.
import * as THREE from 'three';
import {SUN} from './gfx.js';
const {sin,cos,PI,exp,pow}=Math,TAU=2*PI,V=THREE.Vector3,M=THREE.MathUtils;
const MAX=.253,SEGS=10,SEG=MAX/SEGS;
const ss=(t,a,b)=>M.smoothstep(t,a,b);

// A conical damask wrap, brass edges, crossed cord and a jade setting.
// A single vertex-colour mesh keeps all of the binding in one draw.
function binding(){
 const p=[],c=[],ix=[],uv=[];
 const jade=0x23615d, ink=0x103e3b, brass=0xc18845,gold=0xeab970;
 function surface(n,m,fn){
    const start=p.length/3,col=new THREE.Color();
    for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
      const [x,y,z,id,k=1]=fn(i/n*TAU,j/m,j);
      p.push(x*.001,y*.001,z*.001);
      col.set(id);c.push(...col.multiplyScalar(k).toArray());uv.push(i/n,j/m);
      if(i&&j){
        const a=start+j*(n+1)+i,b=a-n-1;
        ix.push(b-1,b,a-1,b,a,a-1);
      }
    }
 }
 const rings=[
   [8.3,13.2,18.8,ink],[8.2,15.6,21.3,brass],[7.8,16,21.7,gold],
   [6.6,16.2,21.4,brass],[6,15.1,20.8,ink],[3.7,15.1,20.1,jade],
   [1,14,19.8,jade],[-4,13.6,18.9,ink],[-6,13.5,18.4,jade],
   [-7.6,13.5,18.2,jade],[-8,13.97,18.6,brass],[-9.1,14,18.5,gold],
   [-9.9,13.5,17.8,brass],[-10.4,11.31,15,ink],[-9,0,0,ink]];
 surface(48,rings.length-1,(a,t,j)=>{
   const [y,rx,rz,color]=rings[j];return [y*.142+rx*cos(a),y,sin(a)*rz+1.3,color];
 });
 for(const s of [-1,1])surface(56,6,(a,t)=>{
    const y=-1+4.65*sin(a+.6)*s+.48*sin(t*TAU),w=1.42+.51*cos(t*TAU);
    return [y*.142+cos(a)*(13.5+.092*y+w),y,1.3+sin(a)*(18.2+.159*y+w),gold,.8+.13*s];
 });
 for(let j=0;j<3;j++)surface(24,13,(a,t)=>{
    const r=sin(PI*t),h=-cos(t*PI),rx=[2.6,2.,1.12][j];
    return [-14.-j*1.32+rx*r*cos(a),-1+h*[7,6,4][j],1.3+r*sin(a)*[5,4.5,3.25][j],
      [brass,gold,0x8cc6ab][j],1.15];
 });
 const g=new THREE.BufferGeometry();
 g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
 g.setAttribute('color',new THREE.Float32BufferAttribute(c,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
 g.setIndex(ix);g.computeVertexNormals();
 const mat=new THREE.MeshStandardMaterial({vertexColors:true,metalness:.48,roughness:.37,side:THREE.DoubleSide});
 const mesh=new THREE.Mesh(g,mat);
 mesh.name='青霓 · 碧绦束发';mesh.frustumCulled=false;
 return mesh;
}

// Elliptical, progressively thinner locks. The opaque core and the flyaway
// edges share an arc-length parameter. Several sweeps of different length
// follow the same guide but never end in the same plane.
export function volume(film=false){
 let seed=5390813;
 const R=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296),rng=(lo,hi)=>M.lerp(lo,hi,R());
 function buf(){return {P:[],T:[],I:[]}}
 const hair=buf(),fine=buf();
 function sweep(j,a,r,len,rx,rz,f,twist,layers,tm=1){
    const spin=rng(-1.8,1.8),bend=rng(-.36,.42),side=rng(-1,1),rad=rng(.012,.039);
    const start=rng(.46,.73),offset=rng(0,TAU),shade=rng(.8,1.19);
    const N=26,radial=new V(),cross=new V(),point=new V();
    function station(t){
      const angle=a+twist*ss(t,0,1.4)+.17*sin(6.3*t+f)+bend*ss(t,.4,1);
      radial.set(-cos(angle),0,sin(angle));cross.set(sin(angle),0,cos(angle));
      const wave=ss(t,.04,.95);
      const b=ss(t,0,.29);
      const arch=1.+.60*b-.88*ss(t,.29,.93)+.081*sin(t*11+offset);
      // Small separations emerge halfway down and relax near the tips.
      const spread=r*(.79+.85*b+.16*sin(PI*t)-.36*ss(t,.5,1));
      point.copy(radial).multiplyScalar(spread);
      point.z*=1.17;
      point.addScaledVector(radial,rad*sin(PI*t*.75)*wave*.47);
      point.addScaledVector(cross,side*wave*.016);
      point.x-=.001+.0023*t;
      point.x+=wave*(.0038*sin(7*t+f)+.003*cos(t*12+spin));
      point.z+=.005*ss(t,.12,.92)*cos(f+t*5.4);
      return Math.max(.00025,arch*(1-ss(t,start,1.)**1.55)*(1-.4*t));
    }
    const A=hair.P.length/3;
    for(let k=0;k<=N;k++){
      const t=k/N,w=station(t);
      for(let i=0;i<=layers;i++){
        const u=i/layers,p=u*TAU+spin*t*.25;
        const crag=1.+.047*sin(3*p-3*t)+.055*cos(5*p+1.7*t);
        const dx=w*rx*cos(p)*crag,dz=w*rz*sin(p)*crag;
        const x=point.x+radial.x*dx+cross.x*dz,z=point.z+radial.z*dx+cross.z*dz;
        const y=.0038+len*t;
        hair.P.push(x,-y,z);
        hair.T.push(u,shade*(.82+.18*ss(t,0,.25))*(.90+.10*cos(p)),f,tm);
        if(i&&k){
          const b=A+k*(layers+1)+i,c=b-layers-1;
          hair.I.push(c-1,b-1,c,b-1,b,c);
        }
      }
    }
    // Subpixel fibers start inside the core, peel off, then taper away.
    for(let q=0;q<(film?55:9);q++){
      const s=fine.P.length/3;
      const th0=film?rng(-3.14,3.14):rng(-1.26,1.26);
      const f0=th0+q*.034,extend=film?rng(.92,1.38):rng(.92,1.15),st=rng(.03,.46);
      const height=Math.min(MAX-.005,len*extend);
      const radius=film?rng(.000146,.000484):rng(.00017,.00065);
      const drift=film?rng(.002,.016):rng(.004,.014),h=rng(-1.,1.);
      const illum=rng(.3,1);
      const M=film?33:21;
      for(let k=0;k<=M;k++){
        const u=k/M,t=st+(1-st)*u,w=station(Math.min(1,t*extend));
        const th=f0+.21*sin(t*5.3+f)+.45*h*ss(t,.2,.98);
        const separation=drift*ss(u,0,.72)*(film?(.66+.5*h+.34*sin(t*6.+f0)):1.);
        const dx=rx*w*cos(th)+separation,dz=rz*w*sin(th)+.85*separation*h;
        const x=point.x+dx*radial.x+dz*cross.x,z=point.z+dx*radial.z+dz*cross.z;
        const span=radius*(ss(u,.01,.18)*(1-ss(u,.47,1))+.001);
        for(const d of [-1,1]){
          fine.P.push(x,-(.0035+height*t),z);
          fine.T.push(d*span,illum,f+.11*h,tm);
        }
        if(k){const b=s+2*k;fine.I.push(b-2,b-1,b,b,b-1,b+1)}
      }
    }
 }
 sweep(0,.28,.001,.213,.0098,.014,1.,.1,12,.45);
 for(let j=0;j<9;j++){
   const a=j*TAU/9;
   sweep(j,a,.009+rng(-.002,.002),rng(.159,.235),rng(.0042,.0074),rng(.0056,.009),
    rng(0.,TAU),rng(-.83,.63),10,rng(.73,1.04));
 }
 for(let j=0;j<7;j++){
   const a=j*TAU/7+.3;
   sweep(j,a,.012,rng(.117,.204),rng(.0015,.003),rng(.002,.004),rng(0.,TAU),
     rng(-1.12,1.),8,rng(1.02,1.51));
 }
 function geo({P,I,T}){
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));
    g.setAttribute('fiber',new THREE.Float32BufferAttribute(T,4));g.setIndex(I);
    g.computeVertexNormals();return g;
 }
 return [geo(hair),geo(fine)];
}

const field=`
 attribute vec4 fiber;
 uniform vec3 uCenter[11];
 uniform vec4 uSwish;
 uniform vec3 uSun;
 uniform vec2 uViewport;
 varying vec4 vT;
 vec3 along(float t){
    float index=clamp(t,.0,9.99999);
    int n=int(index);
    vec3 p=uCenter[n],q=uCenter[n+1],D=q-p;
    vec3 A=.5*(q-uCenter[max(n-1,0)]),B=.5*(uCenter[min(n+2,10)]-p);
    if(n==0)A=D;
    if(n==9)B=D;
    float f=fract(index);
    return mix(p,q,f*f*(3.-2.*f))+f*(1.-f)*((1.-f)*A-f*B);
 }
 void groom(out vec3 pos,out vec3 dir,out vec3 normalDir){
   float distance=-position.y/.0253;
   float h=distance*.1,k=h*h;
   vec3 center=along(distance);
   vec3 T=normalize(along(distance+.031)-along(distance-.031));
   vec3 A=normalize(cross(T,vec3(0.,0.,-1.)));
   vec3 B=normalize(cross(T,A));
   float phase=uSwish.x-6.4*h+fiber.z;
   float envelope=fiber.w*k*(.0038+uSwish.y*.015);
   vec2 offset=position.xz;
   // Bring every strand underneath the silk band at its origin.
   offset*=.668+.292*smoothstep(.006,.040,-position.y);
   offset*=1.-.18*smoothstep(.056,.184,-position.y);
   offset.y+=.001;
   offset+=envelope*vec2(.5*sin(phase),cos(phase*.87)+.51*sin(phase*1.7+1.2));
   offset.y+=envelope*.67*uSwish.z;
   float spl=.34*k*sin(uSwish.x*.46-h*2.3)+.23*h*uSwish.z;
   mat2 S=mat2(cos(spl),sin(spl),-sin(spl),cos(spl));
   offset=S*offset;
   pos=center+A*offset.x+B*offset.y;
   vec2 projected=S*normal.xz;
   normalDir=normalize(normalMatrix*(A*projected.x-T*normal.y+B*projected.y));
   dir=normalize(mat3(modelViewMatrix)*(T+envelope*(A*cos(phase)*-15.+B*sin(phase)*23.)));
 }`;
export const hairLight=`
 uniform vec3 uSun;
 float lobe(float t,float c,float k){
   return exp(-(t-c)*(t-c)*k);
 }
 vec3 shine(vec3 dir,vec3 view,vec3 normal,float gloss,float chroma,float shift){
   vec3 H=normalize(uSun+view),H2=normalize(view+vec3(-.32,.7,.58));
   float d=dot(dir,H);
   float along=clamp(dot(normal,uSun)*.45+.55,0.,1.);
   float sky=clamp(normal.y*.5+.5,.0,1.);
   float rim=1.-clamp(dot(view,normal),0.,1.);
   vec3 root=vec3(.034,.028,.023)*chroma*(.65+.49*sky+.41*along);
   vec3 luster=vec3(.088,.077,.058)*lobe(d,.059+shift,56.)+
     vec3(.028,.023,.019)*lobe(d,-.16+shift,39.);
   vec3 fill=vec3(.025,.024,.024)*lobe(dot(dir,H2),-.118+shift,28.);
   return root+gloss*(luster*along+fill*sky+vec3(.017,.011,.007)*rim*rim*along);
 }`;
function groomMat(uniforms,fine){
 const shared={'uniforms':uniforms,side:THREE.DoubleSide};
 if(fine)return new THREE.ShaderMaterial({...shared,transparent:true,depthWrite:false,forceSinglePass:true,
   vertexShader:field+`
      varying vec3 color;
      void main(){
        vec3 pos,T,N;
        groom(pos,T,N);
        vec4 v=modelViewMatrix*vec4(pos,1.);
        vec2 tangent=T.xy+v.xy*T.z/max(.018,-v.z);
        vec2 strip=vec2(-tangent.y,tangent.x)*inversesqrt(max(.00001,dot(tangent,tangent)));
        vec4 screen=projectionMatrix*v;
        float px=.5*uViewport.y*projectionMatrix[1][1]*length(modelViewMatrix[0].xyz)/max(screen.w,.001);
        float width=abs(fiber.x)*px;
        float edge=width*.5+.72;
        screen.xy+=strip*(sign(fiber.x)*edge*2./uViewport)*screen.w;
        gl_Position=screen;
        vT=vec4(sign(fiber.x)*edge,edge,clamp(width,.0,1.),1.-smoothstep(7.,28.,-v.z));
        vec3 V=normalize(-v.xyz);
        float d=dot(T,normalize(V+uSun));
        color=vec3(.039,.028,.021)*(.7+.54*fiber.y)+vec3(.169,.151,.116)*fiber.y*exp(-19.*d*d);
      }`,fragmentShader:`
      varying vec4 vT;
      varying vec3 color;
      void main(){
        float weight=1.-smoothstep(max(.0,vT.y-1.34),vT.y,abs(vT.x));
        float alpha=vT.z*vT.w*weight*.74;
        if(alpha<.002)discard;
        gl_FragColor=vec4(color,alpha);
      }`});
 return new THREE.ShaderMaterial({...shared,
   vertexShader:field+`
      varying vec3 axis,eye,norm;
      void main(){
        vec3 pos;
        groom(pos,axis,norm);
        vec4 v=modelViewMatrix*vec4(pos,1.);
        eye=-v.xyz;
        vT=vec4(fiber.xyz,-position.y);
        gl_Position=projectionMatrix*v;
      }`,fragmentShader:hairLight+`
      varying vec3 axis,eye,norm;
      varying vec4 vT;
      void main(){
        vec3 V=normalize(eye),T=normalize(axis),N=normalize(norm);
        if(dot(N,V)<0.)N=-N;
        float phase=6.283185*vT.x;
        float p=phase*8.+2.1*sin(phase*3.+vT.w*22.+vT.z)+vT.z*11.;
        float freq=fwidth(p);
        float low=cos(p)*(1.-smoothstep(1.,3.5,freq));
        float mid=sin(p*3.+vT.w*47.)*(1.-smoothstep(.44,1.23,freq));
        float high=sin(p*9.+.34*sin(p))*(1.-smoothstep(.08,.54,freq));
        float fiber=.405*low+.43*mid+.48*high;
        float shade=.72+.28*smoothstep(.009,.052,vT.w)+.09*sin(phase+sin(vT.w*56.));
        float pigment=vT.y*(1.+.5*fiber);
        vec3 tone=shine(T,V,N,vT.y*(.68+.65*fiber),pigment,.061*fiber+.034*sin(phase*2.+vT.z));
        gl_FragColor=vec4(tone*shade,1.);
      }`});
}

export function trailingBraid(mesh){
 const bones=mesh.skeleton.bones,id=bones.findIndex(b=>b.name==='hair_main_04');
 if(id<0)return;
 const root=new THREE.Group();root.name='青霓 · 结发';
 root.matrix.copy(mesh.skeleton.boneInverses[id]).multiply(mesh.bindMatrix)
     .multiply(new THREE.Matrix4().makeTranslation(-.0818,.618,.0028));
 root.matrixAutoUpdate=false;
 bones[id].add(root);
 const tie=binding();root.add(tie);
 const centers=Array.from({length:SEGS+1},(_,i)=>new V(0,-i*SEG,0));
 const swish=new THREE.Vector4(),sz=new THREE.Vector2(1,1);
 const unis={uCenter:{value:centers},uSwish:{value:swish},uSun:{value:new V()},uViewport:{value:sz}};
 const objects=volume().map((geo,i)=>{
    const obj=new THREE.Mesh(geo,groomMat(unis,i>0));
    obj.name=i?'青霓 · 游丝':'青霓 · 流发';
    obj.frustumCulled=false;
    obj.onBeforeRender=(r,_,cam)=>{
      unis.uSun.value.copy(SUN).transformDirection(cam.matrixWorldInverse);
      const target=r.getRenderTarget();
      if(target)sz.set(target.width,target.height);else r.getDrawingBufferSize(sz);
    };
    root.add(obj);return obj;
 });
 // Inertial swing lives in world axes. A damped, finite response passes
 // down ten equal arc intervals. No positions integrated in world units,
 // so a teleport or an origin change cannot stretch the ponytail.
 const lanes=centers.slice(1).map(()=>({dir:new V(),vel:new V()}));
 const A=new V(),F=new V(),X=new V(),D=new V(),P=new V(),Z=new V(),T=new V(),delta=new V(),b=new V();
 const rot=new THREE.Quaternion(),inv=new THREE.Quaternion();
 let fresh=true;
 return {root,objects,centers,update(hero,fig,dt,air,reset){
   root.getWorldQuaternion(rot);inv.copy(rot).invert();
   X.set(1,0,0).applyQuaternion(rot);
   Z.set(0,0,1).applyQuaternion(rot);
   D.set(-.135,-.99,0).normalize().applyQuaternion(rot);
   F.set(0,-1,0);
   A.copy(air).multiplyScalar(1/Math.max(7,air.length()));
   if(fresh||reset)swish.y=hero.s;
   swish.x+=dt*(2.32+5.6*hero.s);
   swish.y=M.damp(swish.y,hero.s,8,dt);
   swish.z=M.damp(swish.z,M.clamp(A.dot(Z)+fig.roll,-1,1),5.8,dt);
   const n=Math.max(1,Math.ceil(dt*75)),h=dt/n;
   const q=swish.y;
   for(let k=0;k<n;k++){
     P.copy(D);
     for(let i=0;i<SEGS;i++){
       const {dir,vel}=lanes[i],t=(i+.6)/SEGS;
       const w=ss(t,0,.81),phase=swish.x-3.2*t;
       T.copy(D).multiplyScalar(.83-.62*w)
        .addScaledVector(A,(.17+.93*w)*(.97+.12*q))
        .addScaledVector(F,(.13+.55*w)*(1-.56*q))
        .addScaledVector(Z,(.024+.106*w)*(.4+.6*q)*sin(phase))
        .addScaledVector(X,-.072+.061*w*cos(4.4*t+1.1+phase*.46)).normalize();
       T.lerp(P,.36).normalize();
       const omega=20-9.4*t;
       if(fresh||reset){dir.copy(T);vel.setScalar(0);}
       else{
         const scale=1/(1+1.51*omega*h+omega*omega*h*h);
         vel.addScaledVector(delta.subVectors(T,dir),h*omega*omega).multiplyScalar(scale);
         dir.addScaledVector(vel,h).normalize();
         vel.addScaledVector(dir,-vel.dot(dir));
       }
       if(dir.dot(P)<.92)dir.lerp(P,.56).normalize();
       // Keep the gradient at the tie continuous, never invert a segment.
       const lift=dir.dot(D);
       if(lift<.42)dir.addScaledVector(D,.56-lift).normalize();
       P.copy(dir);
     }
   }
   fresh=false;
   for(let i=1;i<=SEGS;i++){
      b.copy(lanes[i-1].dir).applyQuaternion(inv);
      centers[i].copy(centers[i-1]).addScaledVector(b,SEG);
      const xMax=.0025-i*.0006;
      if(centers[i].x>xMax){
         // Avoid falling through the back panel on braking.
         b.x=(xMax-centers[i-1].x)/SEG;
         const f=Math.sqrt(Math.max(0,1-b.x*b.x)/Math.max(.0001,b.y*b.y+b.z*b.z));
         b.y*=f;b.z*=f;centers[i].copy(centers[i-1]).addScaledVector(b,SEG);
      }
   }
 }};
}
