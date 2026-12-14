// Qingni P2. The one-view source has a square opening behind the knees.
// Reconstruction in the original 1 m bind frame (+X toward the viewer,
// +Y up, -Z wearer's left). The four existing hem chains carry the large
// motion. Three continuous pieces share the waistband, not their pleats.
import * as THREE from 'three';

const PI=Math.PI, TAU=PI*2, M=THREE.MathUtils;
const {sin,cos}=Math;
const ss=(x,a,b)=>M.smoothstep(x,a,b);
const profile=[
  // Y, centre front/back, depth, width, centre across
  [12, 8,148,176,4], [52,11,137,164,4], [108,13,124,153,4],
  [168,16,116,142,4],[230,19,107,132,4],[305,23,99,125,4],
  [383,26,93,115,4],[472,29,85,106,4],[525,30,80,94,4],
  [558,33,71,85,4],[579,37,61,76,3],[591,41,54,68,3],
  [606,44,47,57,2],[618,45,43,53,2],[630,45,40,47,1]
];
function measure(y,j){
  let i=1;
  while(i<profile.length-1&&profile[i][0]<y)i++;
  const a=profile[i-1],b=profile[i],l=profile[Math.max(0,i-2)],r=profile[Math.min(i+1,profile.length-1)];
  const t=M.clamp((y-a[0])/(b[0]-a[0]),0,1);
  const v=(b[j]-l[j])*(b[0]-a[0])/(b[0]-l[0]),w=(r[j]-a[j])*(b[0]-a[0])/(r[0]-a[0]);
  return M.lerp(a[j],b[j],t*t*(3-2*t))+t*(1.-t)*((1.-t)*v-t*w);
}
function loft(skeleton){
 const P=[],U=[],C=[],I=[],J=[],W=[],F=[];
 const bones=new Map(skeleton.bones.map((b,i)=>[b.name,i]));
 const sectors=['r_f','r_b','l_b','l_f'];
 const bone=i=>sectors[(i%4+4)%4];
 function skin(a,y){
   // Piecewise bilinear interpolation occupies exactly four weight slots.
   let u=a*2/PI-.5,i=Math.floor(u);
   u=ss(u-i,0,1);
   let row,v;
   const t=[],w=[];
   function add(n,weight){if(weight>1e-8){t.push(bones.get(n));w.push(weight)}}
   if(y>=545){
     const p=ss(y,538,590),q=ss(y,590,632);
     add('pelvis',1-p);add('spine_01',p-q);add('spine_02',q);
   }else if(y>=476){
     const f=1-ss(y,476,545);
     add('spine_01',ss(y,538,590));
     add('pelvis',1-f-ss(y,538,590));
     add('hem_'+bone(i)+'_01',(1-u)*f);add('hem_'+bone(i+1)+'_01',u*f);
   }else{
     let j=M.clamp((476-y)/119,0,2.99999);
     row=Math.floor(j)+1;v=j-Math.floor(j);
     // Smooth, but with a non-zero slope on both sides of the seam.
     v=M.lerp(v,v*v*(3.-2.*v),.38);
     for(let b=0;b<2;b++){
       const stem='hem_'+bone(i+b)+'_0',f=b?u:1-u;
       add(stem+row,f*(1-v));add(stem+(row+1),f*v);
     }
   }
   if(t.some(i=>i===undefined))throw Error('P2 hem joint missing');
   while(t.length<4){t.push(0);w.push(0)}
   J.push(...t);W.push(...w);
 }
 function panel(layer,n,m,side=1){
   const inside=layer===0,over=layer===2;
   const start=P.length/3;
   for(let j=0;j<=m;j++){
     // Extra loops at the ledge of the waistband and the turned-up hem.
     const t=j/m-.057*sin(TAU*j/m);
     const drop=ss(t,0,.34),gather=ss(t,0,.095);
     const gap=-.037+.61*ss(t,0,.94)+.042*sin(PI*t);
     for(let i=0;i<=n;i++){
       const u=i/n;
       const edge=Math.min(u,1-u);
       let a=inside?TAU*u:gap+u*(TAU-2*gap)+.088*(1.-t)*cos(4.*t);
       if(over){
         // A pair of shorter, turned-back open panels at the hip.
         a=side*(.053+.52*ss(t,0,.92)+(.78-.13*t)*u+.022*sin(t*6.2+side));
       }
       const back=.5-.5*cos(a);
       let bottom=inside?45+6*back:56-28*back;
       bottom+=3.1*cos(6*a+.5)+3.8*sin(3*a-.41)+1.7*sin(14*a+.6);
       if(over)bottom=303+76*u+55*u*u+19*sin(PI*u)+side*15;
       const y=M.lerp(626-layer,bottom,t);
       const q=ss(612-y,0,90),v=(622-y)/584;
       const R=measure(y,2), A=measure(y,3);
       const tw=.03*drop*sin(5.*t+2.8*a)+.023*t*sin(5*a+1.7);
       a+=tw;
       const ft=a+(inside?.011:.018)*sin(4*a-.24+6*t)+.009*cos(9*a-3.7*t);
       const flare=ss(t,.16,1);
       const phase=(inside?26:17)*ft+.82*sin(3*a+side*.35)+.54*sin(8*a+4*t)+.36*sin(6.*t+2.1*a)*flare;
       // Stagger the fold ridges; a shallow second harmonic gives a
       // broad side and a narrow shadow return instead of a fluted tube.
       const pleat=.78*cos(phase)+.21*sin(2.*phase)+.08*cos(3.*phase+.7);
       const fine=.9*sin(7*a+1.2*t)+.5*cos(11*a+5.2*t);
       let r=(pleat*(inside?5.3+2.4*t:3+7.3*flare)+fine*(1.6+2.1*t))*gather;
       let wide=1;
       if(inside){
         wide=.86-.06*q-.028*ss(t,.5,1);
         r-=gather*5+2*(1.-gather);
       }
       if(over)r+=gather*(4+8*t+7*(1.-ss(edge,.01,.14)))+2;
       const roll=inside?0:(1-ss(edge,.0,over?.21:.027))*gather;
       r+=roll*2.5;
       const c=cos(a),s=sin(a);
       const x=measure(y,1)+(R*wide+r)*c-7*back*flare;
       const z=measure(y,4)+(A*wide+r*1.02)*s;
       P.push(x*.001,y*.001,z*.001);
       U.push(u,1-t);F.push(c,s,v,layer);
       let ao=(.80+.2*ss(t,0,.11))*(.91+.09*pleat);
       if(inside)ao*=.69+.29*(1-ss(Math.abs(Math.atan2(s,c)),.18,.72));
       if(over)ao*=1.09;
       if(!inside&&!over)ao*=1.-.20*(1-ss(v,.44,.62))*ss(Math.abs(s),.24,.64)*(1.-ss(Math.abs(s),.96,1.));
       C.push(ao,ao,ao);
       skin(a,y);
       if(i&&j){
         const d=start+j*(n+1)+i,l=d-n-1;
         if(over&&side<0)I.push(l-1,d-1,l,l,d-1,d);
         else I.push(l-1,l,d-1,l,d,d-1);
       }
     }
   }
 }
 panel(0,224,28);
 // Turn the petticoat inward at the knee. Its outer edge is welded
 // geometrically to the pleats and follows the same hem bones.
 const mid=22*225,centre=P.length/3;
 P.push(.021,.215,.004);U.push(.5,.47);C.push(.014,.012,.011);F.push(0,0,.44,0);skin(0,215);
 for(let i=0;i<224;i++)I.push(centre,mid+i+1,mid+i);
 
 panel(1,176,38);
 panel(2,23,23,1);panel(2,23,23,-1);
 const g=new THREE.BufferGeometry();
 for(const [name,size,data] of [['position',3,P],['color',3,C],['uv',2,U],['loom',4,F],['skinWeight',4,W]])
   g.setAttribute(name,new THREE.Float32BufferAttribute(data,size));
 g.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(J,4));
 g.setIndex(I);g.computeVertexNormals();g.computeBoundingSphere();
 return g;
}


