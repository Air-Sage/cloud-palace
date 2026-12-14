// 云阙行 - first-person flight through a heavenly palace above the clouds.
import * as THREE from 'three';
import { SUN, installFog, getDawn, makeSky, makeNoiseTex, cloudTopCPU, Post } from './gfx.js';
import { buildWorld, makeCranes, START, LANDMARKS } from './world.js';
import { Cast, TOUR } from './cast.js';
import { HS } from './people.js';
import { loadAssets, loadGLB } from './assets.js';
import { loadHero } from './hero.js';
import { Player, RIDES, loadCrane } from './ride.js';
import { Graphics } from './quality.js';
import { Voice } from './voice.js';
import {SunPatch} from './sunpatch.js';
import {loadPond} from './pond.js';
import {loadGrove} from './grove.js';
import {loadMountain} from './highlands.js';
import {loadVapour} from './vapour.js';

installFog();
const $ = id => document.getElementById(id);
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
const coarse = matchMedia('(hover: none) and (pointer: coarse)').matches;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene(); scene.fog = new THREE.FogExp2(0xffffff, 0.000132);
// Keep more peripheral view on portrait devices. On a wide display the
// idle view uses a longer lens, opening up as the rider gains speed.
const travelFov = aspect => 62 - 10 * THREE.MathUtils.smoothstep(aspect, .9, 1.54);
const camera = new THREE.PerspectiveCamera(new URLSearchParams(location.search).has('qingni')?62:travelFov(innerWidth/innerHeight), 1, 0.3, 60000); camera.rotation.order = 'YXZ'; scene.add(camera);
// Quality controls are usable while the models download. A choice here
// determines the size of the very first render targets and shadow map.
const graphics = new Graphics(renderer,camera,coarse);
const dawn=await getDawn();
const sky = makeSky(dawn); sky.scale.setScalar(20000); sky.layers.enable(1); scene.add(sky);
{ // image-based light from the sky itself (without the sun disc)
  const es = new THREE.Scene(), s2 = makeSky(dawn); s2.material.uniforms.uEnv.value = 1; s2.scale.setScalar(100); es.add(s2);
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(es, 0, 1, 1000).texture; scene.environmentIntensity = 0.81; pm.dispose();
}
const sun = new THREE.DirectionalLight(new THREE.Color(1.0, 0.835, 0.60), 5.45); scene.add(sun, sun.target);
const hemi = new THREE.HemisphereLight(new THREE.Color(0.62, 0.74, 0.98), new THREE.Color(0.92, 0.90, 0.86), 0.075); scene.add(hemi); sun.layers.enable(1); hemi.layers.enable(1);

// The current cast uses complete skinned characters. The old p_* prototypes are
// kept as source assets, but are no longer part of the initial download.
const [volume,mountain,grove,pond]=await Promise.all([
  loadVapour(),loadMountain(),loadGrove(),loadPond(),loadAssets(['hall_main', 'hall_side', 'hall_lake', 'hall_moon', 'gate', 'pavilion', 'pagoda', 'rail', 'xumi', 'plinth', 'huabiao', 'censer', 'lantern', 'rock_isle', 'rock_isle2', 'rock_crag', 'rock_peak', 'rock_peak2', 'pine0', 'pine1', 'pine2', 'silk_lamp', 'gallery', 'gallery_cap', 'bridge', 'pier', 'skybridge', 'bi', 'stair_a', 'stair_b']),
  loadHero(loadGLB),
  loadCrane(loadGLB),
]);
$('go').textContent='准备光影…';
const noise=makeNoiseTex();
const world = buildWorld(noise,mountain,grove,pond); scene.add(world.group);
world.patch=new SunPatch(world,noise);
// Water and the gallery floor animate in shaders. Every actual transform in
// this hierarchy is fixed, including the parent of each instanced batch.
world.group.updateMatrixWorld(true);
world.group.traverse(o => { o.matrixAutoUpdate=false; o.matrixWorldAutoUpdate=false; });
scene.onBeforeRender = world.scenery.prepare.bind(world.scenery);
const cranes = makeCranes(); cranes.mesh.layers.enable(1); scene.add(cranes.mesh);
{ // one static shadow map for the whole palace: the sun does not move and neither do the buildings
  const c = new THREE.Vector3(-150, 200, 150);
  sun.position.copy(c).addScaledVector(SUN, 9000); sun.target.position.copy(c); sun.castShadow = true;
  const sc = sun.shadow.camera; sc.left = -4300; sc.right = 4300; sc.top = 4300; sc.bottom = -4300; sc.near = 500; sc.far = 18000; sc.updateProjectionMatrix();
  sun.shadow.bias = -0.000071; sun.shadow.normalBias = 0.76; sun.shadow.autoUpdate = false; sun.shadow.needsUpdate = true;
  renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true;
}
const post = new Post(renderer, noise, world.puffs, volume, sun);

