import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Track } from './track.js';
import { Race } from './race.js';
import { Hud, Menus } from './ui.js';
import { Input } from './input.js';
import { Sound, Voice } from './audio.js';
import { loadSave, writeSave } from './save.js';
import { buildKart, mat, setKartEnv } from './models.js';
import { DRIVERS, CUSTOM_OPTIONS } from './data.js';

const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
const pretty = (loadSave().settings.graphics || 'pretty') === 'pretty';
renderer.setPixelRatio(Math.min(window.devicePixelRatio, pretty ? 2 : 1.25));
if (pretty) {
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
}
// Soft studio reflections for the shiny karts.
const pmrem = new THREE.PMREMGenerator(renderer);
const envMap = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
setKartEnv(envMap);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.25;

const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 900);
const save = loadSave();
const input = new Input();
const sound = new Sound();
const voice = new Voice();
voice.enabled = save.settings.voices !== false;
sound.setEnabled(save.settings.sound !== false);
if (save.settings.autoGas == null) {
  save.settings.autoGas = input.isTouch;
  writeSave(save);
}
if (input.isTouch) document.body.classList.add('touch');

// ---------- Garage (menu backdrop) ----------
const garage = new THREE.Scene();

garage.background = new THREE.Color('#1d6f78');
garage.fog = new THREE.Fog('#1d6f78', 20, 60);
garage.add(new THREE.HemisphereLight('#ffffff', '#335555', 2));
const gsun = new THREE.DirectionalLight('#fff1d6', 1.5);
gsun.position.set(5, 10, 6);
garage.add(gsun);
const floor = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.4, 0.4, 40), mat('#d8d0bc'));
floor.position.y = -0.2;
garage.add(floor);
const floorRing = new THREE.Mesh(new THREE.TorusGeometry(4.3, 0.12, 6, 40), mat('#f2c230'));
floorRing.rotation.x = Math.PI / 2;
garage.add(floorRing);
// Rowhome backdrop
const brick = ['#a8432f', '#b5543a', '#8f3b2a', '#c0694d', '#d9c7a8'];
for (let i = -6; i <= 6; i++) {
  const h = 7 + Math.random() * 3;
  const b = new THREE.Mesh(new THREE.BoxGeometry(4.6, h, 4), mat(brick[(i + 12) % brick.length]));
  b.position.set(i * 4.7, h / 2 - 0.4, -12);
  garage.add(b);
  for (const wy of [2, 5]) {
    for (const wx of [-1, 1]) {
      const w = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.5), mat('#2d3a4f'));
      w.position.set(i * 4.7 + wx * 1.1, wy, -9.98);
      garage.add(w);
    }
  }
}
const gCam = new THREE.PerspectiveCamera(40, 1, 0.1, 200);
let previewKart = null;
function setPreview(spec) {
  if (previewKart) garage.remove(previewKart);
  previewKart = buildKart(spec);
  previewKart.scale.setScalar(1.4);
  garage.add(previewKart);
}

// ---------- Race world ----------
let world = null;
let track = null;
let hud = null;
function ensureWorld() {
  if (world) return;
  world = new THREE.Scene();
  track = new Track();
  track.build(world, { pretty, touch: input.isTouch });
  hud = new Hud(track);
}

let race = null;
let mode = 'menu';
let paused = false;
let lastSetup = null;

const menus = new Menus({
  save,
  sound,
  voice,
  onLayout: (id) => input.bindTouch(document.getElementById('touch'), id),
  onPreview: setPreview,
  onStart: (spec, difficulty) => startRace(spec, difficulty),
});
menus.applySettings();

const COUSINS = ['Cousin Dom', 'Cousin Ange', 'Cousin Ritchie', 'Cousin Theresa'];

