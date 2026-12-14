// A continuous camera rail in a real 3-D set. Coordinates are local to
// the bell. The camera banks around the eave, then travels down the hall.
import * as T from 'three';
import {ASSETS, AM} from './assets.js';
import {M} from './kit.js';
import {SUN} from './daylight.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
const V=T.Vector3,Q=T.Quaternion,PI=Math.PI,P=PI/2,D=PI/180;
const {sin,cos,pow,sqrt,abs,round}=Math;
const S=(i,a,b)=>T.MathUtils.smoothstep(i,a,b);
const zone=(i,a,b,c,d)=>S(i,a,b)*(1-S(i,c,d));
const turn=(yaw,x=0,z=0)=>new Q().setFromEuler(new T.Euler(x,yaw,z,'YXZ'));
const U=(x,y,z,yaw=0,sx=1,sy=sx,sz=sx)=>new T.Matrix4().compose(new V(x,y,z),turn(yaw),new V(sx,sy,sz));
const mat=(color,o)=>new T.MeshStandardMaterial({color,...o});
import {varnish,shadeBays} from './lingyun-gallery.js';
import {footCrane} from './lingyun-stance.js';
import {waterfall} from './lingyun-water.js';
const road=[
 // frame      eye x    y      z      yaw    pitch  bank   key  sky
 [0,           -6.5,   .1,   158.0,   .9,   -6.4,  .1, 1,1],
 [5,           -6.5,  .14,   158.45,  .96,  -6.2,  .14,1,1],
 [23,          -6.5,  .32,   159.35, 1.1,   -5.4, -.2, 1,1],
 [51,          -6.3,   .3,   159.8,   .9,   -5.2, -.3,1,1],
 [68,          -6.15,  .27,  159.4,   .75,  -5.15,-.12,1,1],
 [83,          -5.42,  .44,  156.3,   .18,  -5, .47,1,1],
 [100,         -3.73,   .7,  146.6,  -.13,  -5.85,.56,1,1],
 [137,          1.9,  1.35,  117.,   -.78,  -6.1, .12,1,1],
 [166,          6.3,  2.48,  94.8,   -.46,  -5.,  .57,1,1],
 [185,          8.9,  5.16,  80.3,    .06,  -2.9, .1,1,1],
 [206,         9.84,  8.97,  64.5,    .94,   2.0,-.45,1,1],
 [226,        10.31, 11.65,  51.4,    .16,   4.1,-.15,1,1],
 [245,         11.25, 12.79,  39.2,   -.86,   1.9, .3,.97,.97],
 [267,         11.25,  13.13,  24.2,   -1.5,  -.44, .45,.84,.93],
 [281,         12.94,  13.26,  14.3,   -1.9,  -1.,  .16,.83,.91],
 [295,         13.74,  13.48,    1.6,   -2.,   -2.6,-.21,.71,.83],
 [311,         15.78,  15.31, -19.4,   -2.5,  -1.32,.31,.87,.95],
 [327,         19.9,  15.7, -41.8,   -6.1,  -1.5,-.24,.89,.98],
 [346,         24.9,  15.1, -66.6,   -9.1,  -1.9,-.37,.84,.93],
 [363,         30.5,  14.7, -86.6,  -13.8,  -.9, -.18,.75,.91],
 [375,         34.6,  14.1, -99.8,  -24.7,  -.88,.13,.68,.76],
 [380,         38.4,  13.8,-104.3,  -42.5,  -.6,3.25,.54,.59],
 [386,         43.4,  13.6,-106.8,  -70.7,   .7,5.01,.28,.44],
 [395,         52.2,  13.6,-107.9,  -90.4,   .2,.68,.086,.34],
 [414,         73.2,  13.54,-108.3, -90.1,  -.37,-.35,.10,.34],
 [439,         99.2,  13.4,-108.7,  -89.6, -1.73,-.51,.19,.49],
 [456,        116.2,  13.7,-108.5,  -89.,  -2.38,-.22,.55,.66],
 [475,        135.6,  13.7,-108.45, -89.5, -2.15,.13,.74,.77],
 [499,        162.3,  13.73,-108.9, -90.6, -2.05,.34,.79,.79],
 [517,        183.3,  13.8,-109.1, -90.2, -1.63,.14,.83,.87],
 [535,        205.6,  14.1,-109.1, -90.,  -1.4,.18,.94,.95],
 [560,        235.5,  14.7,-108.1, -90.9,  .72,.79,.94,1],
 [577,        255.0,  14.9,-107.8, -92.1,  1.84,.47,.86,.94],
 [600,        278.5,  14.8,-105.6, -92.8,   .6,.1,.5,.67],
 [616,        293.6,  14.6,-104.8, -91.4,  1.,-.29,.28,.47],
 [632,        308.7,  14.9,-104.5, -90.1,  1.7,.31,.28,.49],
 [646,        324.2,  15.4,-105.1, -89.6,  1.9,.55,.36,.62],
 [670,        349.6,  16.0,-105.4, -89.8,  1.7,.3,.67,.91],
 [689,        371.4,  16.6,-105.6, -90.4,   .9,-.4,.61,.78],
 [701,        385.7,  16.8,-105.6, -90.1,   .6,-.2,.39,.51],
 [715,        403.2,  17.5,-105.7, -89.4,   .9,.04,.22,.41],
 [735,        427.7,  18.1,-106.8, -88.3, -2.6,.61,1,1],
 [751,        450.1,  17.2,-108.4, -86., -11.3,1.62,1,1],
 [769,        473.9,  12.7,-111.2, -82.4,-18.3,1.37,.96,1],
 [778,        485.1,   7.6,-113.2, -81.4,-21.8,1.91,.92,1],
 [791,        501.6,  -5.8,-116.8, -80., -23.2,1.55,.79,1.05],
 [803,        515.2, -28.2,-118.1, -79.7, -16.3,.4,.54,1.04]
];
// Non-uniform Hermite interpolation. Limit tangents at local extrema so
// the rail never backs into a column between two measured positions.
const slope=(a,b,j)=>(b[j]-a[j])/(b[0]-a[0]);
const tangents=road.map((v,i)=>v.map((_,j)=>{
 if(!i)return slope(v,road[1],j);
 if(i===road.length-1)return slope(road[i-1],v,j);
 const a=slope(road[i-1],v,j),b=slope(v,road[i+1],j);
 return a*b<=0?0:2*a*b/(a+b);
}));
function sample(f){
 let i=0;while(i<road.length-2&&road[i+1][0]<f)i++;
 const a=road[i],b=road[i+1],l=b[0]-a[0],t=(f-a[0])/l,k=t*t*(3-2*t);
 return a.map((x,j)=>x+k*(b[j]-x)+t*(1-t)*l*((1-t)*tangents[i][j]-t*tangents[i+1][j]));
}
function tex(base,repx=1,repy=1){
 if(!base)return;
 const map=base.clone();map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(repx,repy);
 map.anisotropy=8;map.needsUpdate=true;return map
}
function wall(source,color,u,v,over={}){
  const t=AM[source];
  return mat(color,{map:tex(t.map,u,v),normalMap:tex(t.normalMap,u,v),roughness:.74,...over});
}
function mesh(group,geo,mat,shadow=true){
 const o=new T.Mesh(geo,mat);o.castShadow=shadow;o.receiveShadow=true;group.add(o);return o
}
class Ensemble{
 constructor(root){this.root=root;this.draws=new Map();this.fixed=new Map()}
 cast(geo,m,c){
   if(!this.fixed.has(m))this.fixed.set(m,[]);
   if(c)geo.applyMatrix4(c);
   const g=geo.index?geo.toNonIndexed():geo;
   this.fixed.get(m).push(g)
 }
 box(m,x,y,z,w,h,d,ry=0){this.cast(new T.BoxGeometry(w,h,d),m,U(x,y,z,ry))}
 post(m,x,y,z,r,h,cap=r){this.cast(new T.CylinderGeometry(cap,r,h,32),m,U(x,y,z))}
 set(n,c,level=0,pick=null,over={}){
   const e=ASSETS[n],parts=level?(e.lods[Math.min(level,e.lods.length)-1]||e.parts):e.parts;
   const a=c.clone().multiply(e.basis);
   for(const {name,geo,mat}of parts){
     if(pick&&!pick.includes(name))continue;
     const use=over[name]||mat,k=geo.uuid+use.uuid;
     if(!this.draws.has(k))this.draws.set(k,{name:n+':'+name,mat:use,geo,x:[]});
     this.draws.get(k).x.push(a)
   }
 }
 bake(){
   for(const [m,parts] of this.fixed){
      const g=mergeGeometries(parts);
      if(!g)throw Error('Could not join geometry of '+m.name);
      mesh(this.root,g,m)
   }
   for(const {name,geo,mat,x}of this.draws.values()){
      const o=new T.InstancedMesh(geo,mat,x.length);o.name=name;
      o.receiveShadow=true;o.castShadow=true;
      this.root.add(o);
      x.forEach((m,i)=>o.setMatrixAt(i,m));
      o.instanceMatrix.needsUpdate=true;
   }
   this.draws.clear();this.fixed.clear();
 }
}


