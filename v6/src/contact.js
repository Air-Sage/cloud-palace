// Sub-pixel detail in the shadow atlas cannot anchor a foot, the edge of a
// door, individual balusters and the roots of trees. Estimate the fraction of
// sky blocked locally from depth, then edge-aware upsample the visibility.
// This pass never feeds back to the next frame, including during cuts.
import * as THREE from 'three';
const header=`
  varying vec2 vUv;
  uniform vec2 frame,screen,nf,invFocal;
  uniform sampler2D depth;
  vec3 pointAt(vec2 st) {
    // Reconstruct the position at the actual texel centre (nearest depth).
    vec2 p=(clamp(floor(st*frame),vec2(0.),frame-1.)+.5)/frame;
    float z=texture2D(depth,p).x;
    return vec3((p*2.-1.)*invFocal,-1.)*nf.x/(1.-z+z*nf.y/nf.x);
  }
`;
const source=header+`
  vec3 tangent(vec3 p,vec2 stepUV){
    vec3 a=p-pointAt(vUv-stepUV),b=pointAt(vUv+stepUV)-p;
    return abs(a.z)<abs(b.z)?a:b;
  }
  void main(){
    vec3 p=pointAt(vUv);
    float depth0=-p.z;
    if(depth0>2250.||depth0<.36){gl_FragColor=vec4(0.,depth0,0.,1.);return;}
    vec3 a=tangent(p,vec2(2./frame.x,0.)),b=tangent(p,vec2(0.,2./frame.y));
    vec3 N=cross(a,b);
    N*=inversesqrt(max(dot(N,N),1e-16));
    float texel=depth0*2.*invFocal.y/screen.y;
    // In close-ups the catchment is measured in centimetres. At temple
    // scale it expands to the width of the gateway's outer stone moulding.
    float radius=min(34.,.17*depth0);
    float stepR=clamp(radius/texel,2.,62.);
    float spin=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    vec2 dir=vec2(cos(spin*6.2831853),sin(spin*6.2831853));
    float sum=0.;
    for(int i=0;i<16;i++){
      float t=(float(i)+.75)/16.;
      float r=1.+stepR*t*t;
      vec2 uv=vUv+r*dir/screen;
      vec3 q=pointAt(uv)-p;
      float d=dot(q,q);
      float cosT=dot(q,N)*inversesqrt(max(1e-10,d));
      float w=smoothstep(.0,1.,1.-d/(radius*radius));
      float covered=max(0.,cosT-.072)*w;
      sum+=covered;
      dir=mat2(-.737368879,.675490294,-.675490294,-.737368879)*dir;
    }
    float occ=min(.81,1.-exp(-sum*.295))*(1.-smoothstep(280.,1880.,depth0))*
      mix(.55,1.,smoothstep(1.8,10.,depth0));
    gl_FragColor=vec4(occ,depth0,0.,1.);
  }`;
const resolve=`
  uniform sampler2D tContact;uniform float uContact;
  uniform vec2 uGrid,uClip;
  vec3 localShade(vec3 color,float z){
    if(uContact<=0.||z>.99987)return color;
    float d=uClip.x/(1.-z+z*uClip.y);
    vec2 coord=vUv*uGrid-.5;vec2 f=fract(coord),base=floor(coord);
    float occlusion=0.,total=.019;
    for(int i=0;i<2;i++) for(int j=0;j<2;j++) {
      vec2 k=vec2(float(i),float(j));
      vec2 readAO=texture2D(tContact,(base+k+.5)/uGrid).rg;
      vec2 offset=abs(k-f);
      float w=(1.025-offset.x)*(1.025-offset.y)*max(0.,1.-abs(readAO.g-d)*29./d);
      occlusion+=w*readAO.r;total+=w;
    }
    float l=dot(color,vec3(.213,.715,.072));
    // Keep a little reflected warm light in crevices and don't multiply
    // the bright direct specular component by the whole shadow factor.
    float shadow=occlusion/total*uContact*(1.-.65*smoothstep(.28,1.2,l));
    return color*(1.-vec3(.93,.98,1.)*shadow);
  }
`;
const blur=`
  varying vec2 vUv; uniform sampler2D field;uniform vec2 axis;
  void main(){
    vec2 c=texture2D(field,vUv).rg;
    if(c.g>=2400.){gl_FragColor=vec4(c,0.,1.);return;}
    float total=1.,w=c.r;
    for(int i=-2;i<=2;i++){
      if(i==0)continue;
      vec2 s=texture2D(field,vUv+float(i)*axis).rg;
      float dz=(s.g-c.g)/max(.01,c.g);
      float k=exp(-abs(dz)*72.)*(abs(i)==1?.88:.44);
      w+=s.r*k;total+=k;
    }
    gl_FragColor=vec4(w/total,c.g,0.,1.);
  }`;
export class Contact {
  constructor(M,composite){
    const val=value=>({value}),vec=()=>val(new THREE.Vector2(1,1));
    this.mat=M(source,{depth:val(null),nf:vec(),invFocal:vec(),screen:vec(),frame:vec()});
    this.denoise=M(blur,{axis:vec(),field:val(null)});
    this.u=composite.uniforms;
    Object.assign(this.u,{tContact:val(null),uContact:val(0),uGrid:vec(),uClip:vec()});
    composite.fragmentShader=composite.fragmentShader.replace('void main()',resolve+'\n void main()')
      .replace('float d0 = texture2D(tDepth, vUv).r;','float d0 = texture2D(tDepth, vUv).r; s=localShade(s,d0);');
  }
  resize(w,h,budget){
    let ratio=Math.min(.73,Math.sqrt(budget/Math.max(1,w*h)));
    const x=Math.max(2,(w*ratio)|0),y=Math.max(2,(h*ratio)|0);
    if(this.primary && this.primary.width===x && this.primary.height===y)return;
    this.primary?.dispose();this.temp?.dispose();
    this.primary=new THREE.WebGLRenderTarget(x,y,{format:THREE.RGFormat,type:THREE.HalfFloatType,
      magFilter:THREE.NearestFilter,minFilter:THREE.NearestFilter,depthBuffer:false});
    this.temp=this.primary.clone();this.u.uGrid.value.set(x,y);
  }
  run(post,cam){
    const m=this.mat.uniforms,u=this.u,rt=post.scene;
    u.uContact.value=post.occlusion>0?.91:0;
    if(!u.uContact.value){u.tContact.value=null;return;}
    m.frame.value.set(rt.width,rt.height);m.screen.value.copy(u.uGrid.value);
    m.nf.value.set(cam.near,cam.far);
    u.uClip.value.set(cam.near,cam.near/cam.far);
    const p=cam.projectionMatrix.elements;m.invFocal.value.set(1/p[0],1/p[5]);
    m.depth.value=rt.depthTexture;
    post.pass(this.mat,this.primary);
    const h=this.denoise.uniforms;
    h.axis.value.set(1/this.primary.width,0);
    h.field.value=this.primary.texture;post.pass(this.denoise,this.temp);
    h.axis.value.set(0,1/this.primary.height);
    h.field.value=this.temp.texture;post.pass(this.denoise,this.primary);
    u.tContact.value=this.primary.texture;
  }
}
