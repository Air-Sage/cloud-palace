// Models built in Blender (models/build_*.py) and the materials they wear in the game.
// Every model is one mesh split by material name; occlusion is baked into its vertex colours.
import {distantRailing} from './visibility.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { TEX, M, texturesReady } from './kit.js';

import {getMasonry,installMasonry} from './surfaces.js';
export const ASSETS = {}, AM = {};

const normalLoader=new THREE.TextureLoader();
async function normalMap(name) {
  const t=await normalLoader.loadAsync('./tex/'+name+'_n.webp');
  t.wrapS=t.wrapT=THREE.RepeatWrapping; t.anisotropy=8;
  return t;
}
// Seamless diffuse and normal pairs, prefiltered by tools/cook-surfaces.mjs.
async function surface(name, repeat = 1) {
  const [map,normal] = await Promise.all([
    normalLoader.loadAsync('./tex/'+name+'.webp'),normalMap(name)
  ]);
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  map.anisotropy=8; map.colorSpace=THREE.SRGBColorSpace;
  map.repeat.setScalar(repeat);normal.repeat.setScalar(repeat);
  return {map,normalMap:normal};
}

// baked occlusion darkens the surface colour, but not all the way: the painted brackets under the eaves should still read
export function aoMat(o, ao = 0.8) { return S(o, ao); }
function S(o, ao = 0.8) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
  m.onBeforeCompile = sh => {
    // With MSAA the pixel centre may lie far outside a thin lit step or tile.
    // Interpolate at a covered sample so AO and UVs cannot extrapolate wildly.
    sh.vertexShader = '#undef varying\n#define varying centroid out\n'+sh.vertexShader;
    sh.fragmentShader = '#undef varying\n#define varying centroid in\n'+sh.fragmentShader;
    sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `#ifdef USE_COLOR\n float aoBake = clamp(vColor.r, 0.0, 1.0); diffuseColor.rgb *= mix(1.0, aoBake, ${ao.toFixed(2)});\n#endif`)
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n#ifdef USE_COLOR\n roughnessFactor = mix(roughnessFactor, 1.0, (1.0 - aoBake) * 0.5);\n#endif`); };
  m.customProgramCacheKey = () => 'ao' + ao.toFixed(2); return m;
}

// the published build (build_dist.sh) ships each model as base64 inside a .json file, a type the artifact host serves; it marks
// its page with <meta name="packed-models">. The dev server serves the .glb files as they are.
const PACKED = !!document.querySelector('meta[name="packed-models"]');
async function loadModel(loader, n) {
  if (!PACKED) return loader.loadAsync(`./models/${n}.glb`);
  const b64 = (await (await fetch(`./models/${n}.json`)).json()).glb, bin = atob(b64), u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return loader.parseAsync(u8.buffer, './models/');
}
export function loadGLB(n) { const l = new GLTFLoader(); l.setMeshoptDecoder(MeshoptDecoder); return loadModel(l, n); }
export async function loadAssets(names, onStep) {
  const raw = !PACKED && !document.querySelector('meta[name="runtime-models"]') && new URLSearchParams(location.search).has('raw');
  const models = raw ? Promise.all(names.map(n=>loadGLB(n))) : loadGLB('scenery');
  const [nMarble,nDoors,nCaihua,nDragon,nRock,dims,data,masonry,moss,fineLeaves]=await Promise.all([
    ...['t2_marble_dragon','t3_doors','t1_caihua','t5_red_dragon','t7_rock'].map(normalMap),
    fetch('./models/dims.json').then(r=>r.json()),models,getMasonry(),surface('lichen',1.5),surface('canopy'),texturesReady]);
  Object.assign(AM, {
    jade: S({ color: 0x9ccfb2, roughness: 0.22, emissive: 0x1c3a2b, emissiveIntensity: 0.5 }),
    rock: S({ map: TEX.rock, normalMap:nRock, normalScale:new THREE.Vector2(.55,.55), color: 0xc8ccd0, roughness: 0.95 }), moss: S({ ...moss, roughness: .94 }),
    pine: S({ ...fineLeaves,color: 0x497555, roughness: 0.91 }), bark: S({ color: 0x4d3d33, roughness: 1 }),
    glow: new THREE.MeshBasicMaterial({ color: 0xffd9a0 }), blossom: S({ ...fineLeaves, color: 0xffc3d4, normalScale:new THREE.Vector2(1.6,1.6), roughness: 0.87 }),
  });
  installMasonry(masonry,S,AM,M,TEX,{nMarble,nDoors,nCaihua,nDragon});
  const add = (node, n, level, thresholds) => {
    const asset = ASSETS[n] ??= {parts:[], lods:[], thresholds:[], slices: dims[n]?.slices ?? [], height:dims[n]?.slices?.at(-1)?.[1] ?? 0};
    if (thresholds) asset.thresholds = thresholds;
    const parts = [];
    node.traverse(o => {
      if (!o.isMesh) return;
      const name = o.material.name, mat = AM[name] ?? AM.marble;
      // The glTF optimizer may share one primitive across two buildings.
      // Never bake a node transform into the loader's cached geometry.
      const src = o.geometry, geo = new THREE.BufferGeometry();
      geo.setIndex(src.index);
      if (!level) {
        // Blender exports one local space per building. Leave positions and
        // normals in their normalized integer form all the way to the GPU.
        // The shared instance matrix decodes the frame in the vertex shader.
        asset.basis ??= o.matrixWorld.clone();
        if (!asset.basis.equals(o.matrixWorld)) throw Error('Mismatched primitive frame: '+n);
        for (const [k,a] of Object.entries(src.attributes))
          if (k!=='_ao') geo.setAttribute(k,a);
        geo.boundingBox=src.boundingBox;
        geo.boundingSphere=src.boundingSphere;
        const uvFrame=node.userData.uvFrames?.[name];
        if (uvFrame) {
          const [u,v,du,dv]=uvFrame, a=src.attributes.uv;
          const uv=new THREE.BufferAttribute(new Float32Array(2*a.count),2);
          for (let i=0;i<a.count;++i) uv.setXY(i,u+du*a.getX(i),v+dv*a.getY(i));
          geo.setAttribute('uv',uv);
        }
        const ao=src.attributes._ao;
        // AO is monochrome, so the material reads the red channel only.
        if (ao) geo.setAttribute('color',ao);
      } else {
        // All levels share a coordinate frame and vertex order. The loader
        // creates a primitive per index list; reuse our decoded base attributes.
        const base = asset.parts.find(p => p.name===name)?.geo;
        if (!base || base.attributes.position.count !== src.attributes.position.count)
          throw Error('Invalid LOD for '+n+'/'+name);
        geo.attributes = base.attributes;
        geo.boundingBox = geo.boundingSphere = null;
      }
      if (!AM[name]) console.warn('no material for',n,name);
      parts.push({geo,name,mat});
    });
    if (!level) asset.parts = parts;
    else asset.lods[level-1] = parts;
  };
  if (raw) {
    data.forEach(({scene},i) => {scene.updateMatrixWorld(true); add(scene,names[i],0);});
  } else {
    data.scene.updateMatrixWorld(true);
    for (const node of data.scene.children.slice().sort((a,b)=>a.userData.level-b.userData.level)) {
      const {asset,level,thresholds}=node.userData;
      add(node,asset,level,thresholds);
    }
  }
  distantRailing(ASSETS.rail);
  for (const n of names) {
    if (!ASSETS[n]?.parts.length) throw Error('Missing environment mesh: '+n);
    onStep?.(n);
  }
}
