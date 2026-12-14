// Right-hand carry. The grip is fitted to a spindle of radius 10.7 mm.
// Its end is the fulcrum of the silk shade, never a world-space offset.
import {Color,Vector3 as V,Quaternion as Q,Group,Mesh,BufferGeometry,Float32BufferAttribute,MathUtils as M,Matrix4,MeshStandardMaterial} from 'three';

function grip(d){
  // Length along the shaft in mm, radius, enamel. The palm lies at t=0.
  const j=0x325754, dark=0x442c21,white=0xecd694,gold=0xb88142,g2=0xdcb069,cap=0x9a4028;
  const stations=[
     [-81,.001,cap],[-79,7,cap],[-74,10,cap],[-72,11,gold],[-69,12.4,g2],[-67,12.4,gold],
     [-66,11.8,j],[-59,11.8,j],[-57,12.3,gold],[-56,12.3,g2],[-54,d,dark],[50,d,dark],
     [52,11.8,g2],[54,12.2,gold],[56,11,cap],[59,10,cap],[61,11,gold],[63,11,g2],
     [65,9,j],[72,9,j],[81,10,gold],[84,9,g2],[90,8,dark],[234,6,dark],
     [238,7,gold],[241,7.5,g2],[242,6,j],[256,6,j],[258,7.3,white],
     [260,7.8,gold],[262,6,dark],[289,6,dark],[290,8,gold],[296,8,g2],[298,6,cap],
     [302,6.8,cap],[305,8,gold],[312,8,g2],[313,5,j],[320,6,j],[325,3.8,j],[327,.001,gold]];
  const P=[],I=[],C=[],n=20,tint=new Color();
  for(let b=0;b<stations.length;b++){
    const [y,r,c]=stations[b];
    for(let i=0;i<n;i++){
      const a=2*Math.PI*i/n,ln=1+.105*Math.cos(5*a)+.111*Math.sin(8*a+b*.006);
      P.push(r*.001*Math.cos(a),y*.001,r*.001*Math.sin(a));C.push(...tint.set(c).multiplyScalar(ln).toArray());
      if(b){
        const u=b*n+i,v=b*n+(i+1)%n;
        I.push(u-n,u,v,v,v-n,u-n);
      }
    }
  }
  const g=new BufferGeometry();
  g.setAttribute('position',new Float32BufferAttribute(P,3));g.setAttribute('color',new Float32BufferAttribute(C,3));
  g.setIndex(I);g.computeVertexNormals();
  const wood=new Mesh(g,new MeshStandardMaterial({vertexColors:true,metalness:.17,roughness:.42}));
  wood.name='青霓 · 垂灯玉柄';return wood;
}

const down=new V(0,-1,0),up=new V(0,1,0),front=new V(0,0,1);
const D=new V(),axis=new V(),fore=new V(),F=new V(),T=new V(),N=new V(),X=new V(),q=new Q(),s=new Q(),iq=new Q(),mat=new Matrix4();
function aim(dst,along,palm){
   N.copy(palm).addScaledVector(along,-palm.dot(along)).normalize();
   dst.setFromRotationMatrix(mat.makeBasis(X.crossVectors(N,along).normalize(),N,along));
   return dst;
}
export class LightBearer{
 constructor(figure,hand){
   this.hand=hand;const {o,src}=hand;
   const {handle:[y,z,a,b],radius}=src.lamp;
   const wood=grip(radius);
   wood.position.set(0,y*.001,z*.001);
   wood.quaternion.setFromUnitVectors(up,new V(-1,-a,-b).normalize());
   o.add(wood);
   this.handle=wood;
   const mount=figure.dangle;
   figure.arm[1].h1.visible=false;
   figure.body.add(mount);
   this.lamp=mount;
   // Transfer the old hanger, shade, internal frame and tassel together.
   figure.dangle=null;
   this.dir=down.clone();this.v=new V();this.normal=new V();
   this.phase=0;this.ready=false;
 }
 carry(rig,fig,inv,t){
    // The elbow stays comfortably clear of the hip; do not whip a lantern
    // above her head as a result of a gesture captured with a free hand.
    const f=fig.fly,g=fig.greet,m=Math.sin(t*1.08+.2);
    const sh=rig.bones.upperarm_r.getWorldPosition(T).applyMatrix4(inv);
    const hi=D.set(-.339-.27*f,-.928+.11*f,-.265+.05*m+.15*g).normalize();
    const lo=F.set(.16-.335*f+.046*m,.29+.52*f+.21*g+.055*Math.sin(1.39*t),.946-.394*f).normalize();
    const e=fig.el[1].copy(sh).addScaledVector(hi,rig.ua);
    fig.wr[1].copy(e).addScaledVector(lo,rig.fa);
 }
 wrist(rig,fig,dt){
    const K=rig.hk[1],w=this.hand.w,arm=w.parent;
    const parent=arm.getWorldQuaternion(q);
    // Pinky side points out, thumb rests over the index. Choose a palm
    // normal that turns a little inward as the hand lifts.
    fore.copy(arm.userData.dir).normalize().applyQuaternion(parent);
    fig.body.getWorldQuaternion(s);
    D.set(-1,-.19+.08*fig.fly,-.17).applyQuaternion(s);
    X.copy(D).addScaledVector(fore,-D.dot(fore)).normalize();
    T.crossVectors(fore,X).normalize();
    T.addScaledVector(up,-.13).normalize();
    if(!this.ready)this.normal.copy(T);
    else this.normal.lerp(T,1-Math.exp(-dt*13)).normalize();
    F.copy(fore).addScaledVector(this.normal,-.125).addScaledVector(X,.11).normalize();
    const target=aim(iq,F,this.normal);
    target.multiply(s.copy(this.hand.o.quaternion).invert());
    w.quaternion.copy(parent.invert().multiply(target)).normalize();
 }
 update(fig,air,dt,time){
    // Re-evaluate the real hook after the forearm and torso have settled.
    this.handle.updateWorldMatrix(true,false);
    const hook=T.set(0,.30,0).applyMatrix4(this.handle.matrixWorld);
    this.lamp.position.copy(fig.body.worldToLocal(hook));
    this.lamp.scale.setScalar(.86);
    this.phase+=dt*(1.96+fig.fly*2.57);
    const f=fig.fly;
    D.copy(down).addScaledVector(air,(.58+.13*f)/Math.max(13,air.length()));
    D.x+=.051*Math.sin(this.phase);D.z+=.04*Math.sin(.84*this.phase+1.02);D.normalize();
    if(!this.ready){this.dir.copy(D);this.ready=true}
    const n=Math.ceil(dt*60),h=n>0?dt/n:0;
    for(let i=0;i<n;i++){
      this.v.addScaledVector(T.subVectors(D,this.dir),h*52).multiplyScalar(1/(1+7*h+52*h*h));
      this.dir.addScaledVector(this.v,h).normalize();
      this.v.addScaledVector(this.dir,-this.dir.dot(this.v));
    }
    q.setFromUnitVectors(down,this.dir);
    q.multiply(s.setFromAxisAngle(up,fig.heading+.18*Math.sin(time*1.7)));
    fig.body.getWorldQuaternion(iq).invert();
    this.lamp.quaternion.copy(iq.multiply(q));
 }
}
