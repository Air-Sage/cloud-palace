// The user's single view does not show feet. This is an inferred blocking
// pass in *set space*. The camera and solved heads/hands translate together,
// so no projection or finger constraints change. Shore the flying edge with
// two rock strata and take weight on alternate feet before leaving them.
import * as T from 'three';
const V=T.Vector3,Q=T.Quaternion,UP=new V(0,1,0),M=T.MathUtils;
const ss=(x,a,b)=>M.smoothstep(x,a,b);
const XYZ=[[0,0.39,0.001,1.37],[6,0.19,0.04,1.01],[12,0.108,0.049,0.74],[21,0.096,-0.029,0.373],[28,0.176,0.083,0.236],[34,0.116,0.041,0.119],[43,0.01,-0.02,-0.022],[54,-0.03,-0.068,-0.166],[62,0,-0.125,-0.106],[70,0,-0.065,0.03],[82,0,0,0]];
const slopes=XYZ.map((p,j)=>{
 const a=XYZ[Math.max(j-1,0)],b=XYZ[Math.min(j+1,XYZ.length-1)];
 return p.map((x,k)=>!j||j===XYZ.length-1?0:(b[k]-a[k])/(b[0]-a[0]))
});
export function footCrane(i,pt){
 if(i>82)return pt;
 let j=1;while(XYZ[j][0]<i)j++;
 const A=XYZ[j-1],B=XYZ[j],h=B[0]-A[0],u=(i-A[0])/h;
 let k=0;
 const d=()=>{k++;return M.lerp(A[k],B[k],u*u*(3-2*u))+h*u*(1-u)*((1-u)*slopes[j-1][k]-u*slopes[j][k])};
 const push=.218*ss(i,62,75)*(1-ss(i,75,82))
   -.139*ss(i,54,64)*(1-ss(i,65,72));
 return pt.add(new V(d(),d()+push,d()));
}
export const level=[-2.244,-2.743];
// frame, anchor x/z, foot azimuth, incoming arc height. The right shoe
// turns on the forefoot. The free leg has clearance for the hem.
const TRACK=[
  [[0,-7.62,157.24,153],[14,-7.01,157.186,100,.165],[46,-7.01,157.186,100,0],[61,-6.982,156.883,135,.123]],
  [[0,-7.308,157.61,116],[13,-7.308,157.61,116,0],[26,-7.195,157.671,57,.12],[57,-7.195,157.671,57,0]],
  [[0,-6.773,159.381,174],[8,-6.773,159.381,174,0],[20,-7.044,159.65,176,.136],[30,-7.044,159.65,176,0],[42,-7.097,159.101,161,.155]],
  [[0,-6.34,159.722,153],[18,-6.34,159.722,153,0],[30,-6.68,159.834,143,.128],[44,-6.68,159.834,143,0],[57,-6.45,159.667,139,.1]]
];
const toeAt=[67,60,68,63],release=[71,65,72,67];
const at=o=>o.getWorldPosition(new V()),rot=o=>o.getWorldQuaternion(new Q());
export function sole(i,k,j){
 const idx=2*k+j,track=TRACK[idx];
 let n=0;while(n+1<track.length&&i>=track[n+1][0])n++;
 const a=track[n],b=track[n+1]||a;
 const t=b===a?0:(i-a[0])/(b[0]-a[0]),r=t*t*(3-2*t),s=c=>M.lerp(a[c],b[c],r);
 const rise=(b[4]||0)*16*t*t*(1-t)*(1-t);
 const heel=ss(i,toeAt[idx],release[idx]+1)*.54;
 const yaw=M.degToRad(s(3)),off=k?.352:.279;
 const pitch=new Q().setFromAxisAngle(new V(1,0,0),heel);
 const q=new Q().setFromAxisAngle(UP,yaw),foot=q.clone().multiply(pitch);
 const pivot=new V(s(1),level[k]+rise,s(2));
 const ankle=pivot.clone().add(new V(0,0,off).applyQuaternion(q))
   .add(new V(0,k?.2285:.197,-off).applyQuaternion(foot));
 return {ankle,q,foot,pivot,rise,w:1-ss(i,release[idx],release[idx]+12)}
}
export function plant(i,k,j,root,rest,fig,H,B,l){
 const {ankle,q,foot,w}=sole(i,k,j);if(w<.00001)return;
 const leg=B['thigh_'+l.s],calf=B['calf_'+l.s],shoe=B['foot_'+l.s];
 const A=at(leg),u=l.a*fig.k,v=l.b*fig.k;
 const goal=ankle.applyMatrix4(root.matrixWorld);
 const toeQ=rot(shoe);
 if(w<1) {
   const unroll=1-w,early=ss(i,release[2*k+j],release[2*k+j]+5);
   goal.lerp(at(shoe),unroll);
   // Clear the ground after the spring. Interpolating the two joint
   // rotations directly straightens the knee under the departing toe.
   goal.y+=.116*early*w;
 }
 const direction=goal.clone().sub(A),span=M.clamp(direction.length(),Math.abs(u-v)+.01,u+v-.0005);
 direction.normalize();
 const rootQ=rot(root),yaw=rootQ.clone().multiply(q);
 const bend=yaw.clone().slerp(rot(fig.body),.36);
 const axis=new V(j?-.084:.084,0,1).applyQuaternion(bend).projectOnPlane(direction).normalize();
 const fwd=(span*span+u*u-v*v)/(2*span);
 const knee=A.clone().addScaledVector(direction,fwd).addScaledVector(axis,Math.sqrt(Math.max(0,u*u-fwd*fwd)));
 const outgoing=at(calf).sub(A).projectOnPlane(direction).normalize();
 if(w<1&&axis.dot(outgoing)>-.84){
   const mix=axis.clone().lerp(outgoing,1-w).normalize();
   knee.copy(A).addScaledVector(direction,fwd).addScaledVector(mix,Math.sqrt(Math.max(0,u*u-fwd*fwd)));
 }
 H.aim(leg,knee);H.aim(calf,goal);
 shoe.quaternion.copy(rot(calf).invert()).multiply(rootQ).multiply(foot).multiply(rest['foot_'+l.s]);
 if(w<1)shoe.quaternion.slerp(rot(calf).invert().multiply(toeQ),1-w);
}


