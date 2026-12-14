// The exported PNG uses the exact camera, rig and lighting in the viewer.
// Only the headroom/zoom reset for a sheet, where every frame must fit.
const wait=()=>new Promise(r=>setTimeout(r,0));
const toPNG=c=>new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(Error('PNG')),'image/png'));
const encoder=new TextEncoder();
const table=Uint32Array.from({length:256},(_,x)=>{
 for(let i=0;i<8;i++)x=(x>>>1)^((x&1)?0xedb88320:0);return x>>>0;
});
// Uncompressed ZIP. PNGs are already compressed. This small archive has two
// known names, a manifest and its transparent sheet. No outside libraries.
export function spriteZip(files){
 const local=[],central=[];let offset=0,sz=0;
 const head=n=>new DataView(new ArrayBuffer(n));
 const now=new Date(),date=(now.getFullYear()-1980)<<9|(now.getMonth()+1)<<5|now.getDate();
 const time=now.getHours()<<11|now.getMinutes()<<5|now.getSeconds()>>1;
 for(const [name,bytes]of files){
    let h=0xffffffff;
    for(const x of bytes)h=(h>>>8)^table[(h^x)&255];
    const text=encoder.encode(name),a=head(30),b=head(46);
    a.setUint32(0,0x04034b50,true);a.setUint16(4,20,true);a.setUint16(6,2048,true);
    a.setUint16(10,time,true);a.setUint16(12,date,true);a.setUint32(14,h^0xffffffff,true);
    a.setUint32(18,bytes.length,true);a.setUint32(22,bytes.length,true);a.setUint16(26,text.length,true);
    b.setUint32(0,0x02014b50,true);b.setUint16(4,20,true);
    new Uint8Array(b.buffer).set(new Uint8Array(a.buffer,4),6);b.setUint32(42,offset,true);
    local.push(a,text,bytes);central.push(b,text);
    offset+=30+text.length+bytes.length;sz+=46+text.length;
 }
 const e=head(22);e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);
 e.setUint32(12,sz,true);e.setUint32(16,offset,true);
 return new Blob([...local,...central,e],{type:'application/zip'});
}
function drawTile(ctx,pic,x,y,w,h,j,hz,padding){
 ctx.drawImage(pic,x,y,w,h);
 const rgba=ctx.getImageData(x,y,w,h).data;
 let x0=w,x1=0,y0=h,y1=0;
 for(let k=3;k<rgba.length;k+=4)if(rgba[k]>24){
    const i=k>>2,dx=i%w,dy=Math.floor(i/w);
    if(dx<x0)x0=dx;if(dx>x1)x1=dx;if(dy<y0)y0=dy;if(dy>y1)y1=dy;
 }
 const edges=[x0,y0,w-1-x1,h-1-y1];
 edges.forEach((k,i)=>padding[i]=Math.min(k,padding[i]));
 if(x1<=x0||y1<=y0)throw Error('empty frame '+j);
 return {x,y,ms:Math.round(j*1000/hz),box:[x0,y0,x1-x0+1,y1-y0+1]};
}
export async function atlas(d,take,{az=d.az,el=d.el,fps=20,report=null,signal=null}={}){
 const w=304,h=336,columns=13,frames=Math.round(take.duration*fps),rows=Math.ceil(frames/columns);
 const out=document.createElement('canvas');out.width=w*columns;out.height=h*rows;
 const a=out.getContext('2d',{alpha:true,willReadFrequently:true});
 if(!a)throw Error('memory');
 a.imageSmoothingEnabled=true;a.imageSmoothingQuality='high';
 d.mode='full';d.shadow.visible=false;d.headroom=0;d.offset=0;d.az=az;d.el=el;
 d.resize(w,h,2);
 try{
    // Check alpha on every pose. If a rotated sleeve reaches the edge,
    // reduce the lens once for the WHOLE take, never frame by frame.
    for(let z=take.id==='glide'?.855:1;z>.45;z-=.045){
      d.zoom=z;a.clearRect(0,0,out.width,out.height);
      const padding=[w,h,w,h],keys=[];
      for(let j=0;j<frames;j++){
        if(signal?.aborted)throw new DOMException('cancelled','AbortError');
        take.show(j/fps);d.draw();
        keys.push(drawTile(a,d.renderer.domElement,j%columns*w,Math.floor(j/columns)*h,w,h,j,fps,padding));
        if(Math.min(...padding)<=6)break;
        if(report&&(j%5===0||j+1===frames)){
           report(j+1,frames);await wait();
        }
      }
      if(Math.min(...padding)<=6)continue;
      const action={id:take.id,name:d.detail[1],frames,columns,rows,fps,cell:[w,h],padding,azimuth:az,elevation:el,zoom:z,keys};
      return {action,png:await toPNG(out)};
    }
    throw Error('framing');
 }finally{out.width=out.height=1}
}
export async function downloadSheet(d,take,options){
 const {action,png}=await atlas(d,take,options);
 const name=d.fig.spec.name;
 const filename=name+'-'+action.name;
 action.file=filename+'.png';
 const meta={name,origin:'top-left',order:'row-major',color:'sRGB',alpha:'straight',repeat:true,actions:[action]};
 const blob=spriteZip([[action.file,new Uint8Array(await png.arrayBuffer())],['atlas.json',encoder.encode(JSON.stringify(meta,null,1))]]);
 return {blob,filename:filename+'.zip',label:'精灵图与帧坐标 · '+action.frames+' 帧'};
}
export async function still(d,take,t){
 const canvas=d.renderer.domElement;
 const max=Math.max(canvas.width,canvas.height);
 const k=Math.min(1.68,2560/max);
 d.resize(Math.round(canvas.width*k),Math.round(canvas.height*k),1);
 d.shadow.visible=false;
 d.draw();
 const blob=await toPNG(canvas);
 const filename=[d.fig.spec.name,d.detail[1],Math.round(t*1000)+'ms'].join('-')+'.png';
 return {blob,filename,label:'透明单帧 · '+canvas.width+' × '+canvas.height};
}

