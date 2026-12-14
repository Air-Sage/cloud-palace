// The islands and pinnacles are built around the original flight corridors.
// Profiles are in local coordinates. Stone and lichen are shaded in metres.
import {SUN} from './daylight.js';
import {inSpring} from './pond.js';
import * as THREE from 'three';
import {rng,noise2,T,V,peakProf,cragProf,islandProf} from './kit.js';
const Tau=Math.PI*2,clamp=THREE.MathUtils.clamp;
const sm=(a,b,x)=>{let t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
const n=(x,y)=>noise2(x,y)-.5;
export async function loadMountain(){
  const tl=new THREE.TextureLoader();
  const tex=await Promise.all(['precipice','precipice_nr','crust','crust_nr','fell','fell_nr'].map(async(name,k)=>{
    const t=await tl.loadAsync('./tex/'+name+'.webp');
    t.colorSpace=(k&1)?THREE.NoColorSpace:THREE.SRGBColorSpace;
    t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=2;
    return t;
  }));
  const mat=new THREE.MeshStandardMaterial({roughness:.83,vertexColors:true,envMapIntensity:.75});
  mat.onBeforeCompile=sh=>{
    const params=['tStone','tStoneNR','tLayer','tLayerNR','tTurf','tTurfNR'];
    params.forEach((name,i)=>sh.uniforms[name]={value:tex[i]});
    sh.vertexShader='varying vec3 pRock,nRock;\n'+sh.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
      pRock=(vec4(mvPosition.xyz,0.)*viewMatrix).xyz+cameraPosition;
      nRock=(vec4(transformedNormal,0.)*viewMatrix).xyz;`);
    sh.fragmentShader='varying vec3 pRock,nRock;\nuniform sampler2D '+params.join(',')+';\n'+sh.fragmentShader;
    sh.fragmentShader=sh.fragmentShader.replace('#include <map_fragment>',`
      vec3 orient=normalize(nRock);
      vec3 w=abs(orient); w*=w; w*=w; w/=max(.0001,dot(w,vec3(1.)));
      // A small shear inclines the fracture lines across neighbouring slabs.
      vec3 pm=pRock*vec3(.018,.012,.019);
      pm.xz+=pm.y*vec2(.094,-.06);
      vec3 ca=texture2D(tStone,pm.zy).rgb;
      vec3 cb=texture2D(tStone,pm.xy).rgb;
      vec3 na=texture2D(tStoneNR,pm.zy).rgb;
      vec3 nb=texture2D(tStoneNR,pm.xy).rgb;
      vec2 p0=pm.xz*vec2(1.,-1.);vec2 m=vec2(.71,-.61);
      vec2 b=vec2(dot(pm.xz,m),pm.y)+vec2(.09,.13);
      vec3 frost=texture2D(tLayer,b*.83).rgb;
      vec3 turf=texture2D(tTurf,p0*1.33).rgb;
      vec3 lNorm=texture2D(tLayerNR,b*.83).rgb;
      vec3 tNorm=texture2D(tTurfNR,p0*1.33).rgb;
      vec3 palette=texture2D(tLayer,(pm.xz+pm.y*.25)*.172).rgb;
      float stain=smoothstep(.048,.19,palette.r+.4*palette.g);
      float green=smoothstep(.30,.71,orient.y+.38*(stain-.5));
      float flake=smoothstep(.0,.95,.46*green+stain*.45+.34*lNorm.x);
      vec3 stone=ca*w.x+cb*w.z+mix(ca,cb,.53)*w.y;
      vec3 fracture=mix(stone, frost, .18+.63*flake);
      vec3 albedo=fracture*mix(vec3(.53,.58,.60),vec3(1.08,1.06,.99),stain);
      vec3 plant=mix(vec3(.79,.98,.86),vec3(1.88,2.12,1.57),stain);
      albedo=mix(albedo,turf*plant,green*.88);
      float rough=mix(.5*na.b+.5*nb.b,tNorm.b,green);
      vec3 darks=texture2D(tStone,(pm.zy+pm.xy*.83)*.18).rgb;
      albedo *= mix(.47,1.34,smoothstep(.025,.175,darks.g+.09*green));
      diffuseColor.rgb*=albedo*vec3(1.02,1.08,1.06);
      vec2 xN=na.rg*2.-1.,zN=nb.rg*2.-1.;
      vec2 yN=mix(lNorm.rg,tNorm.rg,green)*2.-1.;
      vec3 dp=vec3(0.,xN.y,xN.x)*w.x+vec3(zN.x,zN.y,.0)*w.z+vec3(yN.x,0.,-yN.y)*w.y;
    `).replace('#include <normal_fragment_maps>',`
      vec3 wallNormal=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition)));
      normal=normalize(mix(normal,wallNormal,.31*(1.-green))+.88*mat3(viewMatrix)*(dp-dot(dp,orient)*orient));`)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      roughnessFactor=clamp(.51+rough*.36,.57,.98);`);
  };
  return mat;
}
class Grid{
  p=[];c=[];idx=[];
  point(x,y,z,dry,warm=0){
    this.p.push(x,y,z);
    this.c.push(dry*(1.+warm),dry,dry*(1.-warm));
  }
  quad(a,b,d,c){this.idx.push(a,b,c,b,d,c);}
  geo(){
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(this.p,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(this.c,3));
    g.setIndex(this.idx);
    g.computeVertexNormals();
    return g;
  }
}
function segment(tab,t){
  let i=1;while(i<tab.length-1 && t>tab[i][0])i++;
  const [a,b]=tab[i-1],[c,d]=tab[i];return b+(d-b)*clamp((t-a)/(c-a),0,1);
}
const rockProfiles={
  needle:[[0,1.16],[.18,.94],[.31,.88],[.48,.67],[.58,.665],[.72,.55],[.88,.477],[.955,.334],[.987,.256],[1,.16]],
  pillar:[[0,1.03],[.3,.91],[.55,.86],[.68,.665],[.75,.665],[.9,.55],[.985,.46],[1,.32]],
  shelf:[[0,1.39],[.37,1.15],[.56,1.04],[.68,.88],[.79,.77],[.92,.785],[.97,.68],[1,.65]],
  island:[[0,.06],[.21,.19],[.33,.36],[.39,.50],[.58,.55],[.61,.66],[.68,.74],[.81,.83],[.98,1.],[1,.985]],
  short:[[0,.3],[.27,.75],[.72,1.04],[.91,.937],[1,.48]],
};
// The same faults carry through the whole cliff, with smaller displacements
// at each bed. Clustered flutes form ribs, buttresses and narrow shadow gaps.
function spur(g,key,seed,x,y,z,R,H,B,nA,nY,sub=false){
  const tab=rockProfiles[key], isIsle=key==='island',isTop=key==='shelf'||isIsle;
  const base=g.p.length/3,a0=seed*33.9,lean=n(seed,31)*.73;
  const cap=isTop?4:2;
  for(let j=0;j<=nY+cap;j++){
    let t=Math.min(1,j/nY);
    // More samples at the crown, fewer below the cloud line.
    if(!isIsle)t=1-(1-t)**1.37;
    const edge=segment(tab,t),u=clamp((j-nY)/cap,0,.999);
    for(let i=0;i<nA;i++){
      const a=Tau*i/nA, c=Math.cos(a),s=Math.sin(a);
      const drift=(t-.6)*.32, p0=seed+13.3;
      const a1=n(c*2.4+p0+drift,s*2.4+seed+.3*t);
      const a2=n(c*5.2+p0+t*.81,s*5.2+seed+drift);
      const a3=n(c*13.3+seed+t*1.8,s*12.6-seed-t*2.3);
      let r=1+.42*a1+.24*a2+.11*a3+.08*n(c*71+s*3+seed,t*15.3+seed);
      const m=n(c*3.9+s*5.5+seed,12.7*t+a0);
      r+=m*.181;
      r-=.083*sm(.30,.43,Math.abs(a2))+.063*sm(.14,.27,m);
      r+=.038*Math.sign(a2)*sm(0,.045,Math.abs(a2));
      let yy=t+(.074*a1+.062*a2+.087*m)*sm(0,.12,t);
      if(!isIsle)r+=.033*Math.cos(5*a+t);
      const uTop=sm(.81,.997,t);
      if(isTop){
        r=1+(r-1)*(1-.57*uTop);
        yy=t+(yy-t)*(1-uTop);
        if(isIsle) yy-=.037*uTop*Math.max(0.,a1*.9+a2)*(1-sm(0,.16,u));
      }else if(!sub){
        yy=t+(yy-t)*(1-.52*uTop)-.008*Math.sin(4.*a)*uTop;
      }
      const off=isTop?0:Math.sin(3.*t+a0)*.043*(1-t)+lean*Math.sin(t*Math.PI);
      const rx=r*edge*(1-u);
      const X=x+R*(c*rx+off), Z=z+B*(s*rx+off*.64);
      const wet=.58+.22*t+.31*a1+.59*a2+.31*a3+.33*m;
      g.point(X,y+H*yy,Z,clamp((isTop&&j>=nY?.91:wet)+(sub?-.041:.06),.28,1.26),.17*a1+.079*a3);
      if(j){
        const k=base+(j-1)*nA+i,s2=base+(j-1)*nA+(i+1)%nA;
        g.quad(k,k+nA,s2+nA,s2);
      }
    }
  }
  const end=base+(nY+cap)*nA;
  for(let i=2;i<nA;i++){g.idx.push(base,base+i-1,base+i,end,end+i,end+i-1);}
}
function makeCrag(kind,seed,quality){
  const r=rng(111+seed*71),g=new Grid(), floating=kind==='island';
  const top=floating||kind==='shelf';
  const nodes=quality===2?60:quality===1?32:16;
  spur(g,kind,seed,0,0,0,1,1,top?1:.89+r()*.3,nodes,nodes/2);
  const count=floating?22:kind==='shelf'?14:12;
  for(let j=0;j<count;j++){
    const angle=Tau*(j+r()*.49)/count;
    let h=.38+r()*.57,rad=.42+r()*.47,thick=.12+r()*.26,Y=-.04;
    if(floating){
      h=.19+r()*.36;rad=.55+r()*.36;thick=.14+r()*.19;Y=.90-h+r()*.116;
    }
    const z=Math.sin(angle)*rad,x=Math.cos(angle)*rad;
    if(j>=13&&!quality) continue;
    const na=quality===2?16:quality===1?10:7;
    spur(g,floating?'short':(j%2?'needle':'pillar'),seed*5+j,x,Y,z,thick,h,thick*(.74+r()*.39),na,quality===2?13:quality===1?8:5,true);
  }
  return g.geo();
}

