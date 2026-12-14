// Wax-modelled ruyi heads and cast bronze for the near pass. The bronze
// uses closed parametric 3-D noise in bell space, with no cylindrical seam.
import * as T from 'three';
const V=T.Vector3,P=Math.PI;
export function bronze(rim){
 const m=new T.MeshStandardMaterial({metalness:rim?.69:.61,roughness:rim?.424:.51,
    envMapIntensity:1.08,side:T.DoubleSide,color:rim?0x9f794d:0x715c48});
 m.onBeforeCompile=s=>{
    s.vertexShader='varying vec3 bellP;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n bellP=position;');
    s.fragmentShader=`
    varying vec3 bellP;
    float bh(vec3 q){
      q=fract(q*vec3(.1073,.1199,.1393));q+=dot(q,q.zyx+27.718);
      return fract((q.x+q.z)*q.y);
    }
    float bn(vec3 q){
      vec3 c=floor(q),r=fract(q);r=r*r*(3.-2.*r);
      vec2 a=mix(vec2(bh(c),bh(c+vec3(0,0,1))),vec2(bh(c+vec3(1,0,0)),bh(c+vec3(1,0,1))),r.x);
      vec2 b=mix(vec2(bh(c+vec3(0,1,0)),bh(c+vec3(0,1,1))),vec2(bh(c+vec3(1,1,0)),bh(c+vec3(1,1,1))),r.x);
      a=mix(a,b,r.y);return mix(a.x,a.y,r.z);
    }
    `+s.fragmentShader.replace('#include <color_fragment>',`
       #include <color_fragment>
       vec3 q=bellP*vec3(1.1,.81,1.3);
       float fp=max(length(dFdx(q)),length(dFdy(q)));
       float mottled=.43*bn(q*.83)+.26*bn(q*3.2)+.19*bn(q*9.4)+.12*bn(q*24.);
       float grain=mix(bn(q*147.),.5,smoothstep(.0029,.012,fp));
       float patina=smoothstep(.55,.73,mottled+.042*grain);
       diffuseColor.rgb*=1.3-.65*mottled+.14*grain;
       diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.084,.115,.095),patina*${rim?'.22':'.42'});
       float rings=abs(bellP.y-8.13);
       float band=1.-smoothstep(.03,.27,abs(fract((bellP.y-.05)*.96)-.5));
       diffuseColor.rgb*=1.-.33*band*(1.-smoothstep(1.41,2.83,rings));`)
     .replace('#include <roughnessmap_fragment>',`
       #include <roughnessmap_fragment>
       roughnessFactor=clamp(roughnessFactor+.334*(mottled-.5)+.07*(grain-.5),.27,.82);`);
 };
 m.customProgramCacheKey=()=>'age-bell-'+Number(rim);
 return m
}
export function headwork(storage,a,radius){
 // The raised scroll has a larger softer ridge and a finer returning curl.
 // Its y clamps to the stable outside wall a metre above the wave lip.
 for(const dir of [-1,1]){
    function point(x,h,z=.012){
       const A=a+dir*x/11.65,r=radius(h)+z;
       return new V(Math.sin(A)*r,h,Math.cos(A)*r)
    }
    function sweep(knots,rad,z){
       const path=new T.CatmullRomCurve3(knots.map(([x,y])=>point(x,y,z)));
       storage.push(new T.TubeGeometry(path,knots.length*4,rad,7))
    }
    const curve=[[1.49,5.18],[1.73,5.55],[2.13,5.67],[2.52,5.55],[2.82,5.2],[2.90,4.84],[2.68,4.61],[2.37,4.68],[2.32,4.89],[2.54,4.96]];
    sweep(curve,.076,.047);
    sweep([[1.97,3.89],[2.32,4.28],[2.74,4.4],[3.41,4.34],[3.72,4.6],[3.61,4.95],[3.31,5.03],[3.1,4.87],[3.19,4.67],[3.36,4.72]],.091,.041);
    sweep([[1.23,5.59],[1.7,5.9],[2.38,5.97],[3.28,5.77],[3.92,5.85],[4.34,6.09],[5.21,6.14],[5.95,6.21]],.088,.038);
    sweep([[1.95,3.53],[2.55,3.88],[3.43,4.02],[4.09,4.49],[4.33,5.04],[5.08,5.82],[5.95,6.21]],.108,.047);
    sweep([[3.4,5.32],[3.81,5.44],[4.22,5.42],[4.76,5.77]],.056,.043);
    sweep([[1.9,3.1],[2.55,3.54],[3.54,3.72],[4.4,4.36],[5.04,5.37],[5.98,5.96]],.061,.044)
 }
}
