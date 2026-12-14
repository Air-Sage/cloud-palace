// Fired glaze, leaf, vermilion paint, lime and stone each age differently.
// The primary maps follow the Blender UVs. A world-anchored second layer
// breaks up the repeating units of masonry across many instances.
import * as THREE from 'three';

const tl=new THREE.TextureLoader();
async function image(file,srgb=false,u=1,v=1){
  const t=await tl.loadAsync('./tex/'+file+'.webp');
  if(srgb)t.colorSpace=THREE.SRGBColorSpace;
  t.wrapS=t.wrapT=THREE.RepeatWrapping; t.anisotropy=8;
  t.repeat.set(u,v);return t;
}
async function pair(name,u=1,v=1){
  const [map,normalMap]=await Promise.all([image(name,true,u,v),image(name+'_nr',false,u,v)]);
  return {map,normalMap};
}
export async function getMasonry(){
  const [lime,wood,marble,brick,stone,trough,roll,wear,rosette,metal,fret,grain,mineral,paper]=await Promise.all([
    pair('cinnabar'),pair('lacquer'),pair('dolomite'),pair('coursed'),pair('flagstone'),
    pair('pondglaze',1,.125),pair('barrelglaze',1,.125),image('wear'),pair('rosette'),pair('bellmetal'),pair('fret'),pair('grain'),image('nephrite'),image('palacesilk',true)
  ]);
  return {lime,wood,marble,brick,stone,trough,roll,wear,rosette,metal,fret,grain,mineral,paper};
}
// Each material adds just one secondary sample. Local occlusion is used for
// dirt accumulation and reflectance. Distance filtering comes from the mips.
const ageVertex=`
  #include <project_vertex>
  vec4 surfaceWorld=vec4(transformed,1.);
  #ifdef USE_INSTANCING
    surfaceWorld=instanceMatrix*surfaceWorld;
  #endif
  vStoneWorld=(modelMatrix*surfaceWorld).xyz;
`;
const ageColor=`
  #include <map_fragment>
  vec3 wp=vStoneWorld;
  vec2 uvA=vec2(wp.x-wp.z*.71,wp.y+wp.z*.87+wp.x*.16)*.0063;
  vec3 stain=texture2D(tAge,uvA).rgb-.5;
  float cavity=0.;
  #ifdef USE_COLOR
    cavity=1.-clamp(vColor.r,0.,1.);
  #endif
  float age=(stain.r*.57+stain.g*.53+stain.b*.35);
  float finish=0.;
`;
const ageNR=`
  vec3 grainNR=texture2D(normalMap,vNormalMapUv).rgb;
  roughnessFactor=clamp(roughnessFactor*(grainNR.z+.056)+.075*cavity-.12*age,.21,.96);
`;
const appliedNR=`
  vec2 localXY=grainNR.xy*2.-1.;
  vec3 reliefN=vec3(localXY*normalScale,sqrt(max(.025,1.-dot(localXY,localXY))));
  normal=normalize(tbn*reliefN);
`;
const runoff=`
    // Directional runnels and darker pores where water actually runs.
    // Use the architectural world frame for continuity across wall courses.
    float outer=1.-smoothstep(393.,437.,wp.y);
    float lowWall=1.-smoothstep(49.,253.,wp.y);
    float sheetX=(1.-smoothstep(155.,200.,abs(abs(wp.x)-340.)))*(1.-smoothstep(23.,73.,abs(wp.z-152.)));
    float sheetZ=(1.-smoothstep(213.,260.,abs(wp.z+360.)))*(1.-smoothstep(24.,72.,abs(abs(wp.x)-552.)));
    vec2 grainP=vec2(wp.x*.029+wp.z*.031,wp.y*.0042);
    vec3 run=texture2D(tAge,grainP).rgb;
    float damp=max(lowWall*.39,max(sheetX,sheetZ)*outer);
    float soak=clamp(damp*(.58+run.r*.44)+cavity*.21+.14*smoothstep(.59,.81,run.r+stain.g),0.,1.);
    diffuseColor.rgb*=mix(vec3(1.),vec3(.43,.455,.437),soak);
    diffuseColor.rgb*=1.-smoothstep(.47,.89,run.g+stain.b*.26)*(.19*lowWall+.14*outer);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.044,.055,.018),.325*smoothstep(.54,.864,run.r+stain.r*.263)*damp);
    finish=soak;
`;
const treatments={
  jade:`
    // The inner mineral field is offset along the refracted viewing ray.
    // Outer fibres stay fixed to the stone and run across the machined edges.
    vec3 lightRay=normalize(cameraPosition-wp);
    vec2 axis=vec2(wp.x-.63*wp.z,wp.y+.082*wp.x+.128*wp.z);
    vec3 silk=texture2D(tAge,axis/204.).rgb;
    vec2 inside=vec2(lightRay.x-.63*lightRay.z,lightRay.y+.16*lightRay.z);
    vec3 layers=texture2D(tAge,axis*.0128+.54-.048*inside+silk.rg*.063).rgb;
    vec3 fibre=texture2D(tAge,wp.yx*.059+wp.z*.039).bgr;
    float pale=clamp(.58*silk.r+.27*silk.b+.42*layers.r+.25*fibre.r,.0,1.);
    vec3 jadite=mix(vec3(.027,.126,.103),vec3(.398,.587,.434),smoothstep(.24,.89,pale));
    float stainJ=smoothstep(.789,.963,silk.g*.74+layers.g*.27+.32*silk.b);
    jadite=mix(jadite,vec3(.365,.197,.059),stainJ*.74);
    jadite+=vec3(.116,.112,.09)*smoothstep(.38,.82,silk.b+fibre.r*.19);
    diffuseColor.rgb*=jadite;
    finish=.55*layers.b+.44*silk.b+.22*fibre.r;
  `,
  lime:`

    float patinaAmt=smoothstep(.074,.39,stain.b-stain.g*.47);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.284,.190,.134),patinaAmt*.16);
    diffuseColor.rgb*=clamp(1.+age*.90+.23*stain.g-cavity*.08,.52,1.32);
  `,
  timber:`
    diffuseColor.rgb*=clamp(1.+.44*age-.04*cavity,.66,1.24);
  `,
  stone:`
    float silt=smoothstep(.18,.46,-age+cavity*.18);
    diffuseColor.rgb*=vec3(.992,.998,1.)*clamp(1.+age*.71,.55,1.29);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.153,.149,.091),silt*.32);
    ${runoff}
  `,
  paving:`
    float patinaAmt=smoothstep(.02,.36,-stain.b-age);
    diffuseColor.rgb*=clamp(1.+age*.47+stain.b*.2,.65,1.27);
    diffuseColor.rgb*=1.-patinaAmt*.17;
    finish=patinaAmt;
  `,
  ceramic:`
    float ash=smoothstep(.06,.27,age+.62*stain.g);
    vec3 a=vec3(.014,.004,.0);
    diffuseColor.rgb*=clamp(1.+age*.83+stain.b*.62,.52,1.48);
    diffuseColor.rgb+=ash*a;
    finish=.3+stain.b;
  `,
  leaf:`
    // The original painted atlas also carries cinnabar and blue-green
    // pigment. Only the gold pattern should light up at glancing angles.
    vec3 srcC=diffuseColor.rgb;
    float l=dot(srcC,vec3(.26,.63,.11));
    finish=smoothstep(.012,.20,srcC.r-srcC.b)*smoothstep(.058,.287,srcC.g)*
      smoothstep(.46,1.,srcC.r/(.01+srcC.g));
    vec3 gold=mix(vec3(.42,.21,.058),vec3(.94,.65,.27),smoothstep(.16,.83,l));
    vec3 dye=mix(srcC*.72,vec3(l*.87),.18);
    diffuseColor.rgb=mix(dye,gold,.74*finish);
    diffuseColor.rgb*=clamp(1.+age*.58,.69,1.21);
  `,
  carving:`
    vec3 c=diffuseColor.rgb;
    float recess=smoothstep(.5,.78,dot(c,vec3(.23,.64,.13)));
    c=clamp(c*1.65-.43,.092,.87);
    diffuseColor.rgb=c*clamp(.95+age*.64-.041*(1.-recess),.61,1.18);
    ${runoff}
  `,
  metal:`
    float weather=smoothstep(.056,.32,-age+stain.b*.56);
    diffuseColor.rgb=mix(diffuseColor.rgb*clamp(1.+age*.82,.61,1.32),vec3(.066,.055,.026),.49*weather);
    finish=weather;
  `,
  bronze:`
    float weather=smoothstep(.005,.29,-age+stain.b*.78);
    diffuseColor.rgb=mix(diffuseColor.rgb*(1.+age*.8),vec3(.05,.104,.087),.72*weather);
    finish=weather;
  `
};
function weather(m,wear,kind,packed){
  const before=m.onBeforeCompile, key=m.customProgramCacheKey();
  m.customProgramCacheKey=()=>key+'/surface/'+kind+(packed?'/nr':'');
  m.onBeforeCompile=(sh,renderer)=>{
    before.call(m,sh,renderer);
    sh.uniforms.tAge={value:wear};
    sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vStoneWorld;')
      .replace('#include <project_vertex>',ageVertex);
    let fs=sh.fragmentShader.replace('#include <common>','#include <common>\nuniform sampler2D tAge; varying vec3 vStoneWorld;')
      .replace('#include <map_fragment>',ageColor+treatments[kind]);
    if(packed){
      fs=fs.replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n'+ageNR)
           .replace('#include <normal_fragment_maps>',appliedNR);
    }
    let finish='';
    if(kind==='jade') {
      finish='roughnessFactor=clamp(.186+.32*finish+.18*cavity,.177,.61);';
      fs=fs.replace('#include <opaque_fragment>',`float edgeNephrite=1.-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.);
        outgoingLight+=diffuseColor.rgb*vec3(.69,1.,.9)*(.122+.32*edgeNephrite*edgeNephrite)*(.68+finish);
        #include <opaque_fragment>`);
    }
    if(kind==='stone'||kind==='carving')finish='roughnessFactor=max(.153,roughnessFactor*(1.-.676*finish));';
    if(kind==='paving')finish='roughnessFactor=max(.18,roughnessFactor-.174*finish);';
    if(kind==='leaf')finish='metalnessFactor=finish*.76; roughnessFactor=mix(roughnessFactor,.319+stain.g*.31+.052*cavity,finish);';
    if(kind==='metal'||kind==='bronze')finish='metalnessFactor*=1.-.45*finish;roughnessFactor=clamp(roughnessFactor+.24*finish+.24*stain.g,.235,.78);';
    if(kind==='ceramic')finish='roughnessFactor=clamp(roughnessFactor-.067*finish,.208,.71);';
    sh.fragmentShader=fs.replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\n'+finish);
  };
  return m;
}

