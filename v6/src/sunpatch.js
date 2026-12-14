// A second, camera-local solar projection resolves the underside of the
// tile rows, reliefs and balcony screens. It is snapped to the *light's*
// axes and cached until the camera leaves a cell. The older full-world
// atlas stays active at the boundary, throughout the distance and in clouds.
import * as THREE from 'three';
import {SUN} from './daylight.js';

const size=440,half=size*.5;
const gmask='#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0';
const declarations=`
  ${gmask}
  uniform highp sampler2DShadow localSun;
  uniform vec3 shadeCfg;
  uniform sampler2D skyCover;
  uniform float atTime;
  #ifdef ACTOR_SUN
   uniform highp sampler2DShadow actorAtlas;
   uniform vec3 actorCmp;
   varying vec3 actorSun;
   float underHair(vec3 u) {
     float f=max(abs(u.x-.5),abs(u.y-.5));
     if(actorCmp.z<.001||f>.5||u.z<=0.0||u.z>=1.0)return 1.;
     float k=actorCmp.x;
     vec2 d=k*vec2(.468,.737),e=vec2(-d.y,d.x);
     float p=texture(actorAtlas,u);
     p+=texture(actorAtlas,vec3(u.xy-d,u.z))+texture(actorAtlas,vec3(u.xy+d,u.z));
     p+=texture(actorAtlas,vec3(u.xy-e,u.z))+texture(actorAtlas,vec3(u.xy+e,u.z));
     return 1.-.72*actorCmp.z*(1.-smoothstep(.432,.5,f))*(1.-.20*p);
   }
  #endif
  varying vec3 nearSun;
  float localLight(vec3 u){
    // Hardware bilinear comparison, four sub-texel taps on a rotated grid.
    vec2 q=shadeCfg.xx;
    vec2 d=q*vec2(.267,.768),e=vec2(-d.y,d.x);
    float a=texture(localSun,vec3(u.xy-d,u.z));
    float b=texture(localSun,vec3(u.xy+d,u.z));
    float c=texture(localSun,vec3(u.xy-e,u.z));
    float k=texture(localSun,vec3(u.xy+e,u.z));
    return .25*(a+b+c+k);
  }
  #endif
`;
// Do not sample an atlas only to blend it away. This branch is coherent for
// virtually every triangle. Keep three's own PCF choice for the far atlas.
const dirShadow=/directLight\.color \*= \( directLight\.visible && receiveShadow \) \? (getShadow\( directionalShadowMap[^;]+?\)) : 1\.0;/;
const begin=THREE.ShaderChunk.lights_fragment_begin;
if(!dirShadow.test(begin))throw Error('Incompatible directional light shader');
const withLocal=begin.replace(dirShadow,`
  if(directLight.visible&&receiveShadow) {
    float dSun=max(abs(nearSun.x-.5),abs(nearSun.y-.5));
    float ratio=shadeCfg.z*(1.-smoothstep(.392,.482,dSun))*(1.-smoothstep(144.,211.,length(geometryPosition)));
    float wide=ratio>.999?1.:$1;
    float fine=ratio<.001?1.:localLight(nearSun);
    float daylight=mix(wide,fine,ratio);
    // Project a drifting high cloud onto solids in the direction of the
    // morning sun, not along the world Y axis. No screen-space swimming.
    vec3 spot=(geometryPosition*mat3(viewMatrix))+cameraPosition;
    vec2 skyUV=(spot.xz+spot.y*vec2(${(-SUN.x/SUN.y).toFixed(6)},${(-SUN.z/SUN.y).toFixed(6)})+atTime*vec2(5.5,2.2))/2940.;
    vec2 cover=textureLod(skyCover,skyUV+.18,0.).ra;
    daylight*=1.-.39*smoothstep(.475,.755,dot(cover,vec2(.71,.29)));
   #ifdef ACTOR_SUN
    daylight=min(daylight,underHair(actorSun));
   #endif
    directLight.color*=daylight;
  }`);
const vtest=`
 #include <shadowmap_vertex>
 ${gmask}
    vec3 projectOffset=shadowWorldNormal*shadeCfg.y;
    nearSun=(nearMatrix*(worldPosition+vec4(projectOffset,0.))).xyz;
    nearSun.z-=.00000132;
    #ifdef ACTOR_SUN
      actorSun=(actorKey*(worldPosition+vec4(shadowWorldNormal*actorCmp.y,0.))).xyz;
      actorSun.z-=.000039;
    #endif
 #endif
`;