// ---------- HUD ----------
let sayT = 0, placeT = 0;
function show(who, txt, dur = 5) { $('sayWho').textContent = who; $('sayTxt').textContent = txt; $('say').classList.add('on'); sayT = dur; }
// a character's line is spoken (play/voice/, see voice.js); a notice with no speaker is only shown
function say(who, txt, dur = 5) { if (who) voice.talk([[who, txt, dur]]); else show(who, txt, dur); }
function toast(name, line, dur = 5.5) { $('placeN').textContent = name; $('placeL').textContent = line; $('place').classList.add('on'); placeT = dur; }
const seen = new Set(); let metN = 0;
const logLine = () => { $('logTxt').textContent = `游历 ${seen.size} / ${LANDMARKS.length} · 结缘 ${metN} / ${cast.total}`; };
const audio = makeAudio();
// a speaker's voice comes from their side of the screen, a little quieter when far
const _vd = new THREE.Vector3(), _vr = new THREE.Vector3();
const voice = new Voice({ show, duck: on => audio.duck(on), where: who => { const n = cast.npcs.find(x => x.name === who); if (!n) return null;
  _vd.subVectors(n.fig.pos, camera.position); const d = _vd.length() / HS; _vr.set(1, 0, 0).applyQuaternion(camera.quaternion);
  return { pan: Math.max(-0.6, Math.min(0.6, _vd.normalize().dot(_vr) * 0.7)), gain: Math.max(0.45, Math.min(1, 1.15 - d / 40)) }; } });
const cast = new Cast({ scene, camera, cranes, say, talk: seq => voice.talk(seq), voiceLen: (w, t) => voice.length(w, t), onMeet: (n, total) => { metN = n; logLine(); audio.chime(); if (n === total) setTimeout(() => toast('群仙毕至', '天宫十六位仙人，你都已见过。'), 6500); } });
const qingni=cast.npcs.find(n=>n.name==='青霓');
if(qingni?.fig.hero?.portrait)qingni.fig.hero.portrait.voice=voice;
if(qingni?.fig.hero?.portrait?.p2){
  document.body.dataset.qingni='p2';
  document.title='云阙行 · 青霓 P2 同游';
  document.querySelector('#start .sub').textContent='青霓 P2 同游 · 第一 / 第三人称';
}
const player = new Player(scene, cranes); cast.player = player;
const study=new URLSearchParams(location.search);
// Load the two-body solver for regular play only. Standalone authoring
// pages retain their deterministic cameras and do not register game input.
if(!study.has('lingyun')&&!study.has('qingni')){
  try{
    const {readyDuet}=await import('./lingyun-duet.js');
    cast.duet=await readyDuet({scene,world,player,cast,camera,collide});
    if(cast.duet)post.beforeScene=r=>cast.duet.drawHandDepth(r,cast.duet,SUN);
    if(cast.duet){
      document.title='云阙行 · 与青霓同游';
      document.querySelector('#start .sub').textContent='牵手同飞 · 第一 / 第三人称';
    }
  }catch(error){console.error('双人动作未能载入，保留通用牵手',error)}
}
world.patch.addCast(cast,player);
const VIEW = { tp: false, b: 0, rate: 0 }, _tp = new THREE.Vector3(), _shoulder = new THREE.Vector3(),
      _swapWrist = new THREE.Vector3(), _swapQ = new THREE.Quaternion();
function toggleView() {
  VIEW.tp=!VIEW.tp;
  if (!cast.duet?.active || !voice.busy) show('', VIEW.tp ? '第三人称' : '第一人称', 1.4);
  rideUI();
}
function setRide(i) { const r = player.set(i); show(r.name, r.line, 2.6); rideUI(); if(!cast.duet?.active) player.fig.hero?.play('sleeve_sweep', { force: true }); }   // a sweep of the sleeve calls the mount
// standing still in third person: hands behind the back to look out, then a sweep of the sleeve, by turns
const IDLE = { still: 0, next: 6, n: 0 };
function idleGesture(dt) {
  IDLE.still = P.speed < 2 && !cast.held && !drive ? IDLE.still + dt : 0; if (!IDLE.still) IDLE.next = 6;
  const H = player.fig.hero; if (!H || IDLE.still < IDLE.next) return;
  if (VIEW.b > 0.5 && H.play(IDLE.n % 2 ? 'sleeve_sweep' : 'hands_behind')) IDLE.n++;
  IDLE.next = IDLE.still + 11 + Math.random() * 5;
}
const rideBtns = RIDES.map((r, i) => { const b = document.createElement('button'), k = document.createElement('b'); k.textContent = i + 1; b.append(k, r.name); b.addEventListener('click', e => { e.stopPropagation(); setRide(i); }); return b; });
const viewBtn = document.createElement('button'); viewBtn.addEventListener('click', e => { e.stopPropagation(); toggleView(); });
{ const sep = document.createElement('i'); $('ride').append(...rideBtns, sep, viewBtn); }
function rideUI() { rideBtns.forEach((b, i) => b.classList.toggle('on', i === player.i)); viewBtn.innerHTML = ''; const k = document.createElement('b'); k.textContent = 'V'; viewBtn.append(k, VIEW.tp ? '第三人称' : '第一人称'); }
rideUI();
const marks = cast.npcs.map(n => { const d = document.createElement('div'); d.className = 'mk'; d.textContent = n.name; $('marks').appendChild(d); return d; });
let promptKey = null;
function setPrompt(list) { const key = list.map(p => p.join(':')).join('|'); if (key === promptKey) return; promptKey = key; const el = $('prompt'); el.innerHTML = '';
  if(coarse){
    for(const id of ['E','F','G']){
      const button=$('t'+id),action=list.find(([k])=>k===id);
      button.hidden=!action;
      if(action){
        button.textContent=id==='E'?'问候':({'请她带路':'带路','自由同飞':'自由','重新牵手':'重牵'}[action[1]]||action[1]);
        button.setAttribute('aria-label',action[1]);
      }
    }
  }
  for (const [k, label] of list) { const s = document.createElement('span'), b = document.createElement('b'); b.textContent = k; s.append(b, label); el.appendChild(s); } el.classList.toggle('on', list.length > 0); }

