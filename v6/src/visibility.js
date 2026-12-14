// An opaque terrace casts a shadow volume away from the camera. Reject a
// batch member only when the *entire* bounding box is in that volume.
// The construction is exact for solid axis-aligned boxes. A gate opening,
// staircase, or reflection camera must never supply a blocker.
import * as THREE from 'three';

const axes=['x','y','z'];
class Solid {
  planes=new Float64Array(15*4);count=0;
  constructor(cx,cy,cz,w,h,d){
    this.c=[cx,cy,cz];this.h=[w*.5-.58,h*.5-.58,d*.5-.58];
  }
  plane(i,x,j,y,d){
    const p=this.planes,o=this.count;
    p[o]=p[o+1]=p[o+2]=0;
    p[o+i]=x;p[o+j]=y;p[o+3]=d;
    this.count+=4;
  }
  update(eye){
    this.count=0;
    for(let i=0;i<3;i++){
      const d=this.c[i]-eye[axes[i]];
      if(Math.abs(d)>this.h[i]){
        const sign=d<0?-1:1;
        this.plane(i,sign,(i+1)%3,0,sign*this.c[i]-this.h[i]+.13);
      }
    }
    if(this.count===0)return;
    // Each silhouette edge is parallel to one of the three axes. Looking at
    // the remaining two coordinates, take the tangents to the rectangle.
    for(let i=0;i<3;i++){
      const j=(i+1)%3,x0=eye[axes[i]],y0=eye[axes[j]];
      const u=this.c[i]-x0,v=this.c[j]-y0,a=this.h[i],b=this.h[j];
      if(Math.abs(u)<=a&&Math.abs(v)<=b)continue;
      for(let k=0;k<4;k++){
        const X=v+((k&1)?b:-b),Y=-u-((k&2)?a:-a);
        const c=u*X+v*Y,delta=Math.abs(X)*a+Math.abs(Y)*b;
        if(Math.abs(c)+1e-7<delta)continue;
        const q=(c<0?-1:1)/Math.max(.0001,Math.hypot(X,Y));
        this.plane(i,X*q,j,Y*q,(X*x0+Y*y0)*q+.17);
      }
    }
  }
  hides(box){
    const lo=box.min,hi=box.max,a=this.planes,m=this.count;
    if(m<16)return false;
    for(let k=0;k<m;k+=4){
      const x=a[k],y=a[k+1],z=a[k+2];
      if(x*(x<0?hi.x:lo.x)+y*(y<0?hi.y:lo.y)+z*(z<0?hi.z:lo.z) < a[k+3])return false;
    }
    return true;
  }
}

export class Solids{
  boxes=[];enabled=true;
  add(...args){this.boxes.push(new Solid(...args));}
  refresh(camera){if(this.enabled)for(const it of this.boxes)it.update(camera);}
  hides(box){
    if(!this.enabled)return false;
    for(let i=0;i<this.boxes.length;i++)if(this.boxes[i].hides(box))return true;
    return false;
  }
}

// The silhouette of a lotiform post, carved panel and round handrail once
// it is under 21 pixels across. A low-poly Blender decimation alone keeps
// fragments of the corner ornaments and breaks the horizontal rail.
export function distantRailing(asset){
  if(!asset?.lods?.length)return;
  const material=new THREE.MeshLambertMaterial({name:'汉白玉远栏',color:0xe1e0d9,vertexColors:true,side:THREE.DoubleSide});
  const make=tiny=>{
    const p=[],c=[],idx=[];
    const face=(p0,p1,p2,p3,tone)=>{
      const i=p.length/3;p.push(...p0,...p1,...p2,...p3);
      idx.push(i,i+1,i+2,i,i+2,i+3);
      for(let k=0;k<4;k++){const v=k<2?tone*.86:tone;c.push(v,v,v);}
    };
    const bar=(x0,y,x1,t,w,tone,side=false)=>{
      const a=[x0,y,w],b=[x1,y,w],d=[x0,t,w],e=[x1,t,w];
      const f=[x0,y,-w],g=[x1,y,-w],h=[x0,t,-w],i=[x1,t,-w];
      face(a,b,e,d,tone);
      face(d,e,i,h,Math.min(1,tone+.13));
      if(side)face(b,g,i,e,tone*.96);
      if(!tiny){face(g,f,h,i,tone);face(f,a,d,h,tone);}
    };
    bar(-.157,0,.157,1.68,.157,.96,true);
    bar(.14,0,1.89,.727,.071,.812);
    if(!tiny)bar(.134,.991,1.872,1.17,.062,.966);
    else face([.142,.991,0],[1.89,.991,0],[1.89,1.169,0],[.142,1.169,0],.966);
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(c,3));
    g.setIndex(idx);g.computeVertexNormals();g.applyMatrix4(asset.basis.clone().invert());
    return [{geo:g,mat:material,name:'rail-silhouette'}];
  };
  asset.lods.push(make(false),make(true));
  asset.thresholds=[...asset.thresholds,21.5,8.2];
  asset.shadowLevel=2;
}
