// Qingni P2. Fine, camera-facing ribbons outside the sculpted braid.
// The guide sections follow the negative X side of island 2 in the original
// rest mesh. Stored in thousandths of its height, Y up, +Z to her right.
import * as THREE from 'three';
const V=THREE.Vector3;
const sections=[
  [535,-112,15,18,-1],[576,-111,15,15,0],[602,-102,12,11,0],
  [619,-95,13,14,1],[631,-77,29,36,3],[645,-75,36,45,4],
  [661,-76,37,55,4],[677,-73,38,60,4],[694,-72,39,63,3],
  [718,-68,36,63,3],[738,-61,37,63,3],[756,-55,32,63,2],
  [778,-46,32,61,1],[800,-31,29,56,0],[820,-17,31,54,0],
  [837,-1,41,52,0],[854,6,44,51,0],[873,11,46,50,0],[893,21,47,51,0],
  [912,27,53,47,0],[931,26,50,43,1],[950,18,38,27,1]
];
const mix=THREE.MathUtils.lerp;
const ss=(n,a,b)=>THREE.MathUtils.smoothstep(n,a,b);
function arch(y){
 let i=1;
 while(i<sections.length-1&&sections[i][0]<y)i++;
 const a=sections[i-1],b=sections[i],t=Math.min(1,Math.max(0,(y-a[0])/(b[0]-a[0])));
 return [1,2,3,4].map(k=>mix(a[k],b[k],t));
}
function scalp(y,t,off){
 const [x,rx,rz,z]=arch(y),p=1.-.20*ss(y,618,710)*(1.-ss(y,803,845));
 const superell=a=>Math.sign(a)*Math.pow(Math.abs(a),p);
 return new V(x-(rx+off)*superell(Math.cos(t)),y,z+(rz+off)*superell(Math.sin(t)));
}

// The single frontal photograph left too much volume below the nape.
// Refine only the in-game instance, from the back-view concept. Keep the
// centre plait and the cord, and use the same profile for the strand roots.
function profile(x,y,z){
 const crest=ss(y,601,646)*(1.-ss(y,664,817));
 const wrap=ss(y,630,746)*(1.-ss(y,739,850));
 const dx=1.-.425*crest-.156*wrap, dz=1.-.42*crest-.15*wrap;
 const [cx,,,cz]=arch(y);
 const sway=1.-ss(y,722,819);
 return [cx+(x-cx)*dx+8.*sway,y,cz+(z-cz)*dz,dx,dz];
}
function taper(mesh,i,x,y,z){
 const {position:p,normal:n,tangent:t}=mesh.geometry.attributes;
 let [X,Y,Z,a,b]=profile(x,y,z);
 if(y<637){
   const u=1-ss(y,623,637);
   const dx=X+81.8-(Y-618)*.24,dz=Z-3.9;
   const linear=Math.max(1,Math.hypot(dx/13.2,dz/17.7));
   X+=dx*(1/linear-1)*u;Z+=dz*(1/linear-1)*u;
 }
 const A=profile(x,y-.5,z),B=profile(x,y+.5,z),s=B[0]-A[0],u=B[2]-A[2];
 p.setXYZ(i,X*.001,Y*.001,Z*.001);
 const ny=n.getY(i)-n.getX(i)*s/a-n.getZ(i)*u/b;
 const N=new V(n.getX(i)/a,ny,n.getZ(i)/b).normalize();
 n.setXYZ(i,N.x,N.y,N.z);
 if(t){
   const T=new V(a*t.getX(i)+s*t.getY(i),t.getY(i),b*t.getZ(i)+u*t.getY(i)).normalize();
   t.setXYZ(i,T.x,T.y,T.z);
 }
}

