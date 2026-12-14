// The far lip of the barrel vault is a second visible silhouette.
// Build the intrados as a long open tube; a stone texture on a plane
// could not preserve its parallax in the two simultaneous camera paths.
import * as T from 'three';
import {AM} from './assets.js';
const {sin,cos,PI,abs}=Math;
const V=T.Vector3;
const hue=(a,b)=>new T.Color(a).multiplyScalar(b);
const stoneFaces=(arch)=>{
 const mat=new T.MeshStandardMaterial({color:0xffffff,roughness:.91,side:T.DoubleSide,vertexColors:true,
   map:AM.rock.map,normalMap:AM.rock.normalMap,normalScale:new T.Vector2(.32,.32)});
 mat.onBeforeCompile=s=>{
   s.vertexShader='varying vec3 vBlock;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vBlock=position;');
   s.fragmentShader='varying vec3 vBlock;\n'+s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      // A waterline, the joints of the coursed masonry and mineral
      // streaks on both elevations. All are in bridge coordinates.
      vec3 B=vBlock;vec2 strip=vec2(B.z+.182*B.x,.126*B.y);
      vec2 n=texture2D(map,strip*.046).rg;
      vec2 n2=texture2D(map,strip*.128+vec2(.64,.33)).bg;
      float iron=clamp((.63-n2.g)*.61+(.52-n.x),0.,.6);
      float mos=smoothstep(.22,.44,iron)*(1.-smoothstep(16.,39.,B.y));
      float moss=mos*(.48+iron);
      vec3 c=diffuseColor.rgb+.89*diffuseColor.rgb*(vec3(1.)-diffuseColor.rgb);
      c=mix(c,c*vec3(.44,.62,.32),moss);
      diffuseColor.rgb=c*(1.23-.36*iron)*mix(vec3(.712,.789,.778),vec3(1.),smoothstep(-1.,21.,B.y));
      ${!arch?`
        vec2 r=vec2(B.z+.13*(n2.x-.4),B.y+.049*(n.y-.4));r/=vec2(4.3,1.39);r.x+=.44*mod(floor(r.y),2.);
        vec2 g=abs(fract(r)-.5),fw=max(fwidth(r),vec2(.00001));
        vec2 mo=smoothstep(vec2(.491,.478)-fw*.5,vec2(.497,.497)+fw*.5,g);
        float grout=max(mo.x,mo.y)*(1.-smoothstep(.004,.38,fw.y));
        float s=sin(dot(floor(r),vec2(.913,387.543)))*.12;
        diffuseColor.rgb*=1.+s-.42*grout;`:""}
    `);
 };
 mat.customProgramCacheKey=()=>'vault-'+arch;
 return mat;
}
function masonry(){
 const p=[],uv=[],c=[],indices=[];
 function quad(fn,n,m,color,tw=1,th=1){
   for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
      const u=i/n,v=j/m,pt=fn(u,v);
      const ink=typeof color==='function'?color(u,v):color;
      p.push(...pt);uv.push(u*tw,v*th);c.push(ink.r,ink.g,ink.b);
      if(i*j){let a=p.length/3-1;indices.push(a-n-2,a-n-1,a-1,a-1,a-n-1,a)}
   }
 }
 return {quad,end(group,arch){
    const g=new T.BufferGeometry();
    g.setIndex(indices);g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('color',new T.Float32BufferAttribute(c,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.computeVertexNormals();
    const o=new T.Mesh(g,stoneFaces(arch));o.castShadow=o.receiveShadow=true;group.add(o)
 }}
}
export function crossing(group,b){
 const body=masonry(),frame=masonry();
 const ink=new T.Color(0x999384),sand=new T.Color(0xaaa590),marble=new T.Color(0xd9d2ba);
 const chars=new T.MeshStandardMaterial({color:0xb5a888,roughness:.67});
 const parapet=new T.MeshStandardMaterial({color:0x838379,roughness:.81});
 const pale=new T.MeshStandardMaterial({color:0xa0998b});
 for(const [j,X] of [309.6,380.5].entries()){
   const Z=-105.87,R=j?22.7:26.03,C=j?1.26:3.05,L=j?25.12:23.45;
   const deck=d=>(j?37.:36.34)-5.28*(1.-cos(.027*d));
   const span=76;
   const top=d=>deck(d)-.21;
   const az=i=>PI*(i-.5);
   const rib=(a,r,x)=>[x,C+cos(a)*r,Z+sin(a)*r];
   const color=(x)=>hue(ink,.81+.12*sin(x*838.3));
   // Offset the far reveal of the arch and darken the centre of the vault.
   frame.quad((u,v)=>rib(az(u),R+.03*sin(PI*v),X+L*v),152,26,(u,v)=>
       hue(0x84807c,(.46+.53*Math.pow(2*v-1,4))*(.97+.08*cos(44*u*PI))),9.,3.);
   for(const s of [-1,1]){
     frame.quad((u,v)=>[X+u*L,C-74*v,Z+s*R],6,8,hue(0x74716d,.5),4,6);
     body.quad((u,v)=>[X+u*L,deck(2*span*v-span)-.46,Z+span*(v*2-1)],4,40,ink,3,16);
     const edge=X+(s===1?L:0);
     for(const a of [-1,1]){
       body.quad((u,v)=>{
          const phi=u*PI*.5,d=a*R*sin(phi),under=C+cos(phi)*R;
          return [edge,under+(top(d)-under)*v,Z+d]
       },78,10,sand,4.,1.8);
       body.quad((u,v)=>{
          const d=a*(R+u*(span-R));
          return [edge,C+(top(d)-C)*v,Z+d]
       },23,18,sand,6,4);
       body.quad((u,v)=>[edge,C-74*v,Z+a*(R+u*(span-R))],20,12,ink,7,8)
     }
     // Chamfered edges of the cut voussoirs follow real radial seams.
     const ashlarCount=49;
     for(let i=0;i<ashlarCount;i++){
        const h=i===(ashlarCount-1)*.5;
        const line=(u,r,x)=>rib(az((i+.015+.97*u)/ashlarCount),R+r,edge+s*x);
        const col=hue(0xf7f5de,.85+.103*sin(i*10.41));
        const profile=[[.0,-.018],[.0,.48],[.17,.67],[.53,.69],[.69,.51],[.76,.32],[3.35+(h?.87:0),.33],[3.48+(h?.87:0),.14],[3.60+(h?.87:0),-.017]];
        for(let l=1;l<profile.length;l++){
          const [r,x]=profile[l-1],[r1,x1]=profile[l];
          frame.quad((u,v)=>line(u,r+v*(r1-r),x+v*(x1-x)),2,1,l===3?marble:col,.21,Math.max(.026,(r1-r)*.18))
        }
     }

     // Curved parapet capped by paired rails, on square and octagonal posts.
     const axis=[[-.842,1.11],[-.28,1.18],[-.19,.78],[.19,.78],[.30,1.01],[.5,1.0],[.55,-.61]];
     for(let a=1;a<axis.length;a++){
       const [y0,x0]=axis[a-1],[y1,x1]=axis[a];
       frame.quad((u,v)=>{const d=(2*u-1)*span;
         return [edge+s*(x0+v*(x1-x0)),deck(d)+y0+v*(y1-y0),Z+d]},98,1,a===4?sand:marble,15,.17)
     }
     for(let k=-17;k<=17;k++){
       const d=k*4.4,cap=deck(d)+.38;
       if(!j&&s<0&&Math.abs(d)<7.7)continue;
       const x=edge-s*.47;
       const tall=k%4===0;
       b.box(parapet,x,cap+.482,Z+d,.91,.97,.91);
       b.post(pale,x,cap+1.54,Z+d,.346,2.25);
       b.box(chars,x,cap+2.68,Z+d,.892,.266,.892);
       b.post(pale,x,cap+2.93,Z+d,.422,.39,.331);
       b.cast(new T.SphereGeometry(tall?.43:.29,10,7),chars,new T.Matrix4().makeTranslation(x,cap+3.18,Z+d));
       if(k===17||!j&&s<0&&k===-2)continue;
       for(const [y,r]of [[1.12,.238],[2.11,.182]]){
          const A=new V(x,cap+y,Z+d),B=new V(x,deck(d+4.4)+.38+y,Z+d+4.4);
          const u=B.clone().sub(A).normalize(),t=A.clone().lerp(B,.5);
          b.cast(new T.CylinderGeometry(r,r,A.distanceTo(B),10,1,true),parapet,
              new T.Matrix4().compose(t,new T.Quaternion().setFromUnitVectors(new V(0,1,0),u),new V(1,1,1)))
       }
     }
   }
   for(const side of [-1,1]){
     // The flanks taper past the spring and carry windswept cypresses.
     for(let k=0;k<6;k++){
       const d=k*9.73,al=cos(k*4.08);
       const x=X-5.5+10.3*sin(k*5.21),z=Z+side*(R+16+d);
       const H=8.6+d*.43+6.63*al;
       b.set(k%2?'rock_peak2':'rock_crag',new T.Matrix4().compose(new V(x,H-146,z),new T.Quaternion().setFromAxisAngle(new V(0,1,0),k*3.37),new V(12.2+al*3.3,146,11.9)),1);
       for(let c=0;c<5;c++){
         const h=H+1.87*sin(4*c+side)+2.88;
         const k0=.576+.34*cos(4.*c+k);
         b.set('pine'+((c+k)%3),new T.Matrix4().compose(new V(x+3.22*sin(c*1.4),h-4,z+4.81*cos(.59+1.7*c)),new T.Quaternion().setFromAxisAngle(new V(0,1,0),4.3*c+k),new V(k0,k0,k0)),1)
       }
     }
   }
 }
 body.end(group,false);frame.end(group,true)
}

