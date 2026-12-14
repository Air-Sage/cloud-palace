import * as THREE from 'three';
import {OVERLAY,OVERLAY_GLSL,overlayUniforms,SUN} from './gfx.js';
import {rng} from './kit.js';

// Compact clusters of droplets live in world space, shaded against the
// depth buffer of the scene and advected independently of the cloud sea.
// Kind 0 = spindrift, 1 = plunging foam, 2 = smoke, 3 = fog caught by trees.
const vertex=`
  attribute vec3 origin;
  attribute vec4 spread;
  attribute vec2 seed;
  varying vec2 tc;
  varying vec4 flow;
  varying float fade,halfD;
  uniform float tick;
  uniform vec3 sunD;
  varying float solar;
  void main(){
    float kind=spread.w,amp=spread.z;
    vec3 point=origin;
    vec2 radius=spread.xy;
    float x=tick*(.5+seed.x*.35)+seed.y*42.;
    float drift=tick*(kind>1.5?.081:.151);
    flow=vec4(seed.xy,drift,kind);
    float wave=sin(x);
    vec2 size=radius;
    if(kind>2.5){
      point+=vec3(cos(x*.078)*size.x*.28,wave*size.y*.098,sin(x*.083)*size.x*.21);
    }else if(kind>1.5){
      float life=fract(tick*.108+seed.x);
      float age=life*life;
      point+=vec3(-.74*age*size.y+.46*wave*size.x,size.y*life,.08*size.y*age);
      size*=.32+.85*life;
      size.x*=1.37;
      size.y*=.36;
      amp*=smoothstep(0.,.14,life)*(1.-smoothstep(.45,1.,life));
    }else{
      point+=vec3(.113*cos(x*.84)*size.x,.071*wave*size.y,.11*sin(x*.55)*size.x);
      size*=.966+.089*wave;
    }
    vec3 w=point-cameraPosition;
    float d=length(w);
    solar=pow(max(dot(w/max(.1,d),sunD),0.),6.);
    float maxD=kind>2.5?5900.:(kind>1.5?1240.:3050.);
    float cull=smoothstep(.14,1.1,d/size.x)*(1.-smoothstep(maxD*.50,maxD,d));
    fade=amp*cull;
    halfD=size.x*.31;
    tc=position.xy;
    vec4 pv=viewMatrix*vec4(point,1.);
    pv.xy+=size*tc;
    gl_Position=projectionMatrix*pv;
    if(fade<.009||pv.z>-.2)gl_Position=vec4(3.,3.,3.,1.);
  }`;
const fragment=`
  ${OVERLAY_GLSL}
  uniform sampler2D rough;
  varying vec2 tc;
  varying vec4 flow;
  varying float fade,halfD,solar;
  void main(){
    float r=dot(tc,tc);if(r>=1.)discard;
    float edge=ovFade(halfD);if(edge<=.01)discard;
    float k=flow.w;
    float rise=(k>.5?1.:-1.94);
    vec2 uv=tc*.366+flow.xy*2.56;
    uv+=flow.z*vec2(k>2.5?-.061:.041,-.187*rise);
    vec4 a=texture2D(rough,uv);
    vec2 offset=(a.ra-.5)*.232;
    vec4 b=texture2D(rough,uv*2.14+offset+vec2(-.046,-.031)*flow.z);
    float w=.56*a.r+.26*b.g+.18*b.a;
    float density=smoothstep(.135,.69,w-.122*r)*(1.-smoothstep(.016,.893,r));
    vec3 col=vec3(.635,.741,.89)+vec3(.608,.439,.252)*(solar+.49*(w-.19));
    if(k>1.5&&k<2.5) {
      density*=smoothstep(-.93,-.47,tc.y)*(1.-smoothstep(.23,.82,tc.y));
      col=mix(vec3(.407,.493,.597),vec3(.96,.792,.702),w+.26*solar);
    }
    if(k>2.5)col*=.925;
    gl_FragColor=vec4(col,density*fade*edge);
  }`;
