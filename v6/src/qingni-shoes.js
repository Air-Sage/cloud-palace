// 青霓 · 云履. Match the P2 ankle and toe pivots in her original rest
// coordinates, in thousandths of bind height. The shank sits inside the
// lining, so even looking upwards during a climb there is no open shell.
import * as T from 'three';
const {PI,sin,cos,pow,abs}=Math;
const smooth=T.MathUtils.smoothstep,loop=PI*2;
function shoePair(skeleton){
  const pos=[],rgb=[],seams=[],joints=[],weights=[],ix=[];
  const K=skeleton.bones.map(b=>b.name);
  const tone=new T.Color(),segments=44;
  const ink=0x143737,bark=0x644138,earth=0x987058,straw=0xe2cc9b,
        edge=0xb28651,light=0xfbe3a5,gold=0xdbaa61,jade=0x377565,
        teal=0x285950,dark=0x173532,matcha=0x6b9b80,sock=0xeee3ce;
  for(const side of [-1,1]){
    const suf=side<0?'l':'r',foot=K.indexOf('foot_'+suf),ball=K.indexOf('ball_'+suf),calf=K.indexOf('calf_'+suf),thigh=K.indexOf('thigh_'+suf);
    if(Math.min(foot,ball,calf,thigh)<0)return null;
    const base=side<0?52.1:61.4;
    function vertex(x,y,z,tint,pigment,kind,u,v,red=1){
      const fw=smooth(x,59,91),leg=smooth(y,48,90);
      pos.push(x*.001,y*.001,(base+z)*side*.001);
      tone.set(tint).multiplyScalar(pigment*(1-.895*smooth(y,49,196)));
      rgb.push(tone.r*red,tone.g,tone.b);
      seams.push(kind,u,v);
      const hip=smooth(y,236,306);joints.push(foot,ball,calf,thigh);weights.push((1-leg)*(1-fw),(1-leg)*fw,leg-hip,hip);
    }
    function shell(n,k,point){
      const start=pos.length/3;
      for(let l=0;l<=k;l++){
        for(let i=0;i<n;i++){
          point(i/n*loop,l/k,l);
          if(!l)continue;
          const a=start+l*n+i,b=start+l*n+(i+1)%n;
          if(side>0)ix.push(a-n,a,b-n,b-n,a,b);
          else ix.push(a-n,b-n,a,b-n,b,a);
        }
      }
    }
    // Welt, fine piping, curved toe box, crossed shoe opening, then
    // gathered lining. Each row specifies the two ends and width.
    // x0 x1 radius y edgeColour ringType
    const rows=[
       [43,43,0.001,-2,earth,1], [16,75,8,-2,earth,1],
       [1,94,14.6,-2,earth,1],[-5,100,17.8,-1.8,earth,1],
       [-8,103,19.5,-1.7,bark,2], [-9,104,20.4,-1.1,bark,2],
       [-9.8,104.5,20.8,.5,bark,0], [-10,104.7,20.95,1.1,straw,0],
       [-10,104.6,21,3.9,straw,3],[-9.95,104.5,20.8,4.45,earth,0],
       [-9.9,104.7,21,5.6,ink,0],[-10,105,21.4,6.05,gold,0],
       [-10,105,21.2,6.96,light,0],[-9.6,104.3,20.44,7.8,dark,0],
       [-9.3,104.9,20.4,10.1,teal,4],[-8.7,103.5,20.26,13.8,jade,4],
       [-8.5,101.5,19.75,16.2,jade,4],[-8.,95.,19.56,19,jade,4],
       [-7.2,84.9,19.33,22.5,jade,4],[-6.6,69.5,18.85,25.1,teal,4],
       [-6.3,54,18.3,28,teal,4],[-6.3,48,18.2,29.5,ink,0],
       [-6.6,47,18.64,30.2,gold,0],[-6.8,46.6,18.85,31.25,light,0],
       [-6.3,45.6,18.3,32,edge,0],[-5.5,44.2,17.6,33,dark,0],
       [-4.3,42.,16.5,33.6,sock,0],[-3.6,38.7,16,40,sock,0],
       [-2.6,33.2,14.2,56,sock,0],[-3.,31.,14.6,71,sock,0],
       [-3.5,31.4,15.55,76,teal,0],[-3.5,31.4,15.5,77,edge,0],
       [-3.4,31,15.4,79,teal,0],[-3.2,30.3,14.9,80,sock,0],
       [-4.,31.4,15.7,91,sock,0],[-5.,33.5,17.1,109,sock,0],
       [-6.5,38.,20.,136,sock,0],[-7.,39.,21.,179,sock,0],[-6.,46.,23.,195,sock,0],[-6.,47.,24.,206,dark,0],
       [-8.,48.,26.,209,teal,0],[-10.,51.,30.,217,jade,0],
       [-8.,52.,32.,247,jade,0],[-6.,52.,32.,280,jade,0],[-5.,54.,33.,324,jade,0],
       [-9.,55.,35.,365,jade,0],[12.,18.,4.,369,teal,0]];
    shell(segments,rows.length-1,(a,t,j)=>{
      const [x0,x1,r,h,color,kind]=rows[j];
      const d=Math.sign(cos(a))*pow(abs(cos(a)),.89);
      let x=x0+(x1-x0)*(.5+.5*d);
      const width=.84+.16*smooth(x,19,56)-.103*Math.exp(-((x-30)*(x-30))/171);
      const y=h+smooth(x,76,106)*(8.4+Math.max(0,h-7)*.33)+
         smooth(h,18,31)*(1-smooth(h,35,54))*3*d;
      const stripe=sin(a*6+.085*h)*smooth(h,35,91);
      const z=sin(a)*width*(r+stripe*.62)+10*smooth(x,7,84)*(1-smooth(h,15,54))-smooth(h,156,335)*12;
      vertex(x,y,z,color,(.95+.05*cos(a)+.04*stripe)*(j===4?.8:1),kind,a*.15915494,x);
    });
    // A gold-thread six-petalled silk rosette on the vamp.
    function bead(x,y,z,rx,ry,rz,dir,c){
      shell(10,6,(a,v)=>{
        const f=sin(PI*v),xx=rx*cos(a)*f,zz=rz*sin(a)*f;
        const cx=cos(dir)*xx+sin(dir)*zz,cz=cos(dir)*zz-sin(dir)*xx;
        vertex(x+cx,y-ry*cos(v*PI)-.151*cx,z+cz,c,.59+.41*v,0,0,0);
      });
    }
    for(let i=0;i<6;i++){
       const a=i*PI/3;
       bead(68+5*cos(a),26.99-.92*cos(a),8.3-5*sin(a),4.7,1.55,1.92,a,gold);
    }
    bead(68,28.4,8.3,3.54,1.33,3.54,0,light);
    bead(68,29.27,8.3,2.62,1.69,2.62,0,matcha);
  }
  const g=new T.BufferGeometry();
  for(const [name,array,len] of [['position',pos,3],['color',rgb,3],['aSeam',seams,3],['skinWeight',weights,4]])
    g.setAttribute(name,new T.Float32BufferAttribute(array,len));
  g.setAttribute('skinIndex',new T.Uint16BufferAttribute(joints,4));
  g.setIndex(ix);g.computeVertexNormals();return g;
}
function surface(){
  const m=new T.MeshStandardMaterial({vertexColors:true,roughness:.69,envMapIntensity:.7});
  m.onBeforeCompile=p=>{
    p.vertexShader='attribute vec3 aSeam; varying vec3 vSeam; varying vec3 vFoot;\n'+p.vertexShader.replace('#include <begin_vertex>',
         '#include <begin_vertex>\n vSeam=aSeam; vFoot=position*1000.;');
    p.fragmentShader='varying vec3 vSeam; varying vec3 vFoot;\n'+p.fragmentShader.replace('#include <color_fragment>',`
     #include <color_fragment>
     float h=vFoot.y, u=vFoot.x, z=abs(vFoot.z);
     float aa=1.-smoothstep(1.,3.,length(fwidth(vFoot)));
     float handwork=1.-smoothstep(.42,1.25,length(fwidth(vFoot)));
     vec2 flax=vec2(u+z,z-u);
     float crossThread=sin(flax.x*3.64)*sin(flax.y*3.64);
     float fillet=abs(2.*fract(vSeam.y*76.)-1.);
     float seam=1.-smoothstep(.48,.87,fillet);
     float stitch=aa*seam*(1.-smoothstep(.28,.55,abs(vSeam.x-2.)));
     float seed=(1.-smoothstep(.18,.41,length(fract(flax*.155)-.5)));
     float woven=(vSeam.x>.4&&vSeam.x<1.6?seed*.22:.0);
     float line=smoothstep(.1,.65,sin((u+h)*1.03)*sin(z*.8+h*1.22));
     diffuseColor.rgb*=1.+.08*crossThread*handwork-aa*woven;
     if(vSeam.x>3.58)diffuseColor.rgb*=1.+line*.21*aa;
     diffuseColor.rgb+=vec3(.25,.188,.103)*stitch;
    `);
  };
  m.customProgramCacheKey=()=> 'qingni-woven-shoes-1';
  return m;
}
export function shoes(mesh){
   const g=shoePair(mesh.skeleton);if(!g)return;
   const o=new T.SkinnedMesh(g,surface());
   o.name='青霓 · 绣履';o.frustumCulled=false;
   o.bindMode=mesh.bindMode;o.bind(mesh.skeleton,mesh.bindMatrix);
   o.position.copy(mesh.position);o.scale.copy(mesh.scale);o.quaternion.copy(mesh.quaternion);
   mesh.parent.add(o);return o;
}