export class SunPatch{
  constructor(world,noise){
    this.skyCover={value:noise};this.clock=world.time;this.portrait=new PortraitLight(this);
    this.ortho=new THREE.OrthographicCamera(-half,half,half,-half,120,21000);
    this.ortho.layers.set(4);
    this.depthUniform={value:null};
    this.params={value:new THREE.Vector3(1,0,0)};
    this.matrix={value:new THREE.Matrix4()};
    this.materials=new Set();this.casters=[];this.depths=new Map();this.draws=0;
    this.bias=new THREE.Matrix4().set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1);
    this.side=new THREE.Vector3().crossVectors(new THREE.Vector3(0,1,0),SUN).normalize();
    this.up=new THREE.Vector3().crossVectors(SUN,this.side);
    this.eye=new THREE.Vector3();
    this.aim=new THREE.Vector3();
    world.group.traverse(mesh=>{
      if(!mesh.isMesh||!mesh.receiveShadow||mesh.isSkinnedMesh)return;
      const mat=mesh.material;
      if(!(mat.isMeshStandardMaterial||mat.isMeshLambertMaterial))return;
      this.receiver(mat);
      if(mesh.castShadow||mesh.isInstancedMesh){
        mesh.layers.enable(4);
        const clip=mat.alphaTest>.01?mat.map:null;
        let depth=this.depths.get(clip);
        if(!depth){
          depth=new THREE.MeshBasicMaterial({
            map:clip||null,alphaTest:clip?mat.alphaTest:0,side:THREE.DoubleSide,
            colorWrite:false,fog:false,polygonOffset:true,polygonOffsetFactor:1.1,polygonOffsetUnits:2
          });
          this.depths.set(clip,depth);
        }
        this.casters.push([mesh,mat,depth]);
      }
    });
  }
  addCast(cast,player){
    this.player=player;this.cast=cast;
    const subject=model=>model?.traverse(obj=>{
      if(!obj.isMesh)return;
      const m=obj.material;
      if(!m?.isMeshStandardMaterial||m.name==='Glimmer'||m.opacity<.6)return;
      obj.receiveShadow=true;
      obj.layers.enable(5);
      this.receiver(m,true);
    });
    subject(cast.arm.model);
    subject(player.fig.hero?.model);
    for(const n of cast.npcs)subject(n.fig.hero?.model);
  }
  receiver(mat,actor=false){
    if(this.materials.has(mat))return;
    this.materials.add(mat);
    const code=mat.onBeforeCompile,key=mat.customProgramCacheKey();
    if(actor)mat.defines={...mat.defines,ACTOR_SUN:1};
    mat.customProgramCacheKey=()=>key+(actor?'/portrait':'/sunpatch-v2');
    mat.onBeforeCompile=(sh,renderer)=>{
      code.call(mat,sh,renderer);
      if(actor)Object.assign(sh.uniforms,this.portrait.uniforms);
      Object.assign(sh.uniforms,{skyCover:this.skyCover,atTime:this.clock,localSun:this.depthUniform,shadeCfg:this.params,nearMatrix:this.matrix});
      sh.vertexShader=sh.vertexShader
        .replace('#include <common>','#include <common>\n uniform vec3 shadeCfg; uniform mat4 nearMatrix; varying vec3 nearSun;'+(actor?' uniform mat4 actorKey; uniform vec3 actorCmp; varying vec3 actorSun;':''))
        .replace('#include <shadowmap_vertex>',vtest);
      sh.fragmentShader=sh.fragmentShader
        .replace('#include <common>','#include <common>\n'+declarations)
        .replace('#include <lights_fragment_begin>',withLocal);
    };
  }
  set(res){
    if(this.res===res)return;
    this.res=res;
    this.u=this.v=NaN;
    this.target?.dispose();
    this.target=null;this.depthUniform.value=null;this.params.value.z=0;
    const n=Math.max(1,res);
    this.target=depthBuffer(n);
    this.portrait.set(res);
    this.params.value.set(1/n,.69*size/n,0);
  }
  update(renderer,scene,camera){
    const cfg=this.params.value;
    cfg.z=0;
    if(!this.target)return;
    // A sampler2DShadow must be bound to a comparison texture even when
    // the dynamic mix is zero (including preload & the fastest setting).
    if(!this.depthUniform.value){
      const old=renderer.getRenderTarget();
      renderer.setRenderTarget(this.target);renderer.clearDepth();renderer.setRenderTarget(old);
      this.depthUniform.value=this.target.depthTexture;
    }
    if(!this.res||renderer.shadowMap.needsUpdate||this.disabled){this.portrait.reset();return;}
    const eye=this.eye.setFromMatrixPosition(camera.matrixWorld);
    this.portrait.update(renderer,scene,eye);
    const cell=size/8;
    const u=Math.round(eye.dot(this.side)/cell),v=Math.round(eye.dot(this.up)/cell);
    // Areas without sub-metre casters don't justify a second projection.
    if(eye.y>1440||Math.abs(eye.x)>4370||eye.z>3320||eye.z< -5200)return;
    cfg.z=1;
    if(u===this.u&&v===this.v)return;
    this.u=u;this.v=v;
    this.aim.copy(this.side).multiplyScalar(cell*u).addScaledVector(this.up,cell*v);
    const cam=this.ortho;
    cam.position.copy(this.aim).addScaledVector(SUN,10500);
    cam.lookAt(this.aim);cam.updateMatrixWorld(true);
    this.matrix.value.multiplyMatrices(this.bias,cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    const old=renderer.getRenderTarget();
    try{
      for(const [obj,,z] of this.casters)obj.material=z;
      renderer.setRenderTarget(this.target);
      renderer.render(scene,cam);this.draws++;
      this.depthUniform.value=this.target.depthTexture;
    }finally{
      renderer.setRenderTarget(old);
      for(const [obj,m] of this.casters)obj.material=m;
    }
  }
}