// The same longitudinal coordinate works through the UV cuts on the dark hair.
// An explicit mesh mask keeps iris, lips, earrings and the back of the robe untouched.
export function comb(mesh){
 if(mesh.geometry.getAttribute('lockCoord'))return;
 // Keep the prototype immutable. Only position/normal/tangent are refined.
 const original=mesh.geometry,g=new THREE.BufferGeometry();
 g.setIndex(original.index);
 for(const [key,a] of Object.entries(original.attributes))
    g.setAttribute(key,['position','normal','tangent'].includes(key)?a.clone():a);
 g.morphAttributes=original.morphAttributes;g.morphTargetsRelative=original.morphTargetsRelative;
 g.boundingBox=original.boundingBox?.clone()||null;g.boundingSphere=original.boundingSphere?.clone()||null;
 mesh.geometry=g;
 const {position,skinIndex:j,skinWeight:w}=mesh.geometry.attributes;
 const attr=new Float32Array(position.count*4),bones=mesh.skeleton.bones;
 const hair=bones.map(b=>b.name.startsWith('hair_main_'));
 const cloak=bones.map(b=>/^(spine_|neck|clavicle)/.test(b.name));
 for(let i=0;i<position.count;i++){
    const y=position.getY(i)*1000,x=position.getX(i)*1000,z=position.getZ(i)*1000;
    if(y<510||y>877)continue;
    let g=0;
    for(let k=0;k<4;k++)if(hair[j.getComponent(i,k)])g+=w.getComponent(i,k);
    if(g<.008){
      // Part of the shadow of the old hair was painted into the atlas.
      // Only these upper-back vertices can have the teal weave restored.
      if(x<11&&y>718&&y<808&&Math.abs(z)<59&&cloak[j.getX(i)]){
        const area=ss(y,723,743)*(1.-ss(y,792,808))*(1.-ss(x,-6,11))*(1.-ss(Math.abs(z),34,59));
        attr[i*4+2]=-area;
      }
      continue;
    }
    if(y<850)taper(mesh,i,x,y,z);
    if(y<620)continue;
    const [cx,rx,rz,cz]=arch(y),a=Math.atan2((z-cz)/rz,(cx-x)/rx);
    // Keep the original normal-map lighting along the woven central plait.
    const mask=ss(g,.01,.2)*ss(Math.abs(a),.12,.30)*(1-ss(Math.abs(a),1.83,2.65))*ss(y,621,652)*(1-ss(y,810,853));
    if(!mask)continue;
    attr.set([a,y,mask,(arch(y+6)[0]-arch(y-6)[0])/12],i*4);
 }
 mesh.geometry.setAttribute('lockCoord',new THREE.BufferAttribute(attr,4));
}
export const filamentSurface=`
  vec3 av=vComb.xyz;
  float base=0.;
  vec2 spanWeave=fwidth(av.xy);
  if(av.z>.001){
  float waveAlong=(av.y-718.)*.0205;
  float fiber=av.x*42.+.84*sin(waveAlong*1.72+6.3*av.x)+2.6*sin(waveAlong-av.x*5.)+1.45*sin(av.x*7.+waveAlong*.65);
  float freq=dot(spanWeave,vec2(42.,.039));
  float AA=1.-smoothstep(.44,1.52,freq);
  float AA2=1.-smoothstep(.19,.60,freq);
  float u=sin(fiber*2.2)*AA, f=sin(fiber*4.3+.45*sin(6.*av.x+waveAlong))*AA2;
  float strands=sin(fiber*9.1+.5*waveAlong)*(1.-smoothstep(.08,.30,freq));
  base=.28*sin(fiber*.46)+.41*u+.54*f+.58*strands;
  }
  float restore=max(-av.z,0.)*(1.-smoothstep(.009,.040,diffuseColor.g));
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.025,.067,.061)*(.84+5.*diffuseColor.g),restore);
  float mask=max(av.z,0.);
  diffuseColor.rgb*=mix(vec3(1.),vec3(.73,.725,.74)*(1.+.26*base),mask);
  roughnessFactor=mix(roughnessFactor,clamp(.666-.048*base,.50,.84),mask);`;
