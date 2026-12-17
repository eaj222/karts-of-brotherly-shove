import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Track } from './track.js';
import { Race } from './race.js';
import { Hud, Menus } from './ui.js';
import { Input } from './input.js';
import { Sound, Voice } from './audio.js';
import { loadSave, writeSave } from './save.js';
import { buildKart, mat, setKartEnv } from './models.js';
import { DRIVERS, CUSTOM_OPTIONS, KART_BODIES, DIFFICULTIES } from './data.js';
import { Net } from './net.js';
import { COURSES, ARENAS, COURSE_ORDER, ARENA_ORDER } from './courses.js';
import { Montage } from './montage.js';
import { CupRun, cupOf, CUPS, CUP_ORDER } from './cup.js';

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
menus.onShake = (on) => input.setShake(on && input.isTouch);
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
    menus.friendMode(!!mp);
    if (race && race.arena) {
      const am = race.arena;
      race.dispose();
      race = null;
      hud.hide();
      mode = 'menu';
      menus.showArenaResults(rows, am);
      if (mp) friendResults(rows);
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
    if (mp) friendResults(rows);
  };
  document.getElementById('p-restart').classList.toggle('hidden', !!mp);
  if (cup && !mp) setTimeout(() => race && hud.feed(`${cup.def.name}: race ${cup.i + 1} of ${cup.total}, ${COURSES[courseId].name}`), 1200);
  sound.unlock();
  voice.unlock();
  document.getElementById('touch').classList.toggle('hidden', !input.isTouch);
  mode = 'race';
  paused = false;
}

// ---------- Play a friend ----------
// Once two phones connect they stay in a lobby between games. Each player
// picks their own racer and kart; the host picks what to play next.
let net = null;
let friendSpec = null; // the other player's racer (host: the guest's; guest: the host's)
let friendCup = null; // host only: a Grand Prix the two of you are playing
let lastCupStand = null;
let myNetName = '';
const friendPlay = { mode: 'race', course: 'broad', cup: 'cheesesteak', arena: 'bowl', crowd: true, difficulty: 'wit' };
const $id = (id) => document.getElementById(id);
const fStatus = (t) => { $id('f-status').textContent = t; };

function resetFriendScreen() {
  $id('f-pick').classList.remove('hidden');
  $id('f-intro').classList.remove('hidden');
  $id('f-code').classList.add('hidden');
  $id('f-start').classList.add('hidden');
  $id('f-lobby').classList.add('hidden');
  $id('f-host').disabled = false;
  $id('f-join').disabled = false;
  $id('f-back').textContent = 'Back';
}

function leaveFriend() {
  if (net) net.close();
  net = null;
  friendSpec = null;
  friendCup = null;
  lastCupStand = null;
  menus.lobby = false;
  menus.onAgain = null;
  menus.friendMode(false);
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

const kartName = (spec) => (KART_BODIES[spec.kart] || KART_BODIES.grill).name;
const specLine = (spec) => `<b>${escapeText(spec.driver.name)}</b> in the ${escapeText(kartName(spec))}`;
function escapeText(t) {
  return String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

function planText() {
  const fp = friendPlay;
  if (fp.mode === 'cup') {
    const c = CUPS[fp.cup];
    const at = friendCup && !friendCup.done && friendCup.def.id === fp.cup ? `, race ${friendCup.i + 1} of ${friendCup.total}: ${friendCup.courseName}` : '';
    return `${c.icon} ${c.name} (4 races, points)${at}`;
  }
  if (fp.mode === 'race') return `🏁 Race: ${COURSES[fp.course].name}`;
  const a = ARENAS[fp.arena];
  return `${fp.mode === 'battle' ? '🥊 Battle' : '🛹 Big Air'} at ${a.name}, ${fp.crowd ? 'free-for-all' : '1 vs 1'}`;
}

function showLobby() {
  menus.lobby = false;
  if (!net || !net.connected) return;
  $id('f-pick').classList.add('hidden');
  $id('f-intro').classList.add('hidden');
  $id('f-code').classList.toggle('hidden', !!friendSpec);
  $id('f-lobby').classList.remove('hidden');
  $id('f-back').textContent = 'Leave';
  const me = menus.spec();
  $id('f-players').innerHTML = `You: ${specLine(me)}<br>${friendSpec ? `Friend: ${specLine(friendSpec)}` : 'Waiting for your friend...'}`;
  const host = net.role === 'host';
  $id('f-host-opts').classList.toggle('hidden', !host || !friendSpec);
  $id('f-start').classList.toggle('hidden', !host || !friendSpec);
  $id('f-plan').classList.toggle('hidden', host);
  if (host && friendSpec) {
    renderFriendOpts();
    fStatus('');
  }
  menus.show('friend');
}

function friendMessage(m) {
  if (m.t === 'connected') fStatus('Connecting...');
  else if (m.t === 'hello' || m.t === 'spec') {
    friendSpec = m.spec;
    if (net.role === 'host') {
      if (m.t === 'hello') net.send({ t: 'welcome', spec: menus.spec() });
      sendPlan();
    }
    if (menus.current === 'friend') showLobby();
  } else if (m.t === 'welcome') {
    friendSpec = m.spec;
    fStatus('Connected! The host picks what to play.');
    showLobby();
  } else if (m.t === 'plan') {
    $id('f-plan').innerHTML = `Host picked: <b>${escapeText(m.text)}</b><br><small>Waiting for them to start...</small>`;
  } else if (m.t === 'cupstand') {
    lastCupStand = { ...m, me: myNetName };
    if (menus.current === 'results') menus.showFriendCup(lastCupStand);
  } else if (m.t === 'full') {
    fStatus('That game already has two players.');
  } else if (m.t === 'start' && net.role === 'guest') {
    menus.lobby = false;
    menus.hideAll();
    lastCupStand = null;
    const mine = m.grid.find((g) => g.role === 'local');
    myNetName = mine ? mine.spec.driver.name : '';
    startRace(menus.spec(), m.difficulty, m.grid, m.course, null, false, m.arena || null);
  }
}

function sendPlan() {
  if (net && net.role === 'host') net.send({ t: 'plan', text: planText() });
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
    }
  }
  menus.lobby = false;
  menus.friendMode(false);
  resetFriendScreen();
  fStatus(wasHost ? 'Your friend left or lost connection.' : 'Lost the connection to the host.');
  if (menus.current === 'results') { $id('r-again').disabled = true; $id('r-again').textContent = 'Friend left'; }
  else if (menus.current !== 'friend' && !race) menus.show('friend');
  net = null;
  friendSpec = null;
  friendCup = null;
}

