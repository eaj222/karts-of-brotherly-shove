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
import { Net } from './net.js';
import { COURSES, ARENAS } from './courses.js';
import { Montage } from './montage.js';
import { CupRun, cupOf } from './cup.js';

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
  const tp = previewKart.userData.topper;
  if (tp) { tp.scale.setScalar(1); tp.position.y = tp.userData.openY; }
  previewKart.scale.setScalar(1.4);
  garage.add(previewKart);
}

// ---------- Race world ----------
let world = null;
let track = null;
let hud = null;
function ensureWorld(courseId = 'broad') {
  const course = ARENAS[courseId] || COURSES[courseId] || COURSES.broad;
  if (world && track.course === course) return;
  if (world) {
    // Free the old course before building the new one.
    world.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    if (world.background && world.background.dispose) world.background.dispose();
  }
  world = new THREE.Scene();
  track = new Track(course);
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
  onStart: (spec, difficulty, courseId, gameMode = 'race') => {
    if (gameMode === 'battle' || gameMode === 'bigair') { endCup(); startRace(spec, difficulty, null, menus.arenaId(), null, false, gameMode); return; }
    if (gameMode === 'trial') { endCup(); startRace(spec, difficulty, null, COURSES[courseId] ? courseId : 'broad', null, true); return; }
    if (cupOf(courseId)) { startCup(spec, difficulty, cupOf(courseId)); return; }
    endCup();
    startRace(spec, difficulty, null, courseId);
  },
});
menus.onTilt = (on) => input.setTilt(on);
menus.applySettings();

const COUSINS = ['Cousin Dom', 'Cousin Ange', 'Cousin Ritchie', 'Cousin Theresa'];

function pickOpponents(playerSpec) {
  // Meter Marge (the rival) always races; the rest of the field is a random mix.
  // The Jawn only shows up once it's unlocked.
  const jawnOn = menus.isUnlocked('jawn');
  const others = DRIVERS.filter((d) => d.id !== playerSpec.driver.id && (d.id !== 'jawn' || jawnOn));
  const rival = others.filter((d) => d.id === 'marge');
  const rest = others.filter((d) => d.id !== 'marge').sort(() => Math.random() - 0.5);
  const tops = ['none', 'none', 'awning', 'pizza'];
  const horns = ['beep', 'yo', 'jawn', 'brake'];
  const extras = () => ({ topper: tops[Math.floor(Math.random() * tops.length)], horn: horns[Math.floor(Math.random() * horns.length)] });
  const field = [...rival, ...rest].slice(0, 7).map((d) => ({ driver: d, kart: d.kart, wheels: d.wheels, paint: d.paint, ...extras() }));
  let n = 0;
  while (field.length < 7) {
    const humans = DRIVERS.filter((d) => !d.special);
    const base = humans[Math.floor(Math.random() * humans.length)];
    const paint = CUSTOM_OPTIONS.paint[Math.floor(Math.random() * CUSTOM_OPTIONS.paint.length)];
    const driver = { ...base, id: `cousin-${n}`, name: COUSINS[n % COUSINS.length], shirt: paint };
    field.push({ driver, kart: base.kart, wheels: base.wheels, paint, ...extras() });
    n++;
  }
  return field.slice(0, 7);
}

// ---------- Cheesesteak Cup ----------
let cup = null;

function startCup(spec, difficulty, def) {
  cup = new CupRun(spec, difficulty, pickOpponents(spec), def);
  menus.onAgain = () => {
    if (!cup) return;
    if (cup.done) startCup(cup.spec, cup.difficulty, cup.def);
    else { menus.hideAll(); startRace(cup.spec, cup.difficulty, null, cup.course, cup.opponents); }
  };
  startRace(spec, difficulty, null, cup.course, cup.opponents);
}

function endCup() {
  if (!cup) return;
  cup = null;
  menus.onAgain = null;
}