// ---------- player ----------
const P = { pos: START.pos.clone(), vel: new THREE.Vector3(), yaw: START.yaw, pitch: START.pitch, roll: 0, speed: 0, boost: 0 };
const keys = new Set(); const touch = { mx: 0, my: 0, up: 0, dn: 0, fast: 0 }; const edge = { e: false, f: false, g: false };
const _f = new THREE.Vector3(), _r = new THREE.Vector3(), _w = new THREE.Vector3(), _l = new THREE.Vector3(), _d = new THREE.Vector3(), _v = new THREE.Vector3();
const cloudFloor = p => Math.max(-40, cloudTopCPU(p.x, p.z, post.wind, post.puffs)) + 20;   // skim over the mounds
const wrap = a => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };
let drive = null, lookHold = 0;

// push a sphere out of the colliders; returns true when something was hit
function collide(p, rad) {
  let hit = false;
  for (const c of world.colliders) {
    if (c.t === 'b') {
      if (p.distanceToSquared(c.c) > (c.R + rad) * (c.R + rad)) continue;
      _l.copy(p).applyMatrix4(c.inv); const dx = c.h.x + rad - Math.abs(_l.x), dy = c.h.y + rad - Math.abs(_l.y), dz = c.h.z + rad - Math.abs(_l.z);
      if (dx <= 0 || dy <= 0 || dz <= 0) continue;
      if (dx < dy && dx < dz) _l.x += Math.sign(_l.x || 1) * dx; else if (dy < dz) _l.y += Math.sign(_l.y || 1) * dy; else _l.z += Math.sign(_l.z || 1) * dz;
      p.copy(_l).applyMatrix4(c.m); hit = true;
    } else if (c.t === 'c') {
      if (p.y < c.y0 - rad || p.y > c.y1 + rad) continue; const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), R = c.r + rad; if (d >= R) continue;
      const side = R - d, top = c.y1 + rad - p.y, bot = p.y - (c.y0 - rad);
      if (top < side && top < bot) p.y = c.y1 + rad; else if (bot < side) p.y = c.y0 - rad; else { const k = R / Math.max(d, 1e-3); p.x = c.x + dx * k; p.z = c.z + dz * k; } hit = true;
    } else if (c.t === 's') {
      const dx = p.x - c.x, dy = p.y - c.y, dz = p.z - c.z, d = Math.hypot(dx, dy, dz), R = c.r + rad; if (d >= R) continue; const k = R / Math.max(d, 1e-3); p.set(c.x + dx * k, c.y + dy * k, c.z + dz * k); hit = true;
    } else if (c.t === 'r') {
      if (p.y < c.y0 - rad || p.y > c.y1 + rad) continue; const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz); if (d < c.r0 - rad || d > c.r1 + rad) continue;
      let a = Math.atan2(dz, dx); if (a < 0) a += Math.PI * 2; if (a < c.a0 || a > c.a1) continue;
      const top = c.y1 + rad - p.y, bot = p.y - (c.y0 - rad), inn = d - (c.r0 - rad), out = c.r1 + rad - d, m = Math.min(top, bot, inn, out);
      if (m === top) p.y = c.y1 + rad; else if (m === bot) p.y = c.y0 - rad; else { const k = (m === inn ? c.r0 - rad : c.r1 + rad) / Math.max(d, 1e-3); p.x = c.x + dx * k; p.z = c.z + dz * k; } hit = true;
    } else if (c.t === 'a') {   // upright annulus (the jade ring)
      _l.copy(p).sub(c.c); const h = _l.dot(c.n); if (Math.abs(h) > c.ht + rad) continue; _d.copy(_l).addScaledVector(c.n, -h); const d = _d.length(); if (d < c.r0 - rad || d > c.r1 + rad) continue;
      const face = c.ht + rad - Math.abs(h), inn = d - (c.r0 - rad), out = c.r1 + rad - d, m = Math.min(face, inn, out);
      if (m === face) p.addScaledVector(c.n, Math.sign(h || 1) * face); else p.addScaledVector(_d.normalize(), m === inn ? -inn : out); hit = true;
    }
  }
  return hit;
}

