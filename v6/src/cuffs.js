// A lined wrist binding in millimetres. Its folded profile follows the
// last twist of the forearm. Skin weights ease into this axis inside the
// lining, so rolling a palm over cannot open a hole in the brocade.
import * as T from 'three';
const fabrics=new Map(), parts=new Map();
const tau=Math.PI*2;

// Thread masks: red = metallic couching, green = silk picked up by the
// weft. Pattern coordinates are intrinsic to the cuff, not screen space.
function pattern(jade) {
  const w=768,h=384,cv=document.createElement('canvas');cv.width=w;cv.height=h;
  const d=cv.getContext('2d');
  d.fillStyle='#000000';d.fillRect(0,0,w,h);
  d.lineCap='round';d.lineJoin='round';
  const thread=(p,c,t)=>{d.lineWidth=t;d.strokeStyle=c;d.stroke(p)};
  function scroll(x,y,k){
    d.save();d.translate(x,y);d.scale(k,k);
    const p=new Path2D('M -128 0 C -92 0 -78 -24 -62 -44 C -44 -69 -12 -63 -8 -34 C -6 -10 -34 1 -45 -16 C -55 -34 -31 -42 -28 -29 C -17 -53 -64 -48 -69 -18 C -73 5 -53 20 -24 19 C 8 18 21 -18 45 -47 C 73 -79 100 -63 93 -36 C 89 -19 71 -20 72 -38 C 64 -32 44 -8 44 13 C 44 29 61 39 82 36 C 105 33 115 15 128 0');
    thread(p,'#005400',13);thread(p,'#00bf00',7.5);thread(p,'#733700',2.4);
    const leaf=new Path2D('M -4 13 Q 14 -5 40 -6 Q 16 -2 21 20 Q 25 40 9 53 Q 16 32 3 31 Q -14 31 -22 62 Q -32 41 -4 13 Z');
    d.fillStyle='#008500';d.fill(leaf);thread(leaf,'#794200',2.3);
    const v=new Path2D('M -17 55 Q -10 9 27 -3');thread(v,'#c02c00',3.5);
    d.restore();
  }
  const petal=new Path2D('M 0 0 C -39 -19 -27 -39 0 -68 C 27 -39 39 -19 0 0 Z');
  for(let i=-1;i<5;i++){
    if(jade)scroll(i*256,198,1);
    else {
      d.save();d.translate(i*192,194);
      for(let j=0;j<4;j++){
        thread(petal,'#009f00',8);thread(petal,'#533900',2.6);
        d.save();d.scale(.42,.70);thread(petal,'#894700',5);d.restore();d.rotate(Math.PI*.5);
      }
      d.restore();
    }
  }
  for(const t of [1,-1]){
    d.save();if(t<0){d.translate(0,h);d.scale(1,-1)}
    for(const [y,size,c]of [[29,3,'#ff2300'],[37,1.6,'#ff4200'],[44,7,'#108800'],[68,3.8,'#b84500'],[76,3,'#fc3c00'],[93,2.2,'#008500']]){
      d.fillStyle=c;d.fillRect(0,y,w,size);
    }
    const wave=new Path2D('M 0 57 Q 8 44 16 57 Q 24 70 32 57');
    for(let i=-1;i<=w/32;i++){d.save();d.translate(i*32,0);thread(wave,'#d42f00',3.1);d.restore()}
    const rising=new Path2D('M 0 278 C 32 261 51 251 57 263 Q 61 273 48 277 M 60 278 C 65 246 81 255 96 278');
    for(let i=0;i<8;i++){d.save();d.translate(i*96,0);thread(rising,'#006600',4.1);d.restore()}
    d.restore();
  }
  const map=new T.CanvasTexture(cv);
  map.wrapS=T.RepeatWrapping;map.anisotropy=8;
  return map;
}

function fabric(jade){
  if(fabrics.has(jade))return fabrics.get(jade);
  const m=new T.MeshStandardMaterial({vertexColors:true,roughness:.63,envMapIntensity:.8,
    side:T.DoubleSide});
  m.name=jade?'青霓 · 云肩锦缘':'行客 · 藏蓝织缘';
  m.defines={...m.defines,USE_UV:''};
  m.onBeforeCompile=s=>{
    s.uniforms.uBrocade={value:pattern(jade)};
    s.fragmentShader='uniform sampler2D uBrocade;\n'+s.fragmentShader
      .replace('#include <color_fragment>',`#include <color_fragment>
        vec2 st=vUv;
        vec3 tile=texture2D(uBrocade,vec2(st.x*1.,st.y)).rgb;
        float trim=(1.-smoothstep(.42,.49,abs(st.y-.5)));
        float golden=tile.r*trim;
        float thread=tile.g*trim;
        float warp=st.x*1700.+.55*sin(st.y*8.);
        float weft=st.y*447.-.42*sin(st.x*44.);
        float fine=(.085*sin(warp)+.058*sin(weft)+.052*cos(.7*warp+weft))*
            (1.-smoothstep(.9,5.8,fwidth(warp)+fwidth(weft)));
        diffuseColor.rgb*=1.+fine+.135*sin(st.x*50.+st.y*3.)+.087*cos(st.x*84.-st.y*7.);
        diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*${jade?'vec3(1.5,1.81,1.73)':'vec3(1.66,1.43,1.29)'},thread);
        diffuseColor.rgb=mix(diffuseColor.rgb,${jade?'vec3(.78,.445,.142)':'vec3(.67,.578,.38)'}*(1.+fine*2.),golden);
      `)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        roughnessFactor=clamp(.59-.26*golden-.055*thread-.08*fine,.29,.72);`)
      .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
        metalnessFactor=.63*golden+.055*thread;`);
  };
  m.customProgramCacheKey=()=>jade?'jade-brocade-1':'silver-brocade-1';
  fabrics.set(jade,m);return m;
}

