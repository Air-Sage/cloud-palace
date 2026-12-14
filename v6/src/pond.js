// Water at Yaochi. Ripples are slopes, not a painted-in sky: both the sun lobe
// and the reprojection of the gallery follow the same moving surface normal.
import * as THREE from 'three';
import {rng,T} from './kit.js';
const tau=Math.PI*2, {sin,cos,pow,abs,max,min}=Math;
export async function loadPond(){
  const t=await new THREE.TextureLoader().loadAsync('./tex/ripples.webp');
  t.flipY=false; t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=4;
  return t;
}
const sampleWaves=`
  vec3 weye=cameraPosition-waterP;
  float rangeW=max(.01,length(weye));
  weye/=rangeW;
  vec2 localP=waterP.xz-waterZone.xy;
  float windScale=waterZone.w;
  vec2 driftP=localP*windScale;
  vec3 largeS=texture2D(tWave,driftP/123.+vec2(.011,.003)*waterClock).rgb-.502;
  vec3 crossS=texture2D(tWave,driftP.yx*vec2(-1.,1.)/51.+vec2(-.014,.007)*waterClock).rgb-.502;
  vec3 glintS=texture2D(tWave,driftP/16.+vec2(.027,-.017)*waterClock).rgb-.502;
  vec2 slopes=(largeS.xy*.110+crossS.yx*vec2(.073,-.073)+glintS.xy*.060);
  float radiusW=length(localP)/waterZone.z;
  float toe=smoothstep(.855,1.,radiusW);
  // More sheltered shallows. Preserve the broad wind streaks in long shots.
  slopes*=mix(1.,.50,toe)*(.82+.25*largeS.z);
  vec3 wnorm=normalize(vec3(-slopes.x,1.,-slopes.y));
  float cosW=clamp(dot(wnorm,weye),.0,1.);
  float fresnelW=.023+.952*pow(1.-cosW,4.38);
  float contact=texture2D(tShore,localP/(2.*waterZone.z)+.5).r;
  vec2 bent=(localP-weye.xz*(.4+1.4*(1.-toe))+.61*slopes)*windScale;
  float bed=texture2D(tPebble,bent*(.043+0.003*toe)+vec2(.38,.17)).g;
  float shallows=clamp(toe*toe+.18*contact,0.,1.);
  float reeds=texture2D(tPebble,bent*.00246).r;
  // Blue-green transmission and a warm stony margin. Avoid a second layer
  // of environment specular when the planar camera is active.
  vec3 waterDepth=mix(vec3(.009,.050,.053),vec3(.025,.117,.115),reeds);
  vec3 bedColor=vec3(.12,.155,.121)*(.28+bed*1.04);
  vec3 transmission=mix(waterDepth,bedColor,shallows)*(.945+.11*largeS.b+.08*crossS.b);
  diffuseColor.rgb=transmission;
`;
const reflectWater=`
  vec2 st=wproj.xy/max(.001,wproj.w);
  vec2 d=(mat3(viewMatrix)*vec3(-slopes.x,0.,-slopes.y)).xy;
  // At grazing angles it is primarily the vertical axis which shimmers.
  vec2 dx=st+(d*vec2(.225,.22)+vec2(0.,dot(slopes,weye.xz)*.72))
                  /(1.+rangeW*.0017);
  vec2 limits=min(st,1.-st);
  float shoreFade=clamp(min(limits.x,limits.y)*48.,0.,1.);
  vec3 reflectedSky=reflectedLight.indirectSpecular/max(.043,fresnelW);
  vec3 refl=texture2D(tPond,clamp(dx,.0005,.9995)).rgb;
  refl=mix(reflectedSky,refl,shoreFade*pondActive);
  vec3 litDepth=reflectedLight.indirectDiffuse+reflectedLight.directDiffuse;
  float occ=1.-.74*contact;
  vec3 pondScatter=litDepth*occ+.007*vec3(.2,.65,.72);
  outgoingLight=mix(pondScatter,refl*(1.-.31*contact),fresnelW)
    +min(vec3(4.),reflectedLight.directSpecular*.57);
  if(waterZone.w>1.5){
    // A stream foams in its final shallows; align ripples and tiny white
    // crests with the direction of travel into the waterfall.
    float ahead=dot(localP,vec2(-.610,.792));
    float crossR=dot(localP,vec2(.792,.610));
    vec2 flow=vec2(crossR*.055,ahead*.021-.32*waterClock);
    float density=texture2D(tWave,flow*.6).b*.61+texture2D(tWave,flow*.23+.2).b*.39;
    float comb=smoothstep(.405,.853,density+.12*largeS.x);
    float foam=smoothstep(19.,68.,ahead)*(.123+.52*comb)+.158*smoothstep(62.,67.,ahead);
    outgoingLight=mix(outgoingLight,vec3(.776,.899,.954),foam);
  }
`;
function water(assets,L,mask,time,mirror){
  const {wave,pebble}=assets;
  const mat=new THREE.MeshStandardMaterial({name:'Yaochi',color:0xffffff,roughness:.176,metalness:0});
  mat.customProgramCacheKey=()=>'yaochi';
  mat.onBeforeCompile=sh=>{
    Object.assign(sh.uniforms,{waterClock:time,waterZone:{value:new THREE.Vector4(L.x,L.z,L.r,L.r>120?1:2.0)},
      tWave:{value:wave},tShore:{value:mask},tPebble:{value:pebble},
      tPond:{value:mirror?.rt.texture||wave},waterTM:mirror?.tm||{value:new THREE.Matrix4()},
      pondActive:mirror?.on||{value:0}});
    sh.vertexShader='uniform mat4 waterTM;varying vec4 wproj; varying vec3 waterP;\n'+
      sh.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
      vec4 xyzWater=modelMatrix*vec4(transformed,1.);
      waterP=xyzWater.xyz; wproj=waterTM*xyzWater;`);
    sh.fragmentShader=`uniform sampler2D tWave,tShore,tPond,tPebble;
      uniform vec4 waterZone;
      uniform float waterClock,pondActive;
      varying vec4 wproj; varying vec3 waterP;
    `+sh.fragmentShader
      .replace('#include <map_fragment>',sampleWaves)
      .replace('#include <normal_fragment_begin>',`#include <normal_fragment_begin>
       normal=mat3(viewMatrix)*wnorm;`)
      .replace('#include <opaque_fragment>',reflectWater+'\n#include <opaque_fragment>');
  };
  return mat;
}
// Local contact & shadow at the stem, rim and pavilion foot. Scalar field
// rather than a second transparent plane, so it works at every view angle.
function shadeMap(L,N=512){
  const data=new Uint8Array(N*N),s=N/(2*L.r);
  const disk=(x,z,r,alpha)=>{
    x=N/2+(x-L.x)*s-.5;z=N/2+(z-L.z)*s-.5;r*=s;
    const d=1/(r*r);
    for(let j=max(0,Math.floor(z-r));j<=min(N-1,z+r);j++){
      const yy=(j-z)**2;
      for(let i=max(0,Math.floor(x-r));i<=min(N-1,x+r);i++){
        const v=max(0,1-(yy+(i-x)**2)*d);
        const k=i+j*N;
        data[k]+=(255-data[k])*v*v*alpha;
      }
    }
  };
  function bake(){
    for(let j=0;j<N;++j)for(let i=0;i<N;++i){
      const d=Math.hypot(i+.5-N*.5,j+.5-N*.5)*2/N,k=i+j*N;
      data[k]+=(255-data[k])*max(0,1-min(1,(1-d)*38))**2*.84;
    }
    const t=new THREE.DataTexture(data,N,N,THREE.RedFormat);
    t.generateMipmaps=true;t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;
    t.needsUpdate=true;
    return t;
  }
  return {disk,bake};
}

// A single draw per LOD. uv.x encodes leaf (0..1), petal (2..3) or stem (4..).
// All colours are linear. Every joint between petiole and plate is below the
// centre of the blade, as on a lotus rather than a notched water-lily.
class Sheets {
  pos=[]; norm=[];uv=[];colors=[];idx=[];
  panel(n,m,P){
    const first=this.pos.length/3;
    for(let j=0;j<=m;++j)for(let i=0;i<=n;++i){
      const [x,y,z,r,g,b,u,v]=P(i/n,j/m);
      this.pos.push(x,y,z);this.colors.push(r,g,b);this.uv.push(u,v);
      if(i<n&&j<m){
        const a=first+i+j*(n+1),b=a+n+1;
        this.idx.push(a,a+1,b,b,a+1,b+1);
      }
    }
  }
  geometry(){
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(this.pos,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(this.colors,3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(this.uv,2));
    g.setIndex(this.idx);g.computeVertexNormals();return g;
  }
}
function lotusMesh(level,bud){
  const g=new Sheets(),R=rng(1661),H=bud?1.75:1.33,N=[12,7,5][level];
  const rod=(u,v,t,x,z,h,r,src)=>{
    const a=u*tau;
    return [x*v+r*cos(a),t+v*h,z*v+r*sin(a),...src,4+u,v];
  };
  g.panel(N,4,(u,v)=>rod(u,v,-.28,.19,-.08,H+.28,.034*(1.39-.55*v),[.089,.162,.034]));
  const P=[.19,H,-.08];
  for(let row=0;row<3;row++){
    const count=[8,8,6][row], pitch=(bud?[1.635,1.688,1.732]:[.37,.88,1.39])[row];
    for(let j=0;j<count;++j){
      const a=(j+.442*row+R()*.23)*tau/count;
      const L=(bud?.78:1.05)*(.9+.20*R())*(1-.094*row);
      const t=pitch+.25*(R()-.5),u0=.28+.081*R(),rot=.06*(.5-R());
      const dp=R()*.32+.62;
      g.panel([7,4,2][level],[9,5,3][level],(u,v)=>{
        const d=2*u-1,w=u0*pow(max(.001,sin(v**.82*Math.PI)),.63);
        const phi=t-(bud?1.05:.78)*(1-v)+rot*d;
        const rad=(.078+v*L*(bud?max(-.045,cos(phi))+.15*(1.-v):cos(phi)))*(1-.37*d*d*sin(v*Math.PI))+.09*sin(Math.PI*v);
        const e=v*L*sin(phi)+(bud?.44:.41)*L*v*(1-v)+.11*d*d*(w/u0)+.062*row;
        const h=u0*d*(w/u0)+v*rot;
        const pink=v**2*dp,env=(.54+.39*v)*(1-.09*abs(d))*(1-.11*row);
        return [P[0]+cos(a)*rad-sin(a)*h,P[1]+e,P[2]+sin(a)*rad+cos(a)*h,
          (.91+.07*v)*env,(.69-.61*pink)*env,(.62-.35*pink+.09*v)*env,2+u,v];
      });
    }
  }
  if(!bud){
    g.panel(N,4,(u,v)=>{
      const a=u*tau,r=v===1?.003:.089+.08*v;
      return [P[0]+cos(a)*r,H+.075+.27*min(v*1.33,1),P[2]+sin(a)*r,.63,.397,.058,4+u,v];
    });
    if(level===0){
      for(let i=0;i<49;i++){
        const a=i*tau/49,r=.24+R()*.074,h=.31+R()*.09;
        g.panel(4,3,(u,v)=>{
          const d=v>.5?.017:.01;
          return [P[0]+cos(a)*r*(.66+.34*v)+d*cos(tau*u),P[1]+.03+h*v,
          P[2]+sin(a)*r*(.66+.34*v)+d*sin(tau*u),.92,.53-.22*v,.032,4+u,v];
        });
      }
      for(let i=0;i<16;++i){
        const a=i*2.399963,r=.118*Math.sqrt((i+.4)/16);
        g.panel(5,1,(u,v)=>[P[0]+cos(a)*r+.023*v*cos(tau*u),H+.36-.009*v,P[2]+sin(a)*r+.023*v*sin(tau*u),.18,.095,.008,4+u,v]);
      }
    }
  }
  return g.geometry();
}
function lotusLeaf(level,raised){
  const g=new Sheets(),N=[62,26,13][level],H=raised?.43:.028;
  g.panel(N,[11,6,3][level],(u,v)=>{
    const a=tau*u,r=.012+v*(1+.077*sin(4*a)+.041*sin(9*a+.36)+.02*cos(13*a));
    const roll=.059*sin(4*a+.32)+.022*cos(8*a)+.022*sin(6*a+cos(5*a))+.013*sin(17*a);
    const h=H+r*r*((raised?.183:.077)+roll)+v*(raised?.231:.043)*cos(a+.1);
    const shade=(.85+.22*cos(3*a)+.12*sin(7*a)+.25*v)*(.87+.33*(v<.1?1:0));
    return [r*1.055*cos(a),h,r*sin(a),.054*shade,.129*shade,.063*shade,u,v];
  });
  if(raised)g.panel(6,1,(u,v)=>[.022*sin(tau*u),-.16+v*(H+.2),.022*cos(tau*u),.065,.14,.058,4+u,v]);
  return g.geometry();
}
function lotusMaterial(time){
  const mat=new THREE.MeshStandardMaterial({name:'Lotus',side:THREE.DoubleSide,vertexColors:true,roughness:.52,envMapIntensity:.75});
  mat.onBeforeCompile=sh=>{
    sh.uniforms.uBreeze=time;
    sh.vertexShader='varying vec2 stLotus; uniform float uBreeze; varying float leafLight;\n'+sh.vertexShader
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        stLotus=uv;
        float phase=dot(instanceMatrix[3].xz,vec2(.417,-.57));
        leafLight=.85+.28*sin(phase);
        transformed.xz+=vec2(.032*sin(uBreeze*1.83+phase),.047*cos(uBreeze*1.31+phase))*max(0.,position.y);
        transformed.y+=.007*sin(phase+position.z*4.+uBreeze*2.23);
      `);
    sh.fragmentShader='varying vec2 stLotus; varying float leafLight;\n'+sh.fragmentShader
      .replace('#include <color_fragment>',`#include <color_fragment>
        vec2 uvL=stLotus;
        float age=uvL.y;
        if(uvL.x<1.5){
          float spread=uvL.x*18.+.064*sin(age*6.28);
          float band=abs(fract(spread+.5)-.5),fw=max(.002,fwidth(spread));
          float mainVein=(1.-smoothstep(.004,.014+fw,band))*clamp(.035/fw,0.,1.);
          float thread=sin((age-band*.19)*111.)*clamp(.108/max(.001,fwidth(age)),0.,1.);
          diffuseColor.rgb*=leafLight+thread*.032;
          diffuseColor.rgb+=vec3(.12,.14,.04)*mainVein*(1.-.66*age);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.15,.183,.058),.59*smoothstep(.95,1.,age));
        }else if(uvL.x<3.5){
          float h=(uvL.x-2.5);
          float vein=sin(115.*h+(age+.023*sin(h*12.))*3.6);
          diffuseColor.rgb*=1.-.063*vein*clamp(.025/max(fwidth(h),.005),0.,1.)*age;
        }`).replace('#include <opaque_fragment>',`
          float leafScatter=stLotus.x<1.5?.122:stLotus.x<3.5?.182:.058;
          outgoingLight+=diffuseColor.rgb*leafScatter;
          #include <opaque_fragment>`);
  };
  return mat;
}
function plantLotus(b,L,shade,time,R){
  const r=rng(498345),Y=L.y-.60,mat=lotusMaterial(time);
  const variants=[0,1,2,3].map(k=>{
    const level=n=>[{geo:(k<2?lotusLeaf:lotusMesh)(n,!!(k&1)),name:'lotus',mat}];
    return {basis:new THREE.Matrix4(),parts:level(0),lods:[level(1),level(2)],thresholds:[112,37],shadowLevel:2,cull:2.65};
  });
  function place(kind,x,z,k,a){
    const high=kind===1?.78+r()*.44:.88+r()*.15;
    b.scenery.add('lotus'+kind,variants[kind],T(x,Y,z,a,k,k*high,k),'@m',null);
    shade.disk(x,z,k*(kind<2?1.82:1.28),kind===0?1:.52);
  }
  for(let i=0;i<90;++i){
    const a=R()*6.283,radius=80+R()*R()*500;
    const x=L.x+cos(a)*radius,z=L.z+sin(a)*radius,k=3+R()*3,angle=R()*6;
    const blooming=R()>.45;
    place(0,x,z,k*1.29,angle);
    if(blooming)place(r()<.21?3:2,x+k*1.25,z+k*.6,k*.78,R()*6);
    const clump=1+Math.floor(r()*4);
    for(let j=0;j<clump;j++){
      const a=(j+r()*.37)*tau/clump+1.19,s=k*(1.65+r()*1.34),f=r()<.52;
      const px=x+s*cos(a),pz=z+s*sin(a);
      place(f?1:0,px,pz,k*(.65+r()*.64),a-.28);
      if(j===0&&r()>.78)place(3,px+k*.18,pz,k*.689,a);
    }
  }
}
export function lakeBed(b,L,assets,time,mirror,R){
  const shade=shadeMap(L);
  plantLotus(b,L,shade,time,R);
  shade.disk(L.x,L.z,117,1);shade.disk(L.x,L.z,94,.85);
  return water(assets,L,shade.bake(),time,mirror);
}