function pickOpponents(playerSpec) {
  const others = DRIVERS.filter((d) => d.id !== playerSpec.driver.id);
  const field = others.map((d) => ({ driver: d, kart: d.kart, wheels: d.wheels, paint: d.paint }));
  let n = 0;
  while (field.length < 7) {
    const humans = DRIVERS.filter((d) => !d.special);
    const base = humans[Math.floor(Math.random() * humans.length)];
    const paint = CUSTOM_OPTIONS.paint[Math.floor(Math.random() * CUSTOM_OPTIONS.paint.length)];
    const driver = { ...base, id: `cousin-${n}`, name: COUSINS[n % COUSINS.length], shirt: paint };
    field.push({ driver, kart: base.kart, wheels: base.wheels, paint });
    n++;
  }
  return field.slice(0, 7);
}

function startRace(spec, difficulty) {
  ensureWorld();
  sound.unlock();
  if (race) race.dispose();
  lastSetup = { spec, difficulty };
  race = new Race({
    scene: world,
    camera,
    track,
    playerSpec: spec,
    opponents: pickOpponents(spec),
    difficulty,
    settings: save.settings,
    hud,
    sound,
    input,
    voice,
  });
  race.onFinished = (rows) => {
    if (race) {
      race.dispose();
      race = null;
    }
    hud.hide();
    mode = 'menu';
    menus.showResults(rows, difficulty);
  };
  sound.unlock();
  voice.unlock();
  document.getElementById('touch').classList.toggle('hidden', !input.isTouch);
  mode = 'race';
  paused = false;
}

function quitToMenu() {
  if (race) race.dispose();
  race = null;
  if (hud) hud.hide();
  mode = 'menu';
  paused = false;
  menus.show('title');
}

function setPaused(p) {
  if (!race) return;
  paused = p;
  document.getElementById('screen-pause').classList.toggle('active', p);
  if (p) {
    sound.setEngine(0, false);
    voice.stop();
  }
}

document.getElementById('hud-pause').addEventListener('click', () => setPaused(true));
document.getElementById('p-resume').addEventListener('click', () => setPaused(false));
document.getElementById('p-restart').addEventListener('click', () => {
  setPaused(false);
  startRace(lastSetup.spec, lastSetup.difficulty);
});
document.getElementById('p-quit').addEventListener('click', () => {
  document.getElementById('screen-pause').classList.remove('active');
  quitToMenu();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && mode === 'race') setPaused(true);
});

input.bindTouch(document.getElementById('touch'), save.settings.touchLayout || 'split');

// ---------- Resize and loop ----------
function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  gCam.aspect = w / h;
  // On wide screens the menu panel sits on the right, so shift the kart left.
  const wide = w > 700;
  gCam.position.set(wide ? 4.5 : 0, 4.2, wide ? 14 : 16);
  gCam.lookAt(wide ? 3 : 0, 1.2, 0);
  gCam.updateProjectionMatrix();
  const portrait = h > w && input.isTouch;
  document.getElementById('rotate').classList.toggle('hidden', !(portrait && mode === 'race'));
}
addEventListener('resize', resize);
resize();

const clock = new THREE.Timer();
let gt = 0;
function frame() {
  requestAnimationFrame(frame);
  clock.update();
  const dt = Math.min(clock.getDelta(), 0.1);
  gt += dt;
  if (mode === 'race' && race) {
    if (input.consumePause()) setPaused(!paused);
    if (!paused) {
      track.update(dt, gt);
      race.update(dt);
    }
    renderer.render(world, camera);
    const portrait = window.innerHeight > window.innerWidth && input.isTouch;
    document.getElementById('rotate').classList.toggle('hidden', !portrait);
  } else {
    document.getElementById('rotate').classList.add('hidden');
    if (previewKart) {
      previewKart.rotation.y += dt * 0.6;
      previewKart.userData.wheels.forEach((w) => { w.rotation.x += dt * 3; });
    }
    renderer.render(garage, gCam);
  }
}

menus.show('title');
setPreview(menus.spec());
frame();

// Offline support and home-screen install.
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}

// Debug hook for automated checks.
window.__kobs = { get race() { return race; }, startRace, menus, renderer };
