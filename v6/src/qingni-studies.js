// Close-up camera for the live, unmodified game pose. Read the two
// animated wrist frames. Never point the lens at the IK goal alone.
import {Vector3,Quaternion,PerspectiveCamera,MathUtils} from 'three';
const V=Vector3,S=MathUtils.smoothstep;
function point(out,rig,kit,name,scale){
  const hand=rig.bones[name];
  const q=hand.getWorldQuaternion(B);
  const x=D.crossVectors(kit.n,kit.f);
  out.copy(kit.f).multiplyScalar(scale*kit.pc)
     .addScaledVector(kit.n,kit.ht*scale).addScaledVector(x,(kit.lat||0)*scale)
     .applyQuaternion(q).add(hand.getWorldPosition(D));
}
const D=new V(),B=new Quaternion();
export function detailLens(G,n){
  const {cast,camera}=G;
  const lens=new PerspectiveCamera(33,1,.062,60000);
  const A=new V(),C=new V(),off=new V(),look=new V(),U=new V(),R=new Quaternion();
  let az=0,tilt=0,yaw=0,el=0,depart=0;
  const outgoing=new V(),startQ=new Quaternion();
  let savedFov=0,saveRoll=0;
  let id=-1,xy;
  const canvas=G.renderer.domElement;
  function press(e){
    if(id>=0||!document.body.dataset.detail)return;
    id=e.pointerId;xy=[e.clientX,e.clientY];
    try{canvas.setPointerCapture(id)}catch{}
  }
  function move(e){
    if(id!==e.pointerId)return;
    const w=1/Math.max(190,Math.min(canvas.clientWidth,canvas.clientHeight));
    az=MathUtils.clamp(az-(e.clientX-xy[0])*w*3.45,-1.95,1.62);
    tilt=MathUtils.clamp(tilt+(e.clientY-xy[1])*w*2.21,-.81,.84);
    xy=[e.clientX,e.clientY];
  }
  const up=e=>{if(id===e.pointerId)id=-1};
  canvas.addEventListener('pointerdown',press);
  canvas.addEventListener('pointermove',move);
  ['pointercancel','pointerup','lostpointercapture'].forEach(k=>canvas.addEventListener(k,up));
  function position(r){
    const mag=off.length(),x=Math.atan2(off.x,off.z)+yaw;
    const y=MathUtils.clamp(Math.asin(off.y/mag)+el,-.65,1.37);
    off.set(Math.sin(x)*Math.cos(y),Math.sin(y),Math.cos(x)*Math.cos(y))
       .multiplyScalar(mag).applyQuaternion(r);
  }
  function set(t){
    az=tilt=yaw=el=depart=0;savedFov=0;
    if(t==='grasp'||t==='silk')document.body.dataset.detail=t;
    else delete document.body.dataset.detail;
  }
  // First pull a little alongside the clasp. Then round the knuckle
  // line as the thumb rests. Pull back only after the fingers let go.
  function shot(t,kind,dt){
    const f=n.fig,h=f.hero,aspect=camera.aspect;
    yaw=MathUtils.damp(yaw,az,12,dt);el=MathUtils.damp(el,tilt,12,dt);
    if(!cast.held&&!cast.parting){
      // Allow the pair to separate before returning from the tracking
      // camera. Do not jump from a close-up of the hem to the horizon.
      if(kind!=='silk'||!savedFov||depart>.76)return camera;
      depart+=dt;
      const keep=1-S(depart,0,.76);
      lens.position.copy(camera.position).addScaledVector(outgoing,keep);
      lens.quaternion.copy(camera.quaternion).slerp(startQ,keep);
      lens.fov=MathUtils.lerp(camera.fov,savedFov,keep);
      lens.aspect=aspect;lens.userData.portrait=saveRoll*keep;
      lens.updateProjectionMatrix();lens.updateMatrixWorld(true);
      return lens;
    }
    let span,blend;
    const q=f.body.getWorldQuaternion(R);
    if(kind==='silk'){
      // Stay at her far shoulder. The light and observer share the same
      // skin and silk positions as the interactive fly-through.
      const ease=S(t,1,4.5),drop=S(t,3.25,6.3),wide=S(t,6.3,8.6);
      const hold=1-S(t,10.8,13.5);
      const y=.392-.19*ease-.99*drop+.53*wide;
      look.set(-.05,y*hold+.07*(1-hold),-.16).applyMatrix4(f.body.matrixWorld);
      off.set(-2.35+1.45*ease-1.43*drop-.82*wide, .07-.19*drop+.57*wide, -1.65-.62*ease+.72*drop-1.76*wide);
      span=Math.max(2.24-.83*ease+.17*drop+3.*wide,(1.93+.23*drop+1.1*wide)/aspect);
      const gain=Math.max(1,.59/aspect);
      off.multiplyScalar(gain);position(q);
      lens.up.set(0,1,0).applyQuaternion(q).lerp(U.set(0,1,0),.84).normalize();
      blend=1;
    }else{
      const K=h.hk[0];
      if(!K?.detail||!cast.arm.hk?.detail)return camera;
      point(A,h,K,'hand_l',f.k);
      point(C,cast.arm,cast.arm.hk,'hand_r',G.HS);
      const dist=A.distanceTo(C);
      look.lerpVectors(A,C,.50);
      const swing=S(t,.90,3.05),crest=S(t,3.10,5.1),cross=S(t,5.3,8.6);
      off.set(-1.38+.63*swing+.96*crest-.66*cross,
              .31+.79*swing-.23*crest+.08*cross,
              .52+.45*swing+.32*crest+.05*cross);
      position(camera.quaternion);
      lens.up.set(0,1,0);
      const width=.87-.055*swing+.037*cross;
      span=Math.max(.54+.065*swing-.036*crest,width/aspect)+Math.min(.95,dist*1.28);
      blend=S(f.hold,.04,.95);
    }
    const length=off.length();
    lens.position.copy(look).add(off);
    lens.lookAt(look);
    if(blend<1){
      if(blend<=.002)return camera;
      lens.quaternion.slerp(camera.quaternion,1-blend);
      lens.position.lerp(camera.position,1-blend);
    }
    lens.fov=MathUtils.lerp(camera.fov,2*Math.atan(span/(2*length))*180/Math.PI,blend);
    lens.near=kind==='grasp'?.12:.18;
    lens.userData.portrait=(kind==='grasp'?.42:.38)*blend;
    const subject=kind==='grasp'?length+.205:length+.59;
    lens.userData.focus=[subject,subject+(kind==='grasp'?1.23:3.1)];
    if(kind==='silk'){
      outgoing.subVectors(lens.position,camera.position);startQ.copy(lens.quaternion);
      savedFov=lens.fov;saveRoll=lens.userData.portrait;
    }
    lens.aspect=aspect;
    lens.updateProjectionMatrix();lens.updateMatrixWorld(true);
    return lens;
  }
  return {set,shot};
}

