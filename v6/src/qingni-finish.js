// Secondary detail for the P2 material at portrait range. All coordinates
// are local *before* expressions, so colour follows the lids and mouth.
import * as THREE from 'three';

export const detailFunctions=`
   float threadHash(vec2 v){
      vec3 p=fract(v.xyx*vec3(.1031,.11369,.13787));
      p+=dot(p,p.yzx+19.19);
      return fract((p.x+p.y)*p.z);
   }
   float fibreGrain(vec2 v){
      vec2 q=floor(v),w=fract(v);
      w=w*w*(3.-2.*w);
      return mix(mix(threadHash(q),threadHash(q+vec2(1.,0.)),w.x),
                 mix(threadHash(q+vec2(0.,1.)),threadHash(q+vec2(1.,1.)),w.x),w.y);
   }
   float shadeBell(float v){return exp(-v*v);}
`;
export const detailSurface=`
  vec3 p2=vSkin.xyz;
  float island=floor(vSkin.w+.5);
  float pixels=max(length(dFdx(p2)),length(dFdy(p2)));
  float proximity=1.-smoothstep(4.,14.,vViewPosition.z);
  float grain=0.,lip=0.,skin=0.,cheek=0.,brocade=0.,bloomCheek=0.;
  if(proximity>.001 && cornea.w<.5){
    // A very fine weave on the shoulders and robe. Fade before a thread
    // spans less than two pixels to keep specularity steady in motion.
    if(p2.y<812.){
      float dy=diffuseColor.g-diffuseColor.r;
      brocade=proximity*smoothstep(.012,.05,dy)*smoothstep(400.,565.,p2.y);
      if(brocade>.001){
        vec2 loom=mat2(.91,-.415,.415,.91)*(p2.zy+vec2(.65,.14)*p2.x);
        float twill=cos(loom.x*4.34+.62*sin(loom.y*2.5))*sin(loom.y*3.4);
        float tiny=cos(.68*loom.x+1.47*loom.y);
        float light=(.071*twill+.040*tiny)*(1.-smoothstep(.25,.81,pixels));
        diffuseColor.rgb*=1.+light*brocade;
        roughnessFactor=mix(roughnessFactor,.52+.13*twill,brocade*.36);
      }
    }
    if((island==4.||island<0.)&&p2.x>47.&&p2.y>809.&&p2.y<927.){
      float u=p2.z+1.36, w=abs(u);
      float tone=smoothstep(.008,.058,diffuseColor.r-diffuseColor.b);
      skin=proximity*tone*smoothstep(48.,73.,p2.x)*smoothstep(810.,826.,p2.y)*(1.-smoothstep(905.,925.,p2.y));
      vec2 uv=p2.zy+vec2(.42,-.45)*p2.x;
      float pores=(fibreGrain(uv*2.78)-.5)*(1.-smoothstep(.08,.40,pixels));
      grain=.102*pores+(.041*(fibreGrain(uv*1.04)-.5)+.019*(fibreGrain(uv*.42)-.5))*(1.-smoothstep(.39,1.28,pixels));
      float eyeU=(w-18.2)/9.;
      float eyeH=p2.y-876.-.6*eyeU;
      float lash=shadeBell(eyeU)*shadeBell((eyeH-5.1)/3.9);
      cheek=shadeBell((w-23.)/11.2)*shadeBell((p2.y-861.2+.16*(w-23.))/7.8)*skin;
      bloomCheek=shadeBell((w-18.)/11.8)*shadeBell((p2.y-863.5)/12.0)*skin;
      float highNose=shadeBell(w/5.8)*shadeBell((p2.y-855.1)/4.5);
      diffuseColor.rgb*=1.+skin*grain;
      diffuseColor.rgb+=skin*(vec3(.054,.021,.011)*highNose+vec3(.044,.009,.004)*lash);
      diffuseColor.rgb*=1.+vec3(.078,-.046,-.031)*cheek;
      roughnessFactor=mix(roughnessFactor,.62+.052*lash+.051*highNose+pores*.09,skin*.51);
      float t=w/14.2;
      float mid=839.87+.86*min(1.,t*t);
      float h=p2.y-mid;
      float z=2.28+.72*shadeBell((t-.34)/.20);
      float bounds=(h<.0?3.55:z)*sqrt(max(0.,1.-t*t));
      lip=(1.-smoothstep(bounds*.61,bounds+1.0,abs(h)))*(1.-smoothstep(.76,1.05,t))*smoothstep(80.,88.,p2.x)*proximity;
      float fold=shadeBell(h/.85);
      vec3 red=mix(vec3(.470,.100,.073),vec3(.222,.030,.021),.49+.19*fold+.23*smoothstep(-1.7,1.3,h));
      diffuseColor.rgb=mix(diffuseColor.rgb,red,.41*lip);
      roughnessFactor=mix(roughnessFactor,.415+.15*fold,lip*.85);
    }
  }
`;
export const detailLight=`
  // The projected atlas had picked up flesh on the free-hanging wisps.
  // Replace that projection only on the disconnected temple ribbons.
  if (island==28.||island==29.||island==14.){
    float a=clamp(dot(normal,normalize(vViewPosition)),.0,1.);
    float shine=.009+.024*pow(1.-a,2.)+.007*max(0.,normal.y);
    float taper=1.-smoothstep(898.,921.,p2.y);
    outgoingLight=mix(outgoingLight,vec3(.011,.008,.007)+vec3(.92,.74,.61)*shine,.96*taper);
  }
  if (island==12.||island==19.||island==20.||island==22.){
    // A cool transmission edge and a small hard reflection on the jade.
    vec3 Vw=normalize(vViewPosition);
    vec3 mid=normalize(vec3(-.38,.46,.81)+Vw);
    float fres=pow(1.-clamp(dot(Vw,normal),0.,1.),3.);
    float shine=pow(clamp(dot(mid,normal),.0,1.),112.);
    outgoingLight*=vec3(.88,1.02,1.05);
    outgoingLight+=fres*vec3(.085,.132,.116)+shine*vec3(.76,.72,.63);
  }
  if(skin>.0){
    vec3 Vp=normalize(vViewPosition);
    float edge=1.-clamp(dot(normal,Vp),0.,1.);
    float back=edge*edge*edge;
    outgoingLight+=skin*vec3(.019,.012,.007)+bloomCheek*vec3(.013,.002,.001)+back*skin*vec3(.029,.016,.011);
    outgoingLight+=lip*vec3(.034,.005,.004);
  }
  if(brocade>.0){
    float rim=pow(clamp(1.-dot(normal,normalize(vViewPosition)),0.,1.),2.);
    outgoingLight+=brocade*rim*vec3(.025,.038,.036);
  }
`;