export const filamentLight=`
  if(abs(vSkin.w-2.)<.25||abs(vSkin.w)<.25){
    // The imported diffuse atlas includes a broad, static reflection.
    // Keep the directional sweep but roll off the white patches.
    float l=dot(outgoingLight,vec3(.299,.587,.114));
    float bright=smoothstep(.012,.16,l);
    vec3 shade=mix(outgoingLight,vec3(l)*vec3(1.04,1.,.955),.53*bright);
    vec3 local=vSkin.xyz;
    float napeFade=(1.-smoothstep(-24.,41.,local.x))*(1.-smoothstep(900.,956.,local.y));
    float phase=local.z*.72+.82*sin(local.y*.056)+.54*cos(.096*(local.x-local.y))+.11*local.y;
    float flow=.28*sin(phase)+.44*sin(phase*3.52+.7*sin(.11*local.z))+.61*sin(phase*7.04);
    float shape=1.-smoothstep(.25,1.13,fwidth(phase));
    vec3 deep=vec3(.019,.0169,.015)*(1.+.21*shape*flow);
    outgoingLight=mix(shade*(1.-.59*bright),deep,.72*napeFade)*(1.+.089*flow*shape);
    outgoingLight*=1.-.40*smoothstep(866.,919.,local.y)*napeFade;
  }
  if (vComb.z>.001){
    vec3 L=normalize(vec3(-.59,.52,.51));
    vec3 H=normalize(L+normalize(vViewPosition));
    float str=dot(H,vCombTan*inversesqrt(max(1e-9,dot(vCombTan,vCombTan))));
    float band=exp(-pow(abs(str-.095+.041*base),2.)*24.);
    float fleck=exp(-pow(abs(str+.15+.03*base),2.)*47.);
    float wrap=clamp(.52+.48*dot(normal,L),.0,1.);
    outgoingLight+=vComb.z*wrap*(vec3(.018,.016,.013)*band+vec3(.011,.013,.016)*fleck)*(1.+.91*base);
  }`;