// Island spring and the short creek feeding the hanging waterfall. Express
// both banks in a local frame whose end is the actual spill line from
// cataract.js. Put rocks in the water's edge, not in its centre.
export function inSpring(x,z,buffer=0){
  const dx=x+1370,dz=z+1604;
  if(dx*dx+dz*dz<(33+buffer)**2)return true;
  const across=.79*dx+.613*dz,along=-.613*dx+.79*dz;
  return along>0&&along<70+buffer&&abs(across)<14+buffer;
}
export function spring(b,group,assets,time,isle){
  const stopX=isle.x-78+sin(-.75)*4,stopZ=isle.z+96+cos(-.75)*4;
  const X=isle.x-40,Z=isle.z+46,Y=isle.y+1.12;
  const L={x:X,z:Z,y:Y,r:37},shade=shadeMap(L,128);
  const a=Math.atan2(stopX-X,stopZ-Z);
  const length=Math.hypot(stopX-X,stopZ-Z);
  const vertices=[],ix=[],r=rng(43532);
  const add=b.land.stone.bind(b.land),steps=42,cols=8;
  const smooth=THREE.MathUtils.smoothstep;
  for(let i=0;i<=steps;i++){
    const v=i/steps;
    const d=-33+v*(length+33);
    const ch=smooth(d,14,33);
    const half=(1-ch)*(Math.sqrt(max(0,1-(d/33)**2))*31.5)
      +ch*(10.2+2.6*sin(d*.21));
    const end=smooth(d,44,length);
    const baseX=X+sin(a)*d,baseZ=Z+cos(a)*d;
    const rot=a*(1-end)-end*.75;
    const bend=(1-end)*(sin(d*.22)+cos(d*.14))*1.84;
    const left=bend-half*(1-end)*(1-.094*cos(1.1*d+.5))-end*12.6;
    const right=bend+half*(1-end)*(1+.147*sin(.34*d-.5))-end*(-12.6);
    for(let j=0;j<=cols;j++){
      const width=left+(right-left)*(j/cols);
      const px=baseX+cos(rot)*width,pz=baseZ-sin(rot)*width;
      const y=Y+.05*sin(d*.073)-.097*v;
      const k=vertices.length/3;vertices.push(px,y,pz);
      if(i&&j)ix.push(k-cols-2,k-1,k,k,k-cols-1,k-cols-2);
      if(j===0||j===cols){
        const k1=2.7+3.6*r(),dx=(j?1:-1)*r()*k1*.59;
        const tall=d>52?k1*(.8+2.3*end):k1*(.36+.45*r());
        add(px+cos(rot)*dx,y-.37*tall,pz-sin(rot)*dx,k1,tall,1.12*k1,r()*tau,(i+j)%3);
        shade.disk(px,pz,k1*1.38,.88);
        if(r()<.27&&d<49)b.grove.plant(px+cos(rot)*dx,y+tall*.13,pz-sin(rot)*dx,k1*(.72+r()*.89),r()*tau,i%3,2);
      }
    }
  }
  // Up-facing planar surface with an uninterrupted edge at the lip.
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  g.setIndex(ix);g.computeVertexNormals();
  const pond=new THREE.Mesh(g,water(assets,L,shade.bake(),time,null));
  pond.name='浮岚泉';pond.receiveShadow=true;group.add(pond);
}