// Each cross-section of the lining is a row of nine vertices. Use a slightly
// irregular recessed arc under the upper lip so opening the mouth exposes
// separate incisors rather than stretching one bright line to both corners.
export function oralDetail(o){
 const g=o.geometry,b=g.attributes.position;
 if(!b||b.count!==738)return;
 const row=new Float32Array(b.count),fractions=[0,.075,.179,.248,.26,.48,.704,.862,1.];
 for(let i=0;i<b.count;i++)row[i]=fractions[i%9];
 g.setAttribute('archParam',new THREE.BufferAttribute(row,1));
 const m=o.material;
 const show={value:.0};
 m.customProgramCacheKey=()=> 'p2-oral-recess-2';
 m.onBeforeCompile=sh=>{
   sh.vertexShader='attribute float archParam; varying vec2 vLine;\n'+sh.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvLine=vec2(archParam,position.z*1000.+1.36);');
   sh.uniforms.uSpeak=show;
   sh.fragmentShader='uniform float uSpeak; varying vec2 vLine;\n'+sh.fragmentShader
      .replace('#include <color_fragment>',`#include <color_fragment>
        float h=vLine.x, x=abs(vLine.y);
        float side=1.-smoothstep(2.3,12.4,x);
        float k=x/4.60+.012;
        float xx=abs(fract(k)-.5);
        float seam=smoothstep(.417,.505,xx);
        float end=.39-.043*seam-.084*smoothstep(3.9,10.,x);
        float enamel=smoothstep(.099,.182,h)*(1.-smoothstep(end-.029,end+.028,h));
        vec3 shade=mix(vec3(.235,.132,.110),vec3(.448,.298,.214),smoothstep(.126,.33,h));
        shade*=.94-.25*seam;
        vec3 behind=mix(vec3(.023,.004,.004),vec3(.088,.016,.019),smoothstep(.51,.72,h));
        vec3 border=mix(vec3(.158,.026,.022),vec3(.227,.066,.055),step(.48,h));
        vec3 inner=mix(behind,border,1.-smoothstep(.0,.19,min(h,1.-h)));
        diffuseColor.rgb=mix(inner*(.52+.48*side),shade,enamel*(.21+.79*side)*(.13+.87*uSpeak));
      `);
 };
 return show;
}