// Reuse the five hair joints of the P2 rig, including its head-stabilization
// weight. The roots stay on the nape even while the body is flying sideways.
function makeLocks(mesh){
 const index=[],P=[],N=[],J=[],W=[],C=[],lids=[];
 const bone=s=>mesh.skeleton.bones.findIndex(b=>b.name===s);
 const id=[bone('head'),...Array.from({length:5},(_,i)=>bone('hair_main_0'+(i+1)))];
 if(id.some(n=>n<0))return null;
 function skin(y,head){
   if(head)return [[id[0],0,0,0],[1,0,0,0]];
   const taps=[[797,863],[723,788],[665,722],[612,664],[566,598]];
   const h=.86*ss(y,696,868),w0=1.-h;
   let l=0;
   while(l<4&&y<=taps[l][0])l++;
   const b=ss(y,...taps[l]);
   return [[id[0],id[l],id[l+1],0],[h,b*w0,(1-b)*w0,0]];
 }
 let seed=52991;
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 function strand(pts,width,gloss,loose,head=false,free=false,lid=null){
    if(!head)for(const pt of pts){
       const [x,y,z]=profile(pt.x,pt.y,pt.z);
       pt.set(x,y,z);
    }
    const nodes=pts.length;
    for(let pass=0;pass<2;pass++){
      const tmp=pts.slice();
      for(let i=1;i<nodes-1;i++)pts[i]=tmp[i].clone().multiplyScalar(.50).addScaledVector(tmp[i-1],.25).addScaledVector(tmp[i+1],.25);
    }
    const phase=rand()*Math.PI*2;
    for(let i=0;i<nodes;i++){
      const a=pts[i],t=i/(nodes-1),base=P.length/3;
      const [js,ws]=skin(a.y,head);
      const tang=pts[Math.min(i+1,nodes-1)].clone().sub(pts[Math.max(0,i-1)]).normalize();
      const taper=lid?1.-ss(t,.15,1.):ss(t,.01,.27)*(1.-ss(t,.54,1.));
      const air=loose*(free?t*t:Math.sin(t*Math.PI)**2);
      for(const s of [-1,1]){
        P.push(a.x*.001,(a.y-.244140625)*.001,a.z*.001);
        N.push(tang.x,tang.y,tang.z);J.push(...js);W.push(...ws);
        if(lid){
          C.push(s*width*(taper+.0001),gloss,-(lid.side<0?1:2),t);
          lids.push(lid.dx*t*.00032+lid.bx*.001,lid.by*.001-t*lid.dx*.00060);
        }else{
          C.push(s*width*(taper+.0001),gloss,air,phase+5.*t);
          lids.push(0,0);
        }
      }
      if(i)index.push(base-2,base-1,base,base,base-1,base+1);
    }
 }
 for(const side of [-1,1]){
   for(let c=0;c<25;c++){
      const t0=.18+rand()*1.52,y0=827+78*rand(),y1=615+rand()*25,
        a=.08+.17*rand(),b=rand()*6.28;
      const outer=c%4===0;
      const drift=outer?3.+9*rand():.4+rand()*1.9;
      const gl=rand(),count=outer?3:4;
      for(let j=0;j<count;j++){
         const spread=.013+j*.013, air=(outer?.17:.036)*(.76+rand()*.44);
         const th=t0+(rand()-.5)*spread*3;
         const end=y1+10*rand(),begin=y0+8*rand();
         const m=drift*(.67+rand()*.48);
         const pts=[];
         for(let i=0;i<=24;i++){
            const t=i/24,y=mix(begin,end,t),u=Math.sin(t*Math.PI);
            const az=side*(th+.16*(1-t)*(1-t)+a*Math.sin(t*4+b)+spread*Math.sin(10*t+b-j*.31));
            const d=-6+(7+m)*ss(u,0,.75)+m*.23*Math.sin(6*t+b)+1.2*Math.sin(9*t+j*.28);
            pts.push(scalp(y,az,d));
         }
         strand(pts,.088+rand()*.218,gl*.8+rand()*.2,air);
      }
   }
   // Fine temple locks hanging just outside the ear. Gravity and air act
   // progressively down each path rather than detaching the whole lock.
   for(let j=0;j<11;j++){
      const f=rand(),a=rand()-.5,r=rand(),z=side*(44+5*r);
      const curve=new THREE.CatmullRomCurve3([
        new V(57+4*a,909+8*a,z-6*side),new V(63+3*a,891+6*f,z+side*2),
        new V(64+3*a,871,z+side*5),new V(60+6*a,851,z+side*6),
        new V(58+6*a,836-13*f,z+side*(6+6*r)),new V(51+14*a,825-29*f,z+side*(7+9*f))]);
      strand(curve.getPoints(17),.10+rand()*.196,r,.22+.68*f,true,true);
   }
   // Stray strands over the roll and at the back of the bun.
   for(let j=0;j<29;j++){
      const a=rand()*1.45,b=rand()-.5,pts=[],end=rand();
      for(let i=0;i<=14;i++){
         const t=i/14;
         pts.push(scalp(mix(866+end*30,950-12*end,t),side*(a+.85*t+.3*b),-7+Math.sin(t*Math.PI)*(7+rand()*.45+7*end)));
      }
      strand(pts,.088+rand()*.191,rand(),.028,true);
   }
 }
 // Use positions *and the real blink deltas* along each upper-lid edge.
 // Each quartet fans slightly outwards. The outer corner is longest.
 for(const side of [-1,1]){
   const edge=side===1?[[92.5,877.7,12],[93.5,879.2,14.4],[93.5,880.1,17.3],[92.5,879.6,21.2],[91.1,878.2,24.2],[88.6,876.7,26.1]]
       :[[92.5,877.2,-14.4],[93.5,879.2,-16.8],[93.5,880.1,-19.8],[92.5,879.6,-23.7],[90.6,878.2,-26.6],[88.6,876.7,-28.6]];
   const a=mesh.geometry.attributes.position;
   const closed=mesh.geometry.morphAttributes.position[mesh.morphTargetDictionary[side<0?'Blink_L':'Blink_R']];
   const v=edge.map(([x,y,z])=>{
     let best=1,ix=-1;
     for(let i=0;i<a.count;i++){
       const dx=x-a.getX(i)*1000,dy=y-.244-a.getY(i)*1000,dz=z-a.getZ(i)*1000;
       const dist=dx*dx+dy*dy+dz*dz;
       if(dist<best&&closed.getY(i)<-.0001){best=dist;ix=i}
     }
     return ix<0?[x,y,z,.6,875.-y]:[1000*a.getX(ix),1000*a.getY(ix)+.244,1000*a.getZ(ix),1000*closed.getX(ix),1000*closed.getY(ix)];
   });
   for(let j=0;j<16;j++){
      const fan=(j+.5)/16, l=.8+rand()*.4;
      for(let k=0;k<3;k++){
        const t=THREE.MathUtils.clamp(fan+(k-1)*.019+.009*(rand()-.5),0,.999);
        const h=t*(v.length-1),i=h|0;
        const [x,y,z,bx,by]=v[i].map((q,j)=>mix(q,v[i+1][j],h-i));
        const L=(1.61+1.99*ss(t,0,.72)-.78*ss(t,.85,1))*l*(.74+.35*rand());
        const spread=side*(.02+t*.66+.10*(k-1));
        const pts=Array.from({length:6},(_,i)=>{
           const q=i/5;
           return new V(x-.025+L*q*(.99-.28*spread*spread-.16*q),y+.018+L*q*(.02+.46*q),z+spread*L*q);
        });
        strand(pts,.133+rand()*.151,.16,0,true,true,{side,bx,by,dx:L});
      }
   }
 }
 const g=new THREE.BufferGeometry();
 for(const [name,data,n,T]of [['position',P,3],['normal',N,3],['lock',C,4],['lidDelta',lids,2],['skinIndex',J,4,Uint16Array],['skinWeight',W,4]]){
   g.setAttribute(name,new THREE.BufferAttribute(new (T||Float32Array)(data),n));
 }
 g.setIndex(index);
 return g;
}