const previousEye=new THREE.Vector3();
function movePlayer(dt, inp) {
  previousEye.copy(P.pos);
  if(drive && cast.duet?.active && (inp.fwd||inp.strafe||inp.lift)){
    cast.endTour();drive=null;
    if(!voice.busy)show('','自由同飞',1.4);
  }
  if (inp.lx || inp.ly) lookHold = 2.2; else lookHold -= dt;
  P.yaw -= inp.lx; P.pitch = THREE.MathUtils.clamp(P.pitch - inp.ly, -1.45, 1.45);
  if (drive) {   // carried along the tour: follow the moving point; the view turns with the path unless the player is looking around
    _w.subVectors(drive.pos, P.pos).multiplyScalar(1.5); const l = _w.length(); if (l > 125) _w.multiplyScalar(125 / l);
    P.vel.lerp(_w, 1 - Math.exp(-dt * 2.2));
    if (lookHold <= 0) { P.yaw += wrap(drive.yaw - P.yaw) * Math.min(1, dt * 0.9); P.pitch += (drive.pitch * 0.85 - P.pitch) * Math.min(1, dt * 0.8); }
  } else {
    _f.set(-Math.sin(P.yaw) * Math.cos(P.pitch), Math.sin(P.pitch), -Math.cos(P.yaw) * Math.cos(P.pitch));
    _r.set(Math.cos(P.yaw), 0, -Math.sin(P.yaw));
    P.boost += ((inp.fast ? 1 : 0) - P.boost) * Math.min(1, dt * 2.2);
    const top = (46 + 96 * P.boost) * (inp.speedMul || 1);
    _w.set(0, 0, 0).addScaledVector(_f, inp.fwd).addScaledVector(_r, inp.strafe * 0.7); _w.y += inp.lift * 0.75;
    if (_w.lengthSq() > 1) _w.normalize();
    _w.multiplyScalar(top);
    P.vel.lerp(_w, 1 - Math.exp(-dt * (_w.lengthSq() > 1 ? 1.5 : 0.9)));
  }
  P.pos.addScaledVector(P.vel, dt);
  // stay above the cloud deck and inside the world
  const cf = cloudFloor(P.pos); if (P.pos.y < cf) { P.pos.y += (cf - P.pos.y) * Math.min(1, dt * 4); if (P.vel.y < 0) P.vel.y *= 1 - Math.min(1, dt * 5); }
  if (P.pos.y > 3200) { P.pos.y = 3200; P.vel.y = Math.min(0, P.vel.y); }
  const rr = Math.hypot(P.pos.x, P.pos.z); if (rr > 8200) { P.pos.x *= 8200 / rr; P.pos.z *= 8200 / rr; }
  if(cast.duet?.active)cast.duet.protect(P,previousEye,player.ride.low);
  else {
  const before = _l.copy(P.pos).clone(); if (collide(P.pos, 3)) { _d.copy(P.pos).sub(before); const n = _d.lengthSq() > 1e-8 ? _d.normalize() : null; if (n) { const vn = P.vel.dot(n); if (vn < 0) P.vel.addScaledVector(n, -vn); } }
  { // the body and its mount hang below the eye: keep them out of roofs and terraces as well
    const ft = _v.copy(P.pos); ft.y -= player.ride.low; const f0 = ft.clone();
    if (collide(ft, 1.6)) { _d.subVectors(ft, f0); P.pos.add(_d); if (_d.lengthSq() > 1e-8) { _d.normalize(); const vn = P.vel.dot(_d); if (vn < 0) P.vel.addScaledVector(_d, -vn); } } }
  }
  P.speed = P.vel.length();
  P.roll += ((-inp.lx / Math.max(dt, 1e-3)) * 0.05 - inp.strafe * 0.06 - P.roll) * Math.min(1, dt * 3); P.roll = THREE.MathUtils.clamp(P.roll, -0.3, 0.3);
}

const look = { x: 0, y: 0 };
function readInput(dt) {
  const k = c => keys.has(c) ? 1 : 0;
  const inp = { fwd: k('KeyW') + k('ArrowUp') - k('KeyS') - k('ArrowDown') - touch.my, strafe: k('KeyD') - k('KeyA') + touch.mx, lift: k('Space') - k('KeyC') - k('ControlLeft') + touch.up - touch.dn,
    fast: k('ShiftLeft') || k('ShiftRight') || touch.fast, lx: look.x, ly: look.y, speedMul: player.ride.speed };
  inp.lx += (k('ArrowRight') - k('ArrowLeft')) * dt * 1.4; look.x = look.y = 0; return inp;
}