function boulderSet(key,seed,mat){
  const parts=q=>[{name:'bluff',geo:makeCrag(key,seed,q),mat}];
  return {basis:new THREE.Matrix4(),parts:parts(2),lods:[parts(1),parts(0)],thresholds:[454,147]};
}

// Mountains beyond the navigable radius are continuous relief, never a
// skybox. Every crest has parallax even at maximum flight altitude.
function horizon(parent) {
  // These mountains begin 8km beyond the centre. The atmospheric path is
  // still per pixel but the sun and sky irradiance vary only per vertex.
  // No near-field normal maps or shadow PCF are visible at this distance.
  const mat=new THREE.MeshBasicMaterial({name:'远山',vertexColors:true});
  mat.onBeforeCompile=sh=>{
    sh.uniforms.ridgeSun={value:SUN};
    sh.vertexShader='uniform vec3 ridgeSun;\n'+sh.vertexShader.replace(
      '#include <color_vertex>',`#include <color_vertex>
      float light=dot(normal,ridgeSun);
      float e=max(0.,normal.y);
      vColor.rgb*=vec3(.042,.061,.085)*(.61+e*.43)+
        vec3(.172,.149,.106)*max(0.,.09+.91*light);
      `);
  };
  const nA=768,nR=58,nSeg=16;
  const ridge=(x,z)=>{
    const r=Math.hypot(x,z);
    const a=n(x/4900,z/4900);
    const b=n(x/2570+a*.34,z/1710+a*.16);
    const c=n(x/791+b*.46,z/688+b*.23);
    const d=n(x/312,z/259);
    const hf=n(x/159,z/141)*92;
    const ridge=1-2*Math.abs(c*.66+b*.32);
    const t=sm(8340,10450,r)*sm(23900,19800,r);
    const layers=sm(9900,18800,r);
    const peaks=sm(-.39,.52,.94*a+b*.79+.6*c);
    let h=330+layers*970+(960+layers*890)*peaks;
    h+=420*c+372*d+hf-823*(1.-ridge);
    // Notches give the palace roofs and the sun a clear skyline from town.
    let notch=sm(.67,.983,-z/r)+.78*sm(.6,.95,(-.86*x+.52*z)/r);
    h*=(.71+.67*a)*(1-.53*notch);
    return {h:h*t-230,w:clamp(.43+peaks*.27+d*.26,.22,.76)};
  };
  const point=(i,j)=>{
    const a=(i%nA)*Tau/nA;
    const r=8270+15700*Math.pow(j/nR,1.43)+120*n(i%nA,20+j);
    const x=r*Math.cos(a),z=r*Math.sin(a);
    return {x,z,...ridge(x,z)};
  };
  // Stitch normals across sector boundaries before splitting the draw ranges.
  const g=new Grid();
  for(let i=0;i<nA;i++){
    for(let j=0;j<=nR;j++){
      const {x,z,h,w}=point(i,j);
      g.point(x,h,z,w,-.04);
      if(j>0){
        const k=i*(nR+1)+j-1,l=((i+1)%nA)*(nR+1)+j-1;
        g.quad(k,l,l+1,k+1);
      }
    }
  }
  const geo=g.geo();
  for(let i=0;i<nSeg;i++){
    const sub=new THREE.BufferGeometry();
    sub.attributes=geo.attributes;sub.index=geo.index;
    sub.setDrawRange(i*nA/nSeg*nR*6,nA/nSeg*nR*6);
    const box=new THREE.Box3(),p=geo.getAttribute('position'),v=new THREE.Vector3();
    for(let j=i*nA/nSeg;j<=(i+1)*nA/nSeg;j++) for(let k=0;k<=nR;k++){
      box.expandByPoint(v.fromBufferAttribute(p,(j%nA)*(nR+1)+k));
    }
    sub.boundingBox=box;sub.boundingSphere=box.getBoundingSphere(new THREE.Sphere());
    const mesh=new THREE.Mesh(sub,mat);
    mesh.name='远岫 '+i;mesh.renderOrder=35;mesh.layers.enable(1);parent.add(mesh);
  }
}
export class Highlands{
  constructor(group,scenery,mat){
    this.scenery=scenery;
    this.models=new Map();
    this.mat=mat;
    this.peaks=[];
    this.group=group;
    horizon(group);
  }
  rock(matrix,r,h,profile,seed){
    const isIsle=profile===islandProf,kind=isIsle?'island':profile===cragProf?'shelf':(seed%3===1?'pillar':'needle');
    const variant=seed%(kind==='shelf'?1:3),name='rock_sierra_'+kind+variant;
    let a=this.models.get(name);
    if(!a){a=boulderSet(kind,113+variant*37,this.mat);this.models.set(name,a);}
    const m=matrix.clone().multiply(T(0,0,0,seed*1.73,r,h,r));
    this.scenery.add(name,a,m,'@m',null);
    this.peaks.push({matrix:m,seed,kind,asset:a,r,h});
  }
}