// Subpixel coverage is integrated along the ribbon width. The web renderer
// may switch pixel ratios while this shot is playing.
export function fineLocks(mesh,silk){
 const geometry=makeLocks(mesh);
 if(!geometry)return null;
 const uniform={value:new THREE.Vector2()};
 const shader=new THREE.ShaderMaterial({transparent:true,side:THREE.DoubleSide,
   depthWrite:false,forceSinglePass:true,uniforms:{...silk,uSize:uniform},
   vertexShader:`
   #include <common>
   #include <skinning_pars_vertex>
   attribute vec4 lock;
   attribute vec2 lidDelta;
   uniform vec3 uLid;
   uniform float uTime;
   uniform vec2 uSize;
   uniform vec3 uAir;
   varying vec4 pigment;
   void main(){
     #include <skinbase_vertex>
     vec3 objectNormal=normal;
     #include <skinnormal_vertex>
     vec3 transformed=position;
     float beat=lock.a+uTime*3.6;
     vec3 wind=uAir*vec3(.93,.51,.87)+vec3(.004*cos(beat*.87),.0013*sin(beat),.006*sin(beat)+.002*cos(beat*1.75));
     if(lock.z<0.){
        float close=lock.z< -1.5?uLid.y:uLid.x;
        transformed.xy+=close*lidDelta+vec2(.00021,-.00056)*uLid.z;
     }else transformed+=lock.z*wind;
     #include <skinning_vertex>
     vec4 v=modelViewMatrix*vec4(transformed,1.);
     vec3 T=normalize(mat3(modelViewMatrix)*objectNormal);
     vec2 tv=T.xy+v.xy*T.z/max(.018,-v.z);
     vec2 edge=vec2(-tv.y,tv.x)*inversesqrt(max(.00001,dot(tv,tv)));
     vec4 c=projectionMatrix*v;
     float px=.0005*uSize.y*projectionMatrix[1][1]*length(modelViewMatrix[0].xyz)/max(c.w,.001);
     float width=abs(lock.x)*px;
     float hw=.50*width+.74;
     c.xy+=edge*(sign(lock.x)*hw*2./uSize)*c.w;
     gl_Position=c;
     vec3 L=normalize(vec3(-.59,.52,.51)),H=normalize(L-normalize(v.xyz));
     float lit=dot(T,H);
     float gleam=exp(-27.*lit*lit);
     float a=(1.-smoothstep(7.5,24.,-v.z))*clamp(width,.0,1.);
     pigment=vec4(sign(lock.x)*hw,hw,a,lock.z<0.?.12:.65*lock.y+gleam*(.38+.48*lock.y));
   }`,
   fragmentShader:`
   varying vec4 pigment;
   void main(){
     float edge=1.-smoothstep(max(.0,pigment.y-1.36),pigment.y,abs(pigment.x));
     float a=.53*pigment.z*edge;
     if(a<.004)discard;
     vec3 tone=mix(vec3(.014,.012,.011),vec3(.085,.071,.051),pigment.w*pigment.w);
     gl_FragColor=vec4(tone,a);
   }`
 });
 const ribbons=new THREE.SkinnedMesh(geometry,shader);
 ribbons.name='Qingni · Loose strands';
 ribbons.bindMode=mesh.bindMode;
 ribbons.bind(mesh.skeleton,mesh.bindMatrix);
 ribbons.position.copy(mesh.position);ribbons.scale.copy(mesh.scale);ribbons.quaternion.copy(mesh.quaternion);
 ribbons.frustumCulled=false;
 ribbons.onBeforeRender=r=>{
   const t=r.getRenderTarget();
   if(t)uniform.value.set(t.width,t.height);else r.getDrawingBufferSize(uniform.value);
 };
 mesh.parent.add(ribbons);
 return ribbons;
}
