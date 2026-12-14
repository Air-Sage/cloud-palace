// Baked solid angle for the two sets of fingers. Select four surrounding
// samples on the CPU, then tween the active two in the vertex shader.
// Store each Palm's own attribute so the other encounters keep their poses.
import * as T from 'three';
export async function lightPalms(actors){
 const raw=new URLSearchParams(location.search).has('unpadded');
 const read=async ext=>{
   const response=await fetch('./mocap/lingyun.'+ext,{cache:'no-store'});
   if(!response.ok)throw Error('Missing '+ext+' contact cache');
   return response.arrayBuffer()
 };
 const [data,pads]=await Promise.all([read('ao'),raw?null:read('press')]);
 const header=new Uint16Array(data,0,3),[n0,n1,num]=header;
 if(num>120||n0<64||n1<64)throw Error('invalid skin map');
 const ts=new Uint16Array(data,6,num);
 const nmark=pads?new Uint16Array(pads,0,1)[0]:0;
 const frames=pads?new Uint16Array(pads,2,nmark):[];
 const field=pads?new Uint8Array(pads,2+nmark*2):null;
 const stride=(n0+n1)*2;
 if(pads&&field.length!==stride*nmark)throw Error('invalid grip field');
 let byte=6+num*2;
 const sets=actors.map(({kit},k)=>{
   const n=header[k],base=new Int16Array(data,byte,n*3);
   byte+=n*6;
   const light=new Uint8Array(data,byte,n*num);
   byte+=n*num;
   const geo=kit.o.geometry=kit.o.geometry.clone(),p=geo.attributes.position;
   const lookup=new Uint32Array(p.count);
   const grid=new Map();
   const key=(x,y,z)=>((x+600)*1200+y+600)*1200+z+600;
   for(let j=0;j<n;j++){
      const k=key(Math.round(base[3*j]/50),Math.round(base[3*j+1]/50),Math.round(base[3*j+2]/50));
      if(!grid.has(k))grid.set(k,[]);
      grid.get(k).push(j)
   }
   for(let i=0;i<p.count;i++){
      const x=1e5*p.getX(i),y=1e5*p.getY(i),z=1e5*p.getZ(i);
      let id=Math.min(i,n-1);
      function score(j){return (x-base[3*j])**2+(y-base[3*j+1])**2+(z-base[3*j+2])**2}
      let best=score(id);
      if(best>3)for(let u=-1;u<=1;u++)for(let v=-1;v<=1;v++)for(let w=-1;w<=1;w++){
         const ids=grid.get(key(Math.round(x/50)+u,Math.round(y/50)+v,Math.round(z/50)+w));
         if(ids)for(const j of ids){const e=score(j);if(e<best){id=j;best=e}}
      }
      if(best>1521)throw Error('palmar bind drift');
      lookup[i]=id*num
   }
   const attr=new T.Uint8BufferAttribute(new Uint8Array(4*p.count),4,true);
   geo.setAttribute('_occlusion',attr);
   let apply=()=>{};
   if(field){
     const out=new T.Uint8BufferAttribute(new Uint8Array(p.count),1,true);
     geo.setAttribute('yieldTone',out);
     const base=p.array.slice(),normal=geo.attributes.normal;
     const motion=new Float32Array(p.count*3),sample=new Uint32Array(p.count);
     for(let i=0;i<p.count;i++){
        sample[i]=(lookup[i]/num+(k?n0:0))*2;
        for(let l=0;l<3;l++)motion[i*3+l]=.00059*normal.getComponent(i,l)/255;
     }
     p.setUsage(T.DynamicDrawUsage);out.setUsage(T.DynamicDrawUsage);
     let at=-1;
     apply=(index,mix)=>{
        if(at===index+mix)return;
        at=index+mix;
        const begin=index*stride;
        for(let u=0;u<sample.length;u++){
           const j=sample[u]+begin,v=field[j]*(1.-mix)+mix*field[j+stride],ix=3*u;
           p.array[ix]=base[ix]+motion[ix]*v;
           p.array[ix+1]=base[ix+1]+motion[ix+1]*v;
           p.array[ix+2]=base[ix+2]+motion[ix+2]*v;
           out.array[u]=Math.round(field[j+1]*(1.-mix)+mix*field[j+stride+1])
        }
        p.needsUpdate=out.needsUpdate=true;
     };
     nacre(kit.o.material,k);
   }
   return {attr,light,lookup,o:kit.o,apply}
 });
 let prev=-1;
 return f=>{
   let k=0,h=0;
   while(h<nmark-2&&frames[h+1]<=f)++h;
   if(field)for(const part of sets)part.apply(h,T.MathUtils.clamp((f-frames[h])/(frames[h+1]-frames[h]),0,1));
   while(k<num-2&&f>=ts[k+1])++k;
   const offset=k-k%3;
   if(prev!==offset){
     for(const {attr,lookup,light} of sets){
      for(let i=0;i<attr.count;i++){
         const base=lookup[i]+offset;
         for(let j=0;j<4;j++)attr.array[4*i+j]=light[base+Math.min(num-offset-1,j)];
      }
      attr.needsUpdate=true;
     }
     prev=offset;
   }
   const d=T.MathUtils.clamp((f-ts[k])/(ts[k+1]-ts[k]),0,1);
   for(const {o} of sets){
     const t=o.weights.value.set(0,0,0,0);
     t.setComponent(k-offset,1-d);t.setComponent(k-offset+1,d)
   }
 }
}