function profile(mode){
  if(parts.has(mode))return parts.get(mode);
  const jade=mode==='p2'||mode==='court',fp=mode==='arm';
  // Axial mm, width, thickness, centre offset, irradiance, V coord.
  const rings=jade?[
    [-14,13,11,0,.16,0],[3,18,15,0,.3,0],[5,25,22,0,.67,0],
    [4,28,24,0,1.1,.008],[3,30,25,0,1.45,.02],[1,30.3,25.1,0,1.1,.04],
    [-.4,29.9,25,0,.61,.06],[-1.2,30.3,25.3,0,1.4,.08],[-2.5,30.9,25.5,0,1.02,.10],
    [-5,31.2,25.9,-.4,1.,.14],[-10,31.9,26.6,-1,1.1,.21],[-12,31.7,26.6,-1,.85,.24],
    [-14,31.9,26.8,-1,1.05,.26],[-20,32.1,27.5,-1,1,.34],[-29,33,28,-2,1.12,.49],
    [-35,33.4,28.3,-2,1.02,.57],[-41,34.5,29,-3,.97,.65],[-46,35.3,30,-4,1,.72],
    [-50,35.8,30.8,-4,1.1,.79],[-54,36,31,-4,1,.85],[-59,37,32,-5,.85,.91],
    [-61,38,33,-5,1.2,.94],[-63,38,33,-5,.72,.98],[-66,38.6,34,-6,.60,1],
    [-74,36,32,-7,.54,1],[-83,32,30,-6,.48,1],[-100,26,26,-5,.2,1]
  ]:[
    [-18,12,12,0,.19,0],[3,20,16,0,.27,0],[6,28,24,0,.54,0],
    [7,32,28,0,1.38,.01],[6,34,30,0,1.4,.02],[4,34.4,30.6,0,.65,.04],
    [3,35,31,0,1.18,.06],[2,36,32,0,1.3,.09],[0,36.1,32.4,0,.94,.12],
    [-4,36.6,32.8,.5,1.11,.20],[-7,37,33,1,.84,.26],[-13,38.6,34,1,1.04,.41],
    [-18,39.5,34.6,1.8,1.03,.54],[-22,40.5,35.7,2,1,.65],[-26,41,36,2,1.2,.78],
    [-29,42,37,2,.90,.85],[-31,42,37.5,2,1.16,.9],[-34,43,38,3,1,.95],
    [-36,43,38,3,.8,1],[-40,40,35,3,.55,1],[-55,37,32,3,.4,1],[-77,30,27,2,.5,1]
  ];
  const verts=[],normal=[],col=[],tex=[],ix=[],n=80;
  const tint=new T.Color(mode==='court'?0xeadcbc:jade?0x245953:0x466481);
  for(let j=0;j<rings.length;j++){
    let [z,r,h,dy,shade,uv]=rings[j];
    if(!jade&&!fp){z+=11;r*=1.19;h*=1.23}
    if(mode==='court'){z=z*.92+1;r*=1.05;h*=1.14}
    for(let i=0;i<=n;i++){
      const a=tau*i/n,c=Math.cos(a),s=Math.sin(a),t=i/n;
      const dr=(Math.sin(a*5+.098*z)+.6*Math.cos(8*a+.038*z))*(.24+.55*uv);
      const dz=1.45*Math.cos(2*a)+1.1*Math.sin(a+uv)+.75*Math.cos(4*a+3.3*uv);
      verts.push(.001*(c*(r+dr)),.001*(s*(h+dr)+dy),.001*(z+dz));
      const l=shade*(1+.09*c+.09*s);
      col.push(l*tint.r,l*tint.g,l*tint.b);tex.push(t,uv);
      if(j&&i){
        const b=j*(n+1)+i,lo=b-n-1;
        ix.push(lo-1,b-1,b,lo-1,b,lo);
      }
    }
  }
  const g=new T.BufferGeometry();
  for(const [name,d,a] of [['position',3,verts],['color',3,col],['uv',2,tex]])
    g.setAttribute(name,new T.Float32BufferAttribute(a,d));
  g.setIndex(ix);g.computeVertexNormals();
  const nl=g.attributes.normal,v=new T.Vector3(),w=new T.Vector3();
  for(let k=0;k<rings.length;k++){
    const i=k*(n+1);v.fromBufferAttribute(nl,i).add(w.fromBufferAttribute(nl,i+n)).normalize();
    nl.setXYZ(i,v.x,v.y,v.z);nl.setXYZ(i+n,v.x,v.y,v.z);
  }
  parts.set(mode,g);
  return g;
}
export function cuff(mode){
  if(mode==='rain')return;
  const m=new T.Mesh(profile(mode),fabric(mode==='p2'||mode==='court'));
  m.frustumCulled=false;return m;
}
