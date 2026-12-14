// Broad, gathered back gores. Stations follow the rendered hip and knee
// skeleton, then a free tail whose bend and torsion advect toward the hem.
// All distances are stage units. Curve intervals have fixed arc length.
import * as T from 'three';
import {OVERLAY,OVERLAY_GLSL,overlayUniforms} from './gfx.js';
const {sin,cos,PI}=Math, V=T.Vector3;
const smooth=(a,b,x)=>T.MathUtils.smoothstep(x,a,b);
const band=(i,a,b,c,d)=>smooth(a,b,i)*(1-smooth(c,d,i));
function voile(o,passenger){
 const draped=o==='sleeve',cut=o==='gauze'||draped;
 const m=new T.MeshStandardMaterial({
    side:T.DoubleSide,vertexColors:true,roughness:cut?.73:.58,envMapIntensity:.69,
    color:draped?0xd7e1dc:cut?0xd8e0d6:passenger?0xe1ddd7:0xefe0be,
    transparent:true,depthTest:false,depthWrite:false,opacity:draped?.63:cut?.53:.81});
 m.forceSinglePass=true;
 m.defines={USE_UV:''};
 m.name=cut?'轻罗 · 烟色':'霞帔 · 雁羽';
 m.onBeforeCompile=s=>{
   Object.assign(s.uniforms,overlayUniforms());
   s.fragmentShader=OVERLAY_GLSL+'\n'+s.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    float veil=ovFade(.035); if(veil<.001)discard;
    vec2 st=vUv; float v=st.y,h=min(st.x,1.-st.x);
    float a=sin(st.x*39.+v*6.3);
    float wire=1.-smoothstep(.005,.010,abs(h-.016));
    float band=1.-smoothstep(.0014,.0038,abs(v-.955));
    float edge=1.-smoothstep(.002,.005,abs(v-.989));
    float border=max(wire,max(band,edge));
    float variegate=sin(91.*st.x+.49*sin(v*52.));
    float ribbon=1.-smoothstep(.0015,.006,abs(v-.97-.006*variegate));
    float tint=(1.-smoothstep(.04,.46,h))*(.34+.42*st.y);
    vec3 pale=${draped?'vec3(.91,.99,1.)':cut?'vec3(.86,.87,.73)':'vec3(.85,.612,.48)'};
    diffuseColor.rgb*=mix(vec3(1.),pale,tint);
    diffuseColor.rgb*=.97+.035*a+.016*variegate;
    float filigree=min(1.,border+.61*ribbon);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.71,.453,.224),.71*filigree);
    float facing=clamp(abs(dot(normalize(vNormal),normalize(vViewPosition))),0.,1.);
    diffuseColor.a=min(.962,diffuseColor.a*(.756+.257*(1.-facing)
      +.28*filigree)*(.63+.37*smoothstep(.0,.041,h)))*smoothstep(.0,.185,v)*veil;`)
    .replace('#include <opaque_fragment>',`
       outgoingLight+=diffuseColor.rgb*(.075+.28*pow(1.-facing,2.5));
       #include <opaque_fragment>`);
 };
 m.customProgramCacheKey=()=>'silk-train-'+o;
 return m;
}
const vAt=o=>o.getWorldPosition(new V());
const Q=T.Quaternion;
class Gore{
 constructor(scene,o,actor,live){
    const gauze=this.gauze=o==='gauze',passenger=this.passenger=!!actor.k;
    this.D=live?34:passenger?46:67;this.N=live?48:gauze?75:102;
    const {N,D}=this;
    const geo=new T.BufferGeometry(),index=[],uv=[],col=[];
    for(let j=0;j<=D;j++)for(let k=0;k<=N;k++){
       const t=j/D,v=k/N;uv.push(v,t);
       const s=.84+.112*cos(22*PI*v+.52*sin(29*t+v*2.2))+.036*cos(48*PI*v);
       col.push(s,s*.99,s*.971);
       if(j*k){
          const i=j*(N+1)+k;index.push(i-N-2,i-N-1,i-1,i-1,i-N-1,i)
       }
    }
    geo.setIndex(index);geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    geo.setAttribute('color',new T.Float32BufferAttribute(col,3));
    this.p=new T.BufferAttribute(new Float32Array(3*(N+1)*(D+1)),3);
    geo.setAttribute('position',this.p.setUsage(T.DynamicDrawUsage));
    const mesh=this.mesh=new T.Mesh(geo,voile(o,passenger));
    mesh.layers.set(OVERLAY.layer);mesh.receiveShadow=true;mesh.frustumCulled=false;mesh.renderOrder=gauze?9:8;scene.add(mesh)
 }
 update(actor,p,z,sideView){
   const {mesh,gauze:c,N,D,passenger:m}=this;
   mesh.visible=!m||sideView;
   if(!mesh.visible)return;
   const {B,fig}=actor,f=p.gait??p.i,t=p.live?.clock??f/30;
   const k=fig.root.getWorldQuaternion(new Q());
   const r=new V(1,0,0).applyQuaternion(k),d=new V(0,-1,0).applyQuaternion(k);
   const sh=vAt(B.spine_01).lerp(vAt(B.spine_02),.17),hip=vAt(B.pelvis);
   const ankle=vAt(B.foot_l).lerp(vAt(B.foot_r),.5);
   const along=ankle.clone().sub(hip).normalize();
   const towards=hip.clone().sub(sh).normalize();
   const phase=(c?.32:0.)+(m?.68:0.);
   const spine=new V(),pos=new V(),lift=new V(),trail=new V(),rake=new V(),side=r.clone();
   mesh.position.copy(sh);
   const length=m?2.24:c?2.926:2.505;
   for(let j=0;j<=D;j++){
      const v=j/D,echo=f-11*v,wind=smooth(50,95,echo),dive=smooth(729,790,echo);
      const catchup=band(echo,48,72,92,147);
      const curl=band(echo,408,441,467,510);
      const lag=2.43*t-5.52*v+phase,blow=sin(lag)+.42*sin(lag*1.83+.9);
      const stream=smooth(c?.13:.28,.99,v),billow=stream*(.2+.8*wind);
      const slope=-.94+.764*wind+.37*dive+.114*blow;
      trail.set((m?.14:-.32-.18*catchup-.11*curl)*wind+.093*blow,
                slope,.12+1.25*wind).normalize().applyQuaternion(z);
      rake.copy(towards).lerp(along,smooth(.0,.28,v)).normalize();
      if(rake.dot(d)<.7)rake.lerp(d,.38).normalize();
      rake.lerp(trail,billow*(c?1.05:.72)).normalize();
      side.projectOnPlane(rake).normalize();
      lift.crossVectors(rake,side).normalize();
      if(j)spine.addScaledVector(rake,length/D);
      const grow=smooth(.0,.28,v),twist=.091*blow*v+.23*wind*v+.09*sin(lag*.82)*stream;
      const flare=smooth(.0,.89,v),sx=.165+.148*grow+flare*(c?.376:m?.23:.253);
      const sy=.135+.154*grow+flare*(c?.22:m?.122:.159);
      for(let k=0;k<=N;k++){
         const u=k/N,a=(u-.5)*2,spread=c?1.225:2.21;
         // The seams overlap at the belt. The two scalloped ends fall
         // short of the centre train; they lag each other during take-off.
         const theta=spread*a+twist+.035*v*sin(3.11*a+lag);
         const fold=22*PI*u+.47*sin(29*v+u*2.2)+.75*sin(11*u+lag)*v;
         const fluting=cos(fold)*.88+.29*cos(2*fold-.41)+.28*cos(8*u-v);
         const wrinkle=(.009+.022*v)*fluting;
         const bias=(.071*blow+.057*cos(2.1*t+9*u-8*v+phase))*billow;
         const base=(c?.4:m?.18:.25);
         const scallop=base*(a*a-.04*sin(6.*u*PI))*v*v;
         pos.copy(spine).addScaledVector(rake,-scallop)
         .addScaledVector(side,sin(theta)*(sx+wrinkle)+.069*bias)
         .addScaledVector(lift,-cos(theta)*(sy+wrinkle)-bias-.026*v*(c?1:0));
         this.p.setXYZ(j*(N+1)+k,pos.x,pos.y,pos.z)
      }
   }
   this.p.needsUpdate=true;mesh.geometry.computeVertexNormals();
 }
}
// A diagonal, unjoined over-sleeve. Its upper seam follows the humerus,
// crosses the forearm and leaves the wrist tangent to the airflow.
// The two lower edges have independent lengths and phases. The binding is
// not driven by the folds or by a billboard facing the camera.
class SailingVeil {
 constructor(scene,live){
   const D=this.D=live?36:58,N=this.N=live?32:46,g=new T.BufferGeometry(),I=[],C=[],UV=[];
   for(let j=0;j<=D;j++)for(let k=0;k<=N;k++){
      const v=j/D,u=k/N,f=.935+.073*cos(14*PI*u+.43*sin(v*10.))+.018*cos(6*PI*u);
      C.push(f,f*.997,f*.986);UV.push(u,v);
      if(j*k){const i=j*(N+1)+k;I.push(i-N-2,i-N-1,i-1,i-1,i-N-1,i)}
   }
   this.p=new T.BufferAttribute(new Float32Array((N+1)*(D+1)*3),3).setUsage(T.DynamicDrawUsage);
   g.setAttribute('position',this.p);g.setAttribute('uv',new T.Float32BufferAttribute(UV,2));
   g.setAttribute('color',new T.Float32BufferAttribute(C,3));g.setIndex(I);
   const m=voile('sleeve',false);
   const mesh=this.mesh=new T.Mesh(g,m);mesh.layers.set(OVERLAY.layer);mesh.renderOrder=11;
   mesh.frustumCulled=false;mesh.receiveShadow=true;scene.add(mesh)
 }
 update(actor,p,z){
   const {B}=actor,{mesh,D,N}=this,f=p.gait??p.i,t=p.live?.clock??f/30;
   const wind=smooth(42,79,f),dive=smooth(736,790,f),pulse=band(f,60,77,101,132);
   const S=vAt(B.upperarm_l),E=vAt(B.lowerarm_l).sub(S),W=vAt(B.hand_l).sub(S);
   mesh.position.copy(S);
   const a=W.clone().sub(E).normalize();
   const gust=(u)=>new V(-.324*wind-.194*pulse-.14*sin(3*t-6*u),-.96+wind*.69+dive*.52+.116*sin(2.97*t-8*u),.16+wind*1.12).normalize().applyQuaternion(z);
   const ctrl=[new V(),E,W],P=new V(),X=new V(),F=new V(),Y=new V(),U=new V(0,1,0),A=new V();
   for(let j=1;j<=5;j++){
     const b=j/5;ctrl.push(ctrl[ctrl.length-1].clone().addScaledVector(a.clone().lerp(gust(b),smooth(-.3,.79,b)).normalize(),.187))
   }
   const path=new T.CatmullRomCurve3(ctrl,false,'centripetal');path.arcLengthDivisions=60;
   const x0=new V(1,0,0).applyQuaternion(z);
   for(let j=0;j<=D;j++){
     const s=j/D,open=smooth(.01,.44,s),tail=smooth(.52,.97,s);
     path.getPointAt(s,A);path.getTangentAt(s,F);
     if(!j) X.copy(x0);
     X.projectOnPlane(F).normalize();Y.crossVectors(F,X).normalize();
     const slack=.43*tail+.19*open;
     const gap=.111+.091*open+tail*.063;
     const wave=sin(2.11*t-6.28*s)+.4*sin(4.33*t-10.23*s+.82);
     const sway=slack*(.081*wave+.041*sin(3.43*t-7.16*s));
     for(let i=0;i<=N;i++){
        const u=i/N,b=2*u-1,edge=b*b;
        const fold=14*PI*u+sin(7.6*s-1.44*t)*.66+s*sin(4.8*u+3.21*t-9*s);
        const phase=(2.62*t-8.16*s+4*u),flap=.06*sin(phase)+.019*sin(phase*1.76+.15);
        const g=(.008+.027*open)*(.81*cos(fold)+.39*cos(2*fold+.4));
        const th=b*(1.82-.94*tail)+.107*wave+.136*open*sin(4*u+6*s-2.4*t);
        const lift=(gap+g)*cos(th)-edge*(.022+.158*open+.068*wind)+flap*slack+sway;
        const spread=(gap+g)*sin(th)+(.057+.202*tail)*b*open;
        const late=slack*(flap+.108*cos(2*u*PI+.4*wave)-.32*edge);
        P.copy(A).addScaledVector(X,spread+.31*sway).addScaledVector(Y,lift).addScaledVector(F,late);
        this.p.setXYZ(j*(N+1)+i,P.x,P.y,P.z)
     }
   }
   this.p.needsUpdate=true;mesh.geometry.computeVertexNormals()
 }
}
export function gowns(scene,actors,live=false){
 // Skin and hair are drawn in the opaque stage. Camera-facing veils must
 // be composited after the distant clouds and lit by the same sources.
 scene.traverse(o=>{if(o.isLight)o.layers.enable(OVERLAY.layer)});
 const [hero,other]=actors,main=new Gore(scene,'brocade',hero,live),thin=new Gore(scene,'gauze',hero,live),rear=new Gore(scene,'brocade',other,live);
 const arm=new SailingVeil(scene);
 return (p,angle,side,lead=true)=>{
    arm.mesh.visible=main.mesh.visible=thin.mesh.visible=lead;
    if(lead){arm.update(hero,p,angle);main.update(hero,p,angle,side);thin.update(hero,p,angle,side)}
    rear.update(other,p,angle,side)
 }
}