// ---------- loop ----------
let last = performance.now(), time = 0, started = false;
const NOIN = { fwd: 0, strafe: 0, lift: 0, fast: 0, lx: 0, ly: 0 };
let review, flightFov=camera.fov;
function frame(dt, inp) {
  if(review?.direct)return review.direct(dt);
  time += dt; review?.tick?.(dt);
  // Capture a parting pose before this frame's translation. The bones
  // still belong to the previous eye and heading at this point.
  const duo=cast.duet;
  duo?.before(P);
  movePlayer(dt, inp);
  // first person: the camera is the eye; third person: behind and above the body. Switching glides between the two.
  // Symmetric, critically damped travel. Reversing V inherits the current
  // velocity instead of snapping between two different acceleration ramps.
  const goal=+VIEW.tp,delta=VIEW.b-goal;
  // A shared grip must rotate from the camera arm to the side of the
  // travelling player's torso. Give both elbows time to follow that arc,
  // and retain the normal dolly speed once we clear the shoulder.
  const paired=duo?.active;
  const proximity=paired?0:THREE.MathUtils.smoothstep((cast.held||cast.parting)?.fig.hold||0,.1,.56);
  const handoff=goal?proximity*(1-THREE.MathUtils.smoothstep(VIEW.b,.244,.55)):0;
  const omega=paired?4.36:7.9-3.44*handoff,decay=Math.exp(-omega*dt),v0=VIEW.rate+omega*delta;
  VIEW.b=goal+(delta+dt*v0)*decay;VIEW.rate=(VIEW.rate-dt*omega*v0)*decay;
  if(Math.abs(goal-VIEW.b)<.0001&&Math.abs(VIEW.rate)<.001){VIEW.b=goal;VIEW.rate=0;}
  if(duo?.going)player.animateRide(dt,time,P);
  else player.update(dt, time, P, VIEW.b, !!paired);
  const ev = VIEW.b * VIEW.b * (3 - 2 * VIEW.b); cast.tp = paired?VIEW.b>.35:player.fig.body.visible; cast.viewMix = VIEW.b;
  camera.position.copy(P.pos);
  camera.rotation.set(P.pitch - ev * (player.ride.tilt || 0), P.yaw, P.roll * (1 - 0.6 * ev));
  if (ev>.00001) {
    player.camera(P,collide,dt,_tp);
    const clasp=paired?0:(cast.held||cast.parting)?.fig.hold||0;
    const u=VIEW.b,blend=THREE.MathUtils.smoothstep(clasp,.08,.82);
    // Pass the camera outside the leading shoulder. In particular, do
    // not uncover the rear cap of the eye-space arm on a long crane dolly.
    const shoulder=THREE.MathUtils.smoothstep(u,.015,.36)*(1-THREE.MathUtils.smoothstep(u,.36,.82))*blend;
    const D=Math.max(.001,camera.position.distanceTo(_tp));
    const ramp=(1.-Math.min(1,.95/D))*THREE.MathUtils.smoothstep(u,.32,1)
             +Math.min(1,.95/D)*THREE.MathUtils.smoothstep(u,.008,.54);
    camera.position.lerp(_tp,THREE.MathUtils.lerp(ev,ramp,blend));
    if(shoulder>0){
      _shoulder.set(.89,-.265,0).applyQuaternion(camera.quaternion)
           .multiplyScalar(shoulder).add(camera.position);
      // When toggling in a climb the avatar's wrist can be above the
      // eye. Pass over it on the same side of the screen in both views.
      // This is a camera constraint; the palm pair stays unchanged.
      const wrist=player.fig.hero?.bones.hand_r;
      if(wrist){
        const w=wrist.getWorldPosition(_swapWrist).sub(_shoulder)
                         .applyQuaternion(_swapQ.copy(camera.quaternion).invert());
        const rise=w.y-.54*w.z*Math.tan(camera.fov*Math.PI/360);
        const d=THREE.MathUtils.clamp(rise,-.51,1.12)
                    *THREE.MathUtils.smoothstep(shoulder,.31,.995);
        _shoulder.add(w.set(0,d,0).applyQuaternion(camera.quaternion));
      }
      if(!collide(_shoulder,.32))camera.position.copy(_shoulder);
    }
  }
  // holding a fairy's hand in first person the view narrows (cast.holdFov, like the lens of the reference video), so she fills
  // the frame when she looks back at you; it eases back to the wide view when you let go or switch to third person
  const sf = Math.min(1, P.speed / 150), hz = !paired && cast.held && !cast.tp ? cast.held.fig.hold : 0;
  const lens=review?62:travelFov(camera.aspect);
  // Vertical phones need additional headroom while holding hands.
  const portrait = !review && camera.aspect < .94 ? 1 - THREE.MathUtils.smoothstep(camera.aspect,.41,.94) : 0;
  const flightLens=(lens+(62-lens)*ev)+(12+(62-lens)*.73*(1-ev))*sf;
  flightFov += (flightLens * (1 - hz) + (cast.holdFov + 6 * sf + 11 * portrait) * hz - flightFov) * Math.min(1, dt * 2);
  camera.fov=flightFov; camera.near=.3; camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
  sky.position.copy(camera.position); sky.material.uniforms.uTime.value = time; world.time.value = time; cranes.update(time);
  cast.renderHeight = canvas.height;
  const r = cast.update(dt, time, P, started ? edge : NOIN); edge.e = edge.f = edge.g = false; drive = r.drive;
  const duetOverlay=duo?.finish(P,time,dt,VIEW.b);
  if(duetOverlay)sky.position.copy(camera.position);
  if (started && !paired && !duo?.active) idleGesture(dt);
  if (started) { setPrompt(r.prompt); hud(dt); }
  audio.tick(dt, P.speed);
  if(review?.warming)return;
  const activeCamera = review?.camera(dt) ?? camera;
  post.overlay = world.mist.prepare(activeCamera) || duetOverlay || player.rides.cloud.visible || player.rides.cloud.userData.trailing || player.rides.wheels.visible;
  // The reflection, main pass and soft particles now use the same pose.
  // In particular avoid walking the skeleton a second time for an overlay.
  scene.updateMatrixWorld();
  scene.matrixWorldAutoUpdate=false;
  try {
    world.patch.update(renderer,scene,activeCamera);
    world.mirror.update(renderer, scene, activeCamera, time);
    post.render(scene, activeCamera, dt);
  } finally { scene.matrixWorldAutoUpdate=true; }
}
function hud(dt) {
  if (sayT > 0 && (sayT -= dt) <= 0) $('say').classList.remove('on');
  if (placeT > 0 && (placeT -= dt) <= 0) $('place').classList.remove('on');
  for (const L of LANDMARKS) if (!seen.has(L.id) && P.pos.distanceTo(L.pos) < L.r) { seen.add(L.id); toast(L.name, L.line); logLine(); audio.chime(1); if (seen.size === LANDMARKS.length) setTimeout(() => toast('八景游遍', '云阙八景，尽在袖底风中。'), 7000); }
  const stat = `高 ${Math.round(P.pos.y)} 丈 · 速 ${Math.round(P.speed)}`;
  if ($('stat').textContent !== stat) $('stat').textContent = stat;
  const w = window.innerWidth, h = window.innerHeight;
  const joined = !!(cast.held || cast.parting);
  const engaged = Boolean(joined || cast.near?.state === 'visit' || cast.near?.state === 'arrive');
  $('hud').classList.toggle('together',joined && !review);
  if(!review){
    const pair=cast.duet;
    const status=pair?.active ? (pair.leaving?'松手':cast.tour?'引路':pair.joined?'同飞':'邀约') : '';
    if($('hud').dataset.pair!==status){
      $('hud').dataset.pair=status;
      $('duetCue').textContent=({'松手':'F 重新牵手','引路':'WASD 接管飞行','同飞':'WASD 自由同飞','邀约':'伸手相迎'})[status]||'';
    }
  }
  $('hud').classList.toggle('engaged', engaged);
  cast.npcs.forEach((n, i) => { const el = marks[i], d = n.dist ?? 1e9; let on = !engaged && d > 26 && d < 1400;
    if (on) { _v.copy(n.fig.pos); _v.y += 0.95 * n.fig.k; _v.project(camera); on = _v.z < 1 && Math.abs(_v.x) < 0.98 && Math.abs(_v.y) < 0.95;
      if (on) el.style.transform = `translate(${((_v.x * 0.5 + 0.5) * w).toFixed(1)}px, ${((-_v.y * 0.5 + 0.5) * h).toFixed(1)}px) translate(-50%, -100%)`; }
    el.style.opacity = on ? (n.met ? 0.5 : 0.9) : 0; el.classList.toggle('met', n.met); });
}
graphics.attach(world,post,sun);
let raf = 0, resizeFrame = 0;
function tick(now) {
  raf = 0;
  if (!started || document.hidden) return;
  const elapsed = Math.max(0,(now-last)*.001);
  last = now;
  if (!G.paused && !review?.frozen) {
    const dt = Math.min(.05,elapsed);
    const rehearsal=review?.input?.(dt);
    // Auto-budget may resize (and clear) the canvas. Apply it *before*
    // drawing the current pair, never between draw and presentation.
    graphics.tick(elapsed);
    frame(dt,review ? (rehearsal?{...NOIN,...rehearsal}:NOIN) : readInput(dt));
  }
  raf = requestAnimationFrame(tick);
}
function resume(){
  if (!started || raf || document.hidden) return;
  last=performance.now(); graphics.auto.clear();
  raf=requestAnimationFrame(tick);
}
document.addEventListener('visibilitychange',()=>{
  if (!document.hidden) return resume();
  cancelAnimationFrame(raf); raf=0; keys.clear();
});
window.addEventListener('resize',()=>{
  cancelAnimationFrame(resizeFrame);
  resizeFrame=requestAnimationFrame(()=>{graphics.auto.clear();graphics.apply();});
});