export class Mist {
  constructor(group,time,noise){
    this.parent=group; this.time=time;this.noise=noise;this.R=rng(104581);
    this.traces=[];this.banks=[];this.on=true;
    this.matrix=new THREE.Matrix4(); this.frustum=new THREE.Frustum();
  }
  add(x,y,z,width,height,density,kind){
    this.traces.push([x,y,z,width,height,density,kind,this.R(),this.R()]);
  }
  censer(x,y,z,k){
    for(let i=0;i<6;i++){
      const a=i*Math.PI/3,r=k*.73;
      this.add(x+Math.cos(a)*r,y+2.84*k,z+Math.sin(a)*r,k*(.59+.44*this.R()),k*(2.9+2.16*this.R()),.383,2);
    }
  }
  finish(){
    this.censer(0,510,-140,13);
    for(const side of [-1,1]){
      this.censer(side*128,200,1246,8);
      this.censer(side*150,510,-180,7);
    }
    // Clinging ribbons avoid the approach line to each palace.
    for(const [x,y,z,w] of [[-1130,533,-1870,510],[-735,604,-2122,437],[-457,385,-1660,325],
      [2890,603,-3857,595],[3890,425,-4164,788],[2260,150,905,370],[-3485,73,393,626],[-2830,75,-316,456],
      [592,148,-468,404],[-568,211,-503,252],[34,259,-920,411],[900,274,-1196,350]]){
      for(let i=0;i<6;i++){
        const a=(i+.25*this.R())*1.0472;
        this.add(x+.37*w*Math.cos(a),y+this.R()*.14*w,z+.28*w*Math.sin(a),w*(.54+this.R()*.41),w*(.084+this.R()*.125),.16+.19*this.R(),3);
      }
    }
    const p=new THREE.PlaneGeometry(2,2);
    const g=new THREE.InstancedBufferGeometry();
    g.setIndex(p.index);g.setAttribute('position',p.getAttribute('position'));
    const count=this.traces.length;
    const inter=new THREE.InstancedInterleavedBuffer(new Float32Array(count*9),9);
    inter.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('origin',new THREE.InterleavedBufferAttribute(inter,3,0));
    g.setAttribute('spread',new THREE.InterleavedBufferAttribute(inter,4,3));
    g.setAttribute('seed',new THREE.InterleavedBufferAttribute(inter,2,7));
    this.geometry=g;this.a=inter;g.instanceCount=0;this.order=[];
    for(const t of this.traces){
      const o=new THREE.Sphere(new THREE.Vector3(...t.slice(0,3)),1.38*(Math.max(t[3],t[4])));
      this.banks.push({bounds:o,trace:t,max:[3050,3050,1240,5900][t[6]],d:0});
    }
    const material=new THREE.ShaderMaterial({transparent:true,depthWrite:false,depthTest:false,
      vertexShader:vertex,fragmentShader:fragment,uniforms:{...overlayUniforms(),tick:this.time,rough:{value:this.noise},sunD:{value:SUN}}});
    const mesh=new THREE.Mesh(g,material);mesh.frustumCulled=false;mesh.layers.set(OVERLAY.layer);mesh.renderOrder=-10;
    mesh.name='Sunlit haze';this.mesh=mesh;this.parent.add(mesh);
  }
  prepare(camera){
    const list=this.order;list.length=0;
    if(this.on) {
      this.frustum.setFromProjectionMatrix(this.matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
      for(const v of this.banks){
        if(!this.frustum.intersectsSphere(v.bounds))continue;
        let d=v.bounds.center.distanceToSquared(camera.position);
        if(d>v.max*v.max||d<.016*v.trace[3]**2)continue;
        v.d=d;
        list.push(v);
      }
    }
    this.geometry.instanceCount=list.length;
    this.mesh.visible=!!list.length;
    if(!list.length)return false;
    // Over the cloud sea, compositing order matters most for the rim of the
    // cliffs. Upload only the visible subset, in back-to-front order.
    list.sort((a,b)=>b.d-a.d);
    for(let i=0;i<list.length;i++)this.a.array.set(list[i].trace,i*9);
    this.a.needsUpdate=true;
    return true;
  }
}
