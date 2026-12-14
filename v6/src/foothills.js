// The Siheyuan and the stairways sit on a dressed stone plinth. Below its
// last courses a natural buttress takes over. These are intentionally not
// a ring of equally high pillars: the canyon remains open to the waterfalls.
import * as THREE from 'three';
import {T,V,noise2,rng} from './kit.js';
const {sin,cos,PI,max,min,abs}=Math,tau=PI*2;
const cap=[
  [0,1.22],[.29,.988],[.52,.84],[.571,.842],[.593,.724],[.78,.659],
  [.821,.622],[.852,.501],[.905,.495],[.961,.438],[.981,.382],[.996,.20],[1,.0005]
];
function crag(n,variant,high){
  const p=[],index=[],color=[];
  const steps=high?cap:[cap[0],cap[2],cap[4],cap[6],cap[8],cap[10],cap[12]];
  const dx=.072*cos(variant*12.5)+.036,dz=sin(variant*9.211)*.12;
  for(let j=0;j<steps.length;++j){
    const [t,r]=steps[j];
    for(let i=0;i<n;i++){
      const a=tau*i/n,u=cos(a),v=sin(a);
      // The major joint planes persist from foot to shoulder. Fine
      // fractures, bedding breaks and erosion of the crest vary with height.
      const sa=variant+.692,ox=variant*3.73;
      const f=noise2(3.17*u+sa+.361*t,2.3*v+sa)-.5;
      const k=noise2(7.7*u+ox-t*.38,6.5*v+ox+t*.31)-.5;
      const l=noise2(11.72*u+ox+3.71*t,14.42*v-.716*t)-.5;
      const m=noise2(4.2*u+10*t,4.12*v-sa)-.5;
      const s=r*(1+.47*f+.244*k+.191*l+min(.061,2.6*(k+.24)**2));
      const y=t+min(1.,r*1.98)*(.059*m+.038*(l+f)-.02*u+.032*v);
      const h=.92+.26*f+.29*m-.28*(j===3||j===5);
      p.push(u*s+dx*(1.-t),y,v*s+dz*(1.-t));
      color.push(h*(.94+.11*k),h,h*.913);
      if(j>0){
        const b=j*n+i,c=j*n+(i+1)%n;index.push(b-n,b,c-n,b,c,c-n);
      }
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(color,3));g.setIndex(index);
  g.computeVertexNormals();return g;
}
export function foothills(b){
  const rnd=rng(61905),land=b.land,library=new Map(),grove=b.grove;
  const stone=land.stone.bind(land);
  function point(x,y,z,w,d,yaw,hue=0){
    if(y<9)return;
    const kind=Math.floor(rnd()*4),key='rock_rib_'+kind;
    let asset=library.get(key);
    if(!asset){
      const mk=q=>[{name:'stone',mat:land.mat,geo:crag(q===2?30:q===1?18:9,kind,q>0)}];
      asset={parts:mk(2),lods:[mk(1),mk(0)],thresholds:[291,87],
        basis:new THREE.Matrix4(),shadowLevel:1,cull:4.4};
      library.set(key,asset);
    }
    const base=-114,len=y-base;
    b.scenery.add(key,asset,T(x,base,z,yaw,w,len,d),'@m',null);
    // A set of nested ledges gives the flight controller the profile,
    // leaving the air over the shoulders of the larger crags flyable.
    for(const [low,high,ratio] of [[.2,.63,.926],[.625,.854,.706],[.85,.983,.485],[.98,1.001,.32]]){
      b.cbox(x,base+(low+high)*.5*len,z,ratio*w,(high-low)*.5*len,ratio*d,yaw);
    }
    const sz=min(45,.25*(d+w));
    const tuft=(a,u,scale)=>{
      const px=x+w*u*cos(a)*cos(yaw)+d*u*sin(a)*sin(yaw);
      const pz=z-w*u*cos(a)*sin(yaw)+d*u*sin(a)*cos(yaw);
      const py=y-(u>.4?.168:u>.3?.046:.003)*len;
      const r=scale*sz;
      stone(px,py-r*.395,pz,.97*r,r*.54,1.1*r,a+2.,kind%3);
      const orient=a-yaw+.3*rnd();
      if(rnd()>.166)grove.plant(px,py+.016*r,pz,r*(1.17+rnd()),orient,kind%3,hue||((rnd()>.68||u>.25)?2:0));
      if(r>13)grove.plant(px-r*.26,py,pz-.17*r,.717*r,orient+1.2,0,2);
    };
    tuft(rnd()*tau,.118,.87+rnd()*.56);
    for(let j=0;j<3;j++){
      tuft(rnd()*tau,.284+rnd()*.118,.33+rnd()*.286);
    }
    if(y>164)tuft(rnd()*tau,.53,.68);
  }
  for(let side of [-1,1]){
    const phase=side*1.3;
    // A cleft descends along both sides of the great central stair.
    for(const [i,z] of [230,341,515,635,766,840,963].entries()){
      const high=430-(z-150)*230/850;
      const nu=.5+.5*sin(.014*z+phase);
      const d=90+rnd()*59;
      point(side*(104+36*rnd()),high-45-rnd()*54,z,69+61*nu,d,rnd()*.55-.28);
      if(nu>.47)point(side*(193+53*rnd()),high-73+81*rnd(),z+35,57,77,.29*side,i===3?1:0);
    }
    // Spread the bases at the landing, allow the gate to stay the focal point.
    for(const [x,y,z,w,d] of [[151,86,1242,61,54],[228,112,1220,104,90],[292,137,1172,76,119],
      [330,180,1069,81,106],[207,86,1012,112,90],[371,90,948,92,104],
      [185,73,1340,89,154],[108,58,1568,73,187]]){
      point(side*x,y+rnd()*30-23,z,w,d,side*(.29-.52*rnd()));
    }
    // Flank the upper falls. No tree crosses the two outflow chutes.
    point(side*524,316,132,88,115,side*.1);
    point(side*602,173,188,101,111,-side*.2);
    point(side*554,248,8,87,143,-side*.26);
    point(side*617,193,-119,79,125,.2);
    point(side*355,86,127,132,103,-side*.21);
    point(side*433,128,138,117,92,-.25);
    // The west and east walls have a second, wider waterfall each.
    for(let i=0;i<6;i++){
      const z=-168-91*i,h=74+71*(.5+.5*sin(i*1.234+phase));
      point(side*557,h,z,93+rnd()*28,138,.13*side);
    }
    for(const [x,z] of [[563,-608],[557,-731],[446,-757],[317,-731],[204,-749],[76,-741]]){
      point(side*x,234+rnd()*117,z,116,114,rnd()*.5-.21);
    }
  }
}