function startRace(spec, difficulty, grid = null, courseId = 'broad', opponents = null, trial = false, arena = null) {
  if (race) race.dispose();
  race = null;
  ensureWorld(courseId);
  sound.unlock();
  lastSetup = { spec, difficulty, courseId, opponents, trial, arena };
  const mp = grid && net && net.connected ? net : null;
  race = new Race({
    grid,
    net: mp,
    scene: world,
    camera,
    track,
    playerSpec: spec,
    opponents: opponents || pickOpponents(spec),
    trial: trial && !mp,
    arena,
    difficulty,
    settings: save.settings,
    hud,
    sound,
    input,
    voice,
  });
  if (mp) mp.race = race;
  race.save = save;
  race.onFinished = (rows) => {
    if (race && race.arena) {
      const am = race.arena;
      race.dispose();
      race = null;
      hud.hide();
      mode = 'menu';
      menus.showArenaResults(rows, am);
      if (mp) friendResults();
      return;
    }
    if (race && race.trial) {
      const saved = race.saveTrialGhost();
      race.dispose();
      race = null;
      hud.hide();
      mode = 'menu';
      menus.showTrialResults(rows, courseId, saved);
      return;
    }
    if (race) {
      race.dispose();
      race = null;
    }
    hud.hide();
    mode = 'menu';
    const inCup = cup && !mp ? cup : null;
    if (inCup) inCup.record(rows);
    menus.showResults(rows, difficulty, !!mp, courseId, inCup);
    if (inCup && inCup.done) {
      const rank = inCup.playerRank();
      voice.say(inCup.def.radio[rank <= 3 ? rank : 0][1], 'announcer', 3);
    }
    if (mp) friendResults();
  };
  document.getElementById('p-restart').classList.toggle('hidden', !!mp);
  if (cup && !mp) setTimeout(() => race && hud.feed(`${cup.def.name}: race ${cup.i + 1} of ${cup.total}, ${COURSES[courseId].name}`), 1200);
  sound.unlock();
  voice.unlock();
  document.getElementById('touch').classList.toggle('hidden', !input.isTouch);
  mode = 'race';
  paused = false;
}

// ---------- Race a friend ----------
let net = null;
let friendSpec = null;
// What the host picked on the friend screen.
const friendPlay = { mode: 'race', crowd: false };
const $id = (id) => document.getElementById(id);
const fStatus = (t) => { $id('f-status').textContent = t; };

function resetFriendScreen() {
  $id('f-pick').classList.remove('hidden');
  $id('f-code').classList.add('hidden');
  $id('f-start').classList.add('hidden');
  $id('f-host-opts').classList.add('hidden');
  $id('f-host').disabled = false;
  $id('f-join').disabled = false;
}

function leaveFriend() {
  if (net) net.close();
  net = null;
  friendSpec = null;
  menus.onAgain = null;
  $id('r-again').disabled = false;
  $id('r-again').textContent = 'Race again';
}

function newNet() {
  if (net) net.close();
  net = new Net({
    onMessage: (m) => friendMessage(m),
    onClose: () => friendLost(),
  });
  return net;
}

function friendMessage(m) {
  if (m.t === 'connected') fStatus('Connecting...');
  else if (m.t === 'hello' && net.role === 'host') {
    friendSpec = m.spec;
    fStatus(`${m.spec.driver.name} joined! Start when you're both ready.`);
    $id('f-start').classList.remove('hidden');
    renderFriendOpts();
    net.send({ t: 'welcome', name: menus.spec().driver.name });
  } else if (m.t === 'welcome') {
    fStatus(`Connected to ${m.name}! Waiting for them to pick a game and start...`);
  } else if (m.t === 'full') {
    fStatus('That race already has two players.');
  } else if (m.t === 'start' && net.role === 'guest') {
    menus.hideAll();
    startRace(menus.spec(), m.difficulty, m.grid, m.course, null, false, m.arena || null);
  }
}

function friendLost() {
  const wasHost = net && net.role === 'host';
  if (race && race.net) {
    if (wasHost) {
      for (const k of race.karts) if (k.isRemote) k.isRemote = false;
      race.net = null;
      race.role = 'solo';
      hud.feed('Your friend left. A computer racer took their kart.');
    } else {
      quitToMenu();
      menus.show('friend');
      resetFriendScreen();
      fStatus('Lost the connection to the host.');
    }
  } else {
    resetFriendScreen();
    fStatus(wasHost ? 'Your friend left.' : 'Lost the connection to the host.');
    if (menus.current === 'results') { $id('r-again').disabled = true; $id('r-again').textContent = 'Friend left'; }
  }
  net = null;
  friendSpec = null;
}

function startFriendRace() {
  if (!net || !net.connected || !friendSpec) return;
  const hostSpec = menus.spec();
  const arena = friendPlay.mode === 'race' ? null : friendPlay.mode;
  const ai = arena && !friendPlay.crowd ? [] : pickOpponents(hostSpec).filter((o) => o.driver.id !== friendSpec.driver.id).slice(0, 6);
  const guest = JSON.parse(JSON.stringify(friendSpec));
  if (guest.driver.name === hostSpec.driver.name) guest.driver.name += ' 2';
  const difficulty = menus.choice.difficulty;
  const hostGrid = [...ai.map((spec) => ({ spec, role: 'ai' })), { spec: guest, role: 'remote' }, { spec: hostSpec, role: 'local' }];
  const guestGrid = [...ai.map((spec) => ({ spec, role: 'mirror' })), { spec: guest, role: 'local' }, { spec: hostSpec, role: 'mirror', human: true }];
  const course = arena ? menus.arenaId() : COURSES[menus.choice.course] ? menus.choice.course : 'broad';
  net.send({ t: 'start', grid: guestGrid, difficulty, course, arena });
  menus.hideAll();
  startRace(hostSpec, difficulty, hostGrid, course, null, false, arena);
}