// A shallow pressure ring is accompanied by a warmer transition and
// mild blanching at the centre. The nails and knuckle creases stay dry.
function nacre(m,receiver){
 const hook=m.onBeforeCompile;
 if(receiver)m.color.setRGB(1.149,1.156,1.168);
 else m.color.setRGB(1.016,.992,.966);
 m.onBeforeCompile=(s,p)=>{
   hook(s,p);
   s.vertexShader='attribute float yieldTone; varying float vLoad;\n'+s.vertexShader
     .replace('vAnatomy=position','vLoad=yieldTone;vAnatomy=position');
   // Bind coordinates in mm. Cedar uses the opposite thumb axis.
   // Use one program for both hands, including close-ups from below.
   s.uniforms.uPalm={value:receiver?-1.:1.133};
   s.fragmentShader='uniform float uPalm;varying float vLoad;\n'+s.fragmentShader
     .replace('float press=vSkinGrip.y*uTouch;', 'float press=vSkinGrip.y*uTouch*.64;')
     .replace('diffuseColor.rgb*=1.-(.15+', 'diffuseColor.rgb*=1.-(.11+')
     .replace('vec2 nailXY=',`
        vec3 palmPoint=vAnatomy*vec3(uPalm,abs(uPalm),abs(uPalm));
        float pu=palmPoint.x,pv=palmPoint.z;
        float pad=smoothstep(.51,.946,vHues.x)*nailFade;
        float palmSkin=pad*smoothstep(3.,17.,pv)*(1.-smoothstep(92.,107.,pv));
        // Thenar eminence and two transverse folds, not an albedo stamp.
        float foldJitter=.26*sin(.37*pu+.44*pv)+.22*sin(.661*pv-.184*pu);
        float xx=pu+foldJitter;
        float yy=pv+foldJitter;
        float arc=xx+3.1-.0067*(yy-18.)*(yy-18.)-.94*sin(.09*yy);
        float acrossPalm=yy-64.-.40*xx-.0033*xx*xx+1.36*sin(xx*.091);
        float roots=yy-86.-.25*xx+.0056*xx*xx+.8*sin(xx*.19);
        float fadeD=1.-smoothstep(.52,2.1,length(fwidth(palmPoint)));
        float aTex=smoothstep(7.,31.,pv)*(1.-smoothstep(65.,87.,pv));
        float bTex=smoothstep(-32.,-13.,pu)*(1.-smoothstep(17.,33.,pu));
        float cTex=1.-smoothstep(6.,27.,pu);
        float creases=(aTex*exp2(-.63*arc*arc)
                     +bTex*exp2(-.98*acrossPalm*acrossPalm)
                     +cTex*exp2(-.83*roots*roots))*palmSkin;
        float flowLine=smoothstep(15.,40.,pu)*(1.-smoothstep(38.,73.,pu));
        float thenar=exp2(-.0032*(pv-44.)*(pv-44.)-.00175*(pu-17.)*(pu-17.));
        float valley=exp2(-.0008*(pv-62.)*(pv-62.)-.00169*(pu+4.)*(pu+4.));
        float underpad=palmSkin*thenar;
        float reddish=pad*(.3+.68*smoothstep(56.,101.,pv)+.50*flowLine);
        diffuseColor.rgb*=vec3(1.)+vec3(.083,-.092,-.054)*reddish
          +vec3(.103,-.017,-.033)*underpad-vec3(.096,.18,.146)*palmSkin*valley
          -vec3(.078,.136,.117)*min(1.,creases)*(.39+.61*fadeD);
        vec2 nailXY=`)
     .replace('float hSkin=','float hSkin=-.203*creases*fadeD+.86*underpad-.68*palmSkin*valley+')
     .replace('#include <opaque_fragment>',`
        float bl=smoothstep(.42,.918,vLoad);
        float redEdge=smoothstep(.055,.42,vLoad)*(1.-bl);
        float refraction=1.-smoothstep(.10,.74,hollow);
        vec3 n=normalize(normal);
        vec3 V0=normalize(vViewPosition);
        float velv=max(dot(n,normalize(vec3(.91,.63,-.22))),0.);
        vec3 repl=vec3(.144,.057,.03)*(.49*max(0.,-n.y)+velv)*edge;
        float lift=smoothstep(-.34,.89,dot(n,normalize(vec3(.299,.75,.48))));
        outgoingLight*=1.-.135*(1.-lift);
        outgoingLight+=repl*refraction+.072*diffuseColor.rgb*lift;
        outgoingLight*=vec3(1.)+nailFade*(bl*vec3(.158,.237,.197)+redEdge*vec3(.072,-.062,-.121));
        outgoingLight+=vec3(.027,.011,.008)*max(0.,dot(n,V0))*smoothstep(.38,.98,vLoad);
        #include <opaque_fragment>`);
 };
 m.customProgramCacheKey=()=>'take-nacre-8';
 m.needsUpdate=true;
}
