// 云阙行 - first-person flight through a heavenly palace above the clouds.
import * as THREE from 'three';
import { SUN, installFog, makeSky, makeNoiseTex, cloudTopCPU, Post } from './gfx.js';
import { buildWorld, makeCranes, START, LANDMARKS } from './world.js';
import { Cast, TOUR } from './cast.js';
import { HS } from './people.js';
import { loadAssets, loadGLB } from './assets.js';
import { loadHero } from './hero.js';
import { Player, RIDES, loadCrane } from './ride.js';
import { Voice } from './voice.js';

installFog();
const $ = id => document.getElementById(id);
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
const coarse = matchMedia('(hover: none) and (pointer: coarse)').matches;
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, coarse ? 1.25 : 1.5));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene(); scene.fog = new THREE.FogExp2(0xffffff, 0.00009);
const camera = new THREE.PerspectiveCamera(62, 1, 0.3, 60000); camera.rotation.order = 'YXZ'; scene.add(camera);
const sky = makeSky(); sky.scale.setScalar(20000); sky.layers.enable(1); scene.add(sky);
{ // image-based light from the sky itself (without the sun disc)
  const es = new THREE.Scene(), s2 = makeSky(); s2.material.uniforms.uEnv.value = 1; s2.scale.setScalar(100); es.add(s2);
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(es, 0, 1, 1000).texture; scene.environmentIntensity = 0.5; pm.dispose();
}
const sun = new THREE.DirectionalLight(new THREE.Color(1.0, 0.89, 0.73), 4.5); scene.add(sun, sun.target);
const hemi = new THREE.HemisphereLight(new THREE.Color(0.62, 0.74, 0.98), new THREE.Color(0.92, 0.90, 0.86), 0.27); scene.add(hemi); sun.layers.enable(1); hemi.layers.enable(1);