// Loose rocks are shared by the ravines, court planting beds and shoreline.
function shard(seed,detail){
  const g=new THREE.IcosahedronGeometry(1,detail),a=g.attributes.position;
  const c=new Float32Array(a.count*3);
  for(let i=0;i<a.count;i++){
    const x=a.getX(i),y=a.getY(i),z=a.getZ(i);
    const e=n(x*3+seed+y*1.7,z*2.1),j=n(z*4-x,y*4+seed);
    const v=(1+e*.34+.24*j)/Math.pow(x**4+y**4+z**4,.2);
    a.setXYZ(i,x*v+y*.17,(y+.19*e+.12*j)*v,z*v);
    const tone=.73+y*.21+.22*e+.42*j;
    c[3*i]=tone*1.09;c[3*i+1]=tone;c[3*i+2]=tone*.96;
  }
  g.setAttribute('color',new THREE.BufferAttribute(c,3));
  g.computeVertexNormals();
  return g;
}

function scatterSurface(asset) {
  if(asset.ground)return asset.ground;
  const g=asset.parts[0].geo,idx=g.index.array,p=g.attributes.position;
  const samples=[],a=V(),b=V(),c=V(),dir=V(),ab=V(),ac=V();
  const H=96, stride=H/3.2;
  const top=new Float32Array(H*H);
  // Orthographic upper envelope. A location under an overhang is rejected.
  for(let j=0;j<idx.length;j+=3){
    a.fromBufferAttribute(p,idx[j]); b.fromBufferAttribute(p,idx[j+1]); c.fromBufferAttribute(p,idx[j+2]);
    ab.subVectors(b,a);ac.subVectors(c,a);dir.crossVectors(ab,ac);
    if(dir.y<.000001)continue;
    const x0=Math.max(0,Math.ceil((Math.min(a.x,b.x,c.x)+1.6)*stride)),x1=Math.min(H-1,Math.floor((Math.max(a.x,b.x,c.x)+1.6)*stride));
    const z0=Math.max(0,Math.ceil((Math.min(a.z,b.z,c.z)+1.6)*stride)),z1=Math.min(H-1,Math.floor((Math.max(a.z,b.z,c.z)+1.6)*stride));
    for(let z=z0;z<=z1;z++) for(let x=x0;x<=x1;x++){
      const m=x/stride-1.6-a.x,t=z/stride-1.6-a.z;
      const u=(ac.x*t-ac.z*m)/dir.y,v=(ab.z*m-ab.x*t)/dir.y;
      if(u>=0&&v>=0&&u+v<=1)top[x+z*H]=Math.max(top[x+z*H],a.y+u*ab.y+v*ac.y);
    }
  }
  for(let z=1;z<H-1;z++)for(let x=1;x<H-1;x++){
    const i=x+z*H,y=top[i];if(y<.21)continue;
    let diff=0;for(const d of [1,-1,-H,H])diff+=Math.abs(y-top[i+d]);
    if(diff<.42)samples.push(V(x/stride-1.6,y,z/stride-1.6));
  }
  asset.ground=samples;
  return samples;
}
export function plantSlopes(land,grove){
  const place=(x,y,z,w,h,d,rot,seed=0)=>{
    let name='rock_talus_'+seed;
    let asset=land.models.get(name);
    if(!asset){
      const mk=q=>[{name:'rock',mat:land.mat,geo:shard(87+seed,q)}];
      asset={basis:new THREE.Matrix4(),parts:mk(2),lods:[mk(0)],thresholds:[71],cull:3.3};
      land.models.set(name,asset);
    }
    land.scenery.add(name,asset,T(x,y,z,rot,w,h,d,.06*rot,.1*Math.sin(x-z)),'@m',null);
  };
  land.stone=place;
  const p=V(),centre=V();
  for(const q of land.peaks){
    const island=q.kind==='island',shelf=q.kind==='shelf',flat=island||shelf;
    const points=scatterSurface(q.asset);
    centre.setFromMatrixPosition(q.matrix);
    const r=rng(q.seed*33+3707),placed=[];
    const amount=flat?Math.ceil(.53*q.r):58;
    for(let tries=0;tries<amount*9&&placed.length<amount;tries++){
      const source=points[Math.floor(r()*points.length)];
      const radius=Math.hypot(source.x,source.z);
      p.copy(source).applyMatrix4(q.matrix);
      if(p.y<28)continue;
      if(q.seed===12 && island && inSpring(p.x,p.z,11))continue;
      if(flat) {
        if(radius<(island?.745:.57))continue;
        // Keep the bridge heads, ring pavilion and the waterfall open.
        if(island && q.r>85){
          const az=Math.atan2(p.x-centre.x,p.z-centre.z);
          const entry=q.r>240?-.574:-1.06;
          if(Math.abs(Math.sin(az-entry))<.241)continue;
        }
      }else if(radius<.22)continue;
      const size=THREE.MathUtils.clamp((.046+.131*r()**2)*q.r,6,33);
      if(placed.some(v=>v.distanceToSquared(p)<.16*size*size))continue;
      const stoneOnly=r()<.27;
      const forest=noise2(p.x*.021,p.z*.021);
      if(!flat&&!stoneOnly&&forest<.29)continue;
      placed.push(p.clone());
      const foot=size*(.61+r()*.75);
      place(p.x,p.y-.34*foot,p.z,foot*(.68+r()),.63*foot,foot*.81,r()*Tau,tries%3);
      if(stoneOnly)continue;
      const thicket=r()<.69;
      const ht=thicket?size*.70:size*1.69;
      grove.plant(p.x,p.y+.12*foot,p.z,ht,r()*Tau,tries%3,thicket?2:0);
      if(flat&&r()<.67){
        grove.plant(p.x+size*.081,p.y+.174*foot,p.z+size*.25,size*.5,r()*Tau,1,2);
      }
    }
  }
}