// ---------- input ----------
window.addEventListener('keydown', e => {
  if(review&&!['KeyN','KeyM','KeyQ','KeyP'].includes(e.code))return;
  if (!e.repeat) { if (e.code === 'KeyE') edge.e = true; if (e.code === 'KeyF') edge.f = true; if (e.code === 'KeyG') edge.g = true; if (e.code === 'KeyM') audio.toggle(); if (e.code === 'KeyN') show('', voice.toggle() ? '人声 · 开' : '人声 · 关', 1.6);
    if (started && !review && !coarse && !e.altKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyH') {
      const panel = $('hud'); panel.inert = panel.classList.toggle('clean');
    }
    if (e.code === 'KeyQ') graphics.cycle(); if (e.code === 'KeyP') graphics.toggleMonitor();
    if (started) { if (e.code === 'KeyV') toggleView(); if (e.code === 'KeyT') setRide(player.i + 1); const dg = /^Digit([1-9])$/.exec(e.code); if (dg && +dg[1] <= RIDES.length) setRide(+dg[1] - 1); } }
  keys.add(e.code); if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault(); });
window.addEventListener('keyup', e => keys.delete(e.code)); window.addEventListener('blur', () => keys.clear());
canvas.addEventListener('click', () => { if (started && !review && !coarse && document.pointerLockElement !== canvas) canvas.requestPointerLock?.()?.catch?.(() => {}); });
window.addEventListener('mousemove', e => { if (document.pointerLockElement === canvas || (started && !coarse && (e.buttons & 1) && e.target === canvas)) {      // dragging also looks, where the page may not lock the pointer
 look.x += e.movementX * 0.0022; look.y += e.movementY * 0.0022; } });