await loadAssets(['hall_main', 'hall_side', 'hall_lake', 'hall_moon', 'gate', 'pavilion', 'pagoda', 'rail', 'xumi', 'huabiao', 'censer', 'lantern', 'rock_isle', 'rock_isle2', 'rock_crag', 'rock_peak', 'rock_peak2', 'pine0', 'pine1', 'pine2', 'gallery', 'gallery_cap', 'bridge', 'pier', 'skybridge', 'bi', 'stair_a', 'stair_b', ...['head_f', 'head_m', 'head_e', 'head_c', 'hair_loops', 'hair_high', 'hair_triple', 'hair_knot', 'hair_bald', 'hair_hat', 'hair_helmet', 'hair_twin', 'torso_f', 'torso_m', 'sleeve_up', 'sleeve_fo', 'sleeve_fo_t', 'hand_l0', 'hand_l1', 'hand_r0', 'hand_r1', 'pauldron_l', 'pauldron_r', 'tassets', 'bracer'].map(n => 'p_' + n)]);
await loadHero(loadGLB);
await loadCrane(loadGLB);
const world = buildWorld(); scene.add(world.group);
const cranes = makeCranes(); cranes.mesh.layers.enable(1); scene.add(cranes.mesh);
{ // one static shadow map for the whole palace: the sun does not move and neither do the buildings
  const size = Math.min(8192, renderer.capabilities.maxTextureSize), c = new THREE.Vector3(-150, 200, 150);
  sun.position.copy(c).addScaledVector(SUN, 9000); sun.target.position.copy(c); sun.castShadow = true;
  const sc = sun.shadow.camera; sc.left = -4300; sc.right = 4300; sc.top = 4300; sc.bottom = -4300; sc.near = 500; sc.far = 18000; sc.updateProjectionMatrix();
  sun.shadow.mapSize.set(size, size); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 2.2; sun.shadow.autoUpdate = false; sun.shadow.needsUpdate = true;
}
const post = new Post(renderer, makeNoiseTex());
world.puffs.forEach((p, i) => post.puffs[i].copy(p));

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
const player = new Player(scene, cranes); cast.player = player;
const VIEW = { tp: false, b: 0 }, _tp = new THREE.Vector3();
function toggleView() { VIEW.tp = !VIEW.tp; say('', VIEW.tp ? '第三人称' : '第一人称', 1.6); rideUI(); }
function setRide(i) { const r = player.set(i); show(r.name, r.line, 2.6); rideUI(); player.fig.hero?.play('sleeve_sweep', { force: true }); }   // a sweep of the sleeve calls the mount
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
let promptKey = '';
function setPrompt(list) { const key = list.map(p => p.join(':')).join('|'); if (key === promptKey) return; promptKey = key; const el = $('prompt'); el.innerHTML = '';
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

function movePlayer(dt, inp) {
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
  const before = _l.copy(P.pos).clone(); if (collide(P.pos, 3)) { _d.copy(P.pos).sub(before); const n = _d.lengthSq() > 1e-8 ? _d.normalize() : null; if (n) { const vn = P.vel.dot(n); if (vn < 0) P.vel.addScaledVector(n, -vn); } }
  { // the body and its mount hang below the eye: keep them out of roofs and terraces as well
    const ft = _v.copy(P.pos); ft.y -= player.ride.low; const f0 = ft.clone();
    if (collide(ft, 1.6)) { _d.subVectors(ft, f0); P.pos.add(_d); if (_d.lengthSq() > 1e-8) { _d.normalize(); const vn = P.vel.dot(_d); if (vn < 0) P.vel.addScaledVector(_d, -vn); } } }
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
function frame(dt, inp) {
  time += dt; movePlayer(dt, inp);
  // first person: the camera is the eye; third person: behind and above the body. Switching glides between the two.
  VIEW.b += ((VIEW.tp ? 1 : 0) - VIEW.b) * Math.min(1, dt * 3.5);
  player.update(dt, time, P, VIEW.b);
  const ev = VIEW.b * VIEW.b * (3 - 2 * VIEW.b); cast.tp = VIEW.b > 0.5;
  camera.position.copy(P.pos); if (ev > 0.001) camera.position.lerp(player.camera(P, collide, dt, _tp), ev);
  camera.rotation.set(P.pitch - ev * (player.ride.tilt || 0), P.yaw, P.roll * (1 - 0.6 * ev));
  // holding a fairy's hand in first person the view narrows (cast.holdFov, like the lens of the reference video), so she fills
  // the frame when she looks back at you; it eases back to the wide view when you let go or switch to third person
  const sf = Math.min(1, P.speed / 150), hz = cast.held && !cast.tp ? cast.held.fig.hold : 0;
  camera.fov += ((62 + 12 * sf) * (1 - hz) + (cast.holdFov + 6 * sf) * hz - camera.fov) * Math.min(1, dt * 2); camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
  sky.position.copy(camera.position); sky.material.uniforms.uTime.value = time; world.time.value = time; cranes.update(time);
  const r = cast.update(dt, time, P, started ? edge : NOIN); edge.e = edge.f = edge.g = false; drive = r.drive;
  if (started) idleGesture(dt);
  if (started) { setPrompt(r.prompt); hud(dt); }
  audio.tick(dt, P.speed);
  world.mirror.update(renderer, scene, camera, time);
  post.render(scene, camera, dt);
}
function hud(dt) {
  if (sayT > 0 && (sayT -= dt) <= 0) $('say').classList.remove('on');
  if (placeT > 0 && (placeT -= dt) <= 0) $('place').classList.remove('on');
  for (const L of LANDMARKS) if (!seen.has(L.id) && P.pos.distanceTo(L.pos) < L.r) { seen.add(L.id); toast(L.name, L.line); logLine(); audio.chime(1); if (seen.size === LANDMARKS.length) setTimeout(() => toast('八景游遍', '云阙八景，尽在袖底风中。'), 7000); }
  $('stat').textContent = `高 ${Math.round(P.pos.y)} 丈 · 速 ${Math.round(P.speed)}`;
  const w = window.innerWidth, h = window.innerHeight;
  cast.npcs.forEach((n, i) => { const el = marks[i], d = n.dist ?? 1e9; let on = d > 26 && d < 1400 && n !== cast.held;
    if (on) { _v.copy(n.fig.pos); _v.y += 0.95 * n.fig.k; _v.project(camera); on = _v.z < 1 && Math.abs(_v.x) < 0.98 && Math.abs(_v.y) < 0.95;
      if (on) el.style.transform = `translate(${((_v.x * 0.5 + 0.5) * w).toFixed(1)}px, ${((-_v.y * 0.5 + 0.5) * h).toFixed(1)}px) translate(-50%, -100%)`; }
    el.style.opacity = on ? (n.met ? 0.5 : 0.9) : 0; el.classList.toggle('met', n.met); });
}
function tick() { const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now; if (!G.paused) frame(dt, started ? readInput(dt) : NOIN); requestAnimationFrame(tick); }
function resize() { const w = window.innerWidth, h = window.innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); post.resize(); }
window.addEventListener('resize', resize); resize();

// ---------- input ----------
window.addEventListener('keydown', e => { if (!e.repeat) { if (e.code === 'KeyE') edge.e = true; if (e.code === 'KeyF') edge.f = true; if (e.code === 'KeyG') edge.g = true; if (e.code === 'KeyM') audio.toggle(); if (e.code === 'KeyN') show('', voice.toggle() ? '人声 · 开' : '人声 · 关', 1.6);
    if (started) { if (e.code === 'KeyV') toggleView(); if (e.code === 'KeyT') setRide(player.i + 1); const dg = /^Digit([1-9])$/.exec(e.code); if (dg && +dg[1] <= RIDES.length) setRide(+dg[1] - 1); } }
  keys.add(e.code); if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault(); });
window.addEventListener('keyup', e => keys.delete(e.code)); window.addEventListener('blur', () => keys.clear());
canvas.addEventListener('click', () => { if (started && !coarse && document.pointerLockElement !== canvas) canvas.requestPointerLock?.()?.catch?.(() => {}); });
window.addEventListener('mousemove', e => { if (document.pointerLockElement === canvas || (started && !coarse && (e.buttons & 1) && e.target === canvas)) {      // dragging also looks, where the page may not lock the pointer
 look.x += e.movementX * 0.0022; look.y += e.movementY * 0.0022; } });
$('go').addEventListener('click', () => { started = true; $('start').classList.add('gone'); $('hud').classList.add('on'); audio.start(); voice.attach(audio.ctx); if (!coarse) canvas.requestPointerLock?.()?.catch?.(() => {});
  setTimeout(() => toast('云阙', '御风而上，前方便是天阶。'), 900); });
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
$('go').disabled = false; $('go').textContent = '启程';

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
const G = window.G = { P, scene, camera, world, post, renderer, cast, voice, audio, TOUR, HS, edge, collide, player, VIEW, setRide, toggleView, paused: false,
  api: { tp(x, y, z, yaw = 0, pitch = 0) { P.pos.set(x, y, z); P.yaw = yaw; P.pitch = pitch; P.vel.set(0, 0, 0); P.roll = 0; },
    step(n = 1, inp = {}, dt = 1 / 60) { for (let i = 0; i < n; i++) frame(dt, { ...NOIN, ...inp }); },
    start() { $('go').click(); } } };
requestAnimationFrame(tick);
