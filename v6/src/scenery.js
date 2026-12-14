// Visibility for the static, instanced part of the palace. A column, its gilding and
// its paint always use the same placement and LOD. Test the whole object once and
// share one compact instance buffer across the materials of each level.
import * as THREE from 'three';

import {Solids} from './visibility.js';
class Batch {
  constructor(name, asset, reflected, overrides) {
    this.name = name;
    this.asset = asset;
    this.reflected = reflected;
    this.overrides = overrides;
    this.placements = [];
    this.bounds = new THREE.Box3();
    for (const p of asset.parts) {
      if (!p.geo.boundingBox) p.geo.computeBoundingBox();
      this.bounds.union(p.geo.boundingBox);
    }
  }
  add(matrix) {
    // Box3.applyMatrix4 is conservative even for the sheared columns on stairways.
    matrix = matrix.clone().multiply(this.asset.basis);
    const box = this.bounds.clone().applyMatrix4(matrix);
    this.placements.push({matrix, box, sphere:box.getBoundingSphere(new THREE.Sphere()), lod:[-1,-1,-1]});
  }
  build(parent) {
    const n = this.placements.length;
    this.levels = [this.asset.parts, ...(this.asset.lods || [])].map((parts,lod) => {
      const group = new THREE.Group();
      group.name = this.name + '/' + lod;
      group.matrixAutoUpdate = false;
      const buffer = new THREE.InstancedBufferAttribute(new Float32Array(n*16), 16);
      buffer.setUsage(THREE.DynamicDrawUsage);
      for (const {geo, name, mat} of parts) {
        const mesh = new THREE.InstancedMesh(geo, this.overrides?.[name] || mat, 0);
        mesh.name = group.name + '/' + name;
        mesh.instanceMatrix = buffer;
        mesh.frustumCulled = false; // bounds are checked below, before sorting
        mesh.matrixAutoUpdate = false;
        mesh.castShadow = lod === (this.asset.shadowLevel||0);
        mesh.receiveShadow = true;
        if (this.reflected) mesh.layers.enable(1);
        group.add(mesh);
      }
      parent.add(group);
      return {group,buffer,count:0,dirty:true,selection:new Int32Array(n).fill(-1)};
    });
  }
  select(frustum, eye, focal, pass, shadow, solids) {
    if (pass===1 && !this.reflected) return;
    const levels = this.levels;
    for (const level of levels) level.count = 0;
    for (let i=0; i<this.placements.length; ++i) {
      const item = this.placements[i];
      let level = shadow ? (this.asset.shadowLevel||0) : 0;
      if (!shadow) {
        if (!frustum.intersectsBox(item.box) || (!pass && solids.hides(item.box))) continue;
        const {center, radius} = item.sphere;
        const px = 2 * radius * focal / (pass===2?1:Math.max(0.01, center.distanceTo(eye)-radius));
        if (px < (this.asset.cull||.7)) continue;
        // Hysteresis keeps a slow-moving camera from switching back and forth
        // at a boundary. Reflection and main-camera histories are independent.
        const old = item.lod[pass];
        const limits = this.asset.thresholds;
        while (level+1 < levels.length && px < limits[level]*(old>level ? 1.08 : 0.93)) level++;
        item.lod[pass] = level;
      }
      const l = levels[level], slot = l.count++;
      if (l.selection[slot] !== i) {
        l.selection[slot] = i;
        item.matrix.toArray(l.buffer.array,16*slot);
        l.dirty = true;
      }
    }
    for (const l of levels) {
      l.group.visible = l.count > 0;
      if (!l.count) continue;
      if (l.dirty) { l.buffer.needsUpdate = true; l.dirty = false; }
      for (const m of l.group.children) m.count = l.count;
    }
  }
}

export class Scenery {
  batches = new Map();
  solids = new Solids();
  vp = new THREE.Matrix4();
  frustum = new THREE.Frustum();
  eye = new THREE.Vector3();
  detail = 1;
  water = [];
  add(name, asset, matrix, tag, overrides) {
    const key = name + tag + (overrides ? '*' : '');
    let batch = this.batches.get(key);
    if (!batch) {
      batch = new Batch(name, asset, tag === '@m' || /^(rock|pine)/.test(name), overrides);
      this.batches.set(key,batch);
    }
    batch.add(matrix);
  }
  build(parent) {
    for (const b of this.batches.values()) b.build(parent);
  }
  prepare(renderer, scene, camera) {
    if (camera.layers.mask & (8|32)) return; // particles or the actor projection
    const pass = camera.layers.mask === 2 ? 1 : camera.layers.mask===16 ? 2 : 0;
    const shadow = !pass && renderer.shadowMap.needsUpdate;
    const height = renderer.getRenderTarget()?.height ?? renderer.domElement.height;
    const focal = height * camera.projectionMatrix.elements[5] * 0.5 * this.detail;
    this.frustum.setFromProjectionMatrix(this.vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    this.eye.setFromMatrixPosition(camera.matrixWorld);
    if(!pass){
      this.solids.refresh(this.eye);
      for(const f of this.water){
        // Reflection, depth and light-space cameras do not draw water.
        const visible=this.frustum.intersectsBox(f.box)&&!this.solids.hides(f.box);
        f.obj.visible=visible;
        if(!visible)continue;
        // Distance to the nearest boundary is conservative for grazing views.
        const px=f.h*focal/Math.max(.1,f.box.distanceToPoint(this.eye));
        const tier=px<(f.lod===2?287:246)?2:px<(f.lod>0?645:565)?1:0;
        if(tier!==f.lod){f.obj.geometry=f.levels[tier];f.lod=tier}
      }
    }
    for (const b of this.batches.values()) b.select(this.frustum, this.eye, focal, pass, shadow,this.solids);
  }
}