function startFriendRace() {
  if (!net || !net.connected || !friendSpec) return;
  const fp = friendPlay;
  const hostSpec = menus.spec();
  const arena = fp.mode === 'battle' || fp.mode === 'bigair' ? fp.mode : null;
  const field = () => pickOpponents(hostSpec).filter((o) => o.driver.id !== friendSpec.driver.id).slice(0, 6);
  let course;
  let ai;
  if (fp.mode === 'cup') {
    if (!friendCup || friendCup.done || friendCup.def.id !== fp.cup) friendCup = new CupRun(hostSpec, fp.difficulty, field(), CUPS[fp.cup]);
    course = friendCup.course;
    ai = friendCup.opponents;
  } else {
    friendCup = null;
    course = arena ? fp.arena : fp.course;
    ai = arena && !fp.crowd ? [] : field();
  }
  const guest = JSON.parse(JSON.stringify(friendSpec));
  if (guest.driver.name === hostSpec.driver.name) guest.driver.name += ' 2';
  const hostGrid = [...ai.map((spec) => ({ spec, role: 'ai' })), { spec: guest, role: 'remote' }, { spec: hostSpec, role: 'local' }];
  const guestGrid = [...ai.map((spec) => ({ spec, role: 'mirror' })), { spec: guest, role: 'local' }, { spec: hostSpec, role: 'mirror', human: true }];
  lastCupStand = null;
  myNetName = hostSpec.driver.name;
  net.send({ t: 'start', grid: guestGrid, difficulty: fp.difficulty, course, arena });
  menus.hideAll();
  startRace(hostSpec, fp.difficulty, hostGrid, course, null, false, arena);
}

// After each game: both phones get "Back to lobby"; the host also gets a
// button for the next race of the cup (or a rematch).
function friendResults(rows) {
  menus.friendMode(true);
  const again = $id('r-again');
  if (!net || !net.connected) { again.disabled = true; again.textContent = 'Friend left'; return; }
  if (net.role === 'host') {
    if (friendCup && rows && !race?.arena) {
      friendCup.record(rows);
      const guestName = rows.find((r) => !r.isPlayer && r.isFriend)?.name;
      const st = {
        t: 'cupstand', name: friendCup.def.name, i: friendCup.i, total: friendCup.total, done: friendCup.done,
        rows: friendCup.standings().map((r) => ({ name: r.name, pts: r.pts, gained: r.gained, friend: r.name === guestName || r.isPlayer })),
      };
      net.send(st);
      lastCupStand = { ...st, me: myNetName };
    }
    if (lastCupStand) menus.showFriendCup(lastCupStand);
    again.disabled = false;
    if (friendCup && !friendCup.done) again.textContent = `Next: ${friendCup.courseName} ▶`;
    else if (friendCup) again.textContent = 'Run the cup again';
    else again.textContent = friendPlay.mode === 'race' ? 'Race again' : 'Run it back';
    menus.onAgain = () => startFriendRace();
    sendPlan();
  } else {
    if (lastCupStand) menus.showFriendCup(lastCupStand);
    again.disabled = true;
    again.textContent = 'Waiting for host...';
  }
}