function friendResults() {
  const again = $id('r-again');
  if (!net || !net.connected) { again.disabled = true; again.textContent = 'Friend left'; return; }
  if (net.role === 'host') {
    again.disabled = false;
    again.textContent = friendPlay.mode === 'race' ? 'Race again' : 'Run it back';
    menus.onAgain = () => startFriendRace();
  } else {
    again.disabled = true;
    again.textContent = 'Waiting for host...';
  }
}

const FRIEND_MODES = [
  ['race', '🏁 Race', 'Race the course you picked last'],
  ['battle', '🥊 Battle', 'Points for hits and stomps in your arena'],
  ['bigair', '🛹 Big Air', 'Trick contest in your arena'],
];

function renderFriendOpts() {
  $id('f-host-opts').classList.remove('hidden');
  const mg = $id('f-mode');
  mg.innerHTML = '';
  for (const [id, name, sub] of FRIEND_MODES) {
    mg.appendChild(menus.card(name, sub, friendPlay.mode === id, () => { friendPlay.mode = id; renderFriendOpts(); }));
  }
  $id('f-crowd-wrap').classList.toggle('hidden', friendPlay.mode === 'race');
  const cg = $id('f-crowd');
  cg.innerHTML = '';
  cg.appendChild(menus.card('1 vs 1', 'Just the two of you', !friendPlay.crowd, () => { friendPlay.crowd = false; renderFriendOpts(); }));
  cg.appendChild(menus.card('Free-for-all', 'You two plus 6 computer drivers', friendPlay.crowd, () => { friendPlay.crowd = true; renderFriendOpts(); }));
}

$id('to-friend').addEventListener('click', () => {
  menus.show('friend');
  if (!net) { resetFriendScreen(); fStatus(''); }
});
$id('f-host').addEventListener('click', async () => {
  $id('f-host').disabled = true;
  $id('f-join').disabled = true;
  fStatus('Getting a code...');
  const n = newNet();
  try {
    const code = await n.host();
    if (net !== n) return;
    $id('f-pick').classList.add('hidden');
    $id('f-code').textContent = code;
    $id('f-code').classList.remove('hidden');
    fStatus('Tell your friend this code. Waiting for them to join...');
  } catch (e) {
    fStatus(e.message);
    resetFriendScreen();
    net = null;
  }
});
$id('f-join').addEventListener('click', async () => {
  const code = $id('f-input').value.trim().toUpperCase();
  if (code.length !== 4) { fStatus('Type the 4-letter code from the host.'); return; }
  $id('f-host').disabled = true;
  $id('f-join').disabled = true;
  fStatus('Joining...');
  const n = newNet();
  try {
    await n.join(code);
    if (net !== n) return;
    $id('f-pick').classList.add('hidden');
    n.send({ t: 'hello', spec: menus.spec() });
    fStatus('Connected! Saying hi...');
  } catch (e) {
    fStatus(e.message);
    resetFriendScreen();
    net = null;
  }
});
$id('f-start').addEventListener('click', () => startFriendRace());
$id('f-back').addEventListener('click', () => {
  leaveFriend();
  resetFriendScreen();
  fStatus('');
  menus.show('title');
});
document.querySelectorAll('#screen-results [data-go]').forEach((b) => b.addEventListener('click', () => leaveFriend()));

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
  startRace(lastSetup.spec, lastSetup.difficulty, null, lastSetup.courseId, lastSetup.opponents, lastSetup.trial, lastSetup.arena);
});
document.getElementById('p-quit').addEventListener('click', () => {
  document.getElementById('screen-pause').classList.remove('active');
  const wasFriend = race && race.net;
  endCup();
  quitToMenu();
  if (wasFriend) leaveFriend();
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

// ---------- Training montage ----------
let montage = null;
let montageBack = 'title';
menus.onMontage = (back) => {
  montageBack = back;
  menus.hideAll();
  montage = new Montage(menus.spec(), sound);
  mode = 'montage';
};
document.getElementById('montage-skip').addEventListener('click', () => montage && montage.finish());
addEventListener('resize', () => montage && montage.resize());

const clock = new THREE.Timer();
let gt = 0;
function frame() {
  requestAnimationFrame(frame);
  clock.update();
  const dt = Math.min(clock.getDelta(), 0.1);
  gt += dt;
  if (mode === 'montage' && montage) {
    montage.update(dt);
    renderer.render(montage.scene, montage.camera);
    if (montage.done) {
      montage = null;
      mode = 'menu';
      menus.show(montageBack);
    }
    return;
  }
  if (mode === 'race' && race) {
    if (input.consumePause()) setPaused(!paused);
    // A two-player race keeps running while the pause menu is up.
    if (!paused || race.net) {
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
window.__kobs = { get race() { return race; }, get net() { return net; }, get montage() { return montage; }, startRace, menus, renderer };
