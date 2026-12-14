// Soft bounce and reflected bands from the open west gallery. Work in
// the walk's own metric coordinates, including on instanced columns.
// The rhythm matches the posts every 8.94 units, centered at X=47.
import * as T from 'three';
export function varnish(m,floor=false){
 const base=m.onBeforeCompile;
 m.onBeforeCompile=function(shader,r){
   base.call(this,shader,r);
   shader.vertexShader='varying vec3 vHall,vIncident;\n'+shader.vertexShader.replace('#include <project_vertex>',`
      vHall=transformed;
      #ifdef USE_INSTANCING
        vHall=(instanceMatrix*vec4(vHall,1.)).xyz;
      #endif
      vIncident=vHall-(vec4(cameraPosition-modelMatrix[3].xyz,0.)*modelMatrix).xyz;
      #include <project_vertex>`);
   shader.fragmentShader='varying vec3 vHall,vIncident;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
     float bay=8.94;
     vec3 p=vHall;
     float ceiling=smoothstep(14.30,20.05,p.y);
     float inside=smoothstep(28.2,50.,p.x)*(1.-smoothstep(175.,204.,p.x));
     float deep=smoothstep(-114.,-104.2,p.z);
     // The low sun lights the floor through two rows of posts. At the
     // second row the lintel and rail cut off the sky. The transmission
     // is averaged across the penumbra of each moulding.
     float node=max(0.,p.z+113.24);
     float skew=p.x+node*.793-47.;
     float across=abs(fract(skew/bay+.5)-.5)*bay;
     float az=.083+.050*node;
     float pole=smoothstep(.756-az,.756+az,across);
     float farEdge=max(0.,p.z+118.96);
     float height=p.y+farEdge*.237;
     float lit=pole*smoothstep(11.66,12.98,height)*(1.-smoothstep(15.78,18.41,height));
     float shade=(.77-.291*deep-.314*ceiling)*mix(1.,.77,inside);
     vec3 honey=vec3(1.,.831,.604);
     vec3 diffuseWash=outgoingLight*vec3(1.,.829,.684)*shade;
     vec3 bounce=diffuseColor.rgb*(.056+lit*1.14)*honey;
     vec3 clean=diffuseWash+bounce;
     ${floor?`
       float gx=abs(fract((p.x-47.)/4.47+.5)-.5)*4.47;
       float gz=abs(fract((p.z+113.24)/2.068+.5)-.5)*2.068;
       float seams=min(gx,gz);
       float slabs=.365+.635*smoothstep(.0,.022+fwidth(seams),seams);
       float rim=.43+.57*smoothstep(0.,.20,across);
       vec3 R=normalize(vIncident+vec3(.0,.031*sin(p.x*3.)+.016*sin(10.*p.z),.006*cos(p.z*6.)))*vec3(1.,-1.,1.);
       vec3 H=normalize(vec3(.787,.355,-1.));
       float F=.032+.968*pow(clamp(1.-abs(R.y),0.,1.),5.);
       float sheen=.08+.92*pow(max(0.,dot(H,R)),8.);
       float backRay=clamp((-113.24-p.z)/min(-.02,R.z),0.,180.);
       vec3 hit=p+R*backRay;
       float fgrain=.12+min(.89,backRay*.092);
       float ph=abs(fract((hit.x-47.)/bay+.5)-.5)*bay;
       float reflectivity=smoothstep(.95-fgrain,.95+fgrain,ph)*(1.-smoothstep(16.,23.,hit.y));
       float aperture=smoothstep(-.016,.28,-R.z)*smoothstep(1.,8.,backRay);
       vec3 mirror=honey*(.11+sheen*1.26)*reflectivity*aperture;
       float smoothGrain=.68+.42*clamp(diffuseColor.r*4.,0.,1.);
       float edge=1.-.62*smoothstep(-106.8,-104.98,p.z);
       clean=clean*vec3(.71,.702,.69)+F*(.018*vec3(.68,.68,.72)+mirror*.438*smoothGrain);
       clean=(clean+vec3(.117,.071,.035)*(.16+.84*lit)*sheen)*slabs*edge*rim;
     `:``}
     outgoingLight=clean;
     #include <opaque_fragment>
   `)
 };
 m.customProgramCacheKey=()=>floor?'lingyun-parquet-v1':'lingyun-cypress-v1';
 return m;
}
export function shadeBays(){
 const group={};
 for(const [i,n] of ['red','col_dragon','caihua','dg_green','dg_blue','soffit','marble','gold','paper'].entries()){
   const floor=i===6;
   group[n]=new T.MeshStandardMaterial({
       color:[0x622b1e,0x54251c,0x75441c,0x365449,0x273e47,0x391a10,0x3e2c22,0xae8853,0xc6905e][i],
       roughness:floor?.44:.65,metalness:i===7?.54:0.,envMapIntensity:.58,vertexColors:true,
       emissive:i===8?0x7f4a1a:0
   });
   varnish(group[n])
 }
 return group;
}

