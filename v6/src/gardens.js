// Courtyards, mountain walks and the stone shore of the mirror lake.
import {inSpring} from './pond.js';
import {rng,noise2,T,V,box,M} from './kit.js';
const tau=Math.PI*2;
const local=(x,y,z,yaw,u,v)=>V(x+u*Math.cos(yaw)+v*Math.sin(yaw),y,z+v*Math.cos(yaw)-u*Math.sin(yaw));

export function gardens(b,api){
  const {asset,balustrade,terrace,moon,ringRy,lake}=api;
  const r=rng(201332),s=b.land.stone.bind(b.land),plants=b.grove;
  function cluster(x,y,z,sz,n,t=2){
    const a=r()*tau;
    for(let i=0;i<n;i++){
      const q=a+i*2.4,d=i?Math.sqrt(i/n)*sz:.1;
      const px=x+d*Math.cos(q),pz=z+d*Math.sin(q);
      const h=sz*(i?.15+r()*.26:.67);
      s(px,y-.06*h,pz,h*(.86+r()*.46),h*(.38+r()*.34),h*.86,q,i%3);
      plants.plant(px,y+.13*h,pz,h*(i?.81+r()*1.14:2.5),r()*tau,i,i?2:t);
    }
  }
  // Attached stone shoulders under the huabiao and the censers.
  for(const sx of [-1,1]){
    const c=sx*205;
    terrace(b,c,1257,170,80,-160,200,{course:50,step:4,gapB:200});
    b.cbox(c,22,1257,85,178,40);
    balustrade(b,[V(sx*125,200,1293),V(sx*286,200,1293),V(sx*286,200,1217)],{h:5.1,step:13});
    // Each side lamp now has an overhanging corbel bonded into the stair.
    for(const [z,y,l,h] of [[1000,200,850,230],[2050,-60,830,260]]){
      for(let i=1;i<8;i++){
        const t=i/8,cz=z-l*t,top=y+t*h;
        b.add(M.marble,box(37,3.2,19,24),T(sx*127,top-1.58,cz));
        b.add(M.relief,box(35,6.8,16,18),T(sx*125,top-6.5,cz));
        b.add(M.marble,box(31,2.7,19,18),T(sx*123,top-11.1,cz));
        b.add(M.marble,box(19,25,12,20),T(sx*121,top-22.3,cz,0,1,1,1,0,-sx*.49));
      }
    }
    // Sheltered beds behind carved coping, on the flanks of both courts.
    for(const [x0,y,z,L,n] of [[253,200,1115,162,4],[201,510,-112,137,3],[348,510,-411,197,4],[434,470,-373,351,7],[425,470,-21,116,3]]){
      const x=sx*x0;
      b.add(M.marble,box(35,3.1,L,35),T(x,y+1.56,z));
      b.add(M.relief,box(37,1.34,L+2,20),T(x,y+3.50,z));
      b.add(M.moss,box(31,1.14,L-5,19),T(x,y+4.1,z));
      for(let j=0;j<n;j++){
        const zz=z-L*.5+(j+.5)*L/n,hh=22+r()*25;
        plants.plant(x,y+4.1,zz,hh,sx*.64+r()*1.1,j,(j%4===1&&x0!==434)?1:0);
        cluster(x+sx*(r()-.5)*14,y+4.5,zz-6,9,5);
      }
    }
  }

  const road=(A,B,w,extras=false)=>{
    const d=B.clone().sub(A),len=d.length(),yaw=Math.atan2(d.x,d.z);
    const centre=A.clone().lerp(B,.5);
    b.add(M.pave,box(w,1.3,len,26),T(centre.x,centre.y-.46,centre.z,yaw));
    for(let j of [-1,1]){
      const k=local(centre.x,centre.y,centre.z,yaw,j*(w*.5+.69),0);
      b.add(M.marble,box(1.59,1.6,len,11),T(k.x,k.y-.3,k.z,yaw));
      const n=Math.ceil(len/48);
      for(let i=0;i<n;i++){
        const v=(i+.5)/n*len-len*.5;
        const p=local(centre.x,centre.y,centre.z,yaw,j*(w*.5+6.4),v);
        if(extras||i%2===0)asset(b,'lantern',T(p.x,p.y,p.z,yaw,extras?3.8:2.3),false);
        if(extras){
          let u=local(centre.x,centre.y,centre.z,yaw,j*(w*.5+20.5),v-3);
          cluster(u.x,p.y,u.z,10,5);
        }
      }
    }
  };
  const rot=ringRy+Math.PI,ref=(x,z)=>local(moon.x,moon.y+.21,moon.z,rot,x,z);
  road(ref(0,53),ref(0,298),49,true);
  road(ref(-178,8),ref(178,8),32);
  road(ref(-165,82),ref(165,82),18);
  for(let j of [-1,1]){
    road(ref(163*j,3),ref(163*j,83),17);
    for(let z=123;z<231;z+=53){
      const p=ref((74+10*r())*j,z);
      cluster(p.x,p.y,p.z,18+r()*13,9,r()<.55?1:0);
      const q=ref((133+22*r())*j,z-55);
      cluster(q.x,p.y,q.z,21,7);
    }
  }
  for(const [x,z,rad,h] of [[-900,-1900,161,780],[-1330,-1650,111,725],[-500,-2180,94,745]]){
    const aisle=(j,l)=>local(x,h+.21,z,-1.055,j,l);
    const k=rad>135?54:rad>98?42:30;
    if(rad>120)road(aisle(0,k),aisle(0,rad+6),19);
    if(rad>98)road(aisle(0,-k),aisle(0,-rad-3),19);
    else road(aisle(0,k),aisle(0,rad+3),19);
    for(let i=0;i<18;i++){
      const a=tau*i/18;
      if(Math.abs(Math.sin(a))<.27)continue;
      const pt=aisle(Math.sin(a)*rad*.71,Math.cos(a)*rad*.71);
      if(x===-1330&&inSpring(pt.x,pt.z,9))continue;
      cluster(pt.x,h,pt.z,rad*(.037+.03*r()),6);
    }
  }

  // Conceal the foot of the lake wall with an asymmetrical belt of ledges.
  // Leave the two gallery entrances and the route in from the east clear.
  const {x:lx,z:lz,y:ly}=lake;
  for(let i=0;i<156;i++){
    const a=tau*(i+.33*r())/156,c=Math.cos(a),sn=Math.sin(a);
    const ledge=noise2(2.73*c+11,3.32*sn+3);
    const width=37+ledge*61,reach=836+width*.45;
    const top=ly-46+ledge*34;
    const x=lx+reach*c,z=lz+reach*sn;
    s(x,top-86,z,width*.83,90,width*.81,-a,i%3);
    if(c>.65&&c<.88 || i%3===1)continue;
    const d=849+width*.38;
    const x2=lx+d*c,z2=lz+d*sn;
    cluster(x2,top-7,z2,14+26*ledge,6,i%9===1?1:0);
    if(ledge>.5)s(x2,top-88,z2,39+26*r(),93,43,-a,i%3);
  }
}