export function installMasonry(surface,S,AM,M,TEX,normal){
  const {wear,lime,wood,marble,stone,brick,trough,roll}=surface;
  const {nMarble,nDoors,nCaihua,nDragon}=normal;
  const mat=(kind,o,ao=.62,packed=true)=>weather(ao===false?new THREE.MeshStandardMaterial(o):S(o,ao),wear,kind,packed);
  const stoneBase=(color=0xffffff,ao=.68)=>mat('stone',{...marble,color,roughness:.95},ao);
  const timber=(color,ao=.61,r=1)=>mat('timber',{...wood,color,roughness:r},ao);
  const brass=(color,kind='metal',roughness=.34)=>mat(kind,{color,metalness:.9,roughness,envMapIntensity:1.35},.48,false);
  const leaf=(map,normalMap,color,normalStrength)=>mat('leaf',{map,color,normalMap,normalScale:new THREE.Vector2(normalStrength,normalStrength),roughness:.57,envMapIntensity:1.18},.52,false);
  const dragon=ao=>mat('carving',{color:0xf8f8f8,map:TEX.marble,normalMap:nMarble,normalScale:new THREE.Vector2(1.7,1.7),roughness:.61},ao,false);
  Object.assign(AM,{
    marble:stoneBase(),stone:stoneBase(0xd6d6d6),relief:dragon(.64),
    jade:weather(S({color:0xffffff,roughness:.25,envMapIntensity:1.5},.58),surface.mineral,'jade',false),
    grain:weather(S({...surface.grain,normalScale:new THREE.Vector2(.755,.755),roughness:.25,envMapIntensity:1.34},.58),surface.mineral,'jade',true),
    plaster:mat('lime',{...lime,roughness:1.},.65),
    barrel:mat('stone',{...brick,color:0xe1dccf,roughness:1.},.53),
    red:timber(0xad3020,.66,1.69),col:timber(0xb12a1f,.66,.94),
    col_dragon:leaf(TEX.redDragon,nDragon,0xfff7eb,1.28),
    caihua:leaf(TEX.caihua,nCaihua,0xf3eddd,.96),
    dg_green:timber(0x297c67,.47,1.61),dg_blue:timber(0x294f81,.48,1.52),
    tile:mat('ceramic',{...trough,roughness:.93,envMapIntensity:1.41},.32),
    tilerow:mat('ceramic',{...roll,roughness:.90,envMapIntensity:1.42},.55),
    ridge:mat('ceramic',{...roll,color:0xf6f6eb,roughness:1.,envMapIntensity:1.33},.54),
    gold:brass(0xedb75b),
    bronze:mat('bronze',{...surface.metal,metalness:.85,roughness:.72,envMapIntensity:1.40},.51),
    chased:mat('bronze',{...surface.fret,metalness:.84,roughness:.94,envMapIntensity:1.54},.54),
    paper:S({map:surface.paper,emissiveMap:surface.paper,color:0xd8bd94,emissive:0xffcca5,emissiveIntensity:1.12,roughness:.91},.42),
    glow:S({color:0xd69d57,emissive:0xffb056,emissiveIntensity:.73,roughness:.73},.53),
    char:S({color:0x35241d,emissive:0xce4614,emissiveIntensity:.70,roughness:.94},.56),
    doors:leaf(TEX.doors,nDoors,0xfbf5eb,1.16),
    silk:timber(0x4b3826,.19,1.43),
    lattice:mat('metal',{color:0xd3a152,metalness:.84,roughness:.32,envMapIntensity:1.18},.24,false),
    boss:mat('metal',{...surface.rosette,metalness:.70,roughness:.96,envMapIntensity:1.55},.24),
    soffit:timber(0x772c22,.49,1.67),plaque:timber(0x203564,.48,1.05),
  });
  M.marble=stoneBase(0xffffff,false);
  M.relief=dragon(false);
  M.pave=mat('paving',{...stone,roughness:.96},false);
  M.wear=wear;
  M.walk=mat('paving',{...stone,roughness:.81,color:0xc3c9cb},false);
  M.ashlar=mat('stone',{...brick,color:0xe0dcd8,roughness:.95},false);
  AM.pave=mat('paving',{...stone,roughness:.94},.58);
}