import {bronze,headwork} from './lingyun-castmetal.js';
function drum(root,b){
 const p=new T.Group();p.position.y=8.1;root.add(p);
 const metal=bronze(false),rim=bronze(true);
 const shadow=mat(0x362b20,{metalness:.48,roughness:.72,side:T.DoubleSide});
 const wall=[[0,29],[7.8,28.3],[9.1,26.8],[9.5,13.7],[10.1,7.8],[11.38,1.3],[11.53,.14],[11.75,.015],[12.22,.16],[12.27,.38],[12.22,.86],[12.11,.99],[12.1,1.18],[12.23,1.31],[11.94,2.14],[11.6,3.95],[11.39,6.4],[11.19,9.3],[10.85,12.9],[10.52,18.1],[10.34,26.3],[10.26,28.11],[9.72,29.39],[8.53,30.64],[6.68,31.4],[4.06,31.76],[3.19,32.2],[1.8,32.33],[0,32.41]];
 const wave=(a,y)=>1.16*cos(6*a+.25)*(1-S(y,.91,5.1))-.085*cos(a*12+.5)*(1-S(y,3.,5.));
 const bell=(profile,material)=>{
    const pts=[],uv=[],indices=[],N=240;
    for(let j=0;j<profile.length;j++)for(let i=0;i<=N;i++){
       const [r,h]=profile[j],a=i/N*PI*2;
       pts.push(r*sin(a),h+wave(a,h),r*cos(a));uv.push(i/N,h/32);
       if(i*j>0){const k=(N+1)*j+i;indices.push(k-N-2,k-N-1,k-1,k-1,k-N-1,k)}
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pts,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setIndex(indices);g.computeVertexNormals();mesh(p,g,material);
 };
 bell(wall,metal);
 const radius=h=>{
    let j=13;
    while(j<wall.length-2&&wall[j+1][1]<h)j++;
    const [x,y]=wall[j],[X,Y]=wall[j+1];return x+(X-x)*(h-y)/(Y-y)
 };
 for(const [h,s]of [[1.19,.092],[4.27,.13],[6.44,.09],[7.15,.113],[8.18,.092],[9.21,.15],[9.73,.061],[26.01,.066],[26.51,.115],[27.33,.1],[28.23,.144],[29.71,.08]]){
   const r=radius(h),ring=[];
   for(let j=0;j<=8;j++){const a=j/8*2*PI;ring.push([r+s*.95*cos(a),h+s*1.04*sin(a)])}
   bell(ring,rim)
 }
 const studs=[],bands=[];
 for(let sector=0;sector<6;sector++){
   const a=sector*PI/3-.0417,bearing=turn(a),spot=(dist,h)=>new V(dist*sin(a),h,dist*cos(a));
   for(const [h,d] of [[3.89,1.92],[7.76,1.44]]){
      const k=new T.CylinderGeometry(d,d*1.03,.383,48);
      k.rotateX(P);k.rotateY(a);k.translate(...spot(radius(h)+.041,h).toArray());
      bands.push(k);
      for(let j=0;j<2;j++){
        const ring=new T.TorusGeometry(d*(.84+j*.15),j?.09:.048,6,48);
        ring.rotateY(a);ring.translate(...spot(radius(h)+.238,h).toArray());bands.push(ring);
      }
      const w=new V();
      for(let j=0;j<10;j++){
         const petal=new T.SphereGeometry(.45,12,8);petal.scale(.39,1.44,.28);
         const phi=j*PI*.2;petal.rotateZ(-phi);petal.rotateY(a);
         petal.translate(...w.set(.4*sin(phi),.4*cos(phi),.29).applyQuaternion(bearing).add(spot(radius(h),h)).toArray());bands.push(petal);
      }
   }
   headwork(bands,a,radius);
   for(const offset of [-.186,.186]){
     const v=[];
     for(let k=0;k<18;k++){
       const h=9.74+k/17*16.36,r=radius(h);
       v.push(new V(sin(a+offset)*r,h,cos(a+offset)*r))
     }
     bands.push(new T.TubeGeometry(new T.CatmullRomCurve3(v),24,.085,6))
   }
   for(let u=0;u<4;u++)for(let v=0;v<6;v++){
      const h=15.4+v*1.835,phi=a+.281+u*.161;
      const off=radius(h)+.083;
      studs.push(U(off*sin(phi),h,off*cos(phi),phi,.434,.432,.322))
   }
 }
 const bumps=new T.InstancedMesh(new T.SphereGeometry(1,14,9),rim,studs.length);
 studs.forEach((m,i)=>bumps.setMatrixAt(i,m));bumps.castShadow=bumps.receiveShadow=true;p.add(bumps);
 mesh(p,mergeGeometries(bands.map(g=>g.index?g.toNonIndexed():g)),rim);
 for(const [d,h]of [[1.6,33.75],[1.19,35.68],[1.67,37.6]]){
   const ring=new T.TorusGeometry(d,.53,14,32);
   ring.rotateY(h===35.68?.63*PI:.14);ring.translate(0,h,0);mesh(p,ring,metal)
 }
 mesh(p,new T.CylinderGeometry(1.06,1.29,2.44,24).translate(0,-.31,0),shadow);
 mesh(p,new T.CylinderGeometry(.22,.22,27,14).translate(0,14,0),shadow);
 p.name='浮磬 · 蒲牢钟';
}
const arrays={
 crown:['tile','tilerow','ridge','dg_green','dg_blue','soffit'],
 roof:['tile','tilerow','ridge','soffit'],
};
function belfry(root){
 const b=new Ensemble(root);
 const wood=wall('col',0x673527,3,4,{roughness:.65}),gold=wall('bronze',0xcf9854,3,1,{metalness:.68,roughness:.48});
 const base=wall('stone',0x726761,4,1);
 const paint=wall('caihua',0xa48e74,4,1);
 const floor=wall('stone',0x7b7772,10,8,{roughness:.54});
 const trim=mat(0x413128,{roughness:.42,metalness:.42});
 drum(root,b);
 for(const s of [-1,1])b.box(base,s*24.2,-2.29,0,10,3.7,51);
 for(const s of [-1,1])b.box(base,s*24.2,-5.3,0,9.5,4,49);
 // The bell mouth hangs into open air between the piers.
 for(const s of [-1,1]){
    b.box(floor,s*24.2,-.26,0,10.5,.53,52);
    b.box(floor,s*24.2,-5.26,0,10.1,10,51.3)
 }

 for(const s of [-1,1]) b.box(wall('barrel',0x947d6c,6,16),s*24.2,-55,0,9.1,98,51);
 b.box(wood,0,45,0,51,3.3,2.45);
 b.box(wood,0,46,0,2.1,2.4,45);
 for(const x of [-24.2,24.2])for(const z of [-19.2,19.2]){
   b.post(wood,x,22.1,z,1.84,44.2,1.57);
   for(const [h,r,w]of [[.54,2.7,.95],[1.27,2.23,.53],[1.78,2.4,.4],[2.36,2.26,.24],[3.04,1.98,.61],[4.66,1.9,.31],[40.01,1.69,.26]]){
     b.post(h<1.64?base:gold,x,h,z,r,w)
   }
   for(const h of [3.54,3.83,4.19,4.94])b.post(trim,x,h,z,1.927,.117);
   for(let j=0;j<4;j++){
      b.box(j===3?paint:wood,x,41.2+.755*j,z,4.95+1.68*j,.75,3.86);
      b.box(wood,x,41.4+.81*j,z,3.52,.99,5.2+1.35*j)
   }
 }
 for(const side of [-1,1]){
   b.box(wood,0,42.3,side*19.2,54,1.7,1.33);
   b.box(paint,0,43.6,side*19.2,53,1.5,1.52);
   b.box(wood,side*24.2,42.42,0,1.4,1.9,45);
   b.box(paint,side*24.2,43.53,0,1.58,1.42,45);
   b.box(wood,0,44.92,side*21.6,63,.62,.74)
 }
 b.set('hall_lake',U(0,31.4,0,0,1.57,1.62,2.52),0,arrays.crown);
 b.box(wood,0,46.8,0,57,2.55,47);
 b.set('hall_side',U(0,-16.85,0,0,2.31,1.03,2.96),0,arrays.roof);
 // The far eave which cuts across the lower edge of the bell.
 b.set('hall_side',U(0,-15.1,29.1,0,2.16,1.11,.86),1);
 b.bake()
}


function corridor(root){
 const b=new Ensemble(root);
 const floor=mat(0xb2a79c,{map:tex(M.walk.map,10,2),normalMap:tex(M.walk.normalMap,10,2),roughness:.33,envMapIntensity:.86});
 const wood=wall('col',0x563724,3,1,{roughness:.54}),dark=wall('col',0x472217,2,1),bronze=wall('bronze',0xb59163,4,1,{metalness:.64});
 const doors=wall('doors',0x987958,1,1,{roughness:.48});
 const curb=wall('stone',0x685952,4,1);
 const painted=shadeBays();varnish(floor,true);
 for(const c of [wood,dark,doors])varnish(c);
 const z=-105.1,L=8.94,begin=47,n=16,xend=begin+n*L;
 const end=xend+7;
 const length=end-26,mid=(end+26)*.5;
 b.box(curb,mid,8.55,z-2,length,1.19,25.2);
 b.box(floor,mid,9.916,z-2,length,.36,25.2);
 b.box(wood,mid,7.63,z-2,length,.54,25.);
 b.box(wood,mid,8.4,z+9.6,length,1.2,1.13);
 for(let j=0;j<n;j++){
   const x=begin+L*(j+.5);
   b.set('gallery',U(x,9.35,z,0,L/4.888,1.89,1.86),j===0||j===n-1?0:1,['red','caihua','dg_green','dg_blue','soffit','tile','tilerow','ridge','boss','gold'],painted);
   b.box(dark,x,14.82,z+1.4,L+.02,10.89,1.7);
   b.box(wood,x,10.345,z+.422,L-.2,2.11,.4);
   b.box(wood,x,17.89,z+.14,L-.2,.48,.65);
   b.box(wood,x,11.21,z+.14,L-.2,.28,.65);
   for(let k=0;k<2;k++){
     const a=x+(k-.5)*4.4;
     b.box(doors,a,14.44,z+.42,4.4,6.4,.62);
     for(let c=-2;c<=2;c++)b.box(wood,a+1.07*c,14.45,z+.058,.077,6.4,.14)
   }
   // The long beams converge on the exit, with visible tie beams between.
   for(let k=0;k<7;k++)b.box(dark,x-L/2+k*L/7,20.51,z-5.2,.29,.46,15.4);
   for(let h of [10.21,11.57,19.3,20.3]){
      b.box(wood,x,h,z-13.85,L+.03,.23,.21)
   }
   for(let k=-1;k<2;k++)b.post(wood,x+L*k/3,10.62,z-13.86,.19,2.48);
   b.post(wood,x-L/2,14.82,z-8.14,.647,10.85,.596);
   for(let y of [9.58,9.84,10.18,10.47,18.85])b.post(bronze,x-L/2,y,z-8.14,.78,y===9.58?.37:.148)
 }
 b.box(wood,mid+5.5,19.75,z-4.06,length-12,.46,1.04);
 b.box(dark,mid+7,20.77,z-3.36,length-18,.29,16.3);
 for(const x of [36,51,104,152,188]){
   b.box(wall('barrel',0xb6ae98,6,8),x,-40,z+1,15,94,14);
   b.box(curb,x,5.6,z+1,16,3.47,15);
 }
 b.set('hall_lake',U(85,9.42,-77,PI,1.69,1.4,1.46),1);
 b.set('hall_side',U(154,9.42,-85,PI,1.93,1.67,1.76),2);
 b.set('hall_side',U(53,11,-96,-P,1.67,1.58,1.33),1,arrays.crown);
 b.box(wood,36.8,9.37,-105,20,.2,15);
 b.set('hall_lake',U(81,5.5,-162,0,2.38,1.88,1.72),1);
 b.set('hall_side',U(18,10.1,-175,0,1.83,2.36,1.86),1);
 b.box(wall('stone',0xa29887,10,8),46,-43,-172,125,98,44);
 b.bake()
}
function isles(root){
 const b=new Ensemble(root);
 // The foreground lip is separate from the stage. The full arm and
 // sleeve remain clear of it in both the moving and inspection cameras.
 b.set('rock_crag',U(-6.63,-28.29,158,.36,6.13,23.93,5.22));
 b.set('rock_isle',U(-4.87,-19.45,154,-.2,4.99,15.14,3.91));
 b.set('rock_peak2',U(-13,-26.2,148,.2,5,23,3));
 b.set('rock_isle2',U(-17.40,-17.38,149.35,.17,2.87,13.13,2.83));
 b.set('pine2',U(-17.43,-4.93,149.64,.34,.282));
 b.set('pine1',U(-16.81,-4.97,149.95,1.,.293));
 const towers=[
   [-119,-18,-70,'pavilion',1.26,0],[-135,-2,-79,'pavilion',2.21,0],
   [113,19,-200,'hall_lake',1.69,0],[117,15,-24,'hall_side',2.02,0],
   [193,16,-34,'pavilion',3.35,0],[56,65,-168,'pagoda',2.,0],
   [-66,-36,-172,'hall_side',1.,0],[185,29,-207,'pavilion',2.91,.76],
   [228,19,-210,'hall_side',2.3,.49],[274,17,-45,'pagoda',1.64,-.7],
   [302,41,-183,'hall_lake',1.87,0],[308,30,-39,'hall_lake',1.65,PI],
   [404,23,-271,'pavilion',3.,.45]
 ];
 const stone=wall('stone',0xb6aa94,4,11);
 for(const [j,[x,y,z,a,s,ry]]of towers.entries()){
   const start=y-(a==='pavilion'?4:10);
   const w=(a==='pavilion'?10:a==='hall_lake'?20:15.5)*s,h=142+start;
   b.set('rock_peak'+(j%2?'2':''),U(x,start-h,z,ry+.56,w*1.57,h*1.031,w*1.26),2);
   b.set('rock_isle'+(j%2?'':'2'),U(x,y-66,z,ry,w*1.08,65,w*.86),1);
   b.box(stone,x,y-22.63,z,w*1.18,45,w*.88,ry);
   b.box(stone,x,y-.45,z,w*1.34,.87,w*.94,ry);
   b.set(a,U(x,y,z,ry,s),1);
   for(let j=0;j<5;j++){
      const phi=-ry+j*1.38,s=1.1+.8*cos(phi*1.36);
      b.set('pine'+j%3,U(x+cos(phi)*w*.84,y-4.2,z+sin(phi)*w*.576,phi,s*.89),2);
   }
 }
 let state=178;const rnd=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
 for(let i=0;i<32;i++){
    const angle=(i+1.5)*2.4,r=247+rnd()*370;
    const x=155+sin(angle)*r,z=-62+cos(angle)*r;
    if(x>255&&z>-266&&z<80)continue;
    const h=130+rnd()*106,K=24+rnd()*38;
    b.set('rock_peak'+(i%3?'':'2'),U(x,-182,z,angle,K,h,K),2);
    if(rnd()>.6)b.set('pine2',U(x,h-184,z,angle,1.51),2)
 }
 b.bake()
}
import {crossing} from './lingyun-crossing.js';
function passes(root){
 const b=new Ensemble(root);crossing(root,b);b.bake()
}

export function pathSet(G,sky,sun,hemi,cranes) {
 const {renderer,world,post,scene}=G;
 world.group.visible=false;
 scene.onBeforeRender=()=>{};
 cranes.mesh.visible=false;
 scene.fog.density=.00138;
 const root=new T.Group();
 root.name='凌云 · 暮钟至云门';root.rotation.y=2.837;root.position.set(1260,116,1880);
 scene.add(root);
 belfry(root);corridor(root);isles(root);passes(root);
 const rain=waterfall(root,post);
 root.updateWorldMatrix(true,true);
 root.traverse(o=>{o.matrixWorldAutoUpdate=false;o.matrixAutoUpdate=false});
 // Fit the density field to the smaller clock tower, including both the
 // scene-depth limit and inverse transform for the architectural shadow.
 if(post.light && post.mCloud.fragmentShader.includes('vec3 p=uCam+rd*t;')){
   const m=post.mCloud;
   m.fragmentShader=m.fragmentShader
     .replace('if(uCam.y>ceiling)',`
      const float sc=9.15;
      const vec3 anchor=vec3(1260.,111.,1880.);
      vec3 cam=(uCam-anchor)*sc;
      farD*=sc;
      if(cam.y>ceiling)`)
     .replace('t=(ceiling-uCam.y)','t=(ceiling-cam.y)')
     .replace('vec3 p=uCam+rd*t;', 'vec3 p=cam+rd*t;')
     .replace('sh=wake(p);','sh=wake(p/sc+anchor);')
     .replace('float uplift=textureLod(tPuffs,(p.xz-uPuffRect.xy)*uPuffRect.zw,0.).r;',`
       float uplift=-38.*(1.-smoothstep(160.,780.,length(p.xz-vec2(120.,-1433.))));`)
     .replace('vec3 direct=vec3(1.38,1.061,.72)','vec3 direct=vec3(1.65,1.285,.939)');
   m.needsUpdate=true;
 }
 // Prevent a single singular HDR sample from contaminating the
 // downsampled bloom chain. The frame is not clipped or desaturated.
 const blend=post.mComp;
 blend.fragmentShader=blend.fragmentShader.replace('vec3 s = texture2D(t, vUv).rgb;',`
    vec3 s=texture2D(t,vUv).rgb;
    if(any(isnan(s))||any(isinf(s))){
       ivec2 ij=ivec2(gl_FragCoord.xy);
       s=vec3(0.);float count=0.;
       for(int j=0;j<4;j++){
          ivec2 d=(j==0)?ivec2(-1,0):(j==1)?ivec2(0,1):(j==2)?ivec2(1,0):ivec2(0,-1);
          vec3 c=texelFetch(t,clamp(ij+d,ivec2(0),textureSize(t,0)-1),0).rgb;
          if(!any(isnan(c))&&!any(isinf(c))){s+=c;count+=1.;}
       }
       s/=max(1.,count);
    }`);
 blend.needsUpdate=true;
 const aim=new V(142,16,-37).applyMatrix4(root.matrixWorld);
 sun.position.copy(aim).addScaledVector(SUN,1800);sun.target.position.copy(aim);
 sun.color.setRGB(1,.721,.498);
 const ortho=sun.shadow.camera;
 Object.assign(ortho,{left:-333,right:333,top:310,bottom:-310,near:100,far:3730});
 ortho.updateProjectionMatrix();sun.shadow.normalBias=.11;sun.shadow.bias=-.000029;
 renderer.shadowMap.needsUpdate=sun.shadow.needsUpdate=true;
 const baseQ=root.quaternion.clone(), shaftAllowance=post.rays;
 // A warm diffuse return from the illuminated ground, graduated at the
 // eaves. Keep the key light bearing fixed in real world space.
 const fill=new T.DirectionalLight(0xffe0c8,.67);scene.add(fill,fill.target);
 const addLight=new T.PointLight(0xffdfbb,0,32.,1.8);scene.add(addLight);
 const r={center:new V(),angle:new Q(),root};
 const wish=new V(-.12,.48,.92);
 r.move=(i,t,fp,profile=false)=>{
   rain(i,t,fp);
   const [j,x,y,z,a,b,c,u,v]=sample(i);
   footCrane(i,r.center.set(x,y,z)).applyMatrix4(root.matrixWorld);
   r.angle.copy(baseQ).multiply(turn(a*D,b*D,c*D));
   sky.position.copy(r.center);
   const face=zone(i,0,7,56,70)+zone(i,417,433,483,496);
   // The angular solar disk is smaller than one downsampled texel in
   // this gallery. Do not pump the entire exposure at every mullion.
   post.rays=(shaftAllowance? .0068:0)*(1-zone(i,342,382,521,575));
   hemi.intensity=.31*v;
   sun.intensity=5.91*u;
   const follow=profile?zone(i,65,93,778,811):0;
   wish.set(-.12+.93*follow,.48+.33*follow,.92-.53*follow);
   fill.position.copy(wish).applyQuaternion(r.angle).add(r.center);
   fill.target.position.copy(r.center);
   fill.intensity=(.72+.89*face)*v+.45*zone(i,379,421,472,501)+.66*zone(i,208,250,296,327)+follow*(.082+1.17*zone(i,342,373,504,550));
   const brass=zone(i,206,255,302,346);
   addLight.position.set(18,23,8).applyMatrix4(root.matrixWorld);
   addLight.intensity=brass*38.;
   scene.environmentIntensity=.682*v;
   post.time=t-1/30;
   post.mOut.uniforms.uExposure.value=1.00+zone(i,380,398,461,494)*.084;
   return r
 };
 return r;
}