const FRIEND_MODES = [
  ['race', '🏁 Race', 'One race, any course'],
  ['cup', '🏆 Cup', '4 races in a row, points add up'],
  ['battle', '🥊 Battle', 'Points for hits and stomps'],
  ['bigair', '🛹 Big Air', 'Trick contest'],
];

function renderFriendOpts() {
  const fp = friendPlay;
  const re = () => { renderFriendOpts(); sendPlan(); };
  const mg = $id('f-mode');
  mg.innerHTML = '';
  for (const [id, name, sub] of FRIEND_MODES) mg.appendChild(menus.card(name, sub, fp.mode === id, () => { fp.mode = id; re(); }));
  const wg = $id('f-where');
  wg.innerHTML = '';
  if (fp.mode === 'race') {
    $id('f-where-title').textContent = 'Course';
    for (const id of COURSE_ORDER) wg.appendChild(menus.card(COURSES[id].name, '', fp.course === id, () => { fp.course = id; re(); }));
  } else if (fp.mode === 'cup') {
    $id('f-where-title').textContent = 'Cup';
    for (const id of CUP_ORDER) {
      const c = CUPS[id];
      const sub = friendCup && !friendCup.done && friendCup.def.id === id ? `In progress: race ${friendCup.i + 1} of 4 next` : c.courses.map((x) => COURSES[x].name).join(', ');
      wg.appendChild(menus.card(`${c.icon} ${c.name}`, sub, fp.cup === id, () => { fp.cup = id; re(); }));
    }
  } else {
    $id('f-where-title').textContent = 'Arena';
    for (const id of ARENA_ORDER) wg.appendChild(menus.card(`${ARENAS[id].icon} ${ARENAS[id].name}`, '', fp.arena === id, () => { fp.arena = id; re(); }));
  }
  const arena = fp.mode === 'battle' || fp.mode === 'bigair';
  $id('f-crowd-wrap').classList.toggle('hidden', !arena);
  const cg = $id('f-crowd');
  cg.innerHTML = '';
  cg.appendChild(menus.card('1 vs 1', 'Just the two of you', !fp.crowd, () => { fp.crowd = false; re(); }));
  cg.appendChild(menus.card('Free-for-all', 'You two plus 6 computer drivers', fp.crowd, () => { fp.crowd = true; re(); }));
  $id('f-diff-wrap').classList.toggle('hidden', arena && !fp.crowd);
  const dg = $id('f-diff');
  dg.innerHTML = '';
  for (const [id, d] of Object.entries(DIFFICULTIES)) dg.appendChild(menus.card(d.name, '', fp.difficulty === id, () => { fp.difficulty = id; re(); }));
  const inCup = fp.mode === 'cup' && friendCup && !friendCup.done && friendCup.def.id === fp.cup;
  $id('f-start').textContent = inCup ? `Next: ${friendCup.courseName} ▶` : 'Start!';
}

$id('to-friend').addEventListener('click', () => {
  if (net && net.connected) { showLobby(); return; }
  menus.show('friend');
  resetFriendScreen();
  fStatus('');
});
$id('f-host').addEventListener('click', async () => {
  $id('f-host').disabled = true;
  $id('f-join').disabled = true;
  fStatus('Getting a code...');
  friendPlay.course = COURSES[menus.choice.course] ? menus.choice.course : 'broad';
  friendPlay.arena = menus.arenaId();
  friendPlay.difficulty = menus.choice.difficulty || 'wit';
  const n = newNet();
  try {
    const code = await n.host();
    if (net !== n) return;
    $id('f-pick').classList.add('hidden');
    $id('f-intro').classList.add('hidden');
    $id('f-code').textContent = code;
    $id('f-code').classList.remove('hidden');
    $id('f-back').textContent = 'Cancel';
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
$id('f-change').addEventListener('click', () => {
  menus.lobby = true;
  menus.show('select');
});
menus.onLobbyDone = () => {
  if (net && net.connected) net.send({ t: 'spec', spec: menus.spec() });
  showLobby();
};
$id('r-lobby').addEventListener('click', () => {
  if (net && net.connected) showLobby();
  else { menus.friendMode(false); menus.show('friend'); resetFriendScreen(); }
});
$id('f-back').addEventListener('click', () => {
  leaveFriend();
  resetFriendScreen();
  fStatus('');
  menus.show('title');
});
document.querySelectorAll('#screen-results .solo-only').forEach((b) => b.addEventListener('click', () => leaveFriend()));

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