// Expand the stitched cage with the two knees rather than skinning the
// skirt to either leg. The bend is measured in the robe's own frame.
// No history buffers are used, so stepping backwards gives the same pleats.
export function kneeSweep(H){
 const coat=H.robe?.outer;if(!coat)return;
 const m=coat.material,patch=m.onBeforeCompile,id=m.customProgramCacheKey();
 const points=Array.from({length:4},()=>new V()),enable={value:0},up={value:new T.Vector4()};
 const joints=['calf_l','calf_r','foot_l','foot_r'].map(s=>H.bones[s]);
 m.onBeforeCompile=(s,r)=>{
    patch.call(m,s,r);
    Object.assign(s.uniforms,{uJoint:{value:points},uBend:enable,uStone:up});
    s.vertexShader='uniform vec3 uJoint[4];uniform float uBend;uniform vec4 uStone;\n'+s.vertexShader.replace('#include <skinning_vertex>',`
     #include <skinning_vertex>
     if(uBend>0. && position.y<.551){
       float fall=1.-smoothstep(.415,.551,position.y);
       float d=clamp((.499-position.y)/.445,0.,1.);
       float kK=1.-smoothstep(.05,.565,abs(d-.469));
       float kF=smoothstep(.45,1.,d);
       float bias=clamp(.5+.36*loom.y,.113,.887);
       vec3 knee=mix(uJoint[0],uJoint[1],bias);
       vec3 ankle=mix(uJoint[2],uJoint[3],bias);
       vec3 heel=ankle-vec3(.011,.053,.004+loom.y*.035);
       vec3 bow=knee-vec3(.022,.284,.004+loom.y*.032);
       // The front of the robe takes most of the excess length;
       // the back stays above the stone as the ankle shortens.
       float high=smoothstep(-.86,.98,loom.x);
       vec3 shift=bow*kK+heel*kF;
       shift.x*=.30+.66*high;
       shift.z*=.79;
       shift.y*=.55+.33*high;
       shift.x+=.019*kK*loom.x;
       shift.z+=.021*kK*loom.y;
       transformed+=shift*fall*uBend;
       float h=dot(uStone,vec4(transformed,1.));
       transformed+=uStone.xyz*max(.004-h,0.)*uBend;
     }`)
 };
 m.customProgramCacheKey=()=>id+'-rise-b';
 const inv=new T.Matrix4();
 H.robe.stand=(i,root)=>{
    enable.value=1-ss(i,76,98);if(!enable.value)return;
    coat.updateWorldMatrix(true,false);inv.copy(coat.matrixWorld).invert();
    joints.forEach((b,j)=>b.getWorldPosition(points[j]).applyMatrix4(inv));
    const M=coat.matrixWorld.elements,scale=coat.matrixWorld.getMaxScaleOnAxis();
    up.value.set(M[1],M[5],M[9],M[13]-root.matrixWorld.elements[13]-level[0]).multiplyScalar(1/scale);
 };
 m.needsUpdate=true
}

