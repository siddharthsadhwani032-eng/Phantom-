import * as THREE from 'three';
import RAPIER from 'rapier';
import { settings, initMenu } from '../ui/menu.js';
import { startAudio, setVolume } from '../audio/audio.js';
import { buildHouse } from '../environment/house.js';
import { createPlayer } from '../player/player.js';
import { createGame } from '../equipment/tools.js';
import { createContract } from '../missions/contract.js';
import { createJournal } from '../journal/journal.js';

await RAPIER.init();
const touch = matchMedia('(pointer: coarse)').matches;
const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2('#05070c', 0.07);
const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.05, 60);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.prepend(renderer.domElement);
const house = buildHouse(scene, world);
house.lamps[0].intensity = 7;
const player = createPlayer(camera, world);
const torch = new THREE.SpotLight('#fff1d6', 30, 14, 0.45, 0.6, 1.8);
torch.position.set(0.2, -0.2, 0); torch.target.position.set(0, 0, -5);
camera.add(torch, torch.target); scene.add(camera);

// Lobby character (placeholder model)
const lobby = new THREE.Scene(), view = new THREE.PerspectiveCamera(40, innerWidth / innerHeight);
view.position.set(0, 1.1, 4.5);
lobby.background = new THREE.Color('#0b0f1a');
const hero = new THREE.Group();
const part = (geo, color, x, y) => { const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color })); m.position.set(x, y, 0); hero.add(m); };
part(new THREE.CapsuleGeometry(.27, .45), '#3d4a3a', 0, 1.05);
part(new THREE.SphereGeometry(.19), '#c69b7b', 0, 1.7);
for (const s of [-1, 1]) { part(new THREE.CapsuleGeometry(.11, .55), '#22252c', s * .14, .38); part(new THREE.CapsuleGeometry(.08, .55), '#3d4a3a', s * .38, 1.02); }
const rim = new THREE.DirectionalLight('#c99a5b', 3); rim.position.set(2, 3, 2);
lobby.add(hero, rim, new THREE.HemisphereLight('#7f93b5', '#111', 1));

const $ = id => document.getElementById(id);
const menu = $('menu'), play = $('play'), prompt = $('prompt');
let started = false, journal, contract;
const resume = () => { menu.hidden = true; if (!touch) renderer.domElement.requestPointerLock(); };
const pause = () => { menu.hidden = false; play.textContent = 'Resume'; player.keys.clear(); document.exitPointerLock?.(); };
const openJournal = () => { if (!started) return; journal.toggle(); player.keys.clear(); if (journal.el.hidden) resume(); };
const playing = () => started && menu.hidden && journal.el.hidden;
const game = createGame(scene, house, camera, torch, renderer, () => contract.finish(true), openJournal);
journal = createJournal(game.ghost, resume);
contract = createContract({ scene, house, camera, renderer, game, journal, torch,
  paint: color => hero.children.forEach((m, i) => { if (i === 0 || m.geometry.parameters.radius === .08) m.material.color.set(color); }) });

play.onclick = () => { started = true; contract.start(); startAudio(); resume(); };
for (const b of document.querySelectorAll('.plus')) b.onclick = () => { $('soon').hidden = false; };
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && started && journal.el.hidden) pause(); });

const ray = new THREE.Raycaster(); ray.far = 2.2;
function lookedAt() {
  ray.setFromCamera(new THREE.Vector2(), camera);
  const data = ray.intersectObjects(house.solids, false)[0]?.object.userData;
  return data?.door || data?.lamp || data?.item;
}
function act(code) {
  if (code === 'KeyJ') return openJournal();
  if (!playing()) return;
  if (code === 'Escape') return pause();
  if (code === 'KeyE') lookedAt()?.use(player.position());
  else if (code === 'KeyP') contract.photo();
  else if (code === 'KeyT') contract.talk();
  else game.key(code, player.position());
}
addEventListener('keydown', e => { if (!e.repeat && e.target.tagName !== 'TEXTAREA') act(e.code); });

if (touch) {
  const bar = document.createElement('div');
  bar.style.cssText = 'position:fixed;right:8px;top:8px;width:150px;display:flex;flex-wrap:wrap;gap:6px;justify-content:flex-end;z-index:2';
  for (const [label, code] of [['Menu', 'Escape'], ['✋ Take', 'KeyE'], ['On/Off', 'KeyQ'], ['Drop', 'KeyG'], ['Ask', 'KeyR'], ['Talk', 'KeyT'], ['Photo', 'KeyP'], ['Watch', 'KeyV'], ['Pill', 'KeyM'], ['Crouch', 'KeyC'], ['Run', 'ShiftLeft']]) {
    const b = document.createElement('button');
    b.textContent = label;
    b.onclick = () => {
      if (code === 'KeyC' || code === 'ShiftLeft') player.keys.has(code) ? player.keys.delete(code) : player.keys.add(code);
      else act(code);
    };
    bar.append(b);
  }
  bar.className = 'hud';
  document.body.append(bar);
}
// Left half of the screen moves, right half looks
const fingers = new Map(), canvas = renderer.domElement;
canvas.onclick = () => { if (!touch && playing()) canvas.requestPointerLock(); };
canvas.onpointerdown = e => { if (e.pointerType !== 'mouse') fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, move: e.clientX < innerWidth / 2 }); };
canvas.onpointermove = e => {
  const f = fingers.get(e.pointerId);
  if (!f || !playing()) return;
  const dx = e.clientX - f.x, dy = e.clientY - f.y;
  if (f.move) for (const [key, on] of [['KeyW', dy < -20], ['KeyS', dy > 20], ['KeyA', dx < -20], ['KeyD', dx > 20]]) on ? player.keys.add(key) : player.keys.delete(key);
  else { player.look(dx * 2, dy * 2); f.x = e.clientX; f.y = e.clientY; }
};
canvas.onpointerup = canvas.onpointercancel = e => {
  if (fingers.get(e.pointerId)?.move) for (const k of ['KeyW', 'KeyA', 'KeyS', 'KeyD']) player.keys.delete(k);
  fingers.delete(e.pointerId);
};

function resize() {
  camera.aspect = view.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix(); view.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
}
addEventListener('resize', resize);
initMenu(() => {
  const level = ['Low', 'Medium', 'High', 'Ultra'].indexOf(settings.quality);
  renderer.setPixelRatio(Math.min(devicePixelRatio, [0.75, 1, 1.5, 2][level]));
  resize();
  renderer.shadowMap.enabled = level > 0; torch.castShadow = level > 0;
  scene.traverse(o => { if (o.material) o.material.needsUpdate = true; });
  setVolume();
});

const STEP = 1 / 60;
let last = performance.now(), pending = 0;
world.timestep = STEP; world.step();
renderer.setAnimationLoop(now => {
  pending += Math.min((now - last) / 1000, 0.1); last = now;
  while (pending >= STEP) {
    if (playing()) { player.update(STEP); house.update(STEP); world.step(); game.update(STEP, player.position(), player.keys.has('KeyC')); contract.update(); }
    pending -= STEP;
  }
  if (!playing()) player.update(1e-6);
  const item = playing() && lookedAt();
  prompt.textContent = item ? (item.label || 'Use') + (touch ? '' : ' (E)') : '';
  hero.rotation.y = Math.sin(now / 2000) * .4;
  if (started) { renderer.render(scene, game.view()); game.drawHand(); } else renderer.render(lobby, view);
});
