import * as T from 'three';
// A skeleton view for studying the movement under the costume. The lines
// follow deformed joint positions, not the rest armature.
export class BoneView{
 constructor(lab){
   this.d=lab;
   this.g=new T.Group();lab.scene.add(this.g);
   this.g.visible=false;
   this.links=[];
 }
 bind(){
   for(const old of [...this.g.children]){
     old.geometry.dispose();old.material.dispose();this.g.remove(old);
   }
   const bones=this.d.hero.bones;
   const members=new Set(Object.values(bones)),b=[],colors=[];
   const fabric=new T.Color(0xffb841),main=new T.Color(0xa1fff3),ps=new T.Color(0xffffff);
   const cloth=n=>/^(hem|hair|sleeve|beard|stream|ribbon|cape|plume)_/.test(n);
   for (const o of members){
     if(!members.has(o.parent)||o.name==='pelvis'||o.name.includes('twist'))continue;
     const c=cloth(o.name)?fabric:main;
     b.push(o.parent,o);colors.push(...c.toArray(),...c.toArray());
   }
   const geo=new T.BufferGeometry();
   geo.setAttribute('position',new T.Float32BufferAttribute(new Float32Array(b.length*3),3).setUsage(T.DynamicDrawUsage));
   geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
   const options={vertexColors:true,transparent:true,opacity:.92,depthWrite:false,depthTest:false,toneMapped:false};
   const line=new T.LineSegments(geo,new T.LineBasicMaterial(options));
   const dots=new T.Points(geo,new T.PointsMaterial({...options,size:3.75,sizeAttenuation:false}));
   line.renderOrder=990;dots.renderOrder=991;line.frustumCulled=dots.frustumCulled=false;this.g.add(line,dots);
   this.links=b;this.pos=geo.attributes.position;
 }
 update(){
   if(!this.g.visible)return;
   this.links.forEach((b,i)=>{const m=b.matrixWorld.elements;this.pos.setXYZ(i,m[12],m[13],m[14]);});
   this.pos.needsUpdate=true;
 }
}