$('go').addEventListener('click', () => { if(started)return; started = true; resume(); $('start').classList.add('gone'); $('start').inert = true; $('hud').classList.add('on'); audio.start(); voice.attach(audio.ctx); if(review){review.start();return;} if (!coarse) canvas.requestPointerLock?.()?.catch?.(() => {});
});
{ // touch: left stick flies, dragging elsewhere looks, buttons on the right
  const stick = $('stick'), knob = $('knob'); let sid = null, lid = null, lx0 = 0, ly0 = 0;
  const setStick = (x, y) => { touch.mx = x; touch.my = y; knob.style.transform = `translate(${x * 36}px, ${y * 36}px)`; };
  stick.addEventListener('pointerdown', e => { sid = e.pointerId; stick.setPointerCapture(sid); });
  stick.addEventListener('pointermove', e => { if (e.pointerId !== sid) return; const r = stick.getBoundingClientRect(); let x = (e.clientX - r.left - r.width / 2) / (r.width / 2), y = (e.clientY - r.top - r.height / 2) / (r.height / 2); const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } setStick(x, y); });
  const endS = e => { if (e.pointerId === sid) { sid = null; setStick(0, 0); } }; stick.addEventListener('pointerup', endS); stick.addEventListener('pointercancel', endS);
  canvas.addEventListener('pointerdown', e => { if (e.pointerType === 'touch' && lid === null) { lid = e.pointerId; lx0 = e.clientX; ly0 = e.clientY; } });
  window.addEventListener('pointermove', e => { if (e.pointerId === lid) { look.x += (e.clientX - lx0) * 0.005; look.y += (e.clientY - ly0) * 0.005; lx0 = e.clientX; ly0 = e.clientY; } });
  const endL = e => { if (e.pointerId === lid) lid = null; }; window.addEventListener('pointerup', endL); window.addEventListener('pointercancel', endL);
  const hold = (id, on, off) => { const b = $(id); b.addEventListener('pointerdown', e => { e.preventDefault(); on(); }); for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(ev, off); };
  hold('tUp', () => touch.up = 1, () => touch.up = 0); hold('tDn', () => touch.dn = 1, () => touch.dn = 0); hold('tFast', () => touch.fast = 1, () => touch.fast = 0);
  hold('tV', () => toggleView(), () => {}); hold('tT', () => setRide(player.i + 1), () => {});
  hold('tE', () => edge.e = true, () => {}); hold('tF', () => edge.f = true, () => {}); hold('tG', () => edge.g = true, () => {});
}

