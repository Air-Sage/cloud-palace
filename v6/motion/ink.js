// A static moonlit backdrop. Drawn once at stage resolution. The avatar,
// contact shadow, silk and all joints above it are rendered by WebGL.
export const SONG='"Songti SC","STSong","Noto Serif SC","Source Han Serif SC",serif';
export const brush='"Kaiti SC","STKaiti","KaiTi","Songti SC",serif';
export function rng(seed) {
  return ()=>{seed=Math.imul(seed,1664525)+1013904223|0;return (seed>>>0)/4294967296};
}
export function scenery(ctx,w,h,{cx=.435,cy=.372,r=.249,shade=true}={}) {
 const c=ctx,M=Math,pi=M.PI,rand=rng(77324);
 cx=M.max(.05,M.min(.9,cx));
 const disk=M.min(h*r,w*.352),x0=w*cx,y0=h*cy,U=h/920;
 function path(d,col,width=1){
   c.fillStyle=col;c.strokeStyle=col;c.lineWidth=width;const p=new Path2D(d);c.stroke(p);
 }
 function fill(color){c.fillStyle=color;c.fillRect(0,0,w,h);}
 function dot(x,y,r,col){c.beginPath();c.arc(x,y,r,0,2*pi);c.fillStyle=col;c.fill();}
 function linear(y,Y,stops){
   const g=c.createLinearGradient(0,y,0,Y);for(const [t,col]of stops)g.addColorStop(t,col);return g;
 }
 function halo(x,y,r,color){
    const a=c.createRadialGradient(x,y,0,x,y,r);
    a.addColorStop(0,color);a.addColorStop(1,'#b6d4c400');fill(a);
 }
 c.save();
 fill(linear(0,h,[[0,'#091d24'],[.32,'#17363e'],[.61,'#44625f'],[.77,'#27474b'],[1,'#0c2228']]));
 halo(x0,y0,disk*2.03,'#aad8c980');
 for(let i=0;i<640;i++){
   dot(w*rand(),h*(.04+.61*rand()),U*(.12+.9*rand()),'rgba(243,222,172,'+(.044+rand()*.39)+')');
 }
 const moon=linear(y0-disk,y0+disk,[[0,'#f0d9a991'],[.52,'#f1dfbd4d'],[1,'#efd4a306']]);
 dot(x0,y0,disk,moon);
 c.save();c.beginPath();c.arc(x0,y0,disk,0,2*pi);c.clip();
 for(let i=0;i<86;i++){
   const x=x0+(2*rand()-1)*disk,y=y0+(2*rand()-1)*disk;
   const R=disk*(.04+.24*rand());
   const grad=c.createRadialGradient(x,y,0,x,y,R);
   grad.addColorStop(0,i%2?'#193e4408':'#ead19f0d');grad.addColorStop(1,'#a1b9a100');
   dot(x,y,R,grad);
 }
 c.restore();
 const line=linear(y0-disk,y0+disk,[[0,'#fcd598c8'],[.7,'#edcc915c'],[1,'#f6d29808']]);
 for(const r of [disk,disk+U*9]){
    c.beginPath();c.arc(x0,y0,r,0,2*pi);c.lineWidth=U*(r===disk?.94:.55);c.strokeStyle=line;c.stroke();
 }
 // The ridges descend into layers of aerial perspective. Gold thread
 // picks out only the sun-facing edges of a few distant peaks.
 for (let j=0;j<6;j++){
   const b=h*(.588+.058*j),stroke=['#d3c4934a','#dfc69839','#cbb38738','#d3d9ba22','#e3c99629','#bbaa821d'][j];
   const col=['#416668','#36595c','#2d5156','#21454a','#17383f','#0d2931'][j];
   const l=13+j*2,phase=rand()*2*pi,peaks=[];
   for(let i=-6;i<l+6;i++){
     const x=(i+.62*rand())/l;
     const lift=(.20+.80*M.min(1,M.abs(x-cx)*3.36))*(.028+.23*rand());
     peaks.push([x,.021+.035*rand(),lift]);
   }
   const range=[];
   let v=0;
   for(let x=0;x<=w+2;x+=1.35){
      let k=0;
      for(const [a,p,s]of peaks)k=M.max(k,s*M.exp(-M.pow(M.abs((x/w-a)/p),1.28)));
      v=.75*v+(rand()-.5)*.004;
      const y=b-h*(k+v+.0037*M.sin(phase+x/(9*U))+.0019*M.cos(x/(4*U)));
      range.push([x,y]);
   }
   c.beginPath();for (const [x,y] of range)c.lineTo(x,y);c.lineTo(w,h);c.lineTo(0,h);c.closePath();
   c.fillStyle=linear(b-h*.17,b+h*.06,[[0,col],[.69,col+'e2'],[1,col+'68']]);c.fill();
   c.lineWidth=.93*U;c.strokeStyle=stroke;
   c.beginPath();
   for (let n=1;n<range.length;n++){
     const [x,y]=range[n];if(y<range[n-1][1])c.lineTo(x,y);else c.moveTo(x,y);
   }
   c.stroke();
   c.save();c.scale(1,.045);for(let m=0;m<4;m++)halo(w*rand(),(b-h*rand()*.09)/.045,w*.29,'#c8dace26');c.restore();
 }
 c.save();
 c.translate(x0,h*.77);c.scale(U,U*.27);
 for(let k=0;k<22;k++){
   const T=k*1.77;
   c.beginPath();c.ellipse(M.sin(T)*132,44*M.cos(T),M.pow(k+1,1.4)*10,17+k*5,0,0,pi*2);
   c.strokeStyle='rgba(247,225,178,'+(.15*rand())+')';c.lineWidth=1.34;c.stroke();
 }
 c.restore();
 // Filament clouds. Several closely offset brush strokes, with one or two
 // tight turns; no repeated stock image on either side of the stage.
 function vapour(x,y,s,dir){
   c.save();c.translate(x,y);c.scale(dir*s*U,s*U);
   for(let j=0;j<4;j++){
     c.save();c.translate(-j*j*1.1,2.6*j);c.scale(1+j*.002,1-j*.062);
     path('M-328 34 C-202 42 -162 23 -125 9 Q-72 -12 -18 7 C8 17 40 18 46 1 C53 -15 31 -23 24 -11 C17 0 35 6 36 -5 M54 -1 C63 4 73 10 96 11 C125 13 146 10 196 2',j?'#f1c78320':'#edcc8355',j?.58:.89);
     path('M-96 8 C-30 -9 -6 51 84 29 C120 21 146 21 179 21 M-236 -2 C-185 6 -192 22 -78 -4 C-40 -13 -24 -15 -8 -35 C22 -76 95 -40 68 -16 C44 3 28 -28 49 -28',j?'#f1c7831c':'#edcc8340',.67);
     c.restore();
   }c.restore();
 }
 vapour(x0-disk*1.06,y0+disk*.36,.78,1);
 vapour(x0+disk*1.12,y0+disk*.87,.61,-1);
 for(let k=0;k<62;k++){
    const x=x0+(rand()-.5)*w*.71,y=(rand()*.65+.17)*h;
    dot(x,y,(rand()*.85+.6)*U,'rgba(249,205,127,'+(.23+rand()*.54)+')');
 }
 if(shade){
    const g=c.createLinearGradient(0,0,w,0);
    for(const [t,col] of [[0,'#031519dd'],[cx*.67,'#05171f04'],[cx+.085,'#06192200'],[1,'#05141aee']])g.addColorStop(t,col);
    fill(g);
 }
 fill(linear(0,h,[[0,'#02101571'],[.2,'#0a1f2200'],[.60,'#05111c00'],[.91,'#05181fb8'],[1,'#04151ae7']]));
 c.restore();
}