// Cloud borders, with two-tone satin stitch. This matte encodes thread
// coverage rather than a flat colour; the embroidery reflects the local sun.
function trimMap(){
  const c=document.createElement('canvas');c.width=1024;c.height=256;
  const d=c.getContext('2d');
  d.fillStyle='black';d.fillRect(0,0,c.width,c.height);
  d.lineCap='round';d.lineJoin='round';
  const line=(path,w,color)=>{d.lineWidth=w;d.strokeStyle=color;d.stroke(path)};
  const wave=new Path2D('M -124 0 C -84 2 -88 -54 -43 -50 C -11 -48 -10 -9 -39 -7 C -55 -7 -59 -29 -45 -29 C -36 -29 -48 -21 -39 -18 C -32 -16 -29 -35 -43 -38 C -72 -43 -86 12 -38 13 C -6 15 12 -11 26 -38 C 45 -76 85 -80 98 -49 C 109 -19 72 -8 68 -29 C 68 -38 79 -42 76 -30 C 80 -28 88 -37 86 -42 C 79 -68 44 -47 47 -19 C 50 6 89 21 128 0');
  const petal=new Path2D('M 3 39 Q 19 8 10 -11 Q -14 6 3 39 Z');
  const sprig=new Path2D('M -98 25 C -80 9 -62 34 -26 28 Q -6 24 0 14 C -10 42 -62 57 -98 25 Z');
  for(let i=-1;i<6;i++){
    d.save();d.translate(i*256,139);
    line(wave,15,'#006500');line(wave,8,'#00b200');line(wave,3.8,'#c34100');
    line(sprig,5,'#007100');line(sprig,2,'#bf1500');
    d.translate(16,58);
    for(let k=0;k<5;k++){
       d.save();d.rotate(k*TAU/5);d.translate(-2,-41);d.fillStyle='#005f00';d.fill(petal);
       line(petal,3.1,'#ad5400');d.restore();
    }
    d.beginPath();d.arc(0,0,6.5,0,TAU);d.fillStyle='#ff5c00';d.fill();d.restore();
  }
  const tread=new Path2D('M 0 19 Q 8 10 16 19 T 32 19');
  for(let i=0;i<32;i++){
    d.save();d.translate(32*i,0);line(tread,6,'#00ab00');line(tread,2,'#db4100');d.restore();
  }
  const tex=new THREE.CanvasTexture(c);tex.wrapS=THREE.RepeatWrapping;tex.anisotropy=8;
  return tex;
}
const breathe=`
   #include <begin_vertex>
   vLoom=loom;
   float t=clamp(loom.z,0.,1.1);
   vec2 r=loom.xy;
   vec2 side=vec2(-r.y,r.x);
   float sheer=step(1.5,loom.w),lining=1.-step(.5,loom.w);
   float wind=uSwell.y;
   float loose=mix(1.,.48,lining)+sheer*.17;
   float phase=uSwell.x+loom.w*.55-5.6*t;
   float strength=pow(t,1.85)*loose;
   float fold=.62*sin(phase+4.0*r.y-3.2*r.x)+.33*sin(1.54*phase-6.3*r.y+1.87*r.x);
   float gust=cos(.68*phase+5.*r.x*r.y);
   // A travelling displacement across the bias. Gravity and the large
   // trailing arc are solved on the joint cage, not here.
   float dr=(.00225+.0064*wind)*fold+.009*wind*(.61-.44*r.x);
   float slide=(.0011+.0039*wind)*gust+.0031*uSwell.z;
   transformed.xz+=strength*(r*dr+side*slide);
   transformed.z+=strength*(.0046*sin(uSwell.x*.88-3.75*t)+uSwell.z*.014);
   transformed.x-=strength*wind*.012*(.67-.4*r.x);
   transformed.y+=strength*((.0018+.0047*wind)*sin(phase*1.12+4.*r.y+3.*r.x)
                   +wind*.010*(.35+.52*r.x)+uSwell.w*.005);
   transformed.xz+=sheer*smoothstep(.04,.45,t)*(.0055*gust+.0075*wind)*r;
`;
const dye=`
   #include <color_fragment>
   float lining=1.-step(.5,vLoom.w);
   float shortPanel=step(1.5,vLoom.w);
   float fall=clamp(vLoom.z,0.,1.);
   float rear=.5-.5*vLoom.x;
   float U=vUv.x,V=vUv.y;
   float crossU=U*mix(1.,.125,shortPanel);
   float edge=min(U,1.-U)*mix(1.,.125,shortPanel);
   vec2 pt=vec2(crossU*4.,V*(1.85-shortPanel*.78));
   float pattern=texture2D(uWeave,pt).r;
   float raised=clamp((pattern-.285)*1.8,0.,1.);
   vec2 satin=vec2(6560.*crossU,4610.*V);
   float floss=.046*sin(satin.x+1.04*sin(39.*V))+.058*sin(satin.y)*sin(satin.x*.898);
   float fine=1.-smoothstep(.87,4.2,max(fwidth(satin.x),fwidth(satin.y)));
   float edgeV=V*(1.-.42*shortPanel);
   float hem=1.-smoothstep(.011,.014,edgeV);
   float field=smoothstep(.006,.013,edgeV)*(1.-smoothstep(.106,.146,edgeV));
   vec2 motif=texture2D(uEmbroidery,vec2(5.*crossU,clamp((edgeV-.013)/.112,0.,1.))).rg;
   vec2 motif2=texture2D(uEmbroidery,vec2(5.0*V,clamp((edge-.007)/.024,0.,1.))).rg;
   motif*=field;
   motif2*=smoothstep(.002,.007,edge)*(1.-smoothstep(.029,.031,edge))*shortPanel;
   float seam=1.-smoothstep(.002,.004,edge);
   float band=1.-smoothstep(.015,.018,edge);
   float wire=stitch(edgeV,.009,.00125)+stitch(edgeV,.017,.0008)+stitch(edgeV,.116,.0012)+stitch(edgeV,.122,.0005);
   wire+=stitch(edge,.0045,.00074)+stitch(edge,.0102,.00048);
   wire=clamp(wire,.0,1.);
   float cloud=max(motif.r,motif2.r);
   float gold=(1.-lining)*max(.87*cloud,.92*wire);
   vec3 ink=mix(vec3(.067,.192,.148),vec3(.012,.067,.065),smoothstep(.09,1.,fall));
   ink*=1.+.10*shortPanel+.04*cos(28.*crossU+1.8*V)+.16*(pattern-.31);
   ink*=1.+(.45*raised+(.41+.37*shortPanel)*max(motif.g,motif2.g));
   ink*=1.-.25*max(hem,band);
   ink+=vec3(.048,.094,.076)*seam;
   ink=mix(ink,vec3(.78,.474,.168),gold);
   vec3 liningInk=vec3(.774,.683,.52)*(.94+pattern*.21);
   liningInk*=1.-.38*stitch(edgeV,.031,.004)-.27*stitch(edgeV,.05,.002);
   diffuseColor.rgb*=mix(ink,liningInk,lining)*(1.+floss*fine);
   #ifndef FLAT_SHADED
     if(!gl_FrontFacing)diffuseColor.rgb*=mix(.48,.031,smoothstep(.015,.31,vUv.y));
   #endif
`;
function dyeSilk(cloud,S){
 const m=new THREE.MeshStandardMaterial({color:0xffffff,vertexColors:true,side:THREE.DoubleSide,roughness:.62,envMapIntensity:.72});
 m.name='青霓 · 云纹重绡';m.defines={...m.defines,USE_UV:''};
 const emb=trimMap();
 m.onBeforeCompile=s=>{
    s.uniforms.uEmbroidery={value:emb};
    s.uniforms.uWeave={value:cloud};s.uniforms.uSwell={value:S};
    s.vertexShader='attribute vec4 loom;varying vec4 vLoom; uniform vec4 uSwell;\n'+s.vertexShader
       .replace('#include <begin_vertex>',breathe);
    s.fragmentShader=`
      uniform sampler2D uWeave,uEmbroidery;
      varying vec4 vLoom;
      float stitch(float x,float center,float r){
        float fw=max(fwidth(x),.00001);
        return (1.-smoothstep(max(0.,r-.58*fw),r+.58*fw,abs(x-center)))*min(1.,1.89*r/fw);
      }
    `+s.fragmentShader
      .replace('#include <color_fragment>',dye)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        roughnessFactor=.62+lining*.08-.055*raised-.26*gold;`)
      .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
        metalnessFactor=.54*gold;`)
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        vec3 facet=cross(dFdx(vViewPosition),dFdy(vViewPosition));
        facet*=inversesqrt(max(1.e-20,dot(facet,facet)));
        normal=normalize(normal+facet*.13);`)
      .replace('#include <opaque_fragment>',`
        float lightEdge=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.2);
        outgoingLight+=diffuseColor.rgb*lightEdge*vec3(.27,.35,.31);
        #include <opaque_fragment>`);
 };
 m.customProgramCacheKey=()=> 'pleat-front-2';
 return m;
}
export function overdress(mesh,cloth){
  if(!mesh?.skeleton||!cloth)return;
  const S=new THREE.Vector4(),outer=new THREE.SkinnedMesh(loft(mesh.skeleton),dyeSilk(cloth,S));
  outer.name='青霓 · 合裥云裳';outer.frustumCulled=false;
  outer.bindMode=mesh.bindMode;
  outer.bind(mesh.skeleton,mesh.bindMatrix);
  outer.position.copy(mesh.position);outer.scale.copy(mesh.scale);outer.quaternion.copy(mesh.quaternion);
  mesh.parent.add(outer);
  return {outer,S,flow:0,turn:0,
    update(hero,fig,dt,local){
      const t=M.clamp(dt,0,.08);
      const wind=M.clamp(hero.s*.70+fig.fly*.24,0,1);
      const torque=M.clamp(local.z*wind+fig.roll*.4,-.79,.79);
      this.turn=M.damp(this.turn,torque,5,t);
      const prior=this.flow;
      this.flow=M.damp(this.flow,wind,6,t);
      S.x+=t*(2.6+this.flow*5.45);S.y=this.flow;S.z=this.turn;
      S.w=M.damp(S.w,(prior-this.flow)/Math.max(.012,dt),7,t);
    }};
}