// ---------- sound: a drone, the wind, and slow pentatonic plucks; all synthesised ----------
function makeAudio() {
  let ctx = null, bus, master, wind, windF, on = true, next = 2, lastI = 4;
  const scale = [293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25, 739.99, 880.0];
  function start() { if (ctx) return; const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; ctx = new AC(); master = ctx.createGain(); master.gain.value = 0.55; master.connect(ctx.destination);
    const delay = ctx.createDelay(1.5), fb = ctx.createGain(), lp = ctx.createBiquadFilter(); delay.delayTime.value = 0.43; fb.gain.value = 0.42; lp.type = 'lowpass'; lp.frequency.value = 2400; delay.connect(lp); lp.connect(fb); fb.connect(delay); lp.connect(master);
    bus = ctx.createGain(); bus.connect(master); bus.connect(delay);
    for (const [f, g] of [[146.83, 0.045], [220, 0.03], [293.66, 0.016]]) for (const det of [-4, 5]) { const o = ctx.createOscillator(), gn = ctx.createGain(); o.type = 'sine'; o.frequency.value = f; o.detune.value = det; gn.gain.value = g; o.connect(gn); gn.connect(bus); o.start(); }
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true; windF = ctx.createBiquadFilter(); windF.type = 'bandpass'; windF.frequency.value = 500; windF.Q.value = 0.5; wind = ctx.createGain(); wind.gain.value = 0; src.connect(windF); windF.connect(wind); wind.connect(master); src.start(); }
  function pluck(f, when = 0, vol = 0.14) { if (!ctx || !on) return; const t = ctx.currentTime + when, o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), g2 = ctx.createGain(); o.type = 'triangle'; o2.type = 'sine';
    o.frequency.setValueAtTime(f * 1.014, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.09); o2.frequency.value = f * 2; g2.gain.value = 0.22;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0008, t + 2.8); o.connect(g); o2.connect(g2); g2.connect(g); g.connect(bus); o.start(t); o2.start(t); o.stop(t + 2.9); o2.stop(t + 2.9); }
  let ducked = false; const level = () => on ? (ducked ? 0.3 : 0.55) : 0;
  return { start, get ctx() { return ctx; }, duck(d) { ducked = d; if (master) master.gain.setTargetAtTime(level(), ctx.currentTime, 0.25); }, toggle() { on = !on; if (master) master.gain.setTargetAtTime(level(), ctx.currentTime, 0.2); show('', on ? '乐声 · 开' : '乐声 · 关', 1.6); },
    chime(low) { (low ? [2, 4, 5] : [4, 6, 8]).forEach((i, k) => pluck(scale[i], k * 0.15, 0.12)); },
    tick(dt, speed) { if (!ctx) return; wind.gain.setTargetAtTime(0.012 + Math.min(0.16, speed / 150 * 0.17), ctx.currentTime, 0.3); windF.frequency.setTargetAtTime(380 + speed * 5, ctx.currentTime, 0.3);
      if ((next -= dt) <= 0) { next = 1.8 + Math.random() * 3.4; lastI = Math.max(0, Math.min(scale.length - 1, lastI + Math.round((Math.random() - 0.5) * 5))); pluck(scale[lastI], 0, 0.05 + Math.random() * 0.05); if (Math.random() < 0.35) pluck(scale[Math.max(0, lastI - 2)], 0.22, 0.04); } } };
}

// test handle
const G = { P, scene, camera, world, post, renderer, graphics, cast, voice, audio, TOUR, HS, edge, collide, player, VIEW, setRide, toggleView, paused: false,
  api: { tp(x, y, z, yaw = 0, pitch = 0) { P.pos.set(x, y, z); P.yaw = yaw; P.pitch = pitch; P.vel.set(0, 0, 0); P.roll = 0; },
    step(n = 1, inp = {}, dt = 1 / 60) { for (let i = 0; i < n; i++) frame(dt, { ...NOIN, speedMul:player.ride.speed, ...inp }); },
    start() { $('go').click(); } } };
if(new URLSearchParams(location.search).has('lingyun')){
  const {makeTake}=await import('./lingyun-preview.js');
  review=G.review=await makeTake({G,n:qingni,sky,sun,hemi,cranes,go:$('go')});
} else if(new URLSearchParams(location.search).has('qingni')){
 const trace=new URLSearchParams(location.search).has('take')&&qingni?.fig.hero?.portrait?.p2;
 cast.legacyStudy=!trace;
 const {preview}=trace?await import('./yinshou-preview.js'):await import('./qingni-preview.js');
 review=preview({G,n:qingni,now:()=>time,go:$('go')});
 G.review=review;
}
else if(qingni && !new URLSearchParams(location.search).has('landscape'))cast.welcome(qingni,P);
// Prime shared shaders before offscreen rigs are detached. Otherwise the
// first visit to the gate, holding hands and V each incur a compilation stall.
async function prepareFlight() {
  const maps = new Set();
  const prepare = root => root?.traverse(o => {
    if (o.material?.map?.isTexture) maps.add(o.material.map);
  });
  prepare(cast.arm.model);
  prepare(player.fig.hero?.model);
  for (const n of cast.npcs) {
    if ((!coarse && graphics.mode!=='fast') || n===qingni || n.spec.kind==='general')
      prepare(n.fig.hero?.model);
  }
  renderer.setRenderTarget(post.scene);
  const ready = renderer.compileAsync(scene, camera);
  renderer.setRenderTarget(null);
  for (const map of maps) renderer.initTexture(map);
  await ready;
  // One shadow/initial view render. Leave the GPU idle on the title screen.
  frame(1/60,NOIN);
}
await prepareFlight();
if(!review) $('go').textContent = '启程';
window.G=G;
$('go').disabled=false;
