// The world shadow map spans kilometres. For the two sets of fingers we
// need about one millimetre per texel. Isolate just their two already posed
// skins, including the compressed pads. No third set of joint transforms.
import * as T from 'three';
const SIZE=384, HALF=.395;
const lightGLSL=`
uniform highp sampler2DShadow gripShadow;
uniform float gripAmount;
varying vec3 vGripLight;
float skinShade(){
  vec3 d=vGripLight;
  if(gripAmount<.001 || any(lessThan(d,vec3(.002))) || any(greaterThan(d,vec3(.998))))return 0.;
  // Offset and rotate a small cross to soften the penumbra of a fingertip.
  vec2 t=vec2(1.19,.51)/${SIZE}.;
  vec3 a=vec3(t,0.), b=vec3(-t.y,t.x,0.);
  d.z-=.00103;
  float lit=.32*texture(gripShadow,d);
  lit+=.17*(texture(gripShadow,d-a)+texture(gripShadow,d+a)
           +texture(gripShadow,d+b)+texture(gripShadow,d-b));
  return gripAmount*clamp(1.-lit,0.,1.);
}`;

function receiver(mesh,depth){
 const mat=mesh.material,prior=mat.onBeforeCompile,program=mat.customProgramCacheKey();
 const proj={value:new T.Matrix4()},amount={value:0};
 mat.onBeforeCompile=(s,p)=>{
   prior(s,p);
   Object.assign(s.uniforms,{palmProject:proj,gripShadow:{value:depth},gripAmount:amount});
   s.vertexShader='uniform mat4 palmProject; varying vec3 vGripLight;\n'+s.vertexShader
    .replace('#include <skinning_vertex>',`#include <skinning_vertex>
      vGripLight=(palmProject*vec4(transformed+.00064*normalize(objectNormal),1.)).xyz*.5+.5;`);
   s.fragmentShader=lightGLSL+s.fragmentShader.replace('#include <opaque_fragment>',`
     float shade=skinShade();
     // Preserve reflected skylight in the shadow. Only remove the component
     // lit by the low sun so that finger webs don't flicker during a bank.
     vec3 direct=max(vec3(0.),outgoingLight-indirect*(1.-vec3(.77,.86,.90)*hollow));
     outgoingLight-=shade*direct*vec3(.925,.961,.975);
     float room=1.-smoothstep(.06,.73,hollow);
     float soft=1.-smoothstep(.115,.44,dot(outgoingLight,vec3(.2126,.7152,.0722)));
     outgoingLight+=gripAmount*diffuseColor.rgb*soft*room*vec3(.087,.082,.078);
     #include <opaque_fragment>`);
 };
 mat.customProgramCacheKey=()=>program+'-contact-1';mat.needsUpdate=true;
 return {proj,amount};
}

export function fingerLight(pairs){
 const target=new T.WebGLRenderTarget(SIZE,SIZE,{depthBuffer:true});
 const depth=target.depthTexture=new T.DepthTexture(SIZE,SIZE,T.UnsignedIntType);
 depth.compareFunction=T.LessEqualCompare;
 depth.minFilter=depth.magFilter=T.LinearFilter;
 const scene=new T.Scene(),proj=new T.Matrix4(),centre=new T.Vector3(),v=new T.Vector3();
 const cam=new T.OrthographicCamera(-HALF,HALF,HALF,-HALF,.06,1.26);
 const matte=new T.MeshDepthMaterial({side:T.DoubleSide,colorWrite:false});
 const map=new WeakMap(),casters=[];
 for(const {actors} of pairs.values())for(const {kit:{o}} of actors){
   if(map.has(o))continue;
   map.set(o,receiver(o,depth));
   // Only two meshes are ever submitted. Do not clone bones, geometry or attributes.
   if(casters.length<2){
     const proxy=new T.SkinnedMesh(o.geometry,matte);
     proxy.frustumCulled=proxy.matrixAutoUpdate=false;
     casters.push(proxy);scene.add(proxy);
   }
 }
 let previous=null,ready=false;
 function render(renderer,duet,sun){
   // Even the open hands are drawn with this program. Allocate a real
   // depth-comparison texture before their very first visible frame.
   if(!ready){renderer.initRenderTarget(target);ready=true}
   const active=duet.active&&!duet.split;
   const amount=active?T.MathUtils.smoothstep(duet.move.grip,28,36)*duet.full:0;
   const pair=amount>.001?duet.pair:null;
   if(previous!==pair){
      if(previous)for(const {kit} of previous.actors)map.get(kit.o).amount.value=0;
      previous=pair;
   }
   if(!pair)return;
   centre.set(0,0,0);
   for(const {kit} of pair.actors)centre.add(v.setFromMatrixPosition(kit.ids[3].matrixWorld));
   centre.multiplyScalar(.5);
   cam.position.copy(centre).addScaledVector(sun,.66);cam.lookAt(centre);cam.updateMatrixWorld();
   proj.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);
   for(let i=0;i<2;i++){
     const o=pair.actors[i].kit.o,c=casters[i],m=map.get(o);
     m.proj.value.multiplyMatrices(proj,o.matrixWorld);m.amount.value=amount;
     c.skeleton=o.skeleton;c.bindMode=o.bindMode;
     c.bindMatrix.copy(o.bindMatrix);c.bindMatrixInverse.copy(o.bindMatrixInverse);
     c.geometry=o.geometry;c.matrix.copy(o.matrixWorld);c.matrixWorldNeedsUpdate=true;
   }
   const old=renderer.getRenderTarget();
   try{
     renderer.setRenderTarget(target);
     if(!renderer.autoClear)renderer.clear();
     renderer.render(scene,cam);
   }finally{renderer.setRenderTarget(old)}
 }
 return render;
}