// Register the skinned figures after the cast has been assembled. A single
// small map follows a nearby companion (or the third-person player). The
// large static maps still do the architecture, even on a portrait close-up.
class PortraitLight {
  constructor(sun){
    this.camera=new THREE.OrthographicCamera(-2.6,2.6,2.6,-2.6,1,32);
    this.camera.layers.set(5);
    this.sun=sun;
    this.center=new THREE.Vector3();
    this.skin=new THREE.MeshBasicMaterial({
      side:THREE.DoubleSide, colorWrite:false, fog:false,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:2
    });
    this.active=false;
    this.uniforms={actorAtlas:{value:null},actorKey:{value:new THREE.Matrix4()},actorCmp:{value:new THREE.Vector3()}};
  }
  set(res){
    const n=res>2048?1024:res>1536?768:512;
    if(this.size===n)return;
    this.rt?.dispose();this.size=n;
    this.rt=depthBuffer(n);this.uniforms.actorAtlas.value=null;
  }
  reset(){
    this.active=false;
    this.uniforms.actorAtlas.value=this.sun.depthUniform.value;
    this.uniforms.actorCmp.value.z=0;
  }
  update(r,scene,eye){
    const {player,cast}=this.sun;
    this.reset();
    if(!cast||this.disabled)return;
    const c=this.center, cam=this.camera;
    let best=24*24,subject=null;
    for(const n of cast.npcs){
      const f=n.fig;
      if(!f.hero||!f.root.visible||!f.body.parent)continue;
      const d=f.pos.distanceToSquared(eye);
      if(d<best||n===cast.held){best=d;subject=f;if(n===cast.held)break;}
    }
    if(player.fig.body.visible&&(!subject||(!cast.held&&best>196))){
      subject=player.fig;best=subject.pos.distanceToSquared(eye);
    }
    if(!subject||best>=24*24)return;
    const range=5.2,px=range/this.size;
    c.copy(subject.pos);c.y+=.06;
    if(cast.held&&player.fig.body.visible)c.lerp(player.fig.pos,.44);
    // Snap in light space. On an oscillating shoulder this prevents a
    // visible crawl across the eyelids and jaw between adjacent frames.
    for(const axis of [this.sun.side,this.sun.up]){
      const d=c.dot(axis);c.addScaledVector(axis,Math.round(d/px)*px-d);
    }
    cam.position.copy(c).addScaledVector(SUN,16);
    cam.lookAt(c);cam.updateMatrixWorld(true);
    const u=this.uniforms;
    u.actorKey.value.multiplyMatrices(this.sun.bias,cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    const old=r.getRenderTarget(),saved=scene.overrideMaterial;
    try{
      scene.overrideMaterial=this.skin;r.setRenderTarget(this.rt);
      r.render(scene,cam);
    }finally{
      scene.overrideMaterial=saved;r.setRenderTarget(old);
    }
    u.actorCmp.value.set(1/this.size,.85*px,1-THREE.MathUtils.smoothstep(best,196,576));
    u.actorAtlas.value=this.rt.depthTexture;this.active=true;
  }
}
function depthBuffer(n) {
  const depth=new THREE.DepthTexture(n,n,THREE.UnsignedIntType);
  depth.minFilter=depth.magFilter=THREE.LinearFilter;
  depth.compareFunction=THREE.LessEqualCompare;
  return new THREE.WebGLRenderTarget(n,n,{format:THREE.RedFormat,depthTexture:depth});
}
